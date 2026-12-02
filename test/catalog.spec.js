import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function openStory(page, id) {
	// Playwright owns the axe run; don't race the addon's automatic scan.
	await page.goto(
		`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`,
	);
	await expect(page.locator('#storybook-root .workbench')).toBeVisible({
		timeout: 15_000,
	});
}

test('the welcome cards open stories in the full workbench', async ({
	page,
}) => {
	await page.goto('/?path=/story/introduction--welcome');
	const preview = page.frameLocator('#storybook-preview-iframe');
	await preview.getByRole('link', { name: /Explore character counts/ }).click();
	await expect(page).toHaveURL(
		/\/\?path=\/story\/forms-maxlength-progress--default/,
	);
	await expect(
		page
			.frameLocator('#storybook-preview-iframe')
			.getByLabel('Short description'),
	).toBeVisible({ timeout: 15_000 });
});

test('Controls update the real field and Code shows authored HTML', async ({
	page,
}) => {
	await page.goto('/?path=/story/forms-maxlength-progress--default');
	const preview = page.frameLocator('#storybook-preview-iframe');
	await expect(preview.getByLabel('Short description')).toBeVisible({
		timeout: 15_000,
	});
	await expect(
		page.getByRole('progressbar', { name: 'Content is loading...' }),
	).toBeHidden();
	const maximum = page.getByRole('spinbutton');
	await expect(maximum).toHaveValue('120');
	await maximum.fill('40');
	await maximum.press('Tab');
	await expect(preview.getByLabel('Short description')).toHaveAttribute(
		'maxlength',
		'40',
	);
	await page.getByRole('tab', { name: 'Code', exact: true }).click();
	const code = page.getByRole('tabpanel', { name: 'Code', exact: true });
	await expect(code).toContainText('maxlength="40"');
	await expect(code).toContainText('form-maxlength-progress/define.js');
	await expect(code).not.toContainText(
		'data-form-maxlength-progress-generated',
	);
});

for (const [component, stories] of [
	['forms-maxlength-progress', 4],
	['navigation-tabbed-interface', 3],
	['forms-dynamic-datalist', 4],
]) {
	test(`${component} Docs shows shared information once and focused examples`, async ({
		page,
	}) => {
		await page.goto(`/?path=/docs/${component}--docs`);
		const docs = page.frameLocator('#storybook-preview-iframe');
		await expect(
			docs.getByRole('link', { name: 'API reference', exact: true }),
		).toHaveCount(1, { timeout: 15_000 });
		await expect(
			docs.getByRole('link', { name: 'Standalone demo', exact: true }),
		).toHaveCount(1);
		await expect(docs.locator('iframe')).toHaveCount(stories);
		for (let index = 0; index < stories; index += 1) {
			await docs.locator('iframe').nth(index).scrollIntoViewIfNeeded();
			const example = docs.frameLocator('iframe').nth(index);
			await expect(example.locator('.example')).toBeVisible({
				timeout: 15_000,
			});
			await expect(
				example.locator(
					'.story-heading, .resources, .story-footer, .reading-note',
				),
			).toHaveCount(0);
		}
	});
}

test('Docs keeps different suggestion scenarios isolated', async ({ page }) => {
	await page.goto('/?path=/docs/forms-dynamic-datalist--docs');
	const docs = page.frameLocator('#storybook-preview-iframe');
	await expect(docs.locator('iframe')).toHaveCount(4, { timeout: 15_000 });
	const suggestions = docs.frameLocator('iframe').first();
	await suggestions.getByLabel('City').pressSequentially('br');
	await expect(suggestions.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
	await docs.locator('iframe').last().scrollIntoViewIfNeeded();
	const failure = docs.frameLocator('iframe').last();
	await failure.getByLabel('City').pressSequentially('br');
	await expect(failure.getByRole('status')).toContainText(
		'Suggestions could not load',
	);
	await expect(suggestions.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
});

test('the counter follows input and native enforcement', async ({ page }) => {
	await openStory(page, 'forms-maxlength-progress--default');
	const field = page.getByLabel('Short description');
	await expect(field).toHaveAttribute('maxlength', '120');
	await field.fill('A useful workshop.');
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toHaveText('102 characters remaining');
});

test('overrun shows an invalid state and recovers without truncation', async ({
	page,
}) => {
	await openStory(page, 'forms-maxlength-progress--over-the-limit');
	const field = page.getByLabel('Short description');
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	await expect(field).not.toHaveAttribute('maxlength');
	await field.fill('Short again.');
	await expect(field).not.toHaveAttribute('aria-invalid');
});

test('translated counter labels inherit the example language', async ({
	page,
}) => {
	await openStory(page, 'forms-maxlength-progress--french-labels');
	await page.getByLabel('Description courte').fill('Bonjour');
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toHaveText('113 caractères restants');
	await expect(page.locator('.example')).toHaveAttribute('lang', 'fr');
});

test('French labels also cover the opt-in overrun state', async ({ page }) => {
	await page.goto(
		'/iframe.html?id=forms-maxlength-progress--french-labels&viewMode=story&args=overrun:true;maximum:5;value:Bonjour',
	);
	await expect(page.getByLabel('Description courte')).toHaveAttribute(
		'aria-invalid',
		'true',
	);
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toHaveText('2 caractères au-delà de la limite.');
});

test('tabs support keyboard activation and linear presentation', async ({
	page,
}) => {
	await openStory(page, 'navigation-tabbed-interface--default');
	const first = page.getByRole('tab', { name: 'The workshop' });
	const second = page.getByRole('tab', { name: 'Getting here' });
	await first.focus();
	await page.keyboard.press('ArrowRight');
	await expect(second).toBeFocused();
	await expect(first).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('Enter');
	await expect(second).toHaveAttribute('aria-selected', 'true');
	await expect(
		page.getByRole('tabpanel', { name: 'Getting here' }),
	).toBeVisible();

	await openStory(page, 'navigation-tabbed-interface--linear');
	await expect(page.locator('tabbed-interface')).toHaveAttribute(
		'data-layout',
		'linear',
	);
	await expect(
		page.getByRole('heading', { name: 'Getting here' }),
	).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'What to bring' }),
	).toBeVisible();
});

