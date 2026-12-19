import { html, nothing } from 'lit';
import { fn } from 'storybook/test';
import '@aarongustafson/form-maxlength-progress/define.js';
import preview from '../.storybook/preview.js';
import { componentDocs, escapeAttribute } from './workbench.js';

const translations = {
	en: {
		field: 'Short description',
		help: 'Tell people what your workshop is about.',
		inputField: 'Session title',
		inputHelp: 'Give your workshop a short title.',
		milestones:
			'The count is underlined at 50%, bold at 80%, and double-underlined at the limit.',
		attributes: {},
	},
	fr: {
		field: 'Description courte',
		help: 'Présentez votre atelier en quelques mots.',
		inputField: 'Titre de l’atelier',
		inputHelp: 'Donnez un titre court à votre atelier.',
		milestones:
			'Le compteur est souligné à 50 %, en gras à 80 % et doublement souligné à la limite.',
		attributes: {
			description: '{maxlength} caractères autorisés',
			label: '{remaining} caractères restants',
			'label-one': '{remaining} caractère restant',
			'overrun-label': '{remaining} caractères au-delà de la limite.',
			'overrun-label-one': '{remaining} caractère au-delà de la limite.',
			'limit-reached-message': 'Limite de caractères atteinte',
			'limit-exceeded-message': 'Limite de caractères dépassée',
		},
	},
	ar: {
		field: 'وصف مختصر',
		help: 'اكتب وصفا موجزا لورشة العمل.',
		inputField: 'عنوان ورشة العمل',
		inputHelp: 'اكتب عنوانا قصيرا لورشة العمل.',
		milestones:
			'يظهر العداد مسطرا عند 50٪، وبخط عريض عند 80٪، ومسطرا بخطين عند بلوغ الحد.',
		attributes: {
			description: 'الحد الأقصى للأحرف: {maxlength}',
			label: 'الأحرف المتبقية: {remaining}',
			'overrun-label': 'الأحرف الزائدة عن الحد: {remaining}',
			'limit-reached-message': 'تم بلوغ الحد الأقصى للأحرف',
			'limit-exceeded-message': 'تم تجاوز الحد الأقصى للأحرف',
		},
	},
};

const milestones = 'safe 0%, notice 50%, warning 80%, limit 100%, exceeded';

function source(args, id) {
	const text = translations[args.language];
	const labels = Object.entries(text.attributes)
		.map(([name, value]) => `\n  ${name}="${escapeAttribute(value)}"`)
		.join('');
	const field =
		args.fieldType === 'input'
			? `<input id="${id}-message" type="text" maxlength="${args.fieldMaxlength}" value="${escapeAttribute(args.value)}" />`
			: `<textarea id="${id}-message" maxlength="${args.fieldMaxlength}">${escapeAttribute(args.value)}</textarea>`;
	const counter = args.output === 'counter';
	const progress = args.output === 'progress';
	return `<label for="${id}-message">${args.fieldType === 'input' ? text.inputField : text.field}</label>
${field}
<form-maxlength-progress
  for="${id}-message"${args.overrun ? '\n  overrun="true"' : ''}${labels}${counter ? `\n  counter="${id}-count"` : ''}${progress ? `\n  progress="${id}-progress"` : ''}${args.customMilestones ? `\n  proximity-values="${milestones}"` : ''}
>${counter ? `\n  <strong id="${id}-count"></strong>\n` : ''}${progress ? `\n  <progress id="${id}-progress"></progress>\n` : ''}</form-maxlength-progress>

<script type="module">
  import '@aarongustafson/form-maxlength-progress/define.js';
</script>`;
}

