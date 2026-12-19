import { html } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { fn } from 'storybook/test';
import preview from '../.storybook/preview.js';
import {
	cityHandler,
	setupCityApi,
	suggestions,
	suggestionsSource,
} from './suggestions.js';
import { componentDocs } from './workbench.js';

let playgroundArgs;

const meta = preview.meta({
	id: 'forms-dynamic-datalist',
	title: 'Component examples/Dynamic datalist',
	component: 'dynamic-datalist',
	tags: ['!autodocs'],
	parameters: {
		controls: {
			include: ['language', 'value', 'queryKey', 'bootstrap', 'scenario'],
		},
		docs: {
			description: {
				component: componentDocs(
					'dynamic-datalist',
					`A native text input with an authored datalist. The browser owns its suggestion popup.

Enter \`br\` for Bristol and Brussels. Choose a suggestion, or keep typing your own city. Requests use a local mock; the loading, result, and error messages belong to this example, not the component.

Use this Playground to adjust configuration. The other examples come from the component's published demo catalog.`,
				),
			},
			source: {
				transform: (_, context) => suggestionsSource(context.id, context.args),
			},
		},
	},
	argTypes: {
		language: {
			control: 'select',
			options: ['en', 'ar'],
			table: { category: 'Example setup' },
		},
		value: { control: 'text', table: { category: 'Example setup' } },
		queryKey: { control: 'text', table: { category: 'Example setup' } },
		scenario: {
			control: 'select',
			options: ['success', 'slow', 'empty', 'failure'],
			table: { category: 'Example setup' },
		},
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
		scenario: 'success',
	},
	async beforeEach(context) {
		const cleanup = await setupCityApi(context);
		context.msw.use(
			cityHandler(() => ({
				key: playgroundArgs.queryKey || 'query',
				language: playgroundArgs.language,
				wait: playgroundArgs.scenario === 'slow' ? 1500 : 200,
				empty: playgroundArgs.scenario === 'empty',
				fail: playgroundArgs.scenario === 'failure',
			})),
		);
		return cleanup;
	},
	render: (args, context) => {
		playgroundArgs = args;
		return html`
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
					${keyed(args.bootstrap, suggestions({ id: context.id, ...args }))}
				</section>
			</main>
		`;
	},
});

export const Suggestions = meta.story({ name: 'Playground' });

export default meta;
