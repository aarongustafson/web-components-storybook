import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { sourceCode } from '../adapter/component-examples.js';
import { waitForStoryReady } from './story-readiness.js';
import { enrollmentsFromEnvironment } from '../scripts/example-enrollment.js';
import { toId } from 'storybook/internal/csf';

const enabled =
	process.env.STORYBOOK_INSTALLED_ARTIFACT_TESTS === '1' &&
	existsSync('stories/generated/examples-dynamic-datalist.stories.js');
const catalog = enabled
	? JSON.parse(
			readFileSync(
				'node_modules/@aarongustafson/dynamic-datalist/examples/catalog.json',
			),
		)
	: undefined;
const enrollment = enabled
	? enrollmentsFromEnvironment().find(
			(entry) => entry.name === 'dynamic-datalist',
		)
	: undefined;
const id = (name) => toId(enrollment.title, name);
const url = (name) =>
	`/iframe.html?id=${id(name)}&viewMode=story&globals=a11y.manual:!true`;
const frameId = (frame) =>
	frame.url() ? new URL(frame.url()).searchParams.get('id') : null;

if (catalog) {
	test('declared helper URLs serve exact compiled bytes and preserve relative module imports', async ({
		request,
		page,
	}) => {
		for (const asset of catalog.assets) {
			const response = await request.get(
				`/component-assets/dynamic-datalist/${asset.output}`,
			);
			expect(response.ok()).toBe(true);
			expect(response.headers()['content-type']).toMatch(/javascript/);
			expect(await response.body()).toEqual(
				readFileSync(
					`node_modules/@aarongustafson/dynamic-datalist/${asset.output}`,
				),
			);
		}
		expect(
			(
				await request.get(
					'/component-assets/dynamic-datalist/examples/assets/missing.js',
				)
			).status(),
		).toBe(404);
		await page.goto(url('post-request'));
		expect(
			await page.evaluate(async () => {
				const module =
					await import('/component-assets/dynamic-datalist/examples/assets/mock-api.js');
				return typeof module.installMock;
			}),
		).toBe('function');
	});

	for (const example of catalog.examples.filter(
		(example) => example.storybook !== false,
	)) {
		test(`installed datalist ${example.id} preserves its native field and authored Code`, async ({
			page,
		}) => {
			await page.goto(`/?path=/story/${id(example.id)}`);
			const preview = page.frameLocator('#storybook-preview-iframe');
			await expect(preview.locator('dynamic-datalist input')).toBeVisible();
			await waitForStoryReady(preview, id(example.id));
			await page.getByRole('tab', { name: 'Code', exact: true }).click();
			await expect(
				page.getByRole('tabpanel', { name: 'Code', exact: true }),
			).toContainText(sourceCode(example));
		});
	}

	test('the first bootstrap response arrives without input or a network fallback', async ({
		page,
	}) => {
		const requests = [];
		page.on('request', (request) => {
			if (new URL(request.url()).pathname === '/api/bootstrap')
				requests.push(request.url());
		});
		await page.goto(url('bootstrap'));
		await expect(page.locator('dynamic-datalist datalist option')).toHaveText([
			'Popular option',
			'Featured option',
			'Recently used option',
		]);
		await expect(page.locator('dynamic-datalist input')).toHaveValue('');
		await expect(page.locator('.log')).toContainText(
			'Updated: Received 3 options',
		);
		expect(requests).toEqual([]);
	});

	test('installed fixtures handle bodyless POST and native Request wrappers without consuming original bodies', async ({
		page,
	}) => {
		await page.goto(url('post-request'));
		await expect(page.locator('dynamic-datalist input')).toBeVisible();
		await waitForStoryReady(page, id('post-request'));
		const result = await page.evaluate(async () => {
			const previous = globalThis.fetch;
			globalThis.fetch = (input, init) =>
				previous(
					new Request(
						typeof input === 'string' ? new URL(input, location.href) : input,
						init,
					),
				);
			try {
				const request = new Request(new URL('/api/lookup', location.href), {
					method: 'POST',
					body: JSON.stringify({ query: 'Oak' }),
				});
				const lookup = await (await previous(request)).json();
				const unused = !request.bodyUsed;
				const body = await request.text();
				const bodyless = await (
					await fetch('/api/lookup', { method: 'POST' })
				).json();
				const empty = await (
					await fetch('/api/lookup', { method: 'POST', body: '' })
				).json();
				const override = await (
					await fetch(
						new Request(new URL('/api/lookup', location.href), {
							method: 'POST',
							body: '{"query":"Old"}',
						}),
						{ body: '{"query":"New"}' },
					)
				).json();
				return { lookup, unused, body, bodyless, empty, override };
			} finally {
				globalThis.fetch = previous;
			}
		});
		expect(result.lookup.options[0]).toBe('Lookup: Oak (Item 1)');
		expect(result.unused).toBe(true);
		expect(JSON.parse(result.body)).toEqual({ query: 'Oak' });
		expect(result.bodyless.options[0]).toBe('Lookup:  (Item 1)');
		expect(result.empty).toEqual(result.bodyless);
		expect(result.override.options[0]).toBe('Lookup: New (Item 1)');
	});

	test('a first bodyless POST bootstrap also works through a native Request forwarding wrapper', async ({
		page,
	}) => {
		const network = [];
		page.on('request', (request) => {
			if (new URL(request.url()).pathname === '/api/lookup')
				network.push(request.url());
		});
		await page.goto(
			'/iframe.html?id=artifact-concurrent-roots--post-bootstrap&viewMode=story&globals=a11y.manual:!true',
		);
		await expect(page.locator('dynamic-datalist input')).toHaveValue('');
		await expect(page.locator('datalist option').first()).toHaveText(
			'Lookup:  (Item 1)',
		);
		await expect(page.locator('.log')).toContainText(
			'Updated: Received 3 options',
		);
		expect(network).toEqual([]);
	});

	test('actual datalist Docs keeps simultaneous GET, POST and first-bootstrap scenarios working', async ({
		page,
	}) => {
		await page.goto(`/?path=/docs/${id('docs')}`);
		const docs = page.frameLocator('#storybook-preview-iframe');
		await expect(docs.locator('iframe')).toHaveCount(10);
		await docs
			.locator(`iframe[src*="id=${id('bootstrap')}"]`)
			.scrollIntoViewIfNeeded();
		const frame = (name) =>
			page.frames().find((frame) => frameId(frame) === id(name));
		await expect.poll(() => Boolean(frame('bootstrap'))).toBe(true);
		await expect(frame('bootstrap').locator('datalist option')).toHaveText([
			'Popular option',
			'Featured option',
			'Recently used option',
		]);
		await docs
			.locator(`iframe[src*="id=${id('basic-get')}"]`)
			.scrollIntoViewIfNeeded();
		await expect(
			frame('basic-get').locator('dynamic-datalist input'),
		).toHaveAttribute('list', /.+/);
		await frame('basic-get')
			.locator('dynamic-datalist input')
			.pressSequentially('Pine');
		await expect(
			frame('basic-get').locator('datalist option').first(),
		).toHaveText('Pine - Result 1');
		await docs
			.locator(`iframe[src*="id=${id('post-request')}"]`)
			.scrollIntoViewIfNeeded();
		await expect(
			frame('post-request').locator('dynamic-datalist input'),
		).toHaveAttribute('list', /.+/);
		await frame('post-request')
			.locator('dynamic-datalist input')
			.pressSequentially('Oak');
		await expect(
			frame('basic-get').locator('datalist option').first(),
		).toHaveText('Pine - Result 1');
		await expect(
			frame('post-request').locator('datalist option').first(),
		).toHaveText('Lookup: Oak (Item 1)');
	});

	test('concurrent renderer roots retain the remaining fetch lease and release the final pending request in Docs', async ({
		page,
	}) => {
		await page.goto('/?path=/docs/artifact-concurrent-roots--docs');
		await page
			.frameLocator('#storybook-preview-iframe')
			.locator('iframe[src*="id=artifact-concurrent-roots--concurrent"]')
			.scrollIntoViewIfNeeded();
		await expect
			.poll(() =>
				page
					.frames()
					.some(
						(frame) =>
							frameId(frame) === 'artifact-concurrent-roots--concurrent',
					),
			)
			.toBe(true);
		const frame = page
			.frames()
			.find(
				(frame) => frameId(frame) === 'artifact-concurrent-roots--concurrent',
			);
		await expect(frame.locator('#example9 datalist option')).toHaveText([
			'Popular option',
			'Featured option',
			'Recently used option',
		]);
		expect(
			await frame.evaluate(
				() => globalThis.fetch !== window.assetRoots.previous,
			),
		).toBe(true);
		await frame.evaluate(() => {
			window.assetRoots.disposeFirst();
			document.querySelector('#example9').remove();
		});
		await frame.locator('#example1 input').pressSequentially('Still');
		await expect(frame.locator('#example1 datalist option').first()).toHaveText(
			'Still - Result 1',
		);
		const result = await frame.evaluate(async () => {
			const controller = new AbortController();
			const cancelled = fetch('/api/search?query=Cancelled', {
				signal: controller.signal,
			}).catch((error) => error.name);
			controller.abort();
			const aborted = await cancelled;
			const pending = fetch('/api/search?query=Last').then(
				() => 'resolved',
				(error) => error.name,
			);
			window.assetRoots.disposeLast();
			return {
				aborted,
				pending: await pending,
				restored: globalThis.fetch === window.assetRoots.previous,
			};
		});
		expect(result).toEqual({
			aborted: 'AbortError',
			pending: 'AbortError',
			restored: true,
		});
	});

	test('remount aborts owned pending requests, clears fixture timers and restores the fetch lease', async ({
		page,
	}) => {
		await page.goto(url('post-request'));
		await expect(page.locator('dynamic-datalist input')).toBeVisible();
		await waitForStoryReady(page, id('post-request'));
		await page.evaluate(() => {
			const originalSet = globalThis.setTimeout;
			const originalClear = globalThis.clearTimeout;
			const timers = new Set();
			globalThis.setTimeout = (callback, delay, ...args) => {
				const timer = originalSet(() => {
					timers.delete(timer);
					callback(...args);
				}, delay);
				if (delay === 100) timers.add(timer);
				return timer;
			};
			globalThis.clearTimeout = (timer) => {
				timers.delete(timer);
				return originalClear(timer);
			};
			window.assetProbe = {
				host: document.querySelector('dynamic-datalist'),
				fetch: globalThis.fetch,
				timers,
				restore: () => {
					globalThis.setTimeout = originalSet;
					globalThis.clearTimeout = originalClear;
				},
			};
			window.assetProbe.pending = fetch('/api/lookup', {
				method: 'POST',
				body: '{"query":"Pending"}',
			}).then(
				() => 'resolved',
				(error) => error.name,
			);
		});
		await expect
			.poll(() => page.evaluate(() => window.assetProbe.timers.size))
			.toBe(1);
		await page.evaluate(
			(storyId) =>
				window.__STORYBOOK_ADDONS_CHANNEL__.emit('forceRemount', { storyId }),
			id('post-request'),
		);
		await expect
			.poll(() =>
				page.evaluate(
					() =>
						Boolean(window.assetProbe) &&
						document.querySelector('dynamic-datalist') !==
							window.assetProbe.host,
				),
			)
			.toBe(true);
		expect(await page.evaluate(() => window.assetProbe.pending)).toBe(
			'AbortError',
		);
		expect(
			await page.evaluate(() => globalThis.fetch !== window.assetProbe.fetch),
		).toBe(true);
		await expect
			.poll(() => page.evaluate(() => window.assetProbe.timers.size))
			.toBe(0);
		await page.locator('dynamic-datalist input').pressSequentially('After');
		await expect(page.locator('datalist option').first()).toHaveText(
			'Lookup: After (Item 1)',
		);
		await expect
			.poll(() => page.evaluate(() => window.assetProbe.timers.size))
			.toBe(0);
		await page.evaluate(() => window.assetProbe.restore());
	});
}
