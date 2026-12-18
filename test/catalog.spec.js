import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { enrollmentsFromEnvironment } from '../scripts/example-enrollment.js';
import { waitForStoryReady } from './story-readiness.js';

const enrollments = enrollmentsFromEnvironment();
const maxlengthEnrolled = enrollments.some(
	(entry) => entry.name === 'form-maxlength-progress',
);

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		window.readyDatalists = new WeakSet();
		// Nested Docs frames can replace their Document during initialization.
		window.addEventListener(
			'dynamic-datalist:ready',
			(event) => window.readyDatalists.add(event.target),
			true,
		);
	});
});

async function openStory(page, id, args) {
	// Playwright owns the axe run; don't race the addon's automatic scan.
	await page.goto(
		`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true${args ? `&args=${encodeURIComponent(args)}` : ''}`,
	);
	await expect(page.locator('#storybook-root .workbench')).toBeVisible({
		timeout: 15_000,
	});
	await waitForStoryReady(page, id);
	await waitForDatalists(page);
}

async function waitForDatalists(context) {
	await expect
		.poll(
			() =>
				context
					.locator('dynamic-datalist')
					.evaluateAll((hosts) =>
						hosts.every((host) => window.readyDatalists.has(host)),
					),
			{ timeout: 15_000 },
		)
		.toBe(true);
}

test('published maxlength examples retain one configurable Playground without duplicate variants', async ({
	page,
	request,
}) => {
	const response = await request.get('/index.json');
	const { entries } = await response.json();
	const handwritten = Object.values(entries).filter(
		(entry) =>
			entry.type === 'story' &&
			entry.importPath === './stories/maxlength.stories.js',
	);
	expect(handwritten).toHaveLength(1);
	expect(handwritten[0].id).toBe('forms-maxlength-progress--default');
	expect(handwritten[0].name).toBe('Playground');
	const authored =
		entries['component-examples-maxlength-progress--default-counter'];
	if (maxlengthEnrolled) {
		expect(authored).toBeDefined();
		expect(authored.title).toBe(handwritten[0].title);
		expect(
			Object.values(entries).filter(
				(entry) => entry.type === 'docs' && entry.title === authored.title,
			),
		).toHaveLength(1);
	} else {
		expect(authored).toBeUndefined();
		expect(
			Object.values(entries).filter(
				(entry) =>
					entry.type === 'docs' && entry.title === handwritten[0].title,
			),
		).toHaveLength(0);
	}
	await page.goto(
		'/?path=/story/forms-maxlength-progress--default&globals=a11y.manual:!true',
	);
	const preview = page.frameLocator('#storybook-preview-iframe');
	await expect(preview.getByLabel('Short description')).toBeVisible();
	const control = (name) =>
		page.getByRole('row').filter({
			has: page.getByRole('cell', { name, exact: true }),
		});
	await control('fieldType').getByRole('combobox').selectOption('input');
	await expect(
		preview.getByLabel('Session title', { exact: true }),
	).toBeVisible();
	await control('output').getByRole('combobox').selectOption('progress');
	await expect(preview.getByRole('progressbar')).toBeVisible();
	await control('language').getByRole('combobox').selectOption('fr');
	await expect(
		preview.getByLabel('Titre de l’atelier', { exact: true }),
	).toBeVisible();
	await control('fieldMaxlength').getByRole('spinbutton').fill('40');
	await control('fieldMaxlength').getByRole('spinbutton').press('Tab');
	await expect(
		preview.getByLabel('Titre de l’atelier', { exact: true }),
	).toHaveAttribute('maxlength', '40');
	await preview
		.getByLabel('Titre de l’atelier', { exact: true })
		.fill('Bonjour');
	await expect(preview.getByRole('progressbar')).toHaveAttribute('value', '7');
	await expect(preview.getByRole('progressbar')).toHaveAttribute('max', '40');
	await page.getByRole('tab', { name: 'Code', exact: true }).click();
	await expect(
		page.getByRole('tabpanel', { name: 'Code', exact: true }),
	).toContainText('progress=');
});

