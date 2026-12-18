import assert from 'node:assert/strict';
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const workflow = readFileSync(
	new URL('../.github/workflows/pages.yml', import.meta.url),
	'utf8',
);
const fullExpression = () => {
	const match = workflow.match(/FULL_VERIFICATION: \$\{\{ (.+) \}\}/);
	assert.ok(match, 'The workflow must explicitly select full verification.');
	return match[1];
};
const evaluate = (expression, context) =>
	runInNewContext(expression, context, { timeout: 1000 });
const event = (eventName, draft, ref = 'refs/pull/42/merge') => ({
	event_name: eventName,
	ref,
	event: draft === undefined ? {} : { pull_request: { draft } },
});
const runStep = (command, github) => {
	const steps = workflow.split(/^      - /m).slice(1);
	const step = steps.find((value) => value.includes(`run: ${command}\n`));
	assert.ok(step, `Missing workflow step: ${command}`);
	const condition = step.match(/^        if: (.+)$/m);
	return condition
		? evaluate(condition[1], {
				github,
				env: {
					FULL_VERIFICATION: String(evaluate(fullExpression(), { github })),
				},
			})
		: true;
};

function assertBrowserJobPolicy(source) {
	const section = source.match(/^jobs:\n([\s\S]*)$/m);
	assert.ok(section, 'The workflow must declare jobs.');
	const jobs = section[1].split(/(?=^  [\w-]+:\n)/m);
	for (const job of jobs) {
		if (!/^\s+(?:- )?run: (?:npm test|npx playwright install\b.*)$/m.test(job))
			continue;
		if (job.includes('run: npm run build\n')) continue;
		const condition = job.match(/^    if: (.+)$/m);
		assert.ok(condition, 'Browser-only jobs need a job-scope draft guard.');
		const expression = condition[1].replace(/^\$\{\{\s*|\s*\}\}$/g, '');
		for (const [github, expected] of [
			[event('pull_request', true), false],
			[event('pull_request', false), true],
			[event('push', undefined, 'refs/heads/main'), true],
			[event('workflow_dispatch', undefined, 'refs/heads/main'), true],
			[event('workflow_dispatch', undefined, 'refs/heads/topic'), true],
		]) {
			assert.equal(
				evaluate(expression, { github }),
				expected,
				`Browser job policy for ${github.event_name}`,
			);
		}
	}
}

test('browser-only jobs guard runner allocation at job scope and retain main/manual verification', () => {
	assertBrowserJobPolicy(workflow);
	const browserJob = `jobs:
  browser:
    runs-on: ubuntu-latest
    steps:
      - run: npm test
        if: github.event_name != 'pull_request' || github.event.pull_request.draft != true
`;
	assert.throws(
		() => assertBrowserJobPolicy(browserJob),
		/job-scope draft guard/,
	);
	const guarded = browserJob.replace(
		'    runs-on:',
		"    if: github.event_name != 'pull_request' || github.event.pull_request.draft != true\n    runs-on:",
	);
	assert.doesNotThrow(() => assertBrowserJobPolicy(guarded));
	assert.throws(
		() => assertBrowserJobPolicy(guarded.replace(' || ', ' && ')),
		/Browser job policy/,
	);
});

test('PR lifecycle events rerun policy and share cancellation across draft transitions', () => {
	assert.match(
		workflow,
		/types: \[opened, synchronize, reopened, ready_for_review, converted_to_draft\]/,
	);
	assert.match(
		workflow,
		/cancel-in-progress: \$\{\{ github.event_name == 'pull_request' \}\}/,
	);
});

const concurrencyGroup = (github) => {
	const [, template] = workflow.match(/^concurrency:\n  group: (.+)$/m);
	return template.replace(/\$\{\{ (.+?) \}\}/g, (_, expression) =>
		evaluate(expression, { github }),
	);
};
const concurrentEvent = (eventName, number, runId, runAttempt = 1) => ({
	workflow: 'Check and deploy Storybook',
	event_name: eventName,
	ref: number ? `refs/pull/${number}/merge` : 'refs/heads/main',
	event: { pull_request: number ? { number } : {} },
	run_id: runId,
	run_attempt: runAttempt,
});

