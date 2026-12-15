import {
	readFile,
	writeFile,
	mkdir,
	unlink,
	realpath,
	stat,
} from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { format } from 'prettier';

const root = fileURLToPath(new URL('../', import.meta.url));
const packageName = '@aarongustafson/form-maxlength-progress';

function requireContained(root, file, label = 'Behavior module') {
	const path = relative(root, file);
	if (
		!path ||
		path === '..' ||
		path.startsWith(`..${sep}`) ||
		isAbsolute(path)
	) {
		throw new Error(`${label} is outside the component: ${file}`);
	}
}

async function behaviorImport(example, component, generated, index) {
	const behavior = example.live?.behavior;
	if (!behavior && !example.behaviorPath && example.behavior == null) return;
	if (
		!behavior ||
		typeof behavior.export !== 'string' ||
		!/^[A-Za-z_$][\w$]*$/.test(behavior.export) ||
		typeof example.behaviorPath !== 'string' ||
		!example.behaviorPath ||
		/^(?:[A-Za-z][\w+.-]*:|[\\/])/.test(example.behaviorPath)
	) {
		throw new Error(
			`Example ${example.id} requires a relative behaviorPath and a named live.behavior.export.`,
		);
	}
	const url = new URL(
		example.behaviorPath,
		pathToFileURL(resolve(component, 'demo') + sep),
	);
	if (url.search || url.hash) {
		throw new Error(
			`Behavior module URLs must not contain a query or fragment: ${example.id}`,
		);
	}
	const file = fileURLToPath(url);
	requireContained(component, file);
	if (!existsSync(file) || !(await stat(file)).isFile()) {
		throw new Error(
			`Behavior module is missing for ${example.id}: ${file}. Build the component examples first.`,
		);
	}
	requireContained(await realpath(component), await realpath(file));
	const modulePath = relative(generated, file).split(sep).join('/');
	return `import { ${behavior.export} as mount${index} } from ${JSON.stringify(modulePath.startsWith('./') || modulePath.startsWith('../') ? modulePath : `./${modulePath}`)};`;
}

