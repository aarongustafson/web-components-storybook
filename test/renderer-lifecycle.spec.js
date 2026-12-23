import { test, expect } from '@playwright/test';
import { build } from 'vite';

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

test('prepares early feedback per root and disposes both phases on remount and canceled connection', async ({
	page,
}) => {
	await page.route('**/renderer-lifecycle.html', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><title>Renderer lifecycle</title><body><script type="module">${fixture}</script></body></html>`,
		}),
	);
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
