import { html } from 'lit';
import catalog from '../package.json';

export function componentDocs(name, description) {
	const repository = `https://github.com/aarongustafson/${name}`;
	const version = catalog.devDependencies[`@aarongustafson/${name}`];
	return `${description}

[API reference](${repository}#readme) · [Standalone demo](https://aarongustafson.github.io/${name}/demo/) · [npm ${version}](https://www.npmjs.com/package/@aarongustafson/${name})`;
}

export function workbench({ category, title, description }, example) {
	return html`
		<main class="workbench">
			<header class="story-heading">
				<p class="eyebrow">${category} / Component workbench</p>
				<h1>${title}</h1>
				<p class="lede">${description}</p>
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
