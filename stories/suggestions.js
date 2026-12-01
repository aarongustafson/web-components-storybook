import { html } from 'lit';
import { delay, http, HttpResponse } from 'msw';
import '@aarongustafson/dynamic-datalist/define.js';

const cities = [
	'Bristol',
	'Brussels',
	'Lisbon',
	'London',
	'Portland',
	'Toronto',
];

export function cityHandler({ wait = 200, fail = false, empty = false } = {}) {
	return http.get('*/api/cities', async ({ request }) => {
		await delay(wait);
		if (fail) {
			return HttpResponse.json(
				{ message: 'The example service is unavailable.' },
				{ status: 503 },
			);
		}
		const query = new URL(request.url).searchParams.get('query') ?? '';
		return HttpResponse.json({
			options: empty
				? []
				: cities.filter((city) =>
						city.toLowerCase().includes(query.toLowerCase()),
					),
		});
	});
}

export function suggestions({ id, onUpdate, onError }) {
	function showStatus(event, message) {
		const status = event.currentTarget.querySelector("[role='status']");
		status.textContent = message;
	}

	return html`
		<dynamic-datalist
			endpoint="./api/cities"
			@input=${(event) => {
				const { value } = event.target;
				const matchingOption = [
					...event.currentTarget.querySelectorAll('option'),
				].some((option) => option.value === value);
				showStatus(
					event,
					value && !matchingOption
						? 'Looking for suggestions…'
						: 'You can choose a suggestion or enter another city.',
				);
			}}
			@dynamic-datalist:update=${(event) => {
				const count = event.detail.options.length;
				showStatus(
					event,
					count
						? `${count} ${count === 1 ? 'suggestion' : 'suggestions'} available. You can also enter another city.`
						: 'No matching suggestions. You can still enter your city.',
				);
				onUpdate(event);
			}}
			@dynamic-datalist:error=${(event) => {
				showStatus(
					event,
					'Suggestions could not load. Keep typing your city, or edit the text to try again.',
				);
				onError(event);
			}}
		>
			<label for="${id}-city">City</label>
			<p class="field-help" id="${id}-city-help">
				Start with “br” to find Bristol and Brussels.
			</p>
			<input
				id="${id}-city"
				name="city"
				type="text"
				list="${id}-cities"
				aria-describedby="${id}-city-help"
				autocomplete="off"
			/>
			<datalist id="${id}-cities">
				<option>Bristol</option>
				<option>London</option>
			</datalist>
			<p class="field-status" role="status">
				You can choose a suggestion or enter another city.
			</p>
		</dynamic-datalist>
	`;
}

export function suggestionsSource(id) {
	return `<dynamic-datalist endpoint="./api/cities">
  <label for="${id}-city">City</label>
  <input id="${id}-city" name="city" type="text" list="${id}-cities" />
  <datalist id="${id}-cities">
    <option>Bristol</option>
    <option>London</option>
  </datalist>
</dynamic-datalist>

<script type="module">
  import '@aarongustafson/dynamic-datalist/define.js';
</script>

<!-- Your endpoint returns JSON: { "options": ["Bristol", "Brussels"] }.
     The catalog mocks requests and adds authored status messages. -->`;
}
