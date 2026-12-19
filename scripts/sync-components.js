import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));

export function syncComponents({
	cwd = root,
	check = false,
	run = execFileSync,
	log = console.log,
} = {}) {
	const { devDependencies } = JSON.parse(
		readFileSync(resolve(cwd, 'package.json'), 'utf8'),
	);
	const components = Object.entries(devDependencies).filter(([name]) =>
		name.startsWith('@aarongustafson/'),
	);
	if (!components.length) {
		throw new Error('No component dependencies found.');
	}

	const updates = [];
	for (const [name, current] of components) {
		const metadata = JSON.parse(
			run(
				'npm',
				['view', `${name}@latest`, 'version', 'deprecated', '--json'],
				{
					cwd,
					encoding: 'utf8',
					timeout: 60_000,
				},
			),
		);
		const version = typeof metadata === 'string' ? metadata : metadata?.version;
		if (
			typeof version !== 'string' ||
			!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)
		) {
			throw new Error(
				`${name}: invalid registry version ${JSON.stringify(version)}`,
			);
		}
		if (metadata.deprecated) {
			throw new Error(
				`${name}@${version} is deprecated: ${metadata.deprecated}`,
			);
		}
		log(`${name}: ${current} -> ${version}`);
		if (current !== version) {
			updates.push(`${name}@${version}`);
		}
	}

	if (check) {
		log(
			updates.length
				? 'Component updates are available.'
				: 'Components are current.',
		);
		return updates.length === 0;
	}
	if (updates.length) {
		run(
			'npm',
			['install', '--save-dev', '--save-exact', '--ignore-scripts', ...updates],
			{ cwd, stdio: 'inherit' },
		);
		log('Component pins updated. Run npm run check before committing.');
	} else {
		log('Components are current.');
	}
	return true;
}

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	try {
		const args = process.argv.slice(2);
		if (args.length > 1 || (args.length === 1 && args[0] !== '--check')) {
			throw new Error('Usage: npm run components:sync -- [--check]');
		}
		if (!syncComponents({ check: args.includes('--check') })) {
			process.exitCode = 1;
		}
	} catch (error) {
		console.error(error);
		process.exitCode = 1;
	}
}
