import { html } from 'lit';
import { fn } from 'storybook/test';
import '@aarongustafson/tabbed-interface/define.js';
import preview from '../.storybook/preview.js';
import { workbench } from './workbench.js';

const meta = preview.meta({
	title: 'Navigation/Tabbed interface',
	component: 'tabbed-interface',
	tags: ['autodocs'],
	parameters: {
		controls: {
			include: ['presentation', 'showHeaders', 'autoActivate', 'defaultTab'],
		},
		docs: {
			description: {
				component:
					'Direct-child headings define the sections. Automatic presentation shows tabs only when they fit; linear presentation keeps all sections visible without moving authored content.',
			},
			source: {
				transform: (_, { args }) => `<tabbed-interface
  presentation="${args.presentation}"
  default-tab="${args.defaultTab}"${args.showHeaders ? '\n  show-headers' : ''}${args.autoActivate ? '\n  auto-activate' : ''}
>
  <h2>The workshop</h2>
  <p>Build a useful form with native HTML, then add a little enhancement.</p>
  <h2>Getting here</h2>
  <p>The studio is opposite Central Station. Step-free access is on Garden Street.</p>
  <h2>What to bring</h2>
  <p>A laptop is helpful, but paper sketches are welcome too.</p>
</tabbed-interface>

<script type="module">
  import '@aarongustafson/tabbed-interface/define.js';
</script>`,
			},
		},
	},
	argTypes: {
		presentation: {
			control: 'select',
			options: ['auto', 'tabs', 'linear'],
		},
		showHeaders: { control: 'boolean' },
		autoActivate: { control: 'boolean' },
		defaultTab: {
			control: 'select',
			options: ['0', '1', '2'],
			description: 'Zero-based opening section.',
		},
		layout: { control: false, table: { readonly: true } },
	},
	args: {
		presentation: 'auto',
		showHeaders: false,
		autoActivate: false,
		defaultTab: '0',
		onChange: fn(),
	},
	render: (args) =>
		workbench(
			{
				category: 'Navigation',
				title: 'Headings first. Tabs when they fit.',
				description:
					'Give a few related sections a home, without hiding their structure from the markup.',
				component: 'tabbed-interface',
			},
			html`
				<section class="example" aria-label="Live example">
					<tabbed-interface
						presentation=${args.presentation}
						default-tab=${args.defaultTab}
						?show-headers=${args.showHeaders}
						?auto-activate=${args.autoActivate}
						@tabbed-interface:change=${args.onChange}
					>
						<h2>The workshop</h2>
						<p>
							Build a useful form with native HTML, then add a little
							enhancement.
						</p>
						<h2>Getting here</h2>
						<p>
							The studio is opposite Central Station. Step-free access is on
							Garden Street.
						</p>
						<h2>What to bring</h2>
						<p>A laptop is helpful, but paper sketches are welcome too.</p>
					</tabbed-interface>
				</section>
				<aside class="reading-note" aria-label="What to try">
					<h2>Follow the keyboard</h2>
					<p>
						Focus a tab, then use the arrow keys to move between tabs. Press
						Enter or Space to select one. Enable
						<code>autoActivate</code> in Controls to select a tab as it receives
						focus.
					</p>
					<p>
						Choose <code>linear</code> to read all sections at once. This uses
						the component's presentation API; it is not a no-JavaScript
						simulation.
					</p>
				</aside>
			`,
		),
});

export const Default = meta.story({});
export const Linear = meta.story({ args: { presentation: 'linear' } });
export const AutomaticActivation = meta.story({
	args: { autoActivate: true, showHeaders: true },
});

export default meta;
