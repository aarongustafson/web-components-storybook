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

export function createExampleRenderer(example, commonStyles, mount, prepare) {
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
					<div ${ref(connect)}>${unsafeHTML(example.html)}</div>
				</section>
			</main>
		`,
	};
}
