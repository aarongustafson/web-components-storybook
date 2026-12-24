import { html } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { ref } from 'lit/directives/ref.js';

export function sourceCode(example) {
	return example.sources
		.map((source) => {
			if (source.language === 'css') return `<style>\n${source.code}\n</style>`;
			if (source.language === 'javascript') {
				const setup =
					example.live?.behavior?.file === source.file
						? `\n${example.live.behavior.export}(document);`
						: '';
				return `<script type="module">\n${source.code}${setup}\n</script>`;
			}
			return source.code;
		})
		.join('\n\n');
}

function mapSrcset(value, mapURL) {
	let position = 0;
	let retained = 0;
	const parts = [];
	while (position < value.length) {
		while (position < value.length && /[\t\n\f\r ,]/.test(value[position]))
			position++;
		const start = position;
		while (position < value.length && !/[\t\n\f\r ]/.test(value[position]))
			position++;
		let end = position;
		while (end > start && value[end - 1] === ',') end--;
		const url = value.slice(start, end);
		const mapped = mapURL(url);
		if (mapped !== url) {
			parts.push(value.slice(retained, start), mapped);
			retained = end;
		}
		if (end < position) continue;
		// Follow HTML's URL/descriptor boundaries; commas can occur in either.
		let inParens = false;
		while (position < value.length) {
			const character = value[position++];
			if (inParens) {
				if (character === ')') inParens = false;
			} else if (character === '(') inParens = true;
			else if (character === ',') break;
		}
	}
	parts.push(value.slice(retained));
	return parts.join('');
}

function liveHTML(example, assets) {
	if (!assets) return example.html;
	const base = new URL(
		`${assets.demoBase.replace(/\/$/, '')}/`,
		'https://component.invalid/',
	);
	const mapURL = (value) => {
		if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(value)) return value;
		if (!URL.canParse(value, base)) return value;
		const target = new URL(value, base);
		const path = target.pathname.slice(1);
		if (target.origin !== base.origin || !Object.hasOwn(assets.urls, path))
			return value;
		const url = new URL(assets.urls[path], document.baseURI);
		url.search = target.search;
		url.hash = target.hash;
		return url.href;
	};
	const template = document.createElement('template');
	template.innerHTML = example.html;
	for (const element of template.content.querySelectorAll(
		'[src], [href], img[srcset], source[srcset]',
	)) {
		for (const name of ['src', 'href', 'srcset']) {
			if (!element.hasAttribute(name)) continue;
			if (name === 'srcset' && !element.matches('img, source')) continue;
			const value = element.getAttribute(name);
			element.setAttribute(
				name,
				name === 'srcset' ? mapSrcset(value, mapURL) : mapURL(value),
			);
		}
	}
	return template.innerHTML;
}

export function createExampleRenderer(
	example,
	commonStyles,
	mount,
	prepare,
	assets,
) {
	const markup = liveHTML(example, assets);
	let dispose;
	let disposePreparation;
	let revision = 0;
	const cleanup = () => {
		revision++;
		const release = dispose;
		const releasePreparation = disposePreparation;
		dispose = undefined;
		disposePreparation = undefined;
		try {
			release?.();
		} finally {
			releasePreparation?.();
		}
	};
	const connect = (element) => {
		cleanup();
		const current = revision;
		if (element) disposePreparation = prepare?.(element);
		if (element && mount) {
			// Lit attaches refs before committing their children.
			queueMicrotask(() => {
				if (current === revision && element.isConnected) {
					dispose = mount(element);
				}
			});
		}
	};
	return {
		dispose: cleanup,
		render: () => html`
			<main class="workbench component-story">
				<style>
					${commonStyles}
					${example.styles}
				</style>
				<section
					class="example"
					lang=${example.lang}
					dir=${example.dir}
					aria-label=${example.labels.live}
				>
					<div ${ref(connect)}>${unsafeHTML(markup)}</div>
				</section>
			</main>
		`,
	};
}