test('the welcome cards open stories in the full workbench', async ({
	page,
}) => {
	await page.goto(
		'/?path=/story/introduction--welcome&globals=a11y.manual:!true',
	);
	const preview = page.frameLocator('#storybook-preview-iframe');
	await expect(
		preview.getByRole('link', { name: /Explore character counts/ }),
	).toBeVisible();
	await expect(
		page.getByRole('progressbar', { name: 'Content is loading...' }),
	).toBeHidden();
	await waitForStoryReady(preview, 'introduction--welcome');
	await page.evaluate(() => {
		window.welcomeManagerDocument = true;
	});
	await preview.getByRole('link', { name: /Explore character counts/ }).click();
	await expect(page).toHaveURL(
		/\/\?path=\/story\/forms-maxlength-progress--default/,
	);
	await expect(
		page
			.frameLocator('#storybook-preview-iframe')
			.getByLabel('Short description'),
	).toBeVisible({ timeout: 15_000 });
	expect(await page.evaluate(() => window.welcomeManagerDocument)).toBe(true);
});

test('welcome links outside the manager retain native navigation', async ({
	page,
}) => {
	await page.route(
		'**/embedded-welcome.html',
		(route) =>
			route.fulfill({
				contentType: 'text/html',
				body: `<!doctype html><html lang="en"><title>Embedded preview</title>
<iframe title="Welcome" width="900" height="700"
src="/iframe.html?id=introduction--welcome&viewMode=story&globals=a11y.manual:!true"></iframe></html>`,
			}),
		{ times: 1 },
	);
	await page.goto('/embedded-welcome.html');
	const preview = page.frameLocator('iframe[title="Welcome"]');
	await waitForStoryReady(preview, 'introduction--welcome');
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
	const maximum = page
		.getByRole('row')
		.filter({
			has: page.getByRole('cell', { name: 'fieldMaxlength', exact: true }),
		})
		.getByRole('spinbutton');
	await expect(maximum).toHaveValue('120');
	await maximum.fill('40');
	await maximum.press('Tab');
	await expect(preview.getByLabel('Short description')).toHaveAttribute(
		'maxlength',
		'40',
	);
	await expect
		.poll(() =>
			preview
				.locator('form-maxlength-progress')
				.evaluate((host) => host.maximum),
		)
		.toBe(40);
	await page.getByRole('tab', { name: 'Code', exact: true }).click();
	const code = page.getByRole('tabpanel', { name: 'Code', exact: true });
	await expect(code).toContainText('maxlength="40"');
	await expect(code).toContainText('form-maxlength-progress/define.js');
	await expect(code).not.toContainText(
		'data-form-maxlength-progress-generated',
	);
});

test('maxlength Docs omits example setup and preserves the component API', async ({
	page,
}) => {
	test.skip(!maxlengthEnrolled, 'The maxlength catalog is not enrolled.');
	await page.goto('/?path=/docs/component-examples-maxlength-progress--docs');
	const table = page
		.frameLocator('#storybook-preview-iframe')
		.getByRole('table')
		.first();
	const maximum = table.getByRole('row').filter({
		has: page.getByRole('cell', { name: 'maximum', exact: true }),
	});
	await expect(maximum).toBeVisible({ timeout: 15_000 });
	await expect(maximum.getByRole('spinbutton')).toHaveCount(0);
	await expect(maximum.getByRole('button', { name: /Set/ })).toHaveCount(0);
	for (const name of [
		'fieldMaxlength',
		'value',
		'language',
		'fieldType',
		'output',
		'customMilestones',
		'onNotification',
	]) {
		await expect(table.getByRole('cell', { name, exact: true })).toHaveCount(0);
	}
	await expect(
		table.getByRole('button', { name: /Example setup/ }),
	).toHaveCount(0);
	await expect(
		table.getByRole('cell', {
			name: 'form-maxlength-progress:notification',
			exact: true,
		}),
	).toBeVisible();
});