const meta = preview.meta({
	id: 'forms-maxlength-progress',
	title: 'Component examples/Maxlength progress',
	component: 'form-maxlength-progress',
	tags: ['!autodocs'],
	parameters: {
		controls: {
			include: [
				'fieldMaxlength',
				'value',
				'language',
				'overrun',
				'fieldType',
				'output',
				'customMilestones',
				'field',
				'maximum',
				'remaining',
				'proximity',
				'form-maxlength-progress:notification',
			],
		},
		docs: {
			controls: {
				exclude: ['fieldMaxlength', 'value', 'language'],
			},
			description: {
				component: componentDocs(
					'form-maxlength-progress',
					`An ordinary textarea keeps native \`maxlength\` enforcement. The component adds a remaining count and milestone notifications.

Type toward the limit, or open a story on its own to adjust the maximum and starting text in Controls. Enable \`overrun\` to keep typing beyond the limit; the field becomes invalid and normal validated submission is blocked until the value is within the limit.

The alternatives use a single-line input, authored output elements, and custom proximity milestones. Translated examples come last, with the language applied to the live example rather than the surrounding Docs.

Without the enhancement, the textarea still has a label and its native limit.`,
				),
			},
			source: {
				transform: (_, context) => source(context.args, context.id),
			},
		},
	},
	argTypes: {
		fieldMaxlength: {
			control: { type: 'number', min: 1, max: 500, step: 1 },
			description: "The native field's maxlength, not a component attribute.",
			table: { category: 'Example setup' },
		},
		value: {
			control: 'text',
			description:
				"The native field's starting text, not a component property.",
			table: { category: 'Example setup' },
		},
		overrun: {
			control: 'boolean',
			description: 'Authors must use the exact attribute value overrun="true".',
		},
		language: {
			control: 'select',
			options: ['en', 'fr', 'ar'],
			description:
				"The example's language and translated labels. This doesn't translate the field's value.",
			table: { category: 'Example setup' },
		},
		fieldType: {
			control: 'select',
			options: ['textarea', 'input'],
			description: 'The native field used by the Playground.',
			table: { category: 'Example setup' },
		},
		output: {
			control: 'select',
			options: ['generated', 'counter', 'progress'],
			description:
				'Use generated feedback, an authored counter, or native progress.',
			table: { category: 'Example setup' },
		},
		customMilestones: {
			control: 'boolean',
			description: 'Use the Playground’s named proximity stops.',
			table: { category: 'Example setup' },
		},
		onNotification: { control: false, table: { disable: true } },
		'form-maxlength-progress:notification-event': {
			name: 'form-maxlength-progress:notification',
			control: false,
		},
		field: { control: false, table: { readonly: true } },
		maximum: { control: false, table: { readonly: true } },
		remaining: { control: false, table: { readonly: true } },
		proximity: { control: false, table: { readonly: true } },
	},
	args: {
		fieldMaxlength: 120,
		value: '',
		overrun: false,
		language: 'en',
		fieldType: 'textarea',
		output: 'generated',
		customMilestones: false,
		onNotification: fn(),
	},
	render: (args, context) => {
		const text = translations[args.language];
		const labels = text.attributes;
		return html`
			<main
				class="workbench component-story"
				aria-label="Maxlength progress example"
			>
				<section
					class="example"
					lang=${args.language}
					dir=${args.language === 'ar' ? 'rtl' : 'ltr'}
					aria-label=${args.language === 'ar' ? 'مثال تفاعلي' : args.language === 'fr' ? 'Exemple interactif' : 'Live example'}
				>
					<label for="${context.id}-message">
						${args.fieldType === 'input' ? text.inputField : text.field}
					</label>
					<p class="field-help" id="${context.id}-help">
						${args.fieldType === 'input' ? text.inputHelp : text.help}
					</p>
					${
						args.fieldType === 'input'
							? html`<input
									id="${context.id}-message"
									name="title"
									type="text"
									maxlength=${args.fieldMaxlength}
									aria-describedby="${context.id}-help"
									.value=${args.value}
								/>`
							: html`<textarea
									id="${context.id}-message"
									name="description"
									maxlength=${args.fieldMaxlength}
									rows="4"
									aria-describedby="${context.id}-help"
									.value=${args.value}
								></textarea>`
					}
					${args.customMilestones ? html`<p class="field-help">${text.milestones}</p>` : nothing}
					<form-maxlength-progress
						for="${context.id}-message"
						overrun=${args.overrun ? 'true' : nothing}
						counter=${args.output === 'counter' ? `${context.id}-count` : nothing}
						progress=${args.output === 'progress' ? `${context.id}-progress` : nothing}
						proximity-values=${args.customMilestones ? milestones : nothing}
						description=${labels.description ?? nothing}
						label=${labels.label ?? nothing}
						label-one=${labels['label-one'] ?? nothing}
						overrun-label=${labels['overrun-label'] ?? nothing}
						overrun-label-one=${labels['overrun-label-one'] ?? nothing}
						limit-reached-message=${labels['limit-reached-message'] ?? nothing}
						limit-exceeded-message=${labels['limit-exceeded-message'] ?? nothing}
						@form-maxlength-progress:notification=${args.onNotification}
					>
						${args.output === 'counter' ? html`<strong id="${context.id}-count"></strong>` : nothing}
						${args.output === 'progress' ? html`<progress id="${context.id}-progress"></progress>` : nothing}
					</form-maxlength-progress>
				</section>
			</main>
		`;
	},
});

export const Default = meta.story({ name: 'Playground' });

export default meta;
