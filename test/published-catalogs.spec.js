import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { enrollmentsFromEnvironment } from '../scripts/example-enrollment.js';
import { sourceCode } from '../adapter/component-examples.js';
import { waitForStoryReady } from './story-readiness.js';
import { toId } from 'storybook/internal/csf';

const enrollments = enrollmentsFromEnvironment();
const catalogs = enrollments.map((entry) => ({
	...entry,
	catalog: JSON.parse(
		readFileSync(resolve(entry.runtimeRoot, entry.catalogPath), 'utf8'),
	),
}));
const storyId = (name, example) =>
	toId(enrollments.find((entry) => entry.name === name).title, example);
const hasExample = (name, id) =>
	catalogs.some(
		(entry) =>
			entry.name === name &&
			entry.catalog.examples.some(
				(example) => example.id === id && example.storybook !== false,
			),
	);

test('welcome cards link only to available stories under the selected enrollment', async ({
	page,
	request,
}) => {
	const { entries } = await (await request.get('/index.json')).json();
	await page.goto(
		'/iframe.html?id=introduction--welcome&viewMode=story&globals=a11y.manual:!true',
	);
	await waitForStoryReady(page, 'introduction--welcome');
	const links = await page
		.locator('.component-card')
		.evaluateAll((cards) =>
			cards.map((card) =>
				new URL(card.href).searchParams.get('path').slice('/story/'.length),
			),
		);
	for (const id of links) expect(entries[id]?.type).toBe('story');
	for (const [name, example] of [
		['content-warning', 'single-warning-type'],
		['form-dropzone', 'single-file-picker'],
		['form-fieldset-progress', 'getting-started'],
		['form-matching-fields', 'password-confirmation'],
	]) {
		const entry = enrollments.find((entry) => entry.name === name);
		const id = entry ? storyId(name, example) : null;
		await expect(
			page.locator('.component-card').filter({ hasText: `<${name}>` }),
		).toHaveCount(id && entries[id] ? 1 : 0);
	}
});

test('published catalogs replace handwritten variants and share one Docs page per component', async ({
	request,
}) => {
	const { entries } = await (await request.get('/index.json')).json();
	const indexed = Object.values(entries);
	for (const entry of catalogs) {
		const examples = entry.catalog.examples.filter(
			(example) => example.storybook !== false,
		);
		const generated = indexed.filter(
			(story) =>
				story.type === 'story' &&
				story.title === entry.title &&
				story.importPath.startsWith('./stories/generated/'),
		);
		expect(generated.map((story) => story.id).sort()).toEqual(
			examples.map((example) => storyId(entry.name, example.id)).sort(),
		);
		expect(
			indexed.filter(
				(story) => story.type === 'docs' && story.title === entry.title,
			),
		).toHaveLength(examples.length ? 1 : 0);
		for (const excluded of entry.catalog.examples.filter(
			(example) => example.storybook === false,
		)) {
			expect(entries[storyId(entry.name, excluded.id)]).toBeUndefined();
		}
	}
	for (const [file, id] of [
		['maxlength', 'forms-maxlength-progress--default'],
		['tabs', 'navigation-tabbed-interface--default'],
		['datalist', 'forms-dynamic-datalist--suggestions'],
	]) {
		const handwritten = indexed.filter(
			(story) =>
				story.type === 'story' &&
				story.importPath === `./stories/${file}.stories.js`,
		);
		expect(handwritten.map((story) => [story.id, story.name])).toEqual([
			[id, 'Playground'],
		]);
	}
});

for (const entry of catalogs.filter(
	(entry) => entry.name !== 'form-maxlength-progress',
)) {
	const examples = entry.catalog.examples.filter(
		(example) => example.storybook !== false,
	);
	for (const example of examples) {
		test(`${entry.name}/${example.id} renders its published markup and registration`, async ({
			page,
		}) => {
			const id = storyId(entry.name, example.id);
			await page.goto(
				`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`,
			);
			await expect(page.locator(entry.name).first()).toBeAttached();
			await waitForStoryReady(page, id);
			expect(
				await page
					.locator(entry.name)
					.evaluateAll((hosts) =>
						hosts.every(
							(host) => host instanceof customElements.get(host.localName),
						),
					),
			).toBe(true);
			await expect(page.locator('.example')).toHaveAttribute(
				'lang',
				example.lang,
			);
			await expect(page.locator('.example')).toHaveAttribute(
				'dir',
				example.dir,
			);
			await expect(page.locator('.example-source')).toHaveCount(0);
		});
	}
	test(`${entry.name} native Code panel shows the published source`, async ({
		page,
	}) => {
		const example =
			examples.find((example) => example.behaviorPath) ?? examples[0];
		test.skip(!example, 'The selected catalog has no eligible examples.');
		const id = storyId(entry.name, example.id);
		await page.goto(`/?path=/story/${id}&globals=a11y.manual:!true`);
		const preview = page.frameLocator('#storybook-preview-iframe');
		await waitForStoryReady(preview, id);
		await page.getByRole('tab', { name: 'Code', exact: true }).click();
		await expect(
			page.getByRole('tabpanel', { name: 'Code', exact: true }),
		).toContainText(sourceCode(example));
	});
}

