import {
	readFile,
	writeFile,
	mkdir,
	unlink,
	realpath,
	stat,
	readdir,
} from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { format } from 'prettier';
import { toId } from 'storybook/internal/csf';
import { loadCsf } from 'storybook/internal/csf-tools';
import { userOrAutoTitleFromSpecifier } from 'storybook/internal/preview-api';
import {
	componentPath,
	requireContained,
	readExampleEnrollments,
	enrollmentOptionsFromEnvironment,
} from './example-enrollment.js';
import { readExampleAssets } from './example-assets.js';

const root = fileURLToPath(new URL('../', import.meta.url));

async function handwrittenStoryIds(cwd, generated) {
	const ids = new Map();
	const stories = resolve(cwd, 'stories');
	async function visit(directory) {
		if (!existsSync(directory)) return;
		for (const entry of await readdir(directory, { withFileTypes: true })) {
			const file = resolve(directory, entry.name);
			if (file === generated) continue;
			if (entry.isDirectory()) {
				await visit(file);
			} else if (entry.isFile() && entry.name.endsWith('.stories.js')) {
				const fileName = `./${relative(cwd, file).split(sep).join('/')}`;
				const csf = loadCsf(await readFile(file, 'utf8'), {
					fileName,
					makeTitle: (title) =>
						userOrAutoTitleFromSpecifier(
							fileName,
							{
								directory: './stories',
								importPathMatcher: /^\.\/stories\/.*\.stories\.js$/,
							},
							title,
						),
				}).parse();
				for (const story of csf.stories) ids.set(story.id, fileName);
				if (
					csf.stories.some((story) =>
						[...(csf.meta.tags ?? []), ...(story.tags ?? [])]
							.reduce((tags, tag) => {
								if (tag.startsWith('!')) tags.delete(tag.slice(1));
								else tags.add(tag);
								return tags;
							}, new Set())
							.has('autodocs'),
					)
				) {
					ids.set(toId(csf.meta.id ?? csf.meta.title, 'docs'), fileName);
				}
			}
		}
	}
	await visit(stories);
	return ids;
}

async function behaviorImport(example, component, demoBase, generated, index) {
	const behavior = example.live?.behavior;
	if (!behavior && !example.behaviorPath && example.behavior == null) return;
	if (
		behavior?.prepare !== undefined &&
		(typeof behavior.prepare !== 'string' ||
			!/^[A-Za-z_$][\w$]*$/.test(behavior.prepare))
	) {
		throw new Error(
			`Example ${example.id} requires a named live.behavior.prepare export.`,
		);
	}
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
		pathToFileURL(resolve(component, demoBase) + sep),
	);
	if (url.search || url.hash) {
		throw new Error(
			`Behavior module URLs must not contain a query or fragment: ${example.id}`,
		);
	}
	const file = fileURLToPath(url);
	requireContained(component, file, 'Behavior module');
	if (!existsSync(file) || !(await stat(file)).isFile()) {
		throw new Error(
			`Behavior module is missing for ${example.id}: ${file}. Build the component examples first.`,
		);
	}
	requireContained(
		await realpath(component),
		await realpath(file),
		'Behavior module',
	);
	const modulePath = relative(generated, file).split(sep).join('/');
	return `import { ${behavior.export} as mount${index}${behavior.prepare ? `, ${behavior.prepare} as prepare${index}` : ''} } from ${JSON.stringify(modulePath.startsWith('./') || modulePath.startsWith('../') ? modulePath : `./${modulePath}`)};`;
}

async function validateInput(component, path, label) {
	const file = componentPath(component, path, label);
	if (!existsSync(file) || !(await stat(file)).isFile()) {
		throw new Error(
			`${label} is missing or not a file: ${file}. Verify the explicit enrollment and package contents.`,
		);
	}
	requireContained(await realpath(component), await realpath(file), label);
	return file;
}