test('concurrency shares a group only for first attempts of the same PR', () => {
	const first = concurrencyGroup(concurrentEvent('pull_request', 42, 100));
	assert.equal(
		concurrencyGroup(concurrentEvent('pull_request', 42, 101)),
		first,
	);
	assert.notEqual(
		concurrencyGroup(concurrentEvent('pull_request', 43, 102)),
		first,
	);
});

test('rerunning an older draft cannot displace newer ready verification', () => {
	const draftRerun = concurrentEvent('pull_request', 42, 100, 2);
	draftRerun.event.pull_request.draft = true;
	const ready = concurrentEvent('pull_request', 42, 101);
	ready.event.pull_request.draft = false;
	assert.equal(runStep('npm test', draftRerun), false);
	assert.equal(runStep('npm test', ready), true);
	assert.notEqual(concurrencyGroup(draftRerun), concurrencyGroup(ready));
});

test('PR reruns use their original run ID rather than sharing a PR group', () => {
	const rerun = concurrentEvent('pull_request', 42, 100, 2);
	assert.equal(
		concurrencyGroup(concurrentEvent('pull_request', 42, 100, 3)),
		concurrencyGroup(rerun),
	);
	assert.notEqual(
		concurrencyGroup(concurrentEvent('pull_request', 42, 101, 2)),
		concurrencyGroup(rerun),
	);
	assert.notEqual(
		concurrencyGroup(concurrentEvent('pull_request', 42, 100)),
		concurrencyGroup(rerun),
	);
});

test('concurrency keeps pending main pushes and manual runs in independent groups', () => {
	const groups = [
		concurrentEvent('push', undefined, 100),
		concurrentEvent('push', undefined, 101),
		concurrentEvent('workflow_dispatch', undefined, 102),
		concurrentEvent('workflow_dispatch', undefined, 103),
		concurrentEvent('workflow_dispatch', 42, 104),
		concurrentEvent('push', 42, 105),
	].map(concurrencyGroup);
	assert.equal(new Set(groups).size, groups.length);
});

test('Pages deploy concurrency serializes active deployments without cancelling them', () => {
	const deploy = workflow.slice(workflow.indexOf('\n  deploy:'));
	assert.match(
		deploy,
		/concurrency:\n      group: storybook-pages\n      cancel-in-progress: false/,
	);
});

test('serialized Pages jobs skip an older build that finishes after the current main build', (t) => {
	const root = mkdtempSync(join(tmpdir(), 'storybook-deploy-policy-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	writeFileSync(
		join(root, 'gh'),
		'#!/bin/sh\n[ "$*" = "api repos/example/storybook/git/ref/heads/main --jq .object.sha" ] || exit 64\nprintf "%s\\n" "$MOCK_MAIN"\nexit "${MOCK_STATUS:-0}"\n',
		{ mode: 0o755 },
	);
	const deploy = workflow.slice(workflow.indexOf('\n  deploy:'));
	const match = deploy.match(/        run: \|\n((?:          .*\n)+)/);
	assert.ok(
		match,
		'The serialized job must check current main before deployment.',
	);
	const script = match[1].replace(/^          /gm, '');
	const newer = 'b'.repeat(40);
	const older = 'a'.repeat(40);
	for (const [label, sha, currentMain, apiStatus, expected] of [
		['newer build finishes first', newer, newer, '0', 'true'],
		['older build finishes last', older, newer, '0', 'false'],
		['main lookup fails', newer, newer, '1', null],
		['invalid lookup response', newer, '', '0', null],
	]) {
		const output = join(root, label);
		const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
			encoding: 'utf8',
			env: {
				...process.env,
				PATH: `${root}:${process.env.PATH}`,
				GH_REPO: 'example/storybook',
				GITHUB_SHA: sha,
				GITHUB_OUTPUT: output,
				MOCK_MAIN: currentMain,
				MOCK_STATUS: apiStatus,
			},
		});
		if (expected === null) {
			assert.notEqual(result.status, 0, label);
			assert.equal(existsSync(output), false, label);
		} else {
			assert.equal(result.status, 0, `${label}: ${result.stderr}`);
			assert.equal(
				readFileSync(output, 'utf8'),
				`current=${expected}\n`,
				label,
			);
			if (expected === 'false')
				assert.match(result.stdout, /Skipping superseded Pages artifact/);
		}
	}
	assert.match(deploy, /id: main-head/);
	assert.match(deploy, /GH_TOKEN: \$\{\{ github.token \}\}/);
	assert.match(deploy, /GH_REPO: \$\{\{ github.repository \}\}/);
	assert.match(
		deploy,
		/permissions:\n      contents: read\n      pages: write/,
	);
	for (const action of [
		'actions/configure-pages@v6',
		'actions/deploy-pages@v5',
	]) {
		const step = deploy
			.split(/^      - /m)
			.find((value) => value.includes(action));
		assert.ok(
			step.indexOf("if: steps.main-head.outputs.current == 'true'") >= 0,
		);
	}
});