test('published warning feedback responds to keyboard reveal', async ({
	page,
}) => {
	test.skip(
		!hasExample('content-warning', 'tracking-reveals'),
		'The warning feedback example is not enrolled.',
	);
	const id = storyId('content-warning', 'tracking-reveals');
	await page.goto(
		`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`,
	);
	await waitForStoryReady(page, id);
	await expect(page.locator('#status')).toHaveText('Status: Hidden');
	const reveal = page.locator('#tracked').getByRole('button');
	await reveal.focus();
	await expect(reveal).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.locator('#status')).toHaveText(
		'Status: Revealed (spoilers)',
	);
	await expect(page.locator('#tracked')).toHaveJSProperty('revealed', true);
});

test('published dropzone behavior reports selection and native reset', async ({
	page,
}) => {
	test.skip(
		!hasExample('form-dropzone', 'single-file-picker'),
		'The file-picker example is not enrolled.',
	);
	const id = storyId('form-dropzone', 'single-file-picker');
	await page.goto(
		`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`,
	);
	await waitForStoryReady(page, id);
	const field = page.getByLabel('Choose a file', { exact: true });
	await field.focus();
	await expect(field).toBeFocused();
	await field.setInputFiles({
		name: 'report.txt',
		mimeType: 'text/plain',
		buffer: Buffer.from('Synthetic example'),
	});
	await expect(page.locator('[data-log-for="basic-file"]')).toContainText(
		'report.txt',
	);
	await field.evaluate((input) => input.form.reset());
	await expect(page.locator('[data-log-for="basic-file"]')).toContainText(
		'No files',
	);
});

test('published datalist fixtures supply the first bootstrap response', async ({
	page,
}) => {
	test.skip(
		!hasExample('dynamic-datalist', 'bootstrap'),
		'The bootstrap example is not enrolled.',
	);
	await page.goto(
		`/iframe.html?id=${storyId('dynamic-datalist', 'bootstrap')}&viewMode=story&globals=a11y.manual:!true`,
	);
	await expect(page.locator('dynamic-datalist datalist option')).toHaveText([
		'Popular option',
		'Featured option',
		'Recently used option',
	]);
	await expect(page.locator('input')).toHaveValue('');
});

test('published tabs presentation controls preserve entered data and the field node', async ({
	page,
}) => {
	test.skip(
		!hasExample('tabbed-interface', 'presentation-control'),
		'The presentation example is not enrolled.',
	);
	const id = storyId('tabbed-interface', 'presentation-control');
	await page.goto(
		`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`,
	);
	await waitForStoryReady(page, id);
	await page.getByRole('tab', { name: 'Delivery', exact: true }).click();
	const field = page.getByLabel('Delivery note');
	await field.fill('Leave at reception');
	await field.evaluate((input) => {
		window.savedDeliveryField = input;
	});
	await page.getByLabel('View sections').selectOption('linear');
	await expect(page.locator('tabbed-interface')).toHaveAttribute(
		'data-layout',
		'linear',
	);
	await expect(field).toHaveValue('Leave at reception');
	await page.getByLabel('View sections').selectOption('tabs');
	await expect(page.locator('tabbed-interface')).toHaveAttribute(
		'data-layout',
		'tabs',
	);
	expect(
		await field.evaluate((input) => input === window.savedDeliveryField),
	).toBe(true);
});

test('published tabs method controls work and release old listeners on remount', async ({
	page,
}) => {
	test.skip(
		!hasExample('tabbed-interface', 'select-with-methods'),
		'The methods example is not enrolled.',
	);
	const id = storyId('tabbed-interface', 'select-with-methods');
	await page.goto(
		`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`,
	);
	await waitForStoryReady(page, id);
	await page.getByRole('button', { name: 'Next', exact: true }).click();
	await expect(page.locator('#programmatic-output')).toHaveText(
		'Current tab: 1',
	);
	await page.locator('#programmatic-demo').evaluate((host, storyId) => {
		window.oldMethods = {
			host,
			controls: document.querySelector('#selection-controls'),
			output: document.querySelector('#programmatic-output'),
		};
		window.__STORYBOOK_ADDONS_CHANNEL__.emit('forceRemount', {
			storyId,
		});
	}, id);
	await expect
		.poll(() =>
			page
				.locator('#programmatic-demo')
				.evaluate(
					(host) =>
						Boolean(window.oldMethods) && host !== window.oldMethods.host,
				),
		)
		.toBe(true);
	await waitForStoryReady(page, id);
	expect(
		await page.evaluate(() => {
			const { host, controls, output } = window.oldMethods;
			const before = output.textContent;
			host.dispatchEvent(
				new CustomEvent('tabbed-interface:change', { detail: { tabIndex: 3 } }),
			);
			return {
				detached: !host.isConnected,
				hidden: controls.hidden,
				removed: output.textContent === before,
			};
		}),
	).toEqual({ detached: true, hidden: true, removed: true });
	await page.getByRole('button', { name: 'Last', exact: true }).click();
	await expect(page.locator('#programmatic-output')).toHaveText(
		'Current tab: 3',
	);
});

