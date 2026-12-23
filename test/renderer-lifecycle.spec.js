import { test, expect } from '@playwright/test';
import { build } from 'vite';
import { readFile } from 'node:fs/promises';

let fixture;
test.beforeAll(async () => {
	const result = await build({
		configFile: false,
		logLevel: 'silent',
		build: {
			write: false,
			lib: { entry: 'test/fixtures/renderer-lifecycle.js', formats: ['es'] },
		},
	});
	fixture = [result]
		.flat()
		.flatMap((bundle) => bundle.output)
		.find((output) => output.type === 'chunk' && output.isEntry).code;
});

test.beforeEach(async ({ page }) => {
	await page.route('**/renderer-lifecycle.js', (route) =>
		route.fulfill({ contentType: 'text/javascript', body: fixture }),
	);
	await page.route('**/renderer-lifecycle.html', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: '<!doctype html><html lang="en"><title>Renderer lifecycle</title><body><script type="module" src="./renderer-lifecycle.js"></script></body></html>',
		}),
	);
});

test('prepares early feedback per root and disposes both phases on remount and canceled connection', async ({
	page,
}) => {
	await page.goto('/renderer-lifecycle.html');
	await expect(page.getByRole('status')).toHaveText([
		'Initial restore unavailable.',
		'Initial restore unavailable.',
	]);
	await expect
		.poll(() => page.evaluate(() => window.lifecycle.counts))
		.toEqual({
			prepared: 2,
			mounted: 2,
			released: 0,
			unmounted: 0,
		});
	await page.evaluate(() => window.lifecycle.disposeFirst());
	await page
		.locator('initial-feedback-fixture')
		.first()
		.evaluate((element) => {
			element.querySelector('[role="status"]').textContent = '';
			element.dispatchEvent(
				new CustomEvent('initial-error', { bubbles: true }),
			);
		});
	await expect(page.getByRole('status').first()).toBeEmpty();
	await page
		.locator('initial-feedback-fixture')
		.nth(1)
		.evaluate((element) => {
			element.querySelector('[role="status"]').textContent = '';
			element.dispatchEvent(
				new CustomEvent('initial-error', { bubbles: true }),
			);
		});
	await expect(page.getByRole('status').nth(1)).toHaveText(
		'Initial restore unavailable.',
	);
	await expect(
		page.getByRole('textbox', { name: 'First', exact: true }),
	).toHaveValue('Keep draft');
	await page.evaluate(() => window.lifecycle.remountFirst());
	await expect(page.getByRole('status').first()).toHaveText(
		'Initial restore unavailable.',
	);
	await page.evaluate(() => window.lifecycle.cancelPending());
	await expect
		.poll(() => page.evaluate(() => window.lifecycle.counts))
		.toEqual({
			prepared: 4,
			mounted: 3,
			released: 2,
			unmounted: 1,
		});
});

for (const [demoBase, prefix] of [
	['demo/', '../examples/assets/'],
	['examples/demo', '../assets/'],
]) {
	test(`rebases only declared live media URLs from ${demoBase} under a site prefix and preserves authored source`, async ({
		page,
	}) => {
		const undeclaredRequests = [];
		page.on('request', (request) => {
			if (
				/^\/(?:nested\/)?examples\/assets\//.test(
					new URL(request.url()).pathname,
				)
			)
				undeclaredRequests.push(request.url());
		});
		await page.route(
			'**/component-assets/test-media/examples/assets/*',
			async (route) => {
				const name = new URL(route.request().url()).pathname.split('/').at(-1);
				const types = {
					'sample.mp4': 'video/mp4',
					'frame.html': 'text/html',
					'frame.css': 'text/css',
				};
				if (!types[name]) throw new Error(`Unexpected media request: ${name}`);
				await route.fulfill({
					contentType: types[name],
					body: await readFile(
						new URL(`./fixtures/media/${name}`, import.meta.url),
					),
				});
			},
		);
		await page.goto('/nested/renderer-lifecycle.html');
		const source = await page.evaluate(
			(options) => window.showMediaExample(options),
			{ demoBase, prefix },
		);
		const video = page.getByLabel('Silent circle');
		await expect(video).toHaveAttribute(
			'src',
			/\/nested\/component-assets\/test-media\/examples\/assets\/sample.mp4\?media=1#clip$/,
		);
		await expect
			.poll(() => video.evaluate((node) => node.duration))
			.toBeGreaterThan(0);
		await video.evaluate(async (node) => {
			node.muted = true;
			await node.play();
		});
		await expect
			.poll(() => video.evaluate((node) => node.currentTime))
			.toBeGreaterThan(0);
		await video.evaluate((node) => node.pause());
		const frame = page.frameLocator('iframe[title="Local presentation"]');
		await expect(
			frame.getByRole('heading', { name: 'Local presentation' }),
		).toBeVisible();
		await expect(frame.locator('body')).toHaveCSS('color', 'rgb(10, 20, 30)');
		await expect(
			page.getByRole('link', { name: 'Open presentation' }),
		).toHaveAttribute(
			'href',
			/\/nested\/component-assets\/test-media\/examples\/assets\/frame.html\?view=full#intro$/,
		);
		await expect(
			page.getByRole('link', { name: 'External reader' }),
		).toHaveAttribute('href', 'https://example.test/reader');
		await expect(
			page.getByRole('link', { name: 'Undeclared sibling' }),
		).toHaveAttribute('href', '../constructor');
		await expect(
			page.getByRole('link', { name: 'External presentation' }),
		).toHaveAttribute('href', '\\\\example.test/examples/assets/frame.html');
		await expect(
			page.getByRole('link', { name: 'Jump to retained content' }),
		).toHaveAttribute('href', '#retained-anchor');
		expect(source).toContain(`src="${prefix}sample.mp4?media=1#clip"`);
		expect(source).not.toContain('component-assets/');
		expect(undeclaredRequests).toEqual([]);
	});
}
