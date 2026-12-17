import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { enrollmentsFromEnvironment } from '../scripts/example-enrollment.js';

const tabsEnrolled = enrollmentsFromEnvironment().some(
	(entry) => entry.name === 'tabbed-interface',
);

async function colors(locator, colorScheme = 'light dark') {
	return locator.evaluate((element, scheme) => {
		const probe = document.createElement('span');
		probe.style.cssText = 'color: CanvasText; background: Canvas';
		probe.style.colorScheme = scheme;
		document.body.append(probe);
		const expected = getComputedStyle(probe);
		const actual = getComputedStyle(element);
		const result = {
			foreground: actual.color,
			background: actual.backgroundColor,
			canvasText: expected.color,
			canvas: expected.backgroundColor,
		};
		probe.remove();
		return result;
	}, colorScheme);
}

for (const mode of ['light', 'dark']) {
	test(`background selection keeps stories readable with a ${mode} system preference`, async ({
		page,
	}) => {
		await page.emulateMedia({ colorScheme: mode });
		await page.goto(
			'/?path=/story/introduction--welcome&globals=a11y.manual:!true',
		);
		const preview = page.frameLocator('#storybook-preview-iframe');
		const heading = preview.getByRole('heading', { level: 1 });
		await expect(heading).toBeVisible({ timeout: 15_000 });

		for (const background of [
			mode === 'light' ? 'dark' : 'light',
			mode,
			'Reset background',
		]) {
			await page.getByRole('button', { name: /^Preview background/ }).click();
			await page.getByRole('option', { name: background, exact: true }).click();
			const scheme = background === 'Reset background' ? mode : background;
			const palette = await colors(heading, scheme);
			await expect(heading).toHaveCSS('color', palette.canvasText);
			await expect(preview.locator('.component-card').first()).toHaveCSS(
				'background-color',
				palette.canvas,
			);
			const result = await new AxeBuilder({ page })
				.include(['#storybook-preview-iframe', '.workbench'])
				.withRules(['color-contrast'])
				.analyze();
			expect(result.violations).toEqual([]);
		}

		if (!tabsEnrolled) return;
		await page.goto('/?path=/docs/component-examples-tabbed-interface--docs');
		const docs = page.frameLocator('#storybook-preview-iframe');
		const example = docs.frameLocator('iframe').first();
		await expect(example.getByRole('tab').first()).toBeVisible({
			timeout: 15_000,
		});
		for (const background of [
			mode === 'light' ? 'dark' : 'light',
			'Reset background',
		]) {
			await page.getByRole('button', { name: /^Preview background/ }).click();
			await page.getByRole('option', { name: background, exact: true }).click();
			const scheme = background === 'Reset background' ? mode : background;
			for (const index of [0, 7]) {
				await expect(async () => {
					await docs.locator('iframe').nth(index).scrollIntoViewIfNeeded();
					const panel = docs
						.frameLocator('iframe')
						.nth(index)
						.getByRole('tabpanel');
					await expect(panel).toBeVisible();
					const palette = await colors(panel, scheme);
					await expect(panel).toHaveCSS('color', palette.canvasText);
					await expect(panel).toHaveCSS('background-color', palette.canvas);
				}).toPass({ timeout: 15_000 });
			}
		}
	});
}

for (const mode of ['light', 'dark', 'forced colors']) {
	test(`catalog reading surfaces use system colors in ${mode}`, async ({
		page,
	}) => {
		await page.emulateMedia({
			colorScheme: mode === 'dark' ? 'dark' : 'light',
			forcedColors: mode === 'forced colors' ? 'active' : 'none',
		});
		await page.goto(
			'/iframe.html?id=introduction--welcome&viewMode=story&globals=a11y.manual:!true',
		);
		await expect(page.locator('.component-card').first()).toBeVisible({
			timeout: 15_000,
		});
		for (const selector of ['html', '.component-card']) {
			const value = await colors(page.locator(selector).first());
			expect(value.foreground).toBe(value.canvasText);
			expect(value.background).toBe(value.canvas);
		}

		await page.goto(
			'/iframe.html?id=combinations-event-proposal--default&viewMode=story&globals=a11y.manual:!true',
		);
		const button = page.getByRole('button', { name: 'Reset proposal' });
		await expect(button).toBeVisible({ timeout: 15_000 });
		for (const locator of [page.locator('.example'), button]) {
			const value = await colors(locator);
			expect(value.foreground).toBe(value.canvasText);
			expect(value.background).toBe(value.canvas);
		}
		const help = await colors(page.locator('.field-help').first());
		expect(help.foreground).toBe(help.canvasText);
		await expect(page.locator('.example')).toHaveCSS('border-width', '0px');
		await expect(button).toHaveCSS('border-style', 'solid');
		await button.focus();
		await expect(button).toBeFocused();
		await expect(button).toHaveCSS('outline-width', '3px');
		await expect(button).toHaveCSS('outline-style', 'solid');
	});

	test(`Docs and manager reading surfaces use system colors in ${mode}`, async ({
		page,
	}) => {
		test.skip(!tabsEnrolled, 'The tabs catalog is not enrolled.');
		await page.emulateMedia({
			colorScheme: mode === 'dark' ? 'dark' : 'light',
			forcedColors: mode === 'forced colors' ? 'active' : 'none',
		});
		await page.goto('/?path=/docs/component-examples-tabbed-interface--docs');
		const docs = page.frameLocator('#storybook-preview-iframe');
		await expect(
			docs.getByRole('heading', { name: 'Tabbed interface', exact: true }),
		).toBeVisible({ timeout: 15_000 });
		const surface = await colors(docs.locator('.sbdocs-wrapper'));
		expect(surface.background).toBe(surface.canvas);
		const heading = await colors(
			docs.getByRole('heading', { name: 'Tabbed interface', exact: true }),
		);
		expect(heading.foreground).toBe(heading.canvasText);
		const manager = await colors(page.locator('body'));
		expect(manager.foreground).toBe(manager.canvasText);
	});
}
