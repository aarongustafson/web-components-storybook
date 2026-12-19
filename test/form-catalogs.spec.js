import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { toId } from 'storybook/internal/csf';
import { enrollmentsFromEnvironment } from '../scripts/example-enrollment.js';
import { waitForStoryReady } from './story-readiness.js';

const entries = enrollmentsFromEnvironment().map((entry) => ({
	...entry,
	examples: JSON.parse(
		readFileSync(resolve(entry.runtimeRoot, entry.catalogPath), 'utf8'),
	).examples.filter((example) => example.storybook !== false),
}));
const selected = (name) => entries.find((entry) => entry.name === name);
const hasExample = (name, id) =>
	selected(name)?.examples.some((example) => example.id === id);
function scenario(name, example, title, run) {
	const register = hasExample(name, example) ? test : test.skip;
	register(title, run);
}
async function open(page, name, example) {
	const id = toId(selected(name).title, example);
	await page.goto(
		`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`,
	);
	await waitForStoryReady(page, id);
	return id;
}

test.describe('published fieldset catalog integration', () => {
	test.skip(
		!selected('form-fieldset-progress')?.examples.length,
		'The fieldset catalog has no enrolled examples.',
	);

	scenario(
		'form-fieldset-progress',
		'getting-started',
		'validates the current step, retains data going back, and submits only the local demo',
		async ({ page }) => {
			await open(page, 'form-fieldset-progress', 'getting-started');
			const next = page.getByRole('button', { name: /Next/ });
			await next.focus();
			await page.keyboard.press('Enter');
			await expect(page.getByLabel('Your name', { exact: true })).toBeFocused();
			await page
				.getByLabel('Your name', { exact: true })
				.fill('Sample applicant');
			await page
				.getByLabel('Email', { exact: true })
				.fill('sample@example.test');
			await next.focus();
			await page.keyboard.press('Enter');
			await expect(page.getByLabel('City', { exact: true })).toBeVisible();
			await page.getByLabel('City', { exact: true }).fill('Bristol');
			await page.getByRole('button', { name: /Previous|Back/ }).click();
			await expect(page.getByLabel('Your name', { exact: true })).toHaveValue(
				'Sample applicant',
			);
			await page.getByRole('button', { name: /Next/ }).click();
			await expect(page.getByLabel('City', { exact: true })).toHaveValue(
				'Bristol',
			);
			await page
				.getByRole('button', { name: 'Send application', exact: true })
				.click();
			await expect(page.getByRole('status')).toHaveText(
				'Demo complete. No data was sent.',
			);
		},
	);

	scenario(
		'form-fieldset-progress',
		'section-events',
		'section event feedback is scoped and releases listeners after remount',
		async ({ page }) => {
			const id = await open(page, 'form-fieldset-progress', 'section-events');
			await page.getByLabel('Name', { exact: true }).fill('Sample applicant');
			await page.getByRole('button', { name: /Next/ }).click();
			await expect(page.locator('#section-event')).toContainText(
				'"stepIndex": 1',
			);
			await page.locator('#events').evaluate((host, storyId) => {
				window.oldFieldset = {
					host,
					output: document.querySelector('#section-event'),
				};
				window.__STORYBOOK_ADDONS_CHANNEL__.emit('forceRemount', { storyId });
			}, id);
			await expect
				.poll(() =>
					page
						.locator('#events')
						.evaluate(
							(host) =>
								Boolean(window.oldFieldset) && host !== window.oldFieldset.host,
						),
				)
				.toBe(true);
			await waitForStoryReady(page, id);
			expect(
				await page.evaluate(() => {
					const { host, output } = window.oldFieldset;
					const before = output.textContent;
					host.dispatchEvent(
						new CustomEvent('form-fieldset-progress:change', {
							detail: {
								previousIndex: 9,
								stepIndex: 10,
								stepCount: 11,
								fieldset: { id: 'detached' },
							},
						}),
					);
					return !host.isConnected && output.textContent === before;
				}),
			).toBe(true);
		},
	);

	scenario(
		'form-fieldset-progress',
		'setup-recovery',
		'configuration recovery preserves the native form and enables section navigation',
		async ({ page }) => {
			await open(page, 'form-fieldset-progress', 'setup-recovery');
			await expect(page.locator('#setup-error')).toContainText(
				'Enhancement unavailable',
			);
			await expect(
				page.getByRole('group', { name: 'First section', exact: true }),
			).toBeVisible();
			await expect(
				page.getByRole('group', { name: 'Second section', exact: true }),
			).toBeVisible();
			await page
				.getByRole('button', { name: 'Repair configuration', exact: true })
				.click();
			await expect(page.locator('#setup-error')).toContainText(
				'Configuration repaired',
			);
			await expect(page.getByRole('button', { name: /Next/ })).toBeVisible();
		},
	);

	scenario(
		'form-fieldset-progress',
		'getting-started',
		'declared transition helper serves exact compiled bytes under the existing namespace',
		async ({ request, page }) => {
			const entry = selected('form-fieldset-progress');
			const catalog = JSON.parse(
				readFileSync(resolve(entry.runtimeRoot, entry.catalogPath), 'utf8'),
			);
			for (const asset of catalog.assets) {
				const response = await request.get(
					`/component-assets/${entry.name}/${asset.output}`,
				);
				expect(response.ok()).toBe(true);
				expect(await response.body()).toEqual(
					readFileSync(resolve(entry.runtimeRoot, asset.output)),
				);
			}
			await open(page, entry.name, 'getting-started');
			expect(
				await page.evaluate(
					async () =>
						typeof (
							await import('/component-assets/form-fieldset-progress/examples/assets/transitions.js')
						).mount,
				),
			).toBe('function');
		},
	);
});

