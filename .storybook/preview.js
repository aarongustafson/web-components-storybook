import { definePreview } from '@storybook/web-components-vite';
import addonDocs from '@storybook/addon-docs';
import addonA11y from '@storybook/addon-a11y';
import addonMsw from 'msw-storybook-addon';
import { setupWorker } from 'msw/browser';
import DocsPage from './DocsPage.mdx';
import '../stories/workbench.css';

export default definePreview({
	addons: [
		addonDocs(),
		addonA11y(),
		addonMsw(async () => {
			const worker = setupWorker();
			await worker.start({
				quiet: true,
				serviceWorker: {
					url: new URL('./mockServiceWorker.js', window.location.href).href,
				},
				onUnhandledRequest(request, print) {
					if (new URL(request.url).pathname.includes('/api/')) {
						print.error();
					}
				},
			});
			return worker;
		}),
	],
	parameters: {
		layout: 'fullscreen',
		controls: { expanded: true },
		docs: {
			page: DocsPage,
			codePanel: true,
			source: { type: 'dynamic', language: 'html' },
			story: { inline: false, height: '420px' },
		},
		a11y: { context: '.workbench' },
		options: {
			storySort: {
				order: ['Introduction', 'Forms', 'Navigation', 'Combinations'],
			},
		},
	},
});
