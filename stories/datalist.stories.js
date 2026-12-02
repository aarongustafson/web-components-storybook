import { html } from 'lit';
import { fn } from 'storybook/test';
import preview from '../.storybook/preview.js';
import { cityHandler, suggestions, suggestionsSource } from './suggestions.js';
import { componentDocs } from './workbench.js';

const meta = preview.meta({
	title: 'Forms/Dynamic datalist',
	component: 'dynamic-datalist',
	tags: ['autodocs'],
	parameters: {
		controls: { disable: true },
		docs: {
			description: {
				component: componentDocs(
					'dynamic-datalist',
					`A native text input with an authored datalist. The browser owns its suggestion popup.

Enter \`br\` for Bristol and Brussels. Choose a suggestion, or keep typing your own city. Requests use a local mock; the loading, result, and error messages belong to this example, not the component.

The alternatives show delayed responses, no matches, and request failures. A failed request keeps the authored suggestions and the text you entered.`,
				),
			},
			source: {
				transform: (_, context) => suggestionsSource(context.id),
			},
		},
	},
	args: { onUpdate: fn(), onError: fn() },
	beforeEach({ msw }) {
		msw.use(cityHandler());
	},
	render: (args, context) => html`
		<main
			class="workbench component-story"
			aria-label="Dynamic datalist example"
		>
			<section class="example" aria-label="Live example">
				${suggestions({ id: context.id, ...args })}
			</section>
		</main>
	`,
});

export const Suggestions = meta.story({});
export const SlowResponse = meta.story({
	beforeEach({ msw }) {
		msw.use(cityHandler({ wait: 1500 }));
	},
});
export const NoMatches = meta.story({
	beforeEach({ msw }) {
		msw.use(cityHandler({ empty: true }));
	},
});
export const RequestFailure = meta.story({
	beforeEach({ msw }) {
		msw.use(cityHandler({ fail: true }));
	},
});

export default meta;
