import { createHash } from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import {
	readFileSync,
	writeFileSync,
	mkdirSync,
	openSync,
	closeSync,
	lstatSync,
	realpathSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { firefox } from '@playwright/test';

const root = process.cwd();
const output = resolve('diagnostic-results');
mkdirSync(output, { recursive: true });
const contract = JSON.parse(readFileSync('diagnostics/firefox/contract.json'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const inheritedEnv = { ...process.env };
for (const name of [
	'STORYBOOK_MAXLENGTH_ROOT',
	'STORYBOOK_MAXLENGTH_CATALOG',
	'STORYBOOK_EXAMPLES_CONFIG',
	'STORYBOOK_INSTALLED_ARTIFACT_TESTS',
	'FIREFOX_DIAGNOSTIC_SMOKE',
])
	delete inheritedEnv[name];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const sourceFiles = execFileSync(
	'git',
	['ls-tree', '-r', '--name-only', contract.base],
	{ encoding: 'utf8' },
)
	.trim()
	.split('\n');
const sourceHashes = () =>
	Object.fromEntries(
		sourceFiles.map((name) => [name, sha(readFileSync(name))]),
	);
const initialSources = sourceHashes();
const baseDifferences = sourceFiles.filter(
	(name) =>
		sha(execFileSync('git', ['show', `${contract.base}:${name}`])) !==
		initialSources[name],
);
if (baseDifferences.length)
	throw new Error(`Base source drift: ${baseDifferences.join(', ')}`);
const browser = await firefox.launch();
const browserVersion = browser.version();
await browser.close();
const summary = {
	base: contract.base,
	diagnosticHead: git('rev-parse', 'HEAD'),
	platform: process.platform,
	architecture: process.arch,
	browserVersion,
	runId: process.env.GITHUB_RUN_ID,
	contract,
	sourceHashes: initialSources,
	steps: [],
	modes: {},
};
const save = () =>
	writeFileSync(
		resolve(output, 'receipt.json'),
		JSON.stringify(summary, null, 2),
	);
save();

function command(label, executable, args, env = {}) {
	const logfile = resolve(output, `${label}.log`);
	const fd = openSync(logfile, 'w');
	const result = spawnSync(executable, args, {
		cwd: root,
		env: { ...inheritedEnv, ...env },
		stdio: ['ignore', fd, fd],
	});
	closeSync(fd);
	summary.steps.push({
		label,
		executable,
		args,
		status: result.status,
		error: result.error?.message,
	});
	save();
	console.log(`${label}: exit ${result.status}; log ${logfile}`);
	return result.status === 0;
}

function verifyInstalledArchives() {
	const packages = [];
	for (const archive of contract.archives) {
		const path = resolve('diagnostics/firefox/fixtures', archive.file);
		if (sha(readFileSync(path)) !== archive.sha256)
			throw new Error(`Archive SHA mismatch: ${archive.name}`);
		const installed = resolve('node_modules', archive.package);
		if (
			lstatSync(installed).isSymbolicLink() ||
			realpathSync(installed) !== installed
		) {
			throw new Error(`Not an ordinary installed package: ${archive.name}`);
		}
		const members = execFileSync('tar', ['-tzf', path], { encoding: 'utf8' })
			.trim()
			.split('\n')
			.filter((name) => !name.endsWith('/'));
		if (members.length !== archive.fileCount)
			throw new Error(`File count mismatch: ${archive.name}`);
		const verifiedFiles = {};
		for (const member of members) {
			if (!member.startsWith('package/') || member.includes('..'))
				throw new Error('Unexpected archive member');
			const name = member.slice('package/'.length);
			const original = execFileSync('tar', ['-xOzf', path, member]);
			const actual = readFileSync(resolve(installed, name));
			if (!original.equals(actual))
				throw new Error(`Installed-byte mismatch: ${archive.name}/${name}`);
			verifiedFiles[name] = sha(actual);
		}
		if (verifiedFiles['examples/catalog.json'] !== archive.catalogSha256)
			throw new Error('Catalog SHA mismatch');
		packages.push({ ...archive, installed, verifiedFiles });
	}
	return packages;
}

try {
	for (const mode of ['default', 'installed']) {
		const modeOutput = resolve(output, mode);
		mkdirSync(modeOutput, { recursive: true });
		const env = { FIREFOX_DIAGNOSTIC_MODE: mode };
		const state = (summary.modes[mode] = {});
		if (mode === 'installed') {
			const ok = command('installed-archive-install', 'npm', [
				'install',
				'--ignore-scripts',
				'--no-audit',
				'--no-fund',
				'--save-exact',
				...contract.archives.map((archive) =>
					resolve('diagnostics/firefox/fixtures', archive.file),
				),
			]);
			if (!ok) {
				state.setupFailure = 'archive installation';
				continue;
			}
			state.packages = verifyInstalledArchives();
			writeFileSync(
				'diagnostic-enrollment.json',
				readFileSync('diagnostics/firefox/fixtures/enrollment.json'),
			);
			env.STORYBOOK_EXAMPLES_CONFIG = resolve('diagnostic-enrollment.json');
			env.STORYBOOK_INSTALLED_ARTIFACT_TESTS = '1';
		}
		writeFileSync(
			resolve(modeOutput, 'package.json'),
			readFileSync('package.json'),
		);
		writeFileSync(
			resolve(modeOutput, 'package-lock.json'),
			readFileSync('package-lock.json'),
		);
		if (!command(`${mode}-build`, 'npm', ['run', 'build'], env)) {
			state.setupFailure = 'build';
			continue;
		}
		const originalWorkerHash = sha(readFileSync('public/mockServiceWorker.js'));
		if (
			!command(
				`${mode}-instrumentation`,
				'node',
				['diagnostics/firefox/instrument.mjs'],
				env,
			)
		) {
			state.setupFailure = 'generated-bundle instrumentation';
			continue;
		}
		state.workerUnchanged =
			originalWorkerHash ===
			sha(readFileSync('storybook-static/mockServiceWorker.js'));
		if (!state.workerUnchanged) throw new Error('Worker bytes changed');
		const args = [
			'playwright',
			'test',
			'--config',
			'diagnostics/firefox/playwright.config.js',
			'--project',
			'firefox',
			'--grep',
			contract.prefixes[mode].grep,
		];
		if (!command(`${mode}-discovery`, 'npx', [...args, '--list'], env)) {
			state.setupFailure = 'test discovery';
			continue;
		}
		const discovery = readFileSync(
			resolve(output, `${mode}-discovery.log`),
			'utf8',
		);
		if (
			!discovery.includes(
				`Total: ${contract.prefixes[mode].expectedTests} tests`,
			)
		) {
			throw new Error(`Unexpected prefix size: ${mode}`);
		}
		state.browserExecution = command(`${mode}-prefix`, 'npx', args, env)
			? 'passed'
			: 'failed';
		save();
	}
} catch (error) {
	summary.infrastructureError = { message: error.message, stack: error.stack };
} finally {
	const finalSources = sourceHashes();
	summary.finalTrackedChanges = Object.keys(initialSources).filter(
		(name) => initialSources[name] !== finalSources[name],
	);
	summary.nonManifestProductionSourceUnchanged =
		summary.finalTrackedChanges.every((name) =>
			['package.json', 'package-lock.json'].includes(name),
		);
	summary.worktreeStatus = git('status', '--short');
	save();
}
if (
	summary.infrastructureError ||
	Object.values(summary.modes).some(
		(state) => state.setupFailure || state.browserExecution !== 'passed',
	)
) {
	process.exitCode = 1;
}