async function prepareComponent(entry, generated, cwd) {
	const component = entry.runtimeRoot;
	const catalogFile = componentPath(component, entry.catalogPath, 'Catalog');
	if (!existsSync(catalogFile) || !(await stat(catalogFile)).isFile()) {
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
		await readFile(
			await validateInput(component, 'package.json', 'Package metadata'),
			'utf8',
		),
	);
	const catalog = JSON.parse(await readFile(catalogFile, 'utf8'));
	if (
		pkg.name !== entry.package ||
		typeof pkg.version !== 'string' ||
		!pkg.version.trim() ||
		catalog.component?.package !== pkg.name ||
		catalog.component.version !== pkg.version ||
		catalog.component.tagName !== entry.name ||
		catalog.schemaVersion !== 1
	) {
		throw new Error(
			`Example package identity, schema, or version mismatch for ${entry.name} (${catalogFile}); rebuild the component examples.`,
		);
	}
	await validateInput(component, entry.registrationExport, 'Registration');
	const manifest = JSON.parse(
		await readFile(
			await validateInput(component, entry.cemPath, 'Manifest'),
			'utf8',
		),
	);
	const declaration = manifest.modules
		?.flatMap((module) => module.declarations ?? [])
		.find((item) => item.tagName === entry.name);
	const cssPartArgTypes = Object.fromEntries(
		(declaration?.cssParts ?? []).map((part) => [
			`${part.name}-part`,
			{
				name: `::part(${part.name})`,
				description: part.description,
				control: false,
				table: {
					category: 'css shadow parts',
					type: { summary: 'CSS shadow part' },
				},
			},
		]),
	);
	if (catalog.component.registrationExport !== entry.registrationExport) {
		throw new Error(
			`Registration import mismatch for ${entry.name}; match the explicit enrollment to catalog.component.registrationExport.`,
		);
	}
	if (!Array.isArray(catalog.examples)) {
		throw new Error(
			`Invalid example catalog for ${entry.name}: examples must be an array.`,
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
				`Example ${entry.name}/${example.id}: ${example.live.context} context is not supported; keep document examples storybook: false until adapter support is verified.`,
			);
		}
		if (!/^[a-z][a-z0-9-]*$/.test(example.id))
			throw new Error(`Invalid example ID in ${entry.name}: ${example.id}`);
		const name = example.id
			.split('-')
			.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
			.join('');
		if (exports.has(name))
			throw new Error(`Duplicate generated story in ${entry.name}: ${name}`);
		exports.add(name);
		return { ...example, exportName: name };
	});
	const assets = await readExampleAssets(entry, catalog, cwd, prepared.length);
	const imports = await Promise.all(
		prepared.map((example, index) =>
			behaviorImport(example, component, entry.demoBase, generated, index),
		),
	);
	let repository = catalog.repository;
	if (repository === undefined && pkg.repository !== undefined) {
		const declared =
			typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
		repository =
			typeof declared === 'string'
				? declared
						.replace(/^git\+/, '')
						.replace(
							/^(?:(?:https?|git):\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:|github:)/,
							'',
						)
						.replace(/\/$/, '')
						.replace(/\.git$/, '')
				: null;
	}
	if (repository === undefined && entry.name === 'form-maxlength-progress') {
		repository = 'aarongustafson/form-maxlength-progress';
	}
	if (
		typeof repository !== 'string' ||
		!/^[\w.-]+\/[\w.-]+$/.test(repository)
	) {
		throw new Error(
			`Invalid or missing GitHub repository metadata for ${entry.name}; provide catalog.repository or package.json repository metadata.`,
		);
	}
	const key =
		entry.name === 'form-maxlength-progress'
			? 'maxlength'
			: `examples-${entry.name}`;
	const [owner, repositoryName] = repository.split('/');
	const componentDocs = `Examples authored in the component repository and compiled from the same inputs as its static demos. These fixed examples do not expose interactive Controls.

[API reference](https://github.com/${repository}#readme) · [Standalone demo](https://${owner}.github.io/${repositoryName}/demo/) · [npm ${pkg.version}](https://www.npmjs.com/package/${pkg.name})`;
	const source = `import preview from '../../.storybook/preview.js';
import ${JSON.stringify(`${entry.package}${entry.registrationExport.slice(1)}`)};
import { createExampleRenderer, sourceCode } from '../../adapter/component-examples.js';
import catalog from './${key}-data.js';
${imports.filter(Boolean).join('\n')}
const mounts = [${imports.map((entry, index) => (entry ? `mount${index}` : 'undefined')).join(', ')}];
const preparations = [${prepared.map((example, index) => (example.live?.behavior?.prepare ? `prepare${index}` : 'undefined')).join(', ')}];
const assetContext = ${
		assets.length
			? JSON.stringify({
					demoBase: entry.demoBase,
					urls: Object.fromEntries(
						assets.map(({ output, fileName }) => [output, fileName]),
					),
				})
			: 'undefined'
	};
const renderers = catalog.examples.map((example, index) =>
  createExampleRenderer(example, catalog.styles, mounts[index], preparations[index], assetContext),
);

const meta = preview.meta({
  title: ${JSON.stringify(entry.title)},
  component: ${JSON.stringify(catalog.component.tagName)},
  tags: ['autodocs'],
  argTypes: ${JSON.stringify(cssPartArgTypes)},
  parameters: {
    controls: { disable: true },
    docs: {
      controls: { exclude: ${JSON.stringify(Object.values(cssPartArgTypes).map((part) => part.name))} },
      description: { component: ${JSON.stringify(componentDocs)} },
    },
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
    __id: ${JSON.stringify(toId(entry.title, example.id))},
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
				`https://github.com/${repository}/blob/main/README.md`,
			),
		})),
	};
	return {
		count: examples.length,
		storyIds: Object.fromEntries(
			prepared.map((example) => [example.id, toId(entry.title, example.id)]),
		),
		assets,
		outputs: [
			[`${key}.stories.js`, source],
			[`${key}-data.js`, `export default ${JSON.stringify(content)};\n`],
		],
	};
}

