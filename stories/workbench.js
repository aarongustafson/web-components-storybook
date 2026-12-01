import { html } from 'lit';
import catalog from '../package.json';

export function resources(name) {
	const repository = `https://github.com/aarongustafson/${name}`;
	const version = catalog.devDependencies[`@aarongustafson/${name}`];
	return html`
		<nav class="resources" aria-label="Component resources">
			<a href="${repository}#readme">API reference</a>
			<a href="https://aarongustafson.github.io/${name}/demo/"
				>Standalone demo</a
			>
			<a href="https://www.npmjs.com/package/@aarongustafson/${name}">
				npm · ${version}
			</a>
		</nav>
	`;
}

export function workbench(
	{ category, title, description, component },
	example,
) {
	return html`
		<main class="workbench">
			<header class="story-heading">
				<p class="eyebrow">${category} / Component workbench</p>
				<h1>${title}</h1>
				<p class="lede">${description}</p>
				${component ? resources(component) : ''}
			</header>
			${example}
			<footer class="story-footer">
				<p>
					Built on HTML. Enhanced with Web Components.
					<a href="https://github.com/aarongustafson/web-components-storybook">
						About this pilot
					</a>
				</p>
				<p>
					By
					<a href="https://www.aaron-gustafson.com/">Aaron Gustafson</a>
				</p>
			</footer>
		</main>
	`;
}

export function escapeAttribute(value) {
	return String(value)
		.replaceAll('&', '&amp;')
		.replaceAll('"', '&quot;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;');
}