for (const [component, exampleArgs, state, event, callback] of [
	[
		'component-examples-tabbed-interface',
		['language', 'longLabels'],
		'layout',
		'tabbed-interface:change',
		'onChange',
	],
]) {
	test(`${component} Docs distinguishes example setup from the component API`, async ({
		page,
	}) => {
		test.skip(
			!enrollments.some((entry) => entry.name === 'tabbed-interface'),
			'The tabs catalog is not enrolled.',
		);
		await page.goto(`/?path=/docs/${component}--docs`);
		const docs = page.frameLocator('#storybook-preview-iframe');
		const table = docs.getByRole('table').first();
		await expect(table).toBeVisible();
		const names = table.locator('tr > td:first-child');
		for (const name of exampleArgs) {
			await expect(
				names.filter({ hasText: new RegExp(`^${name}$`) }),
			).toHaveCount(0);
		}
		for (const name of [callback, 'fieldType', 'output', 'customMilestones']) {
			await expect(
				names.filter({ hasText: new RegExp(`^${name}$`) }),
			).toHaveCount(0);
		}
		await expect(names.filter({ hasText: event })).toBeVisible();
		const stateRow = table.getByRole('row').filter({
			has: page.getByRole('cell', { name: state, exact: true }),
		});
		await expect(stateRow).toBeVisible();
		await expect(stateRow.getByRole('spinbutton')).toHaveCount(0);
		await expect(stateRow.getByRole('textbox')).toHaveCount(0);
		await expect(stateRow.getByRole('button', { name: /Set/ })).toHaveCount(0);
	});
}

