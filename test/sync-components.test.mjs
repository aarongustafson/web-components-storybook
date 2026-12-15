import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { syncComponents } from '../scripts/sync-components.js';

function fixture(t, metadata) {
	const cwd = mkdtempSync(join(tmpdir(), 'storybook-sync-'));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	writeFileSync(
		join(cwd, 'package.json'),
		JSON.stringify({
			devDependencies: {
				'@aarongustafson/dynamic-datalist': '2.2.3',
				'@aarongustafson/tabbed-interface': '3.2.0',
				storybook: '11.0.0',
			},
		}),
	);
	const calls = [];
	const run = (command, args, options) => {
		calls.push({ command, args, cwd: options.cwd });
		if (args[0] === 'view') {
			const name = args[1].replace(/@latest$/, '');
			const result = metadata[name];
			if (result instanceof Error) {
				throw result;
			}
			return JSON.stringify(result);
		}
	};
	return { cwd, run, calls, log() {} };
}

const latest = {
	'@aarongustafson/dynamic-datalist': '3.1.0',
	'@aarongustafson/tabbed-interface': '3.2.0',
};

test('check reports changed components without installing anything', (t) => {
	const options = fixture(t, latest);
	assert.equal(syncComponents({ ...options, check: true }), false);
	assert.equal(options.calls.length, 2);
	assert.ok(options.calls.every(({ args }) => args[0] === 'view'));
});

test('sync installs only changed components, using resolved exact versions', (t) => {
	const options = fixture(t, latest);
	assert.equal(syncComponents(options), true);
	assert.deepEqual(options.calls.at(-1), {
		command: 'npm',
		args: [
			'install',
			'--save-dev',
			'--save-exact',
			'--ignore-scripts',
			'@aarongustafson/dynamic-datalist@3.1.0',
		],
		cwd: options.cwd,
	});
});

test('current components need no installation', (t) => {
	const options = fixture(t, {
		...latest,
		'@aarongustafson/dynamic-datalist': '2.2.3',
	});
	assert.equal(syncComponents(options), true);
	assert.equal(options.calls.length, 2);
});

for (const [label, result, message] of [
	[
		'deprecated release',
		{ version: '3.1.0', deprecated: 'Use a supported replacement.' },
		/deprecated.*supported replacement/,
	],
	['invalid version', { version: 'file:../other' }, /invalid.*version/i],
	[
		'registry failure',
		new Error('registry unavailable'),
		/registry unavailable/,
	],
]) {
	test(`${label} prevents all installation`, (t) => {
		const options = fixture(t, {
			...latest,
			'@aarongustafson/tabbed-interface': result,
		});
		assert.throws(() => syncComponents(options), message);
		assert.ok(options.calls.every(({ args }) => args[0] === 'view'));
	});
}
