import { html } from 'lit';
import { fn } from 'storybook/test';
import '@aarongustafson/tabbed-interface/define.js';
import preview from '../.storybook/preview.js';
import { componentDocs, escapeAttribute } from './workbench.js';
import manifest from '@aarongustafson/tabbed-interface/custom-elements.json';

const declaration = manifest.modules
	.flatMap((module) => module.declarations ?? [])
	.find((entry) => entry.tagName === 'tabbed-interface');
if (!declaration) {
	throw new Error('The selected manifest does not describe tabbed-interface.');
}

// Storybook 11 uses "-part" arg keys; distinguish styling hooks from settings.
const cssPartArgTypes = Object.fromEntries(
	(declaration.cssParts ?? []).map((part) => [
		`${part.name}-part`,
		{
			name: `::part(${part.name})`,
			description: part.description,
			control: false,
			table: {
				category: 'css shadow parts',
				type: { summary: 'CSS shadow part' },
			},
		},
	]),
);

function sections(args) {
	if (args.language === 'ar') {
		return [
			['workshop', 'ورشة العمل', 'ابدأ بنموذج HTML ثم أضف التحسينات تدريجيا.'],
			[
				'location',
				'الوصول إلى المكان',
				'يقع الاستوديو مقابل المحطة المركزية. المدخل الميسر في شارع الحديقة.',
			],
			['equipment', 'ما الذي تحضره', 'يمكنك إحضار حاسوب محمول أو دفتر للرسم.'],
		];
	}
	return [
		[
			'workshop',
			args.longLabels ? 'What to expect from the workshop' : 'The workshop',
			'Build a useful form with native HTML, then add a little enhancement.',
		],
		[
			'location',
			args.longLabels ? 'Planning your journey to the studio' : 'Getting here',
			'The studio is opposite Central Station. Step-free access is on Garden Street.',
		],
		[
			'equipment',
			args.longLabels ? 'What to bring along on the day' : 'What to bring',
			'A laptop is helpful, but paper sketches are welcome too.',
		],
	];
}

function defaultSection(args, id) {
	return args.defaultTab === 'location' ? `${id}-location` : args.defaultTab;
}

const meta = preview.meta({
	id: 'navigation-tabbed-interface',
	title: 'Component examples/Tabbed interface',
	component: 'tabbed-interface',
	tags: ['!autodocs'],
	parameters: {
		controls: {
			include: [
				'presentation',
				'showHeaders',
				'autoActivate',
				'defaultTab',
				'tablistAfter',
				'language',
				'longLabels',
				'layout',
				'tabbed-interface:change',
			],
		},
		docs: {
			description: {
				component: componentDocs(
					'tabbed-interface',
					`Direct-child headings define the sections. Automatic presentation shows tabs only when they fit; linear presentation keeps all sections visible without moving authored content.

Focus a tab, then use the arrow keys to move between tabs. Press Enter or Space to select one. Enable \`autoActivate\` in Controls to select a tab as it receives focus.

Choose \`linear\` to read all sections at once. This uses the component's presentation API; it is not a no-JavaScript simulation.

Use this Playground to adjust configuration. The other examples come from the component's published demo catalog.`,
				),
			},
			source: {
				transform: (_, { args, id }) => `<tabbed-interface
${args.longLabels ? '  class="responsive-tabs"\n' : ''}  presentation="${args.presentation}"
  default-tab="${escapeAttribute(defaultSection(args, id))}"${args.showHeaders ? '\n  show-headers' : ''}${args.autoActivate ? '\n  auto-activate' : ''}${args.tablistAfter ? '\n  tablist-after' : ''}
>
${sections(args)
	.map(
		([key, title, text]) =>
			`  <h2 id="${id}-${key}">${title}</h2>\n  <p>${text}</p>`,
	)
	.join('\n')}
</tabbed-interface>
${
	args.longLabels
		? `
<style>
  .responsive-tabs::part(tab) { white-space: nowrap; }
</style>
`
		: ''
}

<script type="module">
  import '@aarongustafson/tabbed-interface/define.js';
</script>`,
			},
		},
	},
	argTypes: {
		...cssPartArgTypes,
		presentation: {
			control: 'select',
			options: ['auto', 'tabs', 'linear'],
		},
		showHeaders: { control: 'boolean' },
		autoActivate: { control: 'boolean' },
		tablistAfter: { control: 'boolean' },
		defaultTab: {
			control: 'select',
			options: ['0', '1', '2', 'location'],
			description: 'Zero-based opening section, or the location heading ID.',
		},
		layout: { control: false, table: { readonly: true } },
		language: {
			control: 'select',
			options: ['en', 'ar'],
			description: "The surrounding example's language and translated content.",
			table: { category: 'Example setup' },
		},
		longLabels: {
			control: 'boolean',
			description: 'Use longer authored headings and single-line tab styling.',
			table: { category: 'Example setup' },
		},
		onChange: { control: false, table: { disable: true } },
		'tabbed-interface:change-event': {
			name: 'tabbed-interface:change',
			control: false,
		},
	},
	args: {
		presentation: 'auto',
		showHeaders: false,
		autoActivate: false,
		defaultTab: '0',
		tablistAfter: false,
		language: 'en',
		longLabels: false,
		onChange: fn(),
	},
	render: (args, { id }) => html`
		<main
			class="workbench component-story"
			aria-label="Tabbed interface example"
		>
			<section
				class="example"
				aria-label=${args.language === 'ar' ? 'مثال تفاعلي' : 'Live example'}
				lang=${args.language}
				dir=${args.language === 'ar' ? 'rtl' : 'ltr'}
			>
				<tabbed-interface
					class=${args.longLabels ? 'responsive-tabs' : ''}
					presentation=${args.presentation}
					default-tab=${defaultSection(args, id)}
					?tablist-after=${args.tablistAfter}
					?show-headers=${args.showHeaders}
					?auto-activate=${args.autoActivate}
					@tabbed-interface:change=${args.onChange}
				>
					${sections(args).map(
						([key, title, text]) =>
							html`<h2 id="${id}-${key}">${title}</h2>
								<p>${text}</p>`,
					)}
				</tabbed-interface>
			</section>
		</main>
	`,
});

export const Default = meta.story({ name: 'Playground' });

export default meta;
