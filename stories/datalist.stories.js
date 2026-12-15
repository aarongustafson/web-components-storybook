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

The alternatives load initial suggestions with \`bootstrap\`, change the query parameter with \`key\`, and start from an existing value. They also show delayed responses, no matches, and request failures. A failed request keeps the authored suggestions and the text you entered. The translated example comes last.`,
				),
			},
			source: {
				transform: (_, context) => suggestionsSource(context.id, context.args),
			},
		},
	},
	argTypes: {
		language: { control: false, table: { disable: true } },
		value: { control: false, table: { disable: true } },
		queryKey: { control: false, table: { disable: true } },
		onUpdate: { control: false, table: { disable: true } },
		onError: { control: false, table: { disable: true } },
	},
	args: {
		onUpdate: fn(),
		onError: fn(),
		language: 'en',
		bootstrap: false,
		queryKey: 'query',
		value: '',
	},
	beforeEach({ msw }) {
		msw.use(cityHandler());
	},
	render: (args, context) => html`
		<main
			class="workbench component-story"
			aria-label="Dynamic datalist example"
		>
			<section
				class="example"
				aria-label=${args.language === 'ar' ? 'مثال تفاعلي' : 'Live example'}
				lang=${args.language}
				dir=${args.language === 'ar' ? 'rtl' : 'ltr'}
			>
				${suggestions({ id: context.id, ...args })}
			</section>
		</main>
	`,
});

export const Suggestions = meta.story({});
export const BootstrapSuggestions = meta.story({
	args: { bootstrap: true },
	parameters: {
		docs: {
			description: {
				story:
					'The `bootstrap` attribute requests initial options without a query. Typing then narrows the suggestions as usual.',
			},
		},
	},
});
export const CustomQueryKey = meta.story({
	args: { queryKey: 'search' },
	beforeEach({ msw }) {
		msw.use(cityHandler({ key: 'search' }));
	},
	parameters: {
		docs: {
			description: {
				story:
					'Set `key="search"` when the endpoint expects `?search=…` rather than `?query=…`.',
			},
		},
	},
});
export const PrefilledInput = meta.story({
	args: { value: 'London' },
	parameters: {
		docs: {
			description: {
				story:
					'An existing value stays editable. Replace it with “br” to request a fresh set of suggestions.',
			},
		},
	},
});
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
export const ArabicLabels = meta.story({
	args: { language: 'ar' },
	beforeEach({ msw }) {
		msw.use(cityHandler({ language: 'ar' }));
	},
	parameters: {
		docs: {
			description: {
				story:
					'Arabic labels, instructions, status messages, and suggestion data in right-to-left layout. The browser still owns the native suggestion popup.',
			},
		},
	},
});

export default meta;
