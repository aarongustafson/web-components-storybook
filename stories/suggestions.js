import { html } from 'lit';
import { guard } from 'lit/directives/guard.js';
import { ref } from 'lit/directives/ref.js';
import { delay, http, HttpResponse } from 'msw';
import { setupWorker } from 'msw/browser';
import { createPreviewAnnotations } from 'msw-storybook-addon/preview';
import '@aarongustafson/dynamic-datalist/define.js';
import { escapeAttribute } from './workbench.js';

export const setupCityApi = createPreviewAnnotations(async () => {
	const worker = setupWorker();
	await worker.start({
		quiet: true,
		serviceWorker: {
			url: new URL('./mockServiceWorker.js', window.location.href).href,
		},
		onUnhandledRequest(request, print) {
			if (new URL(request.url).pathname.includes('/api/')) {
				print.error();
			}
		},
	});
	return worker;
}).beforeEach;

const cities = [
	'Bristol',
	'Brussels',
	'Lisbon',
	'London',
	'Portland',
	'Toronto',
];

const arabicCities = ['بيروت', 'بغداد', 'القاهرة', 'عمان'];
const text = {
	en: {
		label: 'City',
		help: 'Start with “br” to find Bristol and Brussels.',
		idle: 'You can choose a suggestion or enter another city.',
		loading: 'Looking for suggestions…',
		empty: 'No matching suggestions. You can still enter your city.',
		error:
			'Suggestions could not load. Keep typing your city, or edit the text to try again.',
		results: (count) =>
			`${count} ${count === 1 ? 'suggestion' : 'suggestions'} available. You can also enter another city.`,
		options: ['Bristol', 'London'],
	},
	ar: {
		label: 'المدينة',
		help: 'اكتب «ب» للعثور على بيروت وبغداد.',
		idle: 'يمكنك اختيار اقتراح أو إدخال مدينة أخرى.',
		loading: 'جار البحث عن اقتراحات…',
		empty: 'لا توجد اقتراحات مطابقة. يمكنك إدخال مدينتك.',
		error:
			'تعذر تحميل الاقتراحات. يمكنك متابعة الكتابة أو تعديل النص للمحاولة مجددا.',
		results: (count) =>
			`عدد الاقتراحات المتاحة: ${count}. يمكنك أيضا إدخال مدينة أخرى.`,
		options: ['بيروت', 'القاهرة'],
	},
};

export function cityHandler(handlerOptions = {}) {
	return http.get('*/api/cities', async ({ request }) => {
		const {
			wait = 200,
			fail = false,
			empty = false,
			key = 'query',
			language = 'en',
		} = typeof handlerOptions === 'function'
			? handlerOptions()
			: handlerOptions;
		await delay(wait);
		if (fail) {
			return HttpResponse.json(
				{ message: 'The example service is unavailable.' },
				{ status: 503 },
			);
		}
		const query = new URL(request.url).searchParams.get(key) ?? '';
		const options = language === 'ar' ? arabicCities : cities;
		return HttpResponse.json({
			options: empty
				? []
				: options.filter((city) =>
						city.toLowerCase().includes(query.toLowerCase()),
					),
		});
	});
}

export function suggestions({
	id,
	onUpdate,
	onError,
	language = 'en',
	bootstrap = false,
	queryKey = 'query',
	value = '',
}) {
	const labels = text[language];
	function showStatus(event, message) {
		const status = event.currentTarget.querySelector("[role='status']");
		status.textContent = message;
	}

	return html`
		<dynamic-datalist
			endpoint="./api/cities"
			key=${queryKey}
			?bootstrap=${bootstrap}
			@dynamic-datalist:ready=${(event) => {
				showStatus(event, bootstrap ? labels.loading : labels.idle);
			}}
			@input=${(event) => {
				const { value } = event.target;
				const matchingOption = [
					...event.currentTarget.querySelectorAll('option'),
				].some((option) => option.value === value);
				showStatus(
					event,
					value && !matchingOption ? labels.loading : labels.idle,
				);
			}}
			@dynamic-datalist:update=${(event) => {
				const count = event.detail.options.length;
				showStatus(event, count ? labels.results(count) : labels.empty);
				onUpdate(event);
			}}
			@dynamic-datalist:error=${(event) => {
				showStatus(event, labels.error);
				onError(event);
			}}
		>
			<label for="${id}-city">${labels.label}</label>
			<p class="field-help" id="${id}-city-help">${labels.help}</p>
			<input
				id="${id}-city"
				name="city"
				type="text"
				list="${id}-cities"
				aria-describedby="${id}-city-help"
				autocomplete="off"
				.value=${value}
			/>
			<datalist
				id="${id}-cities"
				${guard([labels.options], () =>
					ref((list) => {
						if (list) {
							// Responses own these children; reseed only when the language changes.
							list.replaceChildren(
								...labels.options.map((option) => new Option(option)),
							);
						}
					}),
				)}
			></datalist>
			<p class="field-status" role="status" .textContent=${labels.idle}></p>
		</dynamic-datalist>
	`;
}

export function suggestionsSource(
	id,
	{ language = 'en', bootstrap = false, queryKey = 'query', value = '' } = {},
) {
	const labels = text[language];
	return `<dynamic-datalist endpoint="./api/cities"${bootstrap ? ' bootstrap' : ''}${queryKey !== 'query' ? ` key="${escapeAttribute(queryKey)}"` : ''}>
  <label for="${id}-city">${labels.label}</label>
  <input id="${id}-city" name="city" type="text" list="${id}-cities"${value ? ` value="${escapeAttribute(value)}"` : ''} />
  <datalist id="${id}-cities">
${labels.options.map((option) => `    <option>${option}</option>`).join('\n')}
  </datalist>
</dynamic-datalist>

<script type="module">
  import '@aarongustafson/dynamic-datalist/define.js';
</script>

<!-- Your endpoint returns JSON: { "options": ${JSON.stringify(language === 'ar' ? arabicCities.slice(0, 2) : ['Bristol', 'Brussels'])} }.
     The catalog mocks requests and adds authored status messages. -->`;
}
