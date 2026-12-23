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

function liveHTML(example, assets) {
	if (!assets) return example.html;
	const base = new URL(
		`${assets.demoBase.replace(/\/$/, '')}/`,
		'https://component.invalid/',
	);
	const template = document.createElement('template');
	template.innerHTML = example.html;
	for (const element of template.content.querySelectorAll('[src], [href]')) {
		for (const name of ['src', 'href']) {
			const value = element.getAttribute(name);
			if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(value)) continue;
			const target = new URL(value, base);
			const path = target.pathname.slice(1);
			if (target.origin !== base.origin || !Object.hasOwn(assets.urls, path))
				continue;
			const mapped = assets.urls[path];
			const url = new URL(mapped, document.baseURI);
			url.search = target.search;
			url.hash = target.hash;
			element.setAttribute(name, url.href);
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
