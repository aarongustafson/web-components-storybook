import { html, nothing } from 'lit';
import { fn } from 'storybook/test';
import '@aarongustafson/form-maxlength-progress/define.js';
import preview from '../.storybook/preview.js';
import { escapeAttribute, workbench } from './workbench.js';

function source(args, id) {
	const french = args.language === 'fr';
	const labels = french
		? `\n  description="{maxlength} caractères autorisés"\n  label="{remaining} caractères restants"\n  label-one="{remaining} caractère restant"\n  overrun-label="{remaining} caractères au-delà de la limite."\n  overrun-label-one="{remaining} caractère au-delà de la limite."\n  limit-reached-label="Limite de caractères atteinte"\n  limit-exceeded-label="Limite de caractères dépassée"`
		: '';
	return `<label for="${id}-message">${french ? 'Description courte' : 'Short description'}</label>
<textarea id="${id}-message" maxlength="${args.maximum}">${escapeAttribute(args.value)}</textarea>
<form-maxlength-progress
  for="${id}-message"${args.overrun ? '\n  overrun="true"' : ''}${labels}
></form-maxlength-progress>

<script type="module">
  import '@aarongustafson/form-maxlength-progress/define.js';
</script>`;
}

const meta = preview.meta({
	title: 'Forms/Maxlength progress',
	component: 'form-maxlength-progress',
	tags: ['autodocs'],
	parameters: {
		controls: { include: ['maximum', 'value', 'overrun', 'language'] },
		docs: {
			description: {
				component:
					'An ordinary textarea keeps native maxlength enforcement. The component adds a remaining count and milestone notifications. Overrun is an explicit opt-in; aria-invalid alone does not block form submission.',
			},
			source: {
				transform: (_, context) => source(context.args, context.id),
			},
		},
	},
	argTypes: {
		maximum: {
			control: { type: 'number', min: 1, max: 500, step: 1 },
			description: "The native field's maxlength, not a component attribute.",
		},
		value: {
			control: 'text',
			description: "The example field's starting text.",
		},
		overrun: {
			control: 'boolean',
			description: 'Authors must use the exact attribute value overrun="true".',
		},
		language: { control: 'select', options: ['en', 'fr'] },
		proximity: { control: false, table: { readonly: true } },
	},
	args: {
		maximum: 120,
		value: '',
		overrun: false,
		language: 'en',
		onNotification: fn(),
	},
	render: (args, context) => {
		const french = args.language === 'fr';
		return workbench(
			{
				category: 'Forms',
				title: 'Every character counts.',
				description:
					'Keep the native field. Add a useful count, then choose how the limit should behave.',
				component: 'form-maxlength-progress',
			},
			html`
				<section
					class="example"
					lang=${args.language}
					aria-label="Live example"
				>
					<label for="${context.id}-message">
						${french ? 'Description courte' : 'Short description'}
					</label>
					<p class="field-help" id="${context.id}-help">
						${
							french
								? 'Présentez votre atelier en quelques mots.'
								: 'Tell people what your workshop is about.'
						}
					</p>
					<textarea
						id="${context.id}-message"
						name="description"
						maxlength=${args.maximum}
						rows="4"
						aria-describedby="${context.id}-help"
						.value=${args.value}
					></textarea>
					<form-maxlength-progress
						for="${context.id}-message"
						overrun=${args.overrun ? 'true' : nothing}
						description=${french ? '{maxlength} caractères autorisés' : nothing}
						label=${french ? '{remaining} caractères restants' : nothing}
						label-one=${french ? '{remaining} caractère restant' : nothing}
						overrun-label=${
							french ? '{remaining} caractères au-delà de la limite.' : nothing
						}
						overrun-label-one=${
							french ? '{remaining} caractère au-delà de la limite.' : nothing
						}
						limit-reached-label=${
							french ? 'Limite de caractères atteinte' : nothing
						}
						limit-exceeded-label=${
							french ? 'Limite de caractères dépassée' : nothing
						}
						@form-maxlength-progress:notification=${args.onNotification}
					></form-maxlength-progress>
				</section>
				<aside class="reading-note" aria-label="What to try">
					<h2>Try the edges</h2>
					<p>
						Type toward the limit and watch the count. In Controls, enable
						<code>overrun</code> to keep typing beyond it. The field gains an
						invalid state, but this component does not block submission.
					</p>
					<p>
						Without the enhancement, the textarea still has a label and its
						native limit. The French story translates the field, count, and
						milestone notifications.
					</p>
				</aside>
			`,
		);
	},
});

export const Default = meta.story({});
export const ApproachingTheLimit = meta.story({
	args: { maximum: 40, value: 'A hands-on introduction to forms.' },
});
export const OverTheLimit = meta.story({
	args: {
		maximum: 40,
		overrun: true,
		value: 'A practical workshop about making everyday forms easier to use.',
	},
});
export const FrenchLabels = meta.story({ args: { language: 'fr' } });

export default meta;