test.describe('published matching-fields catalog integration', () => {
	test.skip(
		!selected('form-matching-fields')?.examples.length,
		'The matching catalog has no enrolled examples.',
	);

	scenario(
		'form-matching-fields',
		'password-confirmation',
		'mismatch feedback recovers without discarding either entered value',
		async ({ page }) => {
			await open(page, 'form-matching-fields', 'password-confirmation');
			const first = page.getByLabel('Password', { exact: true });
			const again = page.getByLabel('Password again', { exact: true });
			await first.fill('sample one');
			await again.fill('sample two');
			await page.getByRole('button', { name: 'Submit', exact: true }).click();
			await expect(again).toBeFocused();
			expect(await again.evaluate((field) => field.validity.customError)).toBe(
				true,
			);
			await expect(page.getByRole('status')).not.toBeEmpty();
			await expect(first).toHaveValue('sample one');
			await expect(again).toHaveValue('sample two');
			await again.fill('sample one');
			expect(await again.evaluate((field) => field.checkValidity())).toBe(true);
			await again.press('Enter');
			await expect(page.getByRole('status')).toHaveText(
				'The values match. This demo has not sent your entries.',
			);
		},
	);

	scenario(
		'form-matching-fields',
		'hindi-mismatch-message',
		'Hindi feedback keeps its authored language and native validity message',
		async ({ page }) => {
			await open(page, 'form-matching-fields', 'hindi-mismatch-message');
			await expect(page.locator('.example')).toHaveAttribute('lang', 'hi');
			const inputs = page.locator('input');
			await inputs.nth(0).fill('sample one');
			await inputs.nth(1).fill('sample two');
			await page.getByRole('button', { name: 'जमा करें', exact: true }).click();
			const message = await inputs
				.nth(1)
				.evaluate((field) => field.validationMessage);
			expect(message).toContain('समान होना चाहिए');
			await expect(page.getByRole('status')).toHaveText(message);
		},
	);

	scenario(
		'form-matching-fields',
		'password-confirmation',
		'remount removes detached demo submit listeners',
		async ({ page }) => {
			const id = await open(
				page,
				'form-matching-fields',
				'password-confirmation',
			);
			await page.locator('form').evaluate((form, storyId) => {
				window.oldMatching = {
					form,
					output: form.querySelector('[role=status]'),
				};
				window.__STORYBOOK_ADDONS_CHANNEL__.emit('forceRemount', { storyId });
			}, id);
			await expect
				.poll(() =>
					page
						.locator('form')
						.evaluate(
							(form) =>
								Boolean(window.oldMatching) && form !== window.oldMatching.form,
						),
				)
				.toBe(true);
			await waitForStoryReady(page, id);
			expect(
				await page.evaluate(() => {
					const { form, output } = window.oldMatching;
					const before = output.textContent;
					form.dispatchEvent(
						new Event('submit', { bubbles: true, cancelable: true }),
					);
					return !form.isConnected && output.textContent === before;
				}),
			).toBe(true);
		},
	);
});
