import { html } from 'lit';
import { fn } from 'storybook/test';
import '@aarongustafson/tabbed-interface/define.js';
import '@aarongustafson/form-maxlength-progress/define.js';
import preview from '../.storybook/preview.js';
import { cityHandler, setupCityApi, suggestions } from './suggestions.js';
import { workbench } from './workbench.js';

const meta = preview.meta({
	title: 'Combinations/Event proposal',
	parameters: {
		controls: { disable: true },
		docs: {
			source: {
				code: `<form>
  <tabbed-interface>
    <h2>Session</h2>
    <label for="session-title">Session title</label>
    <input id="session-title" name="title" />
    <label for="session-description">Short description</label>
    <textarea id="session-description" name="description" maxlength="120"></textarea>
    <form-maxlength-progress for="session-description"></form-maxlength-progress>

    <h2>Location</h2>
    <dynamic-datalist endpoint="./api/cities">
      <label for="session-city">City</label>
      <input id="session-city" name="city" list="session-cities" />
      <datalist id="session-cities">
        <option>Bristol</option>
        <option>London</option>
      </datalist>
    </dynamic-datalist>
  </tabbed-interface>
  <button type="reset">Reset proposal</button>
</form>

<script type="module">
  import '@aarongustafson/tabbed-interface/define.js';
  import '@aarongustafson/form-maxlength-progress/define.js';
  import '@aarongustafson/dynamic-datalist/define.js';
</script>`,
			},
		},
	},
	args: {
		onChange: fn(),
		onNotification: fn(),
		onUpdate: fn(),
		onError: fn(),
	},
	async beforeEach(context) {
		const cleanup = await setupCityApi(context);
		context.msw.use(cityHandler());
		return cleanup;
	},
	render: (args, { id }) =>
		workbench(
			{
				category: 'Better together',
				title: 'Make a little room for an idea.',
				description:
					'An event proposal with ordinary fields, a character count, and a little help finding its location.',
			},
			html`
				<form class="example" aria-label="Event proposal">
					<tabbed-interface @tabbed-interface:change=${args.onChange}>
						<h2>Session</h2>
						<div class="field">
							<label for="${id}-title">Session title</label>
							<input id="${id}-title" name="title" />
						</div>
						<div class="field">
							<label for="${id}-description">Short description</label>
							<textarea
								id="${id}-description"
								name="description"
								maxlength="120"
								rows="4"
							></textarea>
							<form-maxlength-progress
								for="${id}-description"
								@form-maxlength-progress:notification=${args.onNotification}
							></form-maxlength-progress>
						</div>
						<h2>Location</h2>
						${suggestions({ id, onUpdate: args.onUpdate, onError: args.onError })}
					</tabbed-interface>
					<div class="form-actions">
						<button type="reset">Reset proposal</button>
					</div>
				</form>
				<aside class="reading-note" aria-label="About this combination">
					<h2>Independent components. Shared HTML.</h2>
					<p>
						Write a title and description, choose Location, and come back. The
						tabs keep the same form fields connected, so the values stay put.
						The counter references its textarea by ID; the city field keeps its
						native datalist.
					</p>
					<p>
						This is a local draft, not a submission form. Nothing is saved or
						sent to a server. Reset proposal clears the fields using native form
						behavior.
					</p>
				</aside>
			`,
		),
});

export const Default = meta.story({});

export default meta;
