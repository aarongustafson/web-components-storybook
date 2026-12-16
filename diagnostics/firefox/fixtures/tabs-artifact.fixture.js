import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForStoryReady } from '../../../test/story-readiness.js';

const root = 'node_modules/@aarongustafson/tabbed-interface/';
const catalog = JSON.parse(readFileSync(`${root}examples/catalog.json`));
const examples = catalog.examples.filter(
	(example) => example.storybook !== false,
);
const storyId = (id) => `tabbed-interface--${id}`;
const storyUrl = (id) =>
	`/iframe.html?id=${storyId(id)}&viewMode=story&globals=a11y.manual:!true`;

for (const id of ['select-with-methods', 'presentation-control']) {
	test(`copied ${id} mounts Document and hides connected controls on disposal without the demo shell`, async ({
		page,
	}) => {
		const example = examples.find((entry) => entry.id === id);
		const copiedHtml = example.sources
			.filter((source) => source.language === 'html')
			.map((source) => source.code)
			.join('\n');
		const copiedCss = example.sources
			.filter((source) => source.language === 'css')
			.map((source) => source.code)
			.join('\n');
		const errors = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.route(
			`**/copied-${id}.html`,
			(route) =>
				route.fulfill({
					contentType: 'text/html',
					body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Copied catalog example</title>
<style>${copiedCss}</style></head><body>${copiedHtml}
<script type="module" src="/artifact-mount-${id}.js"></script></body></html>`,
				}),
			{ times: 1 },
		);
		await page.goto(`/copied-${id}.html`);
		await expect
			.poll(() => page.evaluate(() => typeof window.mountCopied))
			.toBe('function');
		const controls = page.locator(
			id === 'select-with-methods'
				? '#selection-controls'
				: '#presentation-controls',
		);
		await expect(controls).toBeHidden();
		await expect(controls).toHaveJSProperty('hidden', true);
		const host = page.locator('tabbed-interface');
		await expect
			.poll(() => host.evaluate((node) => node.layout))
			.not.toBeNull();
		if (id === 'select-with-methods') {
			await host.getByRole('tab', { name: 'Panel C', exact: true }).click();
			await expect
				.poll(() => host.evaluate((node) => node.activeIndex))
				.toBe(2);
		}
		await page.evaluate(() => window.mountCopied());
		await expect(controls).toBeVisible();
		await expect
			.poll(() => host.evaluate((node) => node.layout))
			.not.toBeNull();
		if (id === 'select-with-methods') {
			await expect(page.locator('#programmatic-output')).toHaveText(
				'Current tab: 2',
			);
			await page.getByRole('button', { name: 'First', exact: true }).click();
			await page.getByRole('button', { name: 'Next', exact: true }).focus();
			await page.keyboard.press('Enter');
			await expect(page.locator('#programmatic-output')).toHaveText(
				'Current tab: 1',
			);
		} else {
			await page.getByLabel('View sections').selectOption('linear');
			await expect
				.poll(() => host.evaluate((node) => node.layout))
				.toBe('linear');
		}
		await page.evaluate(() => window.disposeCopied());
		await expect(controls).toHaveJSProperty('hidden', true);
		await expect(controls).toBeHidden();
		expect(await controls.evaluate((node) => node.isConnected)).toBe(true);
		if (id === 'select-with-methods') {
			await host.getByRole('tab', { name: 'Panel C', exact: true }).click();
			await expect
				.poll(() => host.evaluate((node) => node.activeIndex))
				.toBe(2);
			await page.evaluate(() => window.mountCopied());
			await expect(controls).toBeVisible();
			await expect(page.locator('#programmatic-output')).toHaveText(
				'Current tab: 2',
			);
			await page.evaluate(() => window.disposeCopied());
			await expect(controls).toBeHidden();
		}
		expect(errors).toEqual([]);
	});
}

async function open(page, id) {
	await page.goto(storyUrl(id));
	const host = page.locator('.example tabbed-interface');
	await expect(host).toBeVisible();
	await expect.poll(() => host.evaluate((node) => node.layout)).not.toBeNull();
	await waitForStoryReady(page, storyId(id));
	return host;
}

for (const example of examples) {
	test(`installed catalog renders ${example.id}`, async ({ page }) => {
		const host = await open(page, example.id);
		await expect(host).toHaveCount(1);
		await expect(page.locator('.example')).toHaveAttribute(
			'aria-label',
			example.labels.live,
		);
		const authoredParagraphs = await page.evaluate((html) => {
			const parsed = new DOMParser().parseFromString(html, 'text/html');
			return [...parsed.querySelectorAll('tabbed-interface p')].map(
				(node) => node.textContent,
			);
		}, example.html);
		expect(await host.locator('p').allTextContents()).toEqual(
			authoredParagraphs,
		);
		await expect(page.locator('.example-source')).toHaveCount(0);
		await page.goto(
			`/?path=/story/${storyId(example.id)}&globals=a11y.manual:!true`,
		);
		await expect(
			page
				.frameLocator('#storybook-preview-iframe')
				.locator('.example tabbed-interface'),
		).toBeVisible();
		await waitForStoryReady(page.frameLocator('#storybook-preview-iframe'), storyId(example.id));
		await page.getByRole('tab', { name: 'Code', exact: true }).click();
		const code = page.getByRole('tabpanel', { name: 'Code', exact: true });
		for (const source of example.sources) {
			await expect(code).toContainText(source.code);
		}
		await expect(code).not.toContainText('<mark>');
	});
}

test('indexes exactly the thirteen eligible catalog stories', async ({
	request,
}) => {
	const response = await request.get('/index.json');
	expect(response.ok()).toBe(true);
	const { entries } = await response.json();
	expect(
		Object.values(entries)
			.filter(
				(entry) => entry.title === 'Tabbed Interface' && entry.type === 'story',
			)
			.map((entry) => entry.id)
			.sort(),
	).toEqual(examples.map((example) => storyId(example.id)).sort());
	expect(entries[storyId('esm-class-import')]).toBeUndefined();
	expect(entries[storyId('unpkg-registration')]).toBeUndefined();
});

test('manual keyboard selection retains native tabs focus and panel state', async ({
	page,
}) => {
	const host = await open(page, 'basic-use');
	const tabs = host.getByRole('tab');
	await expect(tabs).toHaveCount(3);
	await tabs.first().focus();
	await page.keyboard.press('ArrowRight');
	await expect(tabs.nth(1)).toBeFocused();
	await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('Enter');
	await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
	await expect(host.getByRole('tabpanel')).toHaveCount(1);
	await page.keyboard.press('End');
	await expect(tabs.last()).toBeFocused();
	await page.keyboard.press('Space');
	await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
	await page.keyboard.press('Home');
	await expect(tabs.first()).toBeFocused();
});

test('initial selection, short labels, headings and activation preserve authored settings', async ({
	page,
}) => {
	let host = await open(page, 'initial-selection');
	await expect(host.getByRole('tab', { selected: true })).toHaveText('By bus');
	host = await open(page, 'short-labels');
	await expect(host.getByRole('tab')).toHaveText(['Hours', 'Travel', 'Access']);
	await expect(
		host.getByRole('heading', { name: 'Hours and admission prices' }),
	).toBeVisible();
	host = await open(page, 'visible-headings');
	await expect(
		host.getByRole('heading', { name: 'Current exhibition' }),
	).toBeVisible();
	host = await open(page, 'activate-on-focus');
	const tabs = host.getByRole('tab');
	await tabs.first().focus();
	await page.keyboard.press('ArrowRight');
	await expect(tabs.last()).toBeFocused();
	await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
	host = await open(page, 'tabs-after-content');
	await expect
		.poll(() =>
			host.evaluate((node) => {
				const list = node.shadowRoot.querySelector('[data-tablist]');
				const panel = node.shadowRoot.querySelector('[data-panel]');
				return (
					panel.getBoundingClientRect().bottom <=
					list.getBoundingClientRect().top + 1
				);
			}),
		)
		.toBe(true);
});

test('fragment links select the requested section', async ({ page }) => {
	const host = await open(page, 'link-to-sections');
	await page.getByRole('link', { name: 'Jump to End' }).focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/#hash-end$/);
	await expect(host.getByRole('tab', { selected: true })).toHaveText('End');
	await expect(
		host.getByText('Finish in the courtyard.', { exact: true }),
	).toBeVisible();
	await expect(
		host.getByText('Begin your visit in the entrance hall.', { exact: true }),
	).toBeHidden();
});

test('programmatic controls and selection events run shipped behavior modules', async ({
	page,
}) => {
	let host = await open(page, 'select-with-methods');
	await expect(
		page.getByRole('button', { name: 'Next', exact: true }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Last', exact: true }).click();
	await expect(host.getByRole('tab', { selected: true })).toHaveText('Panel D');
	await expect(page.locator('#programmatic-output')).toHaveText(
		'Current tab: 3',
	);
	await page.getByRole('button', { name: 'Previous', exact: true }).click();
	await expect(page.locator('#programmatic-output')).toHaveText(
		'Current tab: 2',
	);
	await page.getByRole('button', { name: 'First', exact: true }).click();
	await expect(page.locator('#programmatic-output')).toHaveText(
		'Current tab: 0',
	);
	await page.getByRole('button', { name: 'Next', exact: true }).click();
	await expect(page.locator('#programmatic-output')).toHaveText(
		'Current tab: 1',
	);
	host = await open(page, 'selection-events');
	await host.getByRole('tab', { name: 'Details', exact: true }).click();
	const selected = host.getByRole('tab', { selected: true });
	await expect(page.locator('#event-output')).toHaveText(
		`Tab changed: index=1, tabId=${await selected.getAttribute('id')}, tabpanelId=${await selected.getAttribute('aria-controls')}`,
	);
});

test('presentation switching preserves the input node and entered draft', async ({
	page,
}) => {
	const host = await open(page, 'presentation-control');
	const mode = page.getByLabel('View sections');
	await expect(mode).toBeVisible();
	await mode.selectOption('tabs');
	await host.getByRole('tab', { name: 'Delivery', exact: true }).click();
	const input = page.getByRole('textbox', { name: 'Delivery note' });
	await input.fill('Leave the notebooks by the door');
	await input.evaluate((node) => {
		window.savedDraftInput = node;
	});
	for (const presentation of ['linear', 'tabs', 'auto']) {
		await mode.selectOption(presentation);
		await expect
			.poll(() => host.evaluate((node) => node.presentation))
			.toBe(presentation);
		await expect(input).toHaveValue('Leave the notebooks by the door');
		expect(
			await input.evaluate((node) => node === window.savedDraftInput),
		).toBe(true);
	}
});

test('rendered fit settles at narrow widths without horizontal page overflow', async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	const host = await open(page, 'rendered-fit');
	await expect.poll(() => host.evaluate((node) => node.layout)).toBe('linear');
	for (const text of [
		'Keep the original headings and content useful without scripts.',
		'Plan names, keyboard operation, and focus together.',
		'Allow room for translated labels.',
		'Check the content at wide and narrow widths.',
	]) {
		await expect(host.getByText(text, { exact: true })).toBeVisible();
	}
	await expect
		.poll(() =>
			page.evaluate(
				() => document.documentElement.scrollWidth <= window.innerWidth,
			),
		)
		.toBe(true);
});

test('authored pill and underline styles apply to the real generated controls', async ({
	page,
}) => {
	let host = await open(page, 'pill-tabs');
	let tab = host.getByRole('tab', { selected: true });
	await expect(tab).toHaveCSS('border-radius', '999px');
	host = await open(page, 'underlined-tabs');
	tab = host.getByRole('tab', { selected: true });
	await expect(tab).toHaveCSS('border-bottom-style', 'solid');
	await expect(tab).toHaveCSS('border-bottom-width', '2px');
});

test('native Code shows authored HTML, CSS and module setup rather than enhanced DOM', async ({
	page,
}) => {
	await page.goto(
		`/?path=/story/${storyId('presentation-control')}&globals=a11y.manual:!true`,
	);
	const preview = page.frameLocator('#storybook-preview-iframe');
	await expect(preview.getByLabel('View sections')).toBeVisible();
	await page.getByRole('tab', { name: 'Code', exact: true }).click();
	const code = page.getByRole('tabpanel', { name: 'Code', exact: true });
	await expect(code).toContainText(
		'<tabbed-interface id="presentation-example"',
	);
	await expect(code).toContainText('<style>');
	await expect(code).toContainText('<script type="module">');
	await expect(code).toContainText('mount(document);');
	await expect(code).not.toContainText('role="tablist"');
	await expect(code).not.toContainText('<mark>');
});

test('generated Docs routes API information to the installed selected CEM', async ({
	page,
}) => {
	const manifest = JSON.parse(readFileSync(`${root}custom-elements.json`));
	const declaration = manifest.modules
		.flatMap((module) => module.declarations ?? [])
		.find((entry) => entry.tagName === 'tabbed-interface');
	const presentation = declaration.attributes.find(
		(member) => member.name === 'presentation',
	);
	await page.goto(
		'/?path=/docs/tabbed-interface--docs&globals=a11y.manual:!true',
	);
	const docs = page.frameLocator('#storybook-preview-iframe');
	const table = docs.getByRole('table').first();
	const row = table
		.getByRole('row')
		.filter({
			has: page.getByRole('cell', { name: 'presentation', exact: true }),
		})
		.filter({ hasText: presentation.description });
	await expect(row).toBeVisible({ timeout: 15_000 });
	await expect(row).toContainText(presentation.description);
	await expect(
		table.getByRole('cell', { name: 'tabbed-interface:change', exact: true }),
	).toBeVisible();
	await expect(row.getByRole('combobox')).toHaveCount(0);
});

for (const [id, selector] of [
	['selection-events', '#event-demo'],
	['select-with-methods', '#programmatic-demo'],
	['presentation-control', '#presentation-example'],
]) {
	test(`root-scoped ${id} behavior cleans up on Storybook remount`, async ({
		page,
	}) => {
		await page.goto(`/?path=/story/${storyId(id)}&globals=a11y.manual:!true`);
		const preview = page.frameLocator('#storybook-preview-iframe');
		await expect(preview.locator(selector)).toBeVisible();
		await expect(
			page.getByRole('progressbar', { name: 'Content is loading...' }),
		).toBeHidden();
		await expect
			.poll(() => preview.locator(selector).evaluate((node) => node.layout))
			.not.toBeNull();
		await waitForStoryReady(preview, storyId(id));
		if (id !== 'selection-events') {
			await expect(
				preview.locator(
					id === 'select-with-methods'
						? '#selection-controls'
						: '#presentation-controls',
				),
			).toBeVisible();
		}
		await preview.locator('body').evaluate((body, selector) => {
			const host = body.querySelector(selector);
			window.previousTabsExample = {
				host,
				output: body.querySelector('.output'),
				controls: body.querySelector(
					'#selection-controls, #presentation-controls',
				),
				mode: body.querySelector('#presentation-mode'),
				last: body.querySelector('button[data-action=last]'),
			};
		}, selector);
		await preview.locator('body').evaluate((body, id) => {
			window.__STORYBOOK_ADDONS_CHANNEL__.emit('forceRemount', { storyId: id });
		}, storyId(id));
		await expect
			.poll(() =>
				preview
					.locator(selector)
					.evaluate((node) => Boolean(window.previousTabsExample) && node !== window.previousTabsExample.host),
			)
			.toBe(true);
		const receipt = await preview.locator('body').evaluate((body, id) => {
			const old = window.previousTabsExample;
			const text = old.output?.textContent;
			if (old.mode) {
				old.mode.value = 'linear';
				old.mode.dispatchEvent(new Event('change'));
			}
			let calls = 0;
			if (old.last) {
				old.host.last = () => {
					calls++;
				};
				old.last.click();
			}
			old.host.dispatchEvent(
				new CustomEvent('tabbed-interface:change', {
					detail: { tabIndex: 99, tabId: 'stale', tabpanelId: 'stale' },
				}),
			);
			return {
				detached: !old.host.isConnected,
				outputUnchanged: old.output?.textContent === text,
				controlsRestored: !old.controls || old.controls.hidden,
				methodListenerRemoved: calls === 0,
				presentationListenerRemoved:
					!old.mode || old.host.presentation !== 'linear',
			};
		}, id);
		expect(receipt).toEqual({
			detached: true,
			outputUnchanged: true,
			controlsRestored: true,
			methodListenerRemoved: true,
			presentationListenerRemoved: true,
		});
		if (id === 'selection-events') {
			await preview.getByRole('tab', { name: 'Details', exact: true }).click();
			await expect(preview.locator('#event-output')).toContainText('index=1');
		} else if (id === 'select-with-methods') {
			await preview.getByRole('button', { name: 'Last', exact: true }).click();
			await expect(preview.locator('#programmatic-output')).toHaveText(
				'Current tab: 3',
			);
		} else {
			await preview.getByLabel('View sections').selectOption('linear');
			await expect
				.poll(() => preview.locator(selector).evaluate((node) => node.layout))
				.toBe('linear');
		}
	});
}
