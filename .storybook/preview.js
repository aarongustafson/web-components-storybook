import { definePreview } from '@storybook/web-components-vite';
import addonDocs from '@storybook/addon-docs';
import addonA11y from '@storybook/addon-a11y';
import { html } from 'lit';
import DocsPage from './DocsPage.mdx';
import DocsContainer from './DocsContainer.jsx';
import theme, { previewColorScheme } from './theme.js';
import '../stories/workbench.css';

export default definePreview({
	addons: [addonDocs(), addonA11y()],
	decorators: [
		(story, { globals }) => {
			const scheme =
				previewColorScheme(globals.backgrounds?.value) ?? 'inherit';
			return html`
				<div
					style="color-scheme: ${scheme}; color: CanvasText; background: Canvas"
				>
					${story()}
				</div>
			`;
		},
	],
	parameters: {
		layout: 'fullscreen',
		controls: { expanded: true },
		docs: {
			theme,
			container: DocsContainer,
			page: DocsPage,
			codePanel: true,
			source: { type: 'dynamic', language: 'html' },
			story: { inline: false, height: '420px' },
		},
		a11y: { context: '.workbench' },
		options: {
			storySort: {
				order: [
					'Introduction',
					'Component examples',
					'Forms',
					'Navigation',
					'Content',
					'Combinations',
				],
			},
		},
	},
});