export async function planExamples({
	cwd = root,
	componentRoot,
	catalogPath,
	enrollmentPath,
} = {}) {
	const entries = readExampleEnrollments({
		cwd,
		componentRoot,
		catalogPath,
		enrollmentPath,
	});
	const generated = resolve(cwd, 'stories/generated');
	const components = await Promise.all(
		entries.map((entry) => prepareComponent(entry, generated, cwd)),
	);
	const owners = await handwrittenStoryIds(cwd, generated);
	for (const [index, component] of components.entries()) {
		const entry = entries[index];
		const ids = Object.values(component.storyIds);
		if (component.count) ids.push(toId(entry.title, 'docs'));
		for (const id of ids) {
			if (owners.has(id)) {
				throw new Error(
					`Duplicate generated Storybook ID "${id}" for ${owners.get(id)} and ${entry.name}. Choose distinct enrollment titles or example IDs before preparing stories.`,
				);
			}
			owners.set(id, entry.name);
		}
	}
	return { entries, generated, components };
}

export async function prepareExamples(options = {}) {
	const { entries, generated, components } = await planExamples(options);
	const outputs = new Map(
		await Promise.all(
			components
				.flatMap((component) => component.outputs)
				.map(async ([file, text]) => [
					file,
					await format(text, {
						parser: 'babel',
						useTabs: true,
						singleQuote: true,
					}),
				]),
		),
	);
	if (outputs.size) {
		await mkdir(generated, { recursive: true });
		for (const [file, text] of outputs) {
			await writeFile(resolve(generated, file), text);
		}
	}
	if (existsSync(generated)) {
		for (const file of await readdir(generated)) {
			if (
				/^(?:maxlength(?:\.stories|-data|-behavior)|examples-[a-z][a-z0-9-]*(?:\.stories|-data))\.js$/.test(
					file,
				) &&
				!outputs.has(file)
			) {
				await unlink(resolve(generated, file));
			}
		}
	}
	return {
		assets: components.flatMap((component) => component.assets),
		count: components.reduce((total, component) => total + component.count, 0),
		mode: entries.length
			? entries.length === 1
				? entries[0].mode
				: 'configured'
			: 'disabled',
	};
}

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	if (process.argv.length > 2)
		throw new Error(
			'Use STORYBOOK_EXAMPLES_CONFIG or the legacy STORYBOOK_MAXLENGTH_ROOT/CATALOG variables to enroll catalogs.',
		);
	const result = await prepareExamples(enrollmentOptionsFromEnvironment());
	if (result.mode === 'disabled') {
		console.log(
			'No component catalogs enrolled; retaining handwritten stories only. Set STORYBOOK_EXAMPLES_CONFIG to an explicit enrollment JSON file, or use STORYBOOK_MAXLENGTH_ROOT/CATALOG for the legacy inline pilot.',
		);
	} else {
		console.log(
			`Prepared ${result.count} component-owned stories (${result.mode}).`,
		);
	}
}
