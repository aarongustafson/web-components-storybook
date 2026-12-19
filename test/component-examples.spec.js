import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { waitForStoryReady } from './story-readiness.js';
import {
	catalogTest,
	docsId,
	selectedCatalog,
	storyId,
} from './catalog-enrollment.js';

const component = 'form-maxlength-progress';
const story = (id) =>
	`/iframe.html?id=${storyId(component, id)}&viewMode=story&globals=a11y.manual:!true`;

test.describe('component-owned maxlength examples', () => {
	catalogTest(
		component,
		['default-counter'],
		'renders only the authored live example without an injected source viewer',
		async ({ page }) => {
			await page.goto(story('default-counter'));
			const field = page.getByLabel('Message', { exact: true });
			await expect(field).toBeVisible();
			await expect
				.poll(() =>
					page
						.locator('form-maxlength-progress')
						.evaluate((host) => host.maximum),
				)
				.toBe(120);
			await field.focus();
			await page.keyboard.type('A shared example');
			await expect(field).toBeFocused();
			await expect
				.poll(() =>
					page
						.locator('form-maxlength-progress')
						.evaluate((host) => host.remaining),
				)
				.toBe(104);
			await expect(page.locator('.example-source')).toHaveCount(0);
			expect(
				(await new AxeBuilder({ page }).include('.workbench').analyze())
					.violations,
			).toEqual([]);
		},
	);

	catalogTest(
		component,
		['default-counter'],
		'shows selected authored source through native Code and Docs displays',
		async ({ page }) => {
			await page.goto(`/?path=/story/${storyId(component, 'default-counter')}`);
			await expect(
				page
					.frameLocator('#storybook-preview-iframe')
					.getByLabel('Message', { exact: true }),
			).toBeVisible();
			await page.getByRole('tab', { name: 'Code', exact: true }).click();
			const code = page.getByRole('tabpanel', { name: 'Code', exact: true });
			await expect(code).toContainText('<textarea id="message"');
			await expect(code).toContainText('<form-maxlength-progress');
			await expect(code).not.toContainText('<div class="maxlength-field">');
			await expect(code).not.toContainText('<mark>');
			await page.goto(`/?path=/docs/${docsId(component)}`);
			const docs = page.frameLocator('#storybook-preview-iframe');
			await docs
				.getByRole('switch', { name: 'Show code', exact: true })
				.nth(
					selectedCatalog(component).examples.findIndex(
						(example) => example.id === 'default-counter',
					),
				)
				.focus();
			await page.keyboard.press('Space');
			const docsCode = docs
				.locator('pre')
				.filter({ hasText: '<textarea id="message"' })
				.first();
			await expect(docsCode).toBeVisible();
			await expect(docsCode).toContainText('<textarea id="message"');
			await expect(docsCode).not.toContainText('<div class="maxlength-field">');
		},
	);

	catalogTest(
		component,
		['notification-events', 'default-counter'],
		'runs component-owned event behavior and resets it after story navigation',
		async ({ page }) => {
			await page.goto(story('notification-events'));
			const field = page.getByLabel('Notification event', { exact: true });
			await expect(field).toBeVisible();
			await field.fill('1234567890');
			await expect(page.locator('.example #event-output')).toContainText(
				'"state": "near-limit"',
			);
			expect(
				(await new AxeBuilder({ page }).include('.workbench').analyze())
					.violations,
			).toEqual([]);
			await page.goto(story('default-counter'));
			await expect(page.getByLabel('Message', { exact: true })).toBeVisible();
			await page.goto(story('notification-events'));
			await expect(page.locator('.example #event-output')).toContainText(
				'Waiting for a notification',
			);
		},
	);

	catalogTest(
		component,
		['arabic-translation'],
		'retains authored Arabic labels and direction at narrow widths',
		async ({ page }) => {
			await page.setViewportSize({ width: 360, height: 800 });
			await page.goto(story('arabic-translation'));
			await expect(
				page.getByLabel('ملاحظة قصيرة', { exact: true }),
			).toBeVisible();
			await expect(page.locator('.example')).toHaveAttribute('dir', 'rtl');
			await expect(page.locator('.example')).toHaveAttribute('lang', 'ar');
			expect(
				(await new AxeBuilder({ page }).include('.workbench').analyze())
					.violations,
			).toEqual([]);
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= window.innerWidth,
				),
			).toBe(true);
		},
	);

	catalogTest(
		component,
		['notification-events'],
		'disposes event listeners when Storybook remounts an example',
		async ({ page }) => {
			await page.goto(
				`/?path=/story/${storyId(component, 'notification-events')}`,
			);
			const preview = page.frameLocator('#storybook-preview-iframe');
			await expect(
				preview.getByLabel('Notification event', { exact: true }),
			).toBeVisible();
			await expect(
				page.getByRole('progressbar', { name: 'Content is loading...' }),
			).toBeHidden();
			await waitForStoryReady(
				preview,
				storyId(component, 'notification-events'),
			);
			await preview.locator('body').evaluate(() => {
				window.previousExample = {
					host: document.querySelector('#event-progress'),
					field: document.querySelector('#event-message'),
					output: document.querySelector('#event-output'),
				};
			});
			await preview.locator('body').evaluate(
				(_, id) => {
					window.__STORYBOOK_ADDONS_CHANNEL__.emit('forceRemount', {
						storyId: id,
					});
				},
				storyId(component, 'notification-events'),
			);
			await expect
				.poll(() =>
					preview
						.locator('#event-progress')
						.evaluate(
							(host) =>
								Boolean(window.previousExample) &&
								host !== window.previousExample.host,
						),
				)
				.toBe(true);
			expect(
				await preview.locator('body').evaluate(() => {
					const { host, field, output } = window.previousExample;
					const before = output.textContent;
					host.dispatchEvent(
						new CustomEvent('form-maxlength-progress:notification', {
							detail: {
								state: 'near-limit',
								message: 'After unmount',
								priority: 'normal',
								remaining: 1,
								maximum: 20,
								field,
							},
						}),
					);
					return {
						detached: !host.isConnected,
						listenerRemoved: output.textContent === before,
					};
				}),
			).toEqual({ detached: true, listenerRemoved: true });
		},
	);
});
