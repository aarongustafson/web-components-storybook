import { html, nothing } from 'lit';
import { getChannel } from 'storybook/preview-api';
import { SELECT_STORY } from 'storybook/internal/core-events';
import preview from '../.storybook/preview.js';
import { workbench } from './workbench.js';

const warningStory =
	__COMPONENT_STORIES__['content-warning']?.['single-warning-type'];
const dropzoneStory =
	__COMPONENT_STORIES__['form-dropzone']?.['single-file-picker'];
const fieldsetStory =
	__COMPONENT_STORIES__['form-fieldset-progress']?.['getting-started'];
const matchingStory =
	__COMPONENT_STORIES__['form-matching-fields']?.['password-confirmation'];

function navigateStory(event) {
	if (
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.ctrlKey ||
		event.shiftKey ||
		event.altKey ||
		window.frameElement?.id !== 'storybook-preview-iframe'
	) {
		return;
	}
	const path = new URL(event.currentTarget.href).searchParams.get('path');
	if (!path?.startsWith('/story/')) {
		throw new Error('Welcome links must select a story.');
	}
	event.preventDefault();
	getChannel().emit(SELECT_STORY, { storyId: path.slice('/story/'.length) });
}

const meta = preview.meta({
	title: 'Introduction',
	parameters: { controls: { disable: true } },
});

export const Welcome = meta.story({
	render: () =>
		workbench(
			{
				category: 'An HTML-first collection',
				title: 'Small components. Useful possibilities.',
				description:
					'A place to explore the details, try different configurations, and see independent components work together.',
			},
			html`
				<p class="pilot-label">
					A working catalog ·
					${3 + [warningStory, dropzoneStory, fieldsetStory, matchingStory].filter(Boolean).length}
					components + 1 combination
				</p>
				<div class="component-grid">
					<a
						class="component-card"
						href="./?path=/story/forms-maxlength-progress--default"
						target="_top"
						@click=${navigateStory}
					>
						<span class="card-number">01 / Forms</span>
						<h2>Make room for the right words.</h2>
						<p>
							Character counts, approaching limits, and labels in your language.
						</p>
						<code>&lt;form-maxlength-progress&gt;</code>
						<span class="card-link">Explore character counts →</span>
					</a>
					<a
						class="component-card"
						href="./?path=/story/navigation-tabbed-interface--default"
						target="_top"
						@click=${navigateStory}
					>
						<span class="card-number">02 / Navigation</span>
						<h2>A little structure. A clearer view.</h2>
						<p>
							Turn headings into tabs, or keep every section in reading order.
						</p>
						<code>&lt;tabbed-interface&gt;</code>
						<span class="card-link">Explore tabs →</span>
					</a>
					<a
						class="component-card"
						href="./?path=/story/forms-dynamic-datalist--suggestions"
						target="_top"
						@click=${navigateStory}
					>
						<span class="card-number">03 / Forms</span>
						<h2>A helpful suggestion, not a requirement.</h2>
						<p>
							Native input suggestions with predictable loading and error
							states.
						</p>
						<code>&lt;dynamic-datalist&gt;</code>
						<span class="card-link">Explore suggestions →</span>
					</a>
					${
						warningStory
							? html`<a
									class="component-card"
									href="./?path=/story/${warningStory}"
									target="_top"
									@click=${navigateStory}
								>
									<span class="card-number">04 / Content</span>
									<h2>Let readers choose when to reveal.</h2>
									<p>Warnings, inline content, and authored reveal labels.</p>
									<code>&lt;content-warning&gt;</code>
									<span class="card-link">Explore content warnings →</span>
								</a>`
							: nothing
					}
					${
						dropzoneStory
							? html`<a
									class="component-card"
									href="./?path=/story/${dropzoneStory}"
									target="_top"
									@click=${navigateStory}
								>
									<span class="card-number">05 / Forms</span>
									<h2>A native file picker, with room to drop.</h2>
									<p>
										File selection, image previews, and translated feedback.
									</p>
									<code>&lt;form-dropzone&gt;</code>
									<span class="card-link">Explore file selection →</span>
								</a>`
							: nothing
					}
					${
						fieldsetStory
							? html`<a
									class="component-card"
									href="./?path=/story/${fieldsetStory}"
									target="_top"
									@click=${navigateStory}
								>
									<span class="card-number">06 / Forms</span>
									<h2>Take a longer form one section at a time.</h2>
									<p>Fieldset navigation, validation, review, and recovery.</p>
									<code>&lt;form-fieldset-progress&gt;</code>
									<span class="card-link">Explore form sections →</span>
								</a>`
							: nothing
					}
					${
						matchingStory
							? html`<a
									class="component-card"
									href="./?path=/story/${matchingStory}"
									target="_top"
									@click=${navigateStory}
								>
									<span class="card-number">07 / Forms</span>
									<h2>Confirm the details match.</h2>
									<p>
										Native field validation with authored mismatch messages.
									</p>
									<code>&lt;form-matching-fields&gt;</code>
									<span class="card-link">Explore matching fields →</span>
								</a>`
							: nothing
					}
				</div>
				<section class="combination-banner" aria-labelledby="combination-title">
					<div>
						<p class="eyebrow">Better together</p>
						<h2 id="combination-title">
							One small event proposal. Three components.
						</h2>
						<p>
							Draft a session, switch to its location, and come back without
							losing your words.
						</p>
					</div>
					<a
						class="button-link"
						href="./?path=/story/combinations-event-proposal--default"
						target="_top"
						@click=${navigateStory}
					>
						Try the combined form
					</a>
				</section>
				<section class="reading-note" aria-labelledby="exploring-title">
					<h2 id="exploring-title">A workbench, not another API manual</h2>
					<p>
						Pick a story in the sidebar. Use Controls to adjust its
						configuration, Code to inspect the authored HTML, and Actions to see
						component events. Each component links to its full reference and
						standalone demos.
					</p>
					<p>
						These examples use pinned npm releases. Suggestion requests are
						mocked in your browser; no search text is sent to an external API.
						Storybook needs JavaScript. Visit the standalone demos to explore
						their native, no-JavaScript fallbacks.
					</p>
				</section>
			`,
		),
});

export default meta;
