import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const concurrentEvent = (eventName, number, runId) => ({
	workflow: 'Check and deploy Storybook',
	event_name: eventName,
	ref: number ? `refs/pull/${number}/merge` : 'refs/heads/main',
	event: { pull_request: number ? { number } : {} },
	run_id: runId,
});

test('concurrency shares a group only for the same PR across runs', () => {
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

test('concurrency keeps pending main pushes and manual runs in independent groups', () => {
	const groups = [
		concurrentEvent('push', undefined, 100),
		concurrentEvent('push', undefined, 101),
		concurrentEvent('workflow_dispatch', undefined, 102),
		concurrentEvent('workflow_dispatch', undefined, 103),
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