test('suggestions use the mock endpoint and keep free text editable', async ({
	page,
}) => {
	await openStory(page, 'forms-dynamic-datalist--suggestions');
	await page.getByLabel('City').pressSequentially('br');
	await expect(page.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
	await expect(page.getByRole('status')).toContainText('2 suggestions');
});

test('a failed request preserves authored suggestions and reports recovery', async ({
	page,
}) => {
	await openStory(page, 'forms-dynamic-datalist--request-failure');
	const field = page.getByLabel('City');
	await field.pressSequentially('br');
	await expect(page.getByRole('status')).toContainText(
		'Suggestions could not load',
	);
	await expect(page.locator('datalist option')).toHaveText([
		'Bristol',
		'London',
	]);
	await expect(field).toHaveValue('br');
});

test('loading and empty results have distinct visible states', async ({
	page,
}) => {
	await openStory(page, 'forms-dynamic-datalist--slow-response');
	await page.getByLabel('City').pressSequentially('br');
	await expect(page.getByRole('status')).toHaveText('Looking for suggestions…');
	await expect(page.getByRole('status')).toContainText('2 suggestions');
	await openStory(page, 'forms-dynamic-datalist--no-matches');
	await page.getByLabel('City').pressSequentially('zz');
	await expect(page.getByRole('status')).toContainText(
		'No matching suggestions',
	);
	await expect(page.locator('datalist option')).toHaveCount(0);
});

test('the combined form retains values when switching sections and resets', async ({
	page,
}) => {
	await openStory(page, 'combinations-event-proposal--default');
	await page.getByLabel('Session title').fill('Better forms');
	await page.getByLabel('Short description').fill('Start with HTML.');
	await page.getByRole('tab', { name: 'Location' }).click();
	await page.getByLabel('City').pressSequentially('br');
	await expect(page.locator('datalist option')).toHaveCount(2);
	await page.getByRole('tab', { name: 'Session' }).click();
	await expect(page.getByLabel('Session title')).toHaveValue('Better forms');
	await expect(page.getByLabel('Short description')).toHaveValue(
		'Start with HTML.',
	);
	await page.getByRole('button', { name: 'Reset proposal' }).click();
	await expect(page.getByLabel('Session title')).toHaveValue('');
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toHaveText('120 characters allowed');
});

for (const mode of ['light', 'dark', 'forced colors']) {
	test(`examples reflow at 320 CSS pixels in ${mode}`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 900 });
		await page.emulateMedia({
			colorScheme: mode === 'dark' ? 'dark' : 'light',
			forcedColors: mode === 'forced colors' ? 'active' : 'none',
		});
		for (const id of [
			'introduction--welcome',
			'forms-maxlength-progress--over-the-limit',
			'navigation-tabbed-interface--default',
			'combinations-event-proposal--default',
		]) {
			await openStory(page, id);
			await expect
				.poll(() =>
					page.evaluate(
						() =>
							document.documentElement.scrollWidth <=
							document.documentElement.clientWidth,
					),
				)
				.toBe(true);
			const results = await new AxeBuilder({ page })
				.include('.workbench')
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
				.analyze();
			expect(results.violations).toEqual([]);
		}
	});
}

for (const id of [
	'introduction--welcome',
	'forms-maxlength-progress--default',
	'forms-maxlength-progress--over-the-limit',
	'forms-maxlength-progress--french-labels',
	'navigation-tabbed-interface--default',
	'navigation-tabbed-interface--linear',
	'forms-dynamic-datalist--suggestions',
	'forms-dynamic-datalist--request-failure',
	'combinations-event-proposal--default',
]) {
	test(`${id} has no detected WCAG A/AA violations`, async ({ page }) => {
		await openStory(page, id);
		const results = await new AxeBuilder({ page })
			.include('.workbench')
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
}