for (const [label, github, full] of [
	['draft opening', event('pull_request', true), false],
	['draft push', event('pull_request', true), false],
	['converted to draft', event('pull_request', true), false],
	['becoming ready', event('pull_request', false), true],
	['ready push', event('pull_request', false), true],
	['main push', event('push', undefined, 'refs/heads/main'), true],
	[
		'manual branch dispatch',
		event('workflow_dispatch', undefined, 'refs/heads/topic'),
		true,
	],
	[
		'manual main dispatch',
		event('workflow_dispatch', undefined, 'refs/heads/main'),
		true,
	],
]) {
	test(`${label} keeps cheap checks and ${full ? 'requires' : 'omits'} full browsers`, () => {
		assert.equal(evaluate(fullExpression(), { github }), full);
		for (const command of [
			'npm ci',
			'npm run format:check',
			'npm run test:scripts',
			'npm run build',
		]) {
			assert.equal(runStep(command, github), true, command);
		}
		for (const command of [
			'npx playwright install --with-deps chromium firefox webkit',
			'npm test',
		]) {
			assert.equal(runStep(command, github), full, command);
		}
	});
}

test('manual dispatch cannot bypass full verification or convert failure into success', () => {
	assert.doesNotMatch(
		workflow,
		/inputs:|continue-on-error:|--pass-with-no-tests|\[skip ci\]/,
	);
	assert.match(workflow, /name: Build and browser checks/);
	assert.match(workflow, /timeout-minutes: 30/);
	const manifest = JSON.parse(
		readFileSync(new URL('../package.json', import.meta.url)),
	);
	assert.equal(manifest.scripts['test:scripts'], 'node --test test/*.test.mjs');
	assert.ok(manifest.scripts.check.endsWith('&& npm test'));
	assert.doesNotMatch(manifest.scripts.check, /if-present|skip/);
});

test('only verified main builds can upload and deploy through the separate dependent job', () => {
	assert.match(
		workflow,
		/name: Upload Pages artifact\n        if: github.ref == 'refs\/heads\/main' && github.event_name != 'pull_request'/,
	);
	const deploy = workflow.slice(workflow.indexOf('\n  deploy:'));
	assert.match(
		deploy,
		/if: github.ref == 'refs\/heads\/main' && github.event_name != 'pull_request'/,
	);
	assert.match(deploy, /needs: build/);
	assert.match(deploy, /timeout-minutes: 10/);
	assert.match(deploy, /pages: write\n      id-token: write/);
	assert.doesNotMatch(
		workflow.slice(0, workflow.indexOf('\n  deploy:')),
		/pages: write|id-token: write/,
	);
});