export async function prepareExamples({
	cwd = root,
	componentRoot,
	catalogPath,
} = {}) {
	const local = componentRoot !== undefined;
	if (local && (typeof componentRoot !== 'string' || !componentRoot.trim())) {
		throw new Error('The explicit local component root must be nonempty.');
	}
	const generated = resolve(cwd, 'stories/generated');
	if (!local && catalogPath === undefined) {
		for (const file of [
			'maxlength.stories.js',
			'maxlength-data.js',
			'maxlength-behavior.js',
		]) {
			const target = resolve(generated, file);
			if (existsSync(target)) await unlink(target);
		}
		return { count: 0, mode: 'disabled' };
	}
	const selectedCatalog = catalogPath ?? 'examples/catalog.json';
	if (typeof selectedCatalog !== 'string' || !selectedCatalog.trim()) {
		throw new Error('The explicit catalog path must be nonempty.');
	}
	const component = local
		? resolve(cwd, componentRoot)
		: resolve(cwd, 'node_modules', packageName);
	const catalogFile = resolve(component, selectedCatalog);
	requireContained(component, catalogFile, 'Catalog');
	if (!existsSync(catalogFile)) {
		throw new Error(
			`Missing example catalog: ${catalogFile}. Build local examples or install a package version containing the selected catalog; verify the explicit root and catalog path.`,
		);
	}
	requireContained(
		await realpath(component),
		await realpath(catalogFile),
		'Catalog',
	);
	const pkg = JSON.parse(
		await readFile(resolve(component, 'package.json'), 'utf8'),
	);
	const catalog = JSON.parse(await readFile(catalogFile, 'utf8'));
	if (
		pkg.name !== packageName ||
		catalog.component?.package !== pkg.name ||
		catalog.component.version !== pkg.version ||
		catalog.schemaVersion !== 1
	) {
		throw new Error(
			'Example package identity, schema, or version mismatch; rebuild the component examples.',
		);
	}
	const examples = catalog.examples.filter(
		(example) => example.storybook !== false,
	);
	const exports = new Set();
	const prepared = examples.map((example) => {
		if (
			example.live?.context !== undefined &&
			example.live.context !== 'inline'
		) {
			throw new Error(
				`Example ${example.id}: ${example.live.context} context is not supported; keep document examples storybook: false until adapter support is verified.`,
			);
		}
		if (!/^[a-z][a-z0-9-]*$/.test(example.id))
			throw new Error(`Invalid example ID: ${example.id}`);
		const name = example.id
			.split('-')
			.map((part) => part[0].toUpperCase() + part.slice(1))
			.join('');
		if (exports.has(name))
			throw new Error(`Duplicate generated story: ${name}`);
		exports.add(name);
		return { ...example, exportName: name };
	});
	if (catalog.assets?.length && prepared.length) {
		throw new Error(
			'Example assets require an explicit public-file URL mapping; asset serving is not supported by this pilot yet.',
		);
	}
	const imports = await Promise.all(
		prepared.map((example, index) =>
			behaviorImport(example, component, generated, index),
		),
	);
	const componentDocs = `Examples authored in the component repository and compiled from the same inputs as its static demos. These fixed examples do not expose interactive Controls. [Component README](https://github.com/aarongustafson/form-maxlength-progress#readme).`;
	const source = `import preview from '../../.storybook/preview.js';
import ${JSON.stringify(`${packageName}/define.js`)};
import { createExampleRenderer, sourceCode } from '../../adapter/component-examples.js';
import catalog from './maxlength-data.js';
${imports.filter(Boolean).join('\n')}
const mounts = [${imports.map((entry, index) => (entry ? `mount${index}` : 'undefined')).join(', ')}];
const renderers = catalog.examples.map((example, index) =>
  createExampleRenderer(example, catalog.styles, mounts[index]),
);

const meta = preview.meta({
  title: 'Component examples/Maxlength progress',
  component: 'form-maxlength-progress',
  tags: ['autodocs'],
  parameters: {
    controls: { disable: true },
    docs: { description: { component: ${JSON.stringify(componentDocs)} } },
  },
});
${prepared
	.map(
		(example, i) => `
export const ${example.exportName} = meta.story({
  name: ${JSON.stringify(example.title)},
  beforeEach: () => () => renderers[${i}].dispose(),
  render: renderers[${i}].render,
  parameters: {
    docs: {
      description: { story: catalog.examples[${i}].description },
      source: { type: 'code', language: 'html', code: sourceCode(catalog.examples[${i}]) },
    },
  },
});`,
	)
	.join('\n')}
export default meta;
`;
	const content = {
		...catalog,
		examples: prepared.map((example) => ({
			...example,
			description: example.description.replaceAll(
				'../README.md',
				'https://github.com/aarongustafson/form-maxlength-progress/blob/main/README.md',
			),
		})),
	};
	const outputs = new Map([
		['maxlength.stories.js', source],
		['maxlength-data.js', `export default ${JSON.stringify(content)};\n`],
	]);
	await mkdir(generated, { recursive: true });
	for (const [file, text] of outputs) {
		await writeFile(
			resolve(generated, file),
			await format(text, { parser: 'babel', useTabs: true, singleQuote: true }),
		);
	}
	const obsoleteBehavior = resolve(generated, 'maxlength-behavior.js');
	if (existsSync(obsoleteBehavior)) await unlink(obsoleteBehavior);
	return { count: examples.length, mode: local ? 'local' : 'published' };
}

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	if (process.argv.length > 2)
		throw new Error('Use STORYBOOK_MAXLENGTH_ROOT to select a local checkout.');
	const result = await prepareExamples({
		componentRoot: process.env.STORYBOOK_MAXLENGTH_ROOT,
		catalogPath: process.env.STORYBOOK_MAXLENGTH_CATALOG,
	});
	if (result.mode === 'disabled') {
		console.log(
			'No component catalogs enrolled; retaining handwritten stories only. Set STORYBOOK_MAXLENGTH_ROOT for the local pilot or STORYBOOK_MAXLENGTH_CATALOG to an explicitly selected installed-package catalog path.',
		);
	} else {
		console.log(
			`Prepared ${result.count} component-owned stories (${result.mode}).`,
		);
	}
}