for (const [component, name, stories] of [
	['component-examples-maxlength-progress', 'form-maxlength-progress', 8],
	['component-examples-tabbed-interface', 'tabbed-interface', 13],
	['component-examples-dynamic-datalist', 'dynamic-datalist', 10],
	['component-examples-content-warning', 'content-warning', 15],
	['component-examples-form-dropzone', 'form-dropzone', 7],
	['component-examples-fieldset-progress', 'form-fieldset-progress', 14],
	['component-examples-matching-fields', 'form-matching-fields', 4],
]) {
	test(`${component} Docs shows shared information once and focused examples`, async ({
		page,
	}) => {
		test.skip(
			!enrollments.some((entry) => entry.name === name),
			'The component catalog is not enrolled.',
		);
		await page.goto(`/?path=/docs/${component}--docs`);
		const docs = page.frameLocator('#storybook-preview-iframe');
		await expect(
			docs.getByRole('link', { name: 'API reference', exact: true }),
		).toHaveCount(1, { timeout: 15_000 });
		await expect(
			docs.getByRole('link', { name: 'Standalone demo', exact: true }),
		).toHaveCount(1);
		await expect(docs.locator('iframe')).toHaveCount(stories);
		const storyIds = await docs
			.locator('iframe')
			.evaluateAll((frames) =>
				frames.map((frame) => new URL(frame.src).searchParams.get('id')),
			);
		const entry = enrollments.find((entry) => entry.name === name);
		const catalog = JSON.parse(
			readFileSync(resolve(entry.runtimeRoot, entry.catalogPath), 'utf8'),
		);
		expect(storyIds).toEqual(
			catalog.examples
				.filter((example) => example.storybook !== false)
				.map((example) => `${component}--${example.id}`),
		);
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

test('tabbed interface Docs lists all CSS parts separately from configuration', async ({
	page,
}) => {
	test.skip(
		!enrollments.some((entry) => entry.name === 'tabbed-interface'),
		'The tabs catalog is not enrolled.',
	);
	await page.goto('/?path=/docs/component-examples-tabbed-interface--docs');
	const docs = page.frameLocator('#storybook-preview-iframe');
	await expect(
		docs.getByRole('heading', { name: 'CSS shadow parts', exact: true }),
	).toBeVisible({ timeout: 15_000 });
	const parts = docs
		.getByRole('table')
		.filter({ hasText: '::part(presentation)' });
	for (const name of [
		'presentation',
		'tablist',
		'tab',
		'selected',
		'tabpanel',
	]) {
		await expect(
			parts.getByRole('cell', { name: `::part(${name})`, exact: true }),
		).toBeVisible();
	}
	const enrollment = enrollmentsFromEnvironment().find(
		(entry) => entry.package === '@aarongustafson/tabbed-interface',
	);
	const manifest = JSON.parse(
		readFileSync(
			enrollment
				? resolve(enrollment.runtimeRoot, enrollment.cemPath)
				: new URL(
						'../node_modules/@aarongustafson/tabbed-interface/custom-elements.json',
						import.meta.url,
					),
			'utf8',
		),
	);
	const declaration = manifest.modules
		.flatMap((module) => module.declarations ?? [])
		.find((entry) => entry.tagName === 'tabbed-interface');
	expect(declaration).toBeDefined();
	for (const part of declaration.cssParts) {
		const row = parts.getByRole('row').filter({
			has: docs.getByRole('cell', {
				name: `::part(${part.name})`,
				exact: true,
			}),
		});
		await expect(row).toContainText(part.description);
	}
	await expect(parts.getByRole('button', { name: 'Set string' })).toHaveCount(
		0,
	);
	await expect(parts.getByRole('textbox')).toHaveCount(0);
	await expect(docs.getByRole('table').first()).not.toContainText('::part(');
	await expect(parts.getByRole('combobox')).toHaveCount(0);
});

test('datalist Docs separates component APIs from example arguments', async ({
	page,
}) => {
	test.skip(
		!enrollments.some((entry) => entry.name === 'dynamic-datalist'),
		'The datalist catalog is not enrolled.',
	);
	await page.goto('/?path=/docs/component-examples-dynamic-datalist--docs');
	const docs = page.frameLocator('#storybook-preview-iframe');
	const table = docs.getByRole('table').first();
	await expect(
		table.getByRole('cell', { name: 'endpoint', exact: true }),
	).toBeVisible({ timeout: 15_000 });
	for (const name of ['language', 'value', 'queryKey', 'onUpdate', 'onError']) {
		await expect(table.getByRole('cell', { name, exact: true })).toHaveCount(0);
	}
	for (const name of ['method', 'key', 'bootstrap']) {
		await expect(
			table
				.locator('tr > td:first-child')
				.filter({ hasText: new RegExp(`^${name}$`) }),
		).toHaveCount(1);
	}
	await expect(
		table.getByRole('cell', { name: 'dynamic-datalist:update', exact: true }),
	).toHaveCount(1);
});

test('Docs keeps different suggestion scenarios isolated', async ({ page }) => {
	test.skip(
		!enrollments.some((entry) => entry.name === 'dynamic-datalist'),
		'The datalist catalog is not enrolled.',
	);
	await page.goto('/?path=/docs/component-examples-dynamic-datalist--docs');
	const docs = page.frameLocator('#storybook-preview-iframe');
	await expect(docs.locator('iframe')).toHaveCount(10, { timeout: 15_000 });
	await docs.locator('iframe').first().scrollIntoViewIfNeeded();
	const suggestions = docs.frameLocator('iframe').first();
	await expect(suggestions.locator('input')).toBeVisible();
	await waitForDatalists(suggestions);
	await suggestions.locator('input').pressSequentially('oak');
	await expect(suggestions.locator('datalist option')).not.toHaveCount(0);
	const original = await suggestions
		.locator('datalist option')
		.allTextContents();
	await docs
		.locator('iframe[src*="--loading-errors"]')
		.scrollIntoViewIfNeeded();
	const delayed = docs.frameLocator('iframe[src*="--loading-errors"]');
	await expect(delayed.locator('input')).toBeVisible();
	await waitForDatalists(delayed);
	await delayed.locator('input').pressSequentially('oak');
	await expect(delayed.getByRole('status')).toContainText('Error');
	await expect(delayed.locator('datalist option')).toHaveText(['Home']);
	await expect(suggestions.locator('datalist option')).toHaveText(original);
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
	await openStory(
		page,
		'forms-maxlength-progress--default',
		'fieldMaxlength:40;overrun:true;value:A practical workshop about making everyday forms easier to use',
	);
	const field = page.getByLabel('Short description');
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	await expect(field).not.toHaveAttribute('maxlength');
	expect(await field.evaluate((element) => element.checkValidity())).toBe(
		false,
	);
	await field.fill('Short again.');
	await expect(field).not.toHaveAttribute('aria-invalid');
	expect(await field.evaluate((element) => element.checkValidity())).toBe(true);
});

test('translated counter labels inherit the example language', async ({
	page,
}) => {
	await openStory(page, 'forms-maxlength-progress--default', 'language:fr');
	await page.getByLabel('Description courte').fill('Bonjour');
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toHaveText('113 caractères restants');
	await expect(page.locator('.example')).toHaveAttribute('lang', 'fr');
});

test('French labels also cover the opt-in overrun state', async ({ page }) => {
	await page.goto(
		'/iframe.html?id=forms-maxlength-progress--default&viewMode=story&globals=a11y.manual:!true&args=language:fr;overrun:true;fieldMaxlength:5;value:Bonjour',
	);
	await expect(page.getByLabel('Description courte')).toHaveAttribute(
		'aria-invalid',
		'true',
	);
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toHaveText('2 caractères au-delà de la limite.');
});

for (const [language, title, help, explanation] of [
	[
		'fr',
		'Titre de l’atelier',
		'Donnez un titre court à votre atelier.',
		'Le compteur est souligné à 50 %, en gras à 80 % et doublement souligné à la limite.',
	],
	[
		'ar',
		'عنوان ورشة العمل',
		'اكتب عنوانا قصيرا لورشة العمل.',
		'يظهر العداد مسطرا عند 50٪، وبخط عريض عند 80٪، ومسطرا بخطين عند بلوغ الحد.',
	],
]) {
	test(`${language} Controls also translate input and milestone explanations`, async ({
		page,
	}) => {
		await page.goto(
			`/iframe.html?id=forms-maxlength-progress--default&viewMode=story&globals=a11y.manual:!true&args=fieldType:input;fieldMaxlength:60;language:${language}`,
		);
		await expect(page.getByLabel(title, { exact: true })).toBeVisible();
		await expect(
			page.getByLabel(title, { exact: true }),
		).toHaveAccessibleDescription(
			`${help} ${language === 'fr' ? '60 caractères autorisés' : 'الحد الأقصى للأحرف: 60'}`,
		);
		await expect(page.locator('.example')).toHaveAttribute('lang', language);

		await page.goto(
			`/iframe.html?id=forms-maxlength-progress--default&viewMode=story&globals=a11y.manual:!true&args=customMilestones:true;fieldMaxlength:40;language:${language}`,
		);
		await expect(page.locator('.example')).toContainText(explanation);
		await expect(page.locator('.example')).toHaveAttribute('lang', language);
	});
}

test('tab panels meet the tablist without a gap', async ({ page }) => {
	for (const story of ['default', 'automatic-activation']) {
		await openStory(
			page,
			'navigation-tabbed-interface--default',
			story === 'automatic-activation'
				? 'autoActivate:true;showHeaders:true'
				: undefined,
		);
		await expect(page.getByRole('tab').first()).toBeVisible();
		await expect
			.poll(() =>
				page.locator('tabbed-interface').evaluate((host) => {
					const tablist = host.shadowRoot.querySelector('[role="tablist"]');
					const panel = host.shadowRoot.querySelector(
						'[role="tabpanel"]:not([hidden])',
					);
					return Math.abs(
						panel.getBoundingClientRect().top -
							tablist.getBoundingClientRect().bottom,
					);
				}),
			)
			.toBeLessThanOrEqual(1);
	}
});

for (const colorScheme of ['light', 'dark']) {
	test(`active tab and panel backgrounds match in ${colorScheme} mode`, async ({
		page,
	}) => {
		await page.emulateMedia({ colorScheme });
		await openStory(page, 'navigation-tabbed-interface--default');
		await expect(page.getByRole('tab').first()).toBeVisible();
		const backgrounds = await page
			.locator('tabbed-interface')
			.evaluate((host) => {
				const tab = host.shadowRoot.querySelector(
					'[role="tab"][aria-selected="true"]',
				);
				const panel = host.shadowRoot.querySelector(
					'[role="tabpanel"]:not([hidden])',
				);
				return {
					tab: getComputedStyle(tab).backgroundColor,
					panel: getComputedStyle(panel).backgroundColor,
				};
			});
		expect(backgrounds.panel).toBe(backgrounds.tab);
	});
}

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

	await openStory(
		page,
		'navigation-tabbed-interface--default',
		'presentation:linear',
	);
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

test('maxlength alternatives use native input and authored output elements', async ({
	page,
}) => {
	await openStory(
		page,
		'forms-maxlength-progress--default',
		'fieldType:input;fieldMaxlength:60',
	);
	const input = page.getByLabel('Session title');
	await expect(input).toHaveAttribute('type', 'text');
	await input.fill('Forms');
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toHaveText('55 characters remaining');

	await openStory(page, 'forms-maxlength-progress--default', 'output:counter');
	await page.getByLabel('Short description').fill('Hello');
	await expect(page.locator('form-maxlength-progress strong')).toHaveText(
		'115',
	);
	await expect(page.locator('form-maxlength-progress strong')).toHaveAttribute(
		'aria-label',
		'115 characters remaining',
	);
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toHaveCount(0);

	await openStory(page, 'forms-maxlength-progress--default', 'output:progress');
	await page.getByLabel('Short description').fill('Hello');
	await expect(page.getByRole('progressbar')).toHaveAttribute('value', '5');
	await expect(page.getByRole('progressbar')).toHaveAttribute('max', '120');
	await expect(page.getByRole('progressbar')).toHaveAccessibleName(
		'115 characters remaining',
	);
});

test('custom proximity milestones follow the authored stops', async ({
	page,
}) => {
	await openStory(
		page,
		'forms-maxlength-progress--default',
		'customMilestones:true;fieldMaxlength:40',
	);
	const component = page.locator('form-maxlength-progress');
	const input = page.getByLabel('Short description');
	await expect(component).toHaveAttribute('proximity', 'safe');
	await input.fill('x'.repeat(20));
	await expect(component).toHaveAttribute('proximity', 'notice');
	await input.fill('x'.repeat(33));
	await expect(component).toHaveAttribute('proximity', 'warning');
	await input.fill('x'.repeat(40));
	await expect(component).toHaveAttribute('proximity', 'limit');
});

test('maxlength Arabic example translates counts and milestone messages', async ({
	page,
}) => {
	await openStory(page, 'forms-maxlength-progress--default', 'language:ar');
	await expect(page.locator('.example')).toHaveAttribute('dir', 'rtl');
	await expect(page.locator('.example')).toHaveAttribute('lang', 'ar');
	const input = page.getByLabel('وصف مختصر');
	await input.fill('مرحبا');
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toContainText('115');
	await expect(
		page.locator('[data-form-maxlength-progress-generated-counter]'),
	).toContainText('متبقي');
	await expect(page.locator('form-maxlength-progress')).toHaveAttribute(
		'limit-reached-message',
		'تم بلوغ الحد الأقصى للأحرف',
	);
	const messages = await input.evaluate((field) => {
		const messages = [];
		const host = document.querySelector('form-maxlength-progress');
		host.addEventListener(
			'form-maxlength-progress:notification',
			(event) => messages.push(event.detail.message),
			{ once: true },
		);
		field.value = 'ب'.repeat(120);
		field.dispatchEvent(new Event('input', { bubbles: true }));
		return messages;
	});
	expect(messages).toEqual(['تم بلوغ الحد الأقصى للأحرف']);
});

test('tab configurations preserve section identity, position, and manual activation', async ({
	page,
}) => {
	await openStory(
		page,
		'navigation-tabbed-interface--default',
		'tablistAfter:true',
	);
	await expect(page.getByRole('tab').first()).toBeVisible();
	await expect
		.poll(() =>
			page.locator('tabbed-interface').evaluate((host) => {
				const list = host.shadowRoot.querySelector('[role="tablist"]');
				const panel = host.shadowRoot.querySelector(
					'[role="tabpanel"]:not([hidden])',
				);
				const tabRect = list.getBoundingClientRect();
				const panelRect = panel.getBoundingClientRect();
				return (
					tabRect.top > panelRect.top &&
					Math.abs(tabRect.top - panelRect.bottom) <= 1
				);
			}),
		)
		.toBe(true);

	await openStory(
		page,
		'navigation-tabbed-interface--default',
		'defaultTab:location',
	);
	await expect(page.getByRole('tab', { name: 'Getting here' })).toHaveAttribute(
		'aria-selected',
		'true',
	);
	await expect(page.locator('tabbed-interface')).toHaveAttribute(
		'default-tab',
		/-location$/,
	);

	await openStory(
		page,
		'navigation-tabbed-interface--default',
		'showHeaders:true',
	);
	await expect(
		page.getByRole('heading', { name: 'The workshop' }),
	).toBeVisible();
	await page.getByRole('tab', { name: 'The workshop' }).focus();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('tab', { name: 'Getting here' })).toBeFocused();
	await expect(page.getByRole('tab', { name: 'The workshop' })).toHaveAttribute(
		'aria-selected',
		'true',
	);
});

for (const font of ['system', 'monospace']) {
	test(`responsive tabs fall back to linear content when ${font} labels no longer fit`, async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1300, height: 900 });
		await openStory(
			page,
			'navigation-tabbed-interface--default',
			'longLabels:true',
		);
		if (font === 'monospace') {
			await page.addStyleTag({
				content: '.responsive-tabs { font-family: monospace; }',
			});
		}
		await expect(page.locator('tabbed-interface')).toHaveAttribute(
			'data-layout',
			'tabs',
		);
		await page.setViewportSize({ width: 400, height: 900 });
		await expect(page.locator('tabbed-interface')).toHaveAttribute(
			'data-layout',
			'linear',
		);
		await expect(
			page.getByRole('heading', {
				name: 'Planning your journey to the studio',
			}),
		).toBeVisible();
		await page.setViewportSize({ width: 1300, height: 900 });
		await expect(page.locator('tabbed-interface')).toHaveAttribute(
			'data-layout',
			'tabs',
		);
	});
}