test('datalist Playground updates its request fixture when Controls change', async ({
	page,
}) => {
	const preview = await openDatalistPlayground(page);
	const scenario = datalistControl(page, 'scenario').getByRole('combobox');
	await scenario.selectOption('failure');
	await preview.getByLabel('City', { exact: true }).pressSequentially('br');
	await expect(preview.getByRole('status')).toContainText(
		'Suggestions could not load',
	);
	await scenario.selectOption('success');
	await preview.getByLabel('City', { exact: true }).fill('');
	await preview.getByLabel('City', { exact: true }).pressSequentially('br');
	await expect(preview.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
});

async function openDatalistPlayground(page) {
	await page.goto(
		'/?path=/story/forms-dynamic-datalist--suggestions&globals=a11y.manual:!true',
	);
	const preview = page.frameLocator('#storybook-preview-iframe');
	await waitForStoryReady(preview, 'forms-dynamic-datalist--suggestions');
	return preview;
}

const datalistControl = (page, name) =>
	page.getByRole('row').filter({
		has: page.getByRole('cell', { name, exact: true }),
	});

test('datalist empty query-key Control uses the component default parameter', async ({
	page,
}) => {
	const preview = await openDatalistPlayground(page);
	await datalistControl(page, 'queryKey').getByRole('textbox').fill('');
	await expect(preview.locator('dynamic-datalist')).toHaveAttribute('key', '');
	await preview.getByLabel('City', { exact: true }).pressSequentially('br');
	await expect(preview.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
	await expect(preview.getByRole('status')).toContainText(
		'2 suggestions available',
	);
});

test('datalist bootstrap Control reconnects before fetching its initial suggestions', async ({
	page,
}) => {
	const preview = await openDatalistPlayground(page);
	await preview.getByLabel('City', { exact: true }).pressSequentially('br');
	await expect(preview.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
	await preview.locator('dynamic-datalist').evaluate((host) => {
		window.beforeBootstrap = host;
	});
	const bootstrap = datalistControl(page, 'bootstrap').getByRole('switch');
	await bootstrap.focus();
	await expect(bootstrap).toBeFocused();
	await page.keyboard.press('Space');
	await expect(preview.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
		'Lisbon',
		'London',
		'Portland',
		'Toronto',
	]);
	await expect(preview.getByRole('status')).toContainText(
		'6 suggestions available',
	);
	await expect(preview.getByLabel('City', { exact: true })).toHaveValue('');
	await expect(bootstrap).toBeFocused();
	expect(
		await preview.locator('dynamic-datalist').evaluate((host) => ({
			reconnected: host !== window.beforeBootstrap,
			detached: !window.beforeBootstrap.isConnected,
		})),
	).toEqual({ reconnected: true, detached: true });
	await datalistControl(page, 'language')
		.getByRole('combobox')
		.selectOption('ar');
	await expect(preview.locator('datalist option')).toHaveText([
		'بيروت',
		'القاهرة',
	]);
	await expect(preview.getByRole('status')).toHaveText(
		'يمكنك اختيار اقتراح أو إدخال مدينة أخرى.',
	);
});

test('datalist language Control updates visible authored options after a successful response', async ({
	page,
}) => {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	const preview = await openDatalistPlayground(page);
	await preview.getByLabel('City', { exact: true }).pressSequentially('br');
	await expect(preview.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
	await datalistControl(page, 'queryKey').getByRole('textbox').fill('q');
	await expect(preview.locator('dynamic-datalist')).toHaveAttribute('key', 'q');
	await expect(preview.locator('datalist option')).toHaveText([
		'Bristol',
		'Brussels',
	]);
	await datalistControl(page, 'language')
		.getByRole('combobox')
		.selectOption('ar');
	await expect(preview.getByLabel('المدينة', { exact: true })).toHaveValue(
		'br',
	);
	await expect(preview.locator('datalist option')).toHaveText([
		'بيروت',
		'القاهرة',
	]);
	await preview.getByLabel('المدينة', { exact: true }).fill('');
	await preview.getByLabel('المدينة', { exact: true }).pressSequentially('r');
	await expect(preview.locator('datalist option')).toHaveCount(0);
	await expect(preview.getByRole('status')).toHaveText(
		'لا توجد اقتراحات مطابقة. يمكنك إدخال مدينتك.',
	);
	expect(errors).toEqual([]);
});

test('datalist language Control updates status after imperative failure feedback', async ({
	page,
}) => {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	const preview = await openDatalistPlayground(page);
	await datalistControl(page, 'scenario')
		.getByRole('combobox')
		.selectOption('failure');
	await preview.getByLabel('City', { exact: true }).pressSequentially('br');
	await expect(preview.getByRole('status')).toContainText(
		'Suggestions could not load',
	);
	await datalistControl(page, 'language')
		.getByRole('combobox')
		.selectOption('ar');
	await expect(preview.getByRole('status')).toHaveText(
		'يمكنك اختيار اقتراح أو إدخال مدينة أخرى.',
	);
	expect(errors).toEqual([]);
});
