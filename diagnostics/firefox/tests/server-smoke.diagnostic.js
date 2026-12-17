import { expect, test } from '@playwright/test';
import { waitForStoryReady } from '../../../test/story-readiness.js';

const installed = process.env.FIREFOX_DIAGNOSTIC_MODE === 'installed';
const id = installed
	? 'tabbed-interface--visible-headings'
	: 'forms-maxlength-progress--default';
const iframe = `/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`;
const manager = `/?path=/story/${id}&globals=a11y.manual:!true`;

test(`diagnostic server serves and renders ${id} without a navigation transition`, async ({
	page,
	request,
}, info) => {
	const checks = [];
	for (const url of [
		'/',
		'/index.json',
		iframe,
		manager,
		'/mockServiceWorker.js',
	]) {
		const response = await request.get(url);
		checks.push({ url, status: response.status(), finalURL: response.url() });
		expect(response.status()).toBe(200);
		if (url === '/index.json') {
			expect((await response.json()).entries[id]).toBeDefined();
		}
		if (url === iframe) {
			expect(new URL(response.url()).pathname).toBe('/iframe.html');
			expect(response.headers()['content-type']).toContain('text/html');
		}
	}
	await page.goto(iframe);
	if (installed) {
		await expect(page.locator('.example tabbed-interface')).toBeVisible();
		await expect(
			page.getByRole('heading', { name: 'Current exhibition', exact: true }),
		).toBeVisible();
	} else {
		await expect(page.getByLabel('Short description')).toBeVisible({
			timeout: 15_000,
		});
	}
	await waitForStoryReady(page, id);
	await info.attach('server-readiness', {
		body: JSON.stringify(
			{ id, checks, sourceRenderPhase: 'finished' },
			null,
			2,
		),
		contentType: 'application/json',
	});
});