test('Arabic tabs preserve the component keyboard behavior in RTL', async ({
	page,
}) => {
	await openStory(page, 'navigation-tabbed-interface--default', 'language:ar');
	await expect(page.locator('.example')).toHaveAttribute('dir', 'rtl');
	const first = page.getByRole('tab', { name: 'ورشة العمل' });
	const second = page.getByRole('tab', { name: 'الوصول إلى المكان' });
	await first.focus();
	await page.keyboard.press('ArrowRight');
	await expect(second).toBeFocused();
	await expect(first).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('Enter');
	await expect(second).toHaveAttribute('aria-selected', 'true');
});

test('datalist bootstrap loads options without a query', async ({ page }) => {
	const requests = [];
	page.on('request', (request) => {
		if (new URL(request.url()).pathname.endsWith('/api/cities'))
			requests.push(request.url());
	});
	await openStory(
		page,
		'forms-dynamic-datalist--suggestions',
		'bootstrap:true',
	);
	await expect(page.locator('datalist option')).toHaveCount(6);
	expect(requests.length).toBeGreaterThan(0);
	expect(requests.every((url) => !new URL(url).search)).toBe(true);
	await expect(page.getByLabel('City')).toHaveValue('');
});

test('datalist custom key reaches its matching mock endpoint', async ({
	page,
}) => {
	await openStory(
		page,
		'forms-dynamic-datalist--suggestions',
		'queryKey:search',
	);
	const request = page.waitForRequest(
		(request) => new URL(request.url()).searchParams.get('search') === 'br',
	);
	await page.getByLabel('City').pressSequentially('br');
	const url = new URL((await request).url());
	expect(url.searchParams.has('query')).toBe(false);
	await expect(page.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
});

test('prefilled datalist stays editable', async ({ page }) => {
	await openStory(page, 'forms-dynamic-datalist--suggestions', 'value:London');
	await expect(page.getByLabel('City')).toHaveValue('London');
	await page.getByLabel('City').fill('');
	await page.getByLabel('City').pressSequentially('br');
	await expect(page.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
});

test('Arabic datalist provides localized suggestions and status', async ({
	page,
}) => {
	await openStory(page, 'forms-dynamic-datalist--suggestions', 'language:ar');
	await expect(page.locator('.example')).toHaveAttribute('lang', 'ar');
	await expect(page.locator('.example')).toHaveAttribute('dir', 'rtl');
	const input = page.getByLabel('المدينة', { exact: true });
	await input.fill('ب');
	// Unicode insertion doesn't synthesize keyup; the component listens to it.
	await input.press('Shift');
	await expect(page.locator('datalist option')).toHaveText(['بيروت', 'بغداد']);
	await expect(page.getByRole('status')).toContainText('اقتراحات');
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
	await openStory(
		page,
		'forms-dynamic-datalist--suggestions',
		'scenario:failure',
	);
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
	await openStory(page, 'forms-dynamic-datalist--suggestions', 'scenario:slow');
	await page.getByLabel('City').pressSequentially('br');
	await expect(page.getByRole('status')).toHaveText('Looking for suggestions…');
	await expect(page.getByRole('status')).toContainText('2 suggestions');
	await openStory(
		page,
		'forms-dynamic-datalist--suggestions',
		'scenario:empty',
	);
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
		for (const example of [
			'introduction--welcome',
			[
				'forms-maxlength-progress--default',
				'overrun:true;fieldMaxlength:40;value:A practical workshop about making everyday forms easier to use',
			],
			['forms-maxlength-progress--default', 'language:ar'],
			'navigation-tabbed-interface--default',
			['navigation-tabbed-interface--default', 'language:ar'],
			['forms-dynamic-datalist--suggestions', 'language:ar'],
			'combinations-event-proposal--default',
		]) {
			const [id, args] = Array.isArray(example) ? example : [example];
			await openStory(page, id, args);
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

for (const example of [
	'introduction--welcome',
	'forms-maxlength-progress--default',
	[
		'forms-maxlength-progress--default',
		'overrun:true;fieldMaxlength:40;value:A practical workshop about making everyday forms easier to use',
	],
	['forms-maxlength-progress--default', 'language:fr'],
	['forms-maxlength-progress--default', 'fieldType:input;fieldMaxlength:60'],
	['forms-maxlength-progress--default', 'output:counter'],
	['forms-maxlength-progress--default', 'output:progress'],
	[
		'forms-maxlength-progress--default',
		'customMilestones:true;fieldMaxlength:40',
	],
	['forms-maxlength-progress--default', 'language:ar'],
	'navigation-tabbed-interface--default',
	['navigation-tabbed-interface--default', 'presentation:linear'],
	['navigation-tabbed-interface--default', 'tablistAfter:true'],
	['navigation-tabbed-interface--default', 'defaultTab:location'],
	['navigation-tabbed-interface--default', 'longLabels:true'],
	['navigation-tabbed-interface--default', 'showHeaders:true'],
	['navigation-tabbed-interface--default', 'language:ar'],
	'forms-dynamic-datalist--suggestions',
	['forms-dynamic-datalist--suggestions', 'bootstrap:true'],
	['forms-dynamic-datalist--suggestions', 'queryKey:search'],
	['forms-dynamic-datalist--suggestions', 'value:London'],
	['forms-dynamic-datalist--suggestions', 'language:ar'],
	['forms-dynamic-datalist--suggestions', 'scenario:failure'],
	'combinations-event-proposal--default',
]) {
	const [id, args] = Array.isArray(example) ? example : [example];
	test(`${id}${args ? ` (${args})` : ''} has no detected WCAG A/AA violations`, async ({
		page,
	}) => {
		await openStory(page, id, args);
		const results = await new AxeBuilder({ page })
			.include('.workbench')
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
}
