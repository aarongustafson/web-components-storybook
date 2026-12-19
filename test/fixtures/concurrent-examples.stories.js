import { html } from 'lit';
import preview from '../../.storybook/preview.js';
import '../../node_modules/@aarongustafson/dynamic-datalist/define.js';
import { mount } from '../../node_modules/@aarongustafson/dynamic-datalist/examples/event-handling/behavior.js';
import catalog from '../../node_modules/@aarongustafson/dynamic-datalist/examples/catalog.json';
import { createExampleRenderer } from '../../adapter/component-examples.js';

const renderers = ['bootstrap', 'basic-get'].map((id) =>
	createExampleRenderer(
		catalog.examples.find((example) => example.id === id),
		catalog.styles,
		mount,
	),
);
const meta = preview.meta({
	title: 'Artifact concurrent roots',
	tags: ['autodocs'],
});
const postExample = catalog.examples.find(
	(example) => example.id === 'post-request',
);
const postRenderer = createExampleRenderer(
	{
		...postExample,
		html: postExample.html.replace('method="post"', 'method="post" bootstrap'),
	},
	catalog.styles,
	(root) => {
		const release = mount(root);
		const previous = globalThis.fetch;
		const wrapper = (input, init) =>
			previous(
				new Request(
					typeof input === 'string' ? new URL(input, document.baseURI) : input,
					init,
				),
			);
		globalThis.fetch = wrapper;
		return () => {
			if (globalThis.fetch === wrapper) globalThis.fetch = previous;
			release();
		};
	},
);
export const PostBootstrap = meta.story({
	beforeEach: () => postRenderer.dispose,
	render: postRenderer.render,
});
export const Concurrent = meta.story({
	beforeEach: () => () => renderers.forEach((renderer) => renderer.dispose()),
	render: () => {
		window.assetRoots = {
			previous: globalThis.fetch,
			disposeFirst: renderers[0].dispose,
			disposeLast: renderers[1].dispose,
		};
		return html`${renderers[0].render()}${renderers[1].render()}`;
	},
});
export default meta;
