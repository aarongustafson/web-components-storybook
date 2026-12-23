import { html, render } from 'lit';
import { createExampleRenderer } from '../../adapter/component-examples.js';

customElements.define(
	'initial-feedback-fixture',
	class extends HTMLElement {
		connectedCallback() {
			queueMicrotask(() =>
				this.dispatchEvent(new CustomEvent('initial-error', { bubbles: true })),
			);
		}
	},
);
const counts = { prepared: 0, mounted: 0, released: 0, unmounted: 0 };
const renderers = ['First', 'Second', 'Pending'].map((name) =>
	createExampleRenderer(
		{
			lang: 'en',
			dir: 'ltr',
			labels: { live: name },
			html: `<initial-feedback-fixture><label>${name}<input value="Keep draft"></label><p role="status"></p></initial-feedback-fixture>`,
			styles: '',
		},
		'',
		(root) => {
			if (!root.querySelector('input')) throw new Error('Mount needs children');
			counts.mounted++;
			return () => counts.unmounted++;
		},
		(root) => {
			counts.prepared++;
			const report = (event) => {
				event.target.querySelector('[role="status"]').textContent =
					'Initial restore unavailable.';
			};
			root.addEventListener('initial-error', report);
			return () => {
				counts.released++;
				root.removeEventListener('initial-error', report);
			};
		},
	),
);
const containers = renderers.map(() => {
	const root = document.createElement('div');
	document.body.append(root);
	return root;
});
render(renderers[0].render(), containers[0]);
render(renderers[1].render(), containers[1]);
window.lifecycle = {
	counts,
	disposeFirst() {
		renderers[0].dispose();
	},
	remountFirst() {
		render(html``, containers[0]);
		render(renderers[0].render(), containers[0]);
	},
	cancelPending() {
		render(renderers[2].render(), containers[2]);
		render(html``, containers[2]);
	},
};
