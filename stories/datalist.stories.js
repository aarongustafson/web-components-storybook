import { html } from 'lit';
import { fn } from 'storybook/test';
import preview from '../.storybook/preview.js';
import { cityHandler, suggestions, suggestionsSource } from './suggestions.js';
import { workbench } from './workbench.js';

const meta = preview.meta({
	title: 'Forms/Dynamic datalist',
	component: 'dynamic-datalist',
	tags: ['autodocs'],
	parameters: {
		controls: { disable: true },
		docs: {
			description: {
				component:
					'A native text input with an authored datalist. The browser owns its suggestion popup. These stories mock the endpoint locally and add their own loading, result, and error messages.',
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
	render: (args, context) =>
		workbench(
			{
				category: 'Forms',
				title: 'A suggestion. Not a constraint.',
				description:
					'Help people find a city while leaving them free to enter the answer they need.',
				component: 'dynamic-datalist',
			},
			html`
				<section class="example" aria-label="Live example">
					${suggestions({ id: context.id, ...args })}
				</section>
				<aside class="reading-note" aria-label="What to try">
					<h2>Let the browser help</h2>
					<p>
						Enter <kbd>br</kbd> for Bristol and Brussels. Choose a native
						suggestion, or keep typing your own city. Requests use a local mock;
						the loading and error messages belong to this example, not the
						component.
					</p>
					<p>
						Try Slow response, No matches, and Request failure in the sidebar.
						The failure story keeps the authored suggestions and the text you
						entered.
					</p>
				</aside>
			`,
		),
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
