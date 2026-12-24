import assert from 'node:assert/strict';
import {
	mkdtempSync,
	mkdirSync,
	writeFileSync,
	readFileSync,
	readdirSync,
	rmSync,
	existsSync,
	cpSync,
	symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build, createServer } from 'vite';
import { loadCsf } from 'storybook/internal/csf-tools';
import { prepareExamples, planExamples } from '../scripts/prepare-examples.js';
import { sourceCode } from '../adapter/component-examples.js';

test('preparation imports an explicit early setup export and rejects invalid identifiers', async (t) => {
	const options = fixture(t);
	const example = options.data.examples[0];
	example.live = {
		behavior: { file: 'setup.js', export: 'mount', prepare: 'prepareFeedback' },
	};
	example.behaviorPath = '../examples/setup.js';
	writeFileSync(
		join(options.component, 'examples/setup.js'),
		'export function mount() {}\nexport function prepareFeedback() {}\n',
	);
	const catalog = join(options.component, 'examples/catalog.json');
	writeFileSync(catalog, JSON.stringify(options.data));
	await prepareExamples({ cwd: options.cwd, componentRoot: options.component });
	assert.match(
		readFileSync(
			join(options.cwd, 'stories/generated/maxlength.stories.js'),
			'utf8',
		),
		/prepareFeedback as prepare0/,
	);
	example.live.behavior.prepare = 'invalid();';
	writeFileSync(catalog, JSON.stringify(options.data));
	await assert.rejects(
		prepareExamples({ cwd: options.cwd, componentRoot: options.component }),
		/prepare.*export/i,
	);
});

test('default enrollment selects all seven official component catalogs', async () => {
	const repository = fileURLToPath(new URL('../', import.meta.url));
	const plan = await planExamples({
		cwd: repository,
		enrollmentPath: '.storybook/examples.json',
	});
	assert.deepEqual(plan.entries.map((entry) => entry.name).sort(), [
		'content-warning',
		'dynamic-datalist',
		'form-dropzone',
		'form-fieldset-progress',
		'form-matching-fields',
		'form-maxlength-progress',
		'tabbed-interface',
	]);
	assert.deepEqual(
		plan.components.map((component) => component.count),
		[8, 13, 10, 15, 7, 14, 4],
	);
});

test('welcome navigation includes only eligible stories with the selected titles, and clears for empty enrollment', async (t) => {
	const options = fixture(t);
	const enrollmentPath = saveEnrollment(options, [
		enrollment({ title: 'Custom/Published examples' }),
	]);
	const config = await configuredStorybook(t, enrollmentPath);
	const selected = await config.viteFinal({});
	assert.deepEqual(JSON.parse(selected.define.__COMPONENT_STORIES__), {
		'form-maxlength-progress': {
			'default-counter': 'custom-published-examples--default-counter',
			'french-translation': 'custom-published-examples--french-translation',
		},
	});
	writeFileSync(
		enrollmentPath,
		JSON.stringify({ schemaVersion: 1, components: [] }),
	);
	const empty = await config.viteFinal({});
	assert.deepEqual(JSON.parse(empty.define.__COMPONENT_STORIES__), {});
});

test('form and maxlength catalog browser scenarios skip excluded examples and entirely excluded catalogs', (t) => {
	const options = fixture(t);
	const otherArtifacts = join(options.cwd, 'test-results');
	mkdirSync(otherArtifacts, { recursive: true });
	const otherTrace = join(otherArtifacts, 'unrelated-trace.txt');
	writeFileSync(otherTrace, 'Retain another test run trace.');
	const repository = fileURLToPath(new URL('../', import.meta.url));
	const config = join(options.root, 'playwright.config.mjs');
	writeFileSync(
		config,
		`export default ${JSON.stringify({
			testDir: join(repository, 'test'),
			outputDir: join(options.root, 'browser-results'),
			testMatch: ['form-catalogs.spec.js', 'component-examples.spec.js'],
			reporter: 'json',
			workers: 1,
			retries: 0,
			timeout: 5000,
			use: {
				baseURL: 'http://127.0.0.1:1',
				browserName: 'chromium',
				launchOptions: { executablePath: join(options.root, 'no-browser') },
			},
		})};`,
	);
	const components = [
		'form-fieldset-progress',
		'form-matching-fields',
		'form-maxlength-progress',
	].map((name) => {
		const runtimeRoot = join(options.root, name);
		cpSync(
			join(repository, 'node_modules/@aarongustafson', name),
			runtimeRoot,
			{ recursive: true },
		);
		return enrollment({
			name,
			package: `@aarongustafson/${name}`,
			title: `Catalog fixture/${name}`,
			runtimeRoot,
		});
	});
	const enrollmentPath = saveEnrollment(options, components);
	for (const allExcluded of [false, true]) {
		for (const entry of components) {
			const catalog = JSON.parse(
				readFileSync(
					join(repository, 'node_modules', entry.package, entry.catalogPath),
					'utf8',
				),
			);
			const scenarios = [
				'getting-started',
				'section-events',
				'setup-recovery',
				'password-confirmation',
				'hindi-mismatch-message',
				'default-counter',
				'notification-events',
				'arabic-translation',
			];
			const other = catalog.examples.find(
				(example) =>
					example.storybook !== false && !scenarios.includes(example.id),
			);
			writeFileSync(
				join(entry.runtimeRoot, entry.catalogPath),
				JSON.stringify({
					...catalog,
					examples: catalog.examples.map((example) => ({
						...example,
						storybook: !allExcluded && example.id === other.id,
					})),
				}),
			);
		}
		const env = { ...process.env, STORYBOOK_EXAMPLES_CONFIG: enrollmentPath };
		delete env.STORYBOOK_MAXLENGTH_ROOT;
		delete env.STORYBOOK_MAXLENGTH_CATALOG;
		const result = spawnSync(
			process.execPath,
			[
				join(repository, 'node_modules/@playwright/test/cli.js'),
				'test',
				'--config',
				config,
			],
			{ cwd: options.cwd, env, encoding: 'utf8' },
		);
		assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
		assert.ok(
			existsSync(otherTrace),
			'Discovery must retain other test artifacts',
		);
		const report = JSON.parse(result.stdout);
		assert.equal(report.stats.skipped, 12);
		assert.equal(report.stats.unexpected, 0);
	}
});

test('generated Docs preserves manifest CSS parts without turning configuration into styling controls', async (t) => {
	const options = fixture(t);
	writeFileSync(
		join(options.component, 'custom-elements.json'),
		JSON.stringify({
			modules: [
				{
					declarations: [
						{
							tagName: 'form-maxlength-progress',
							cssParts: [
								{ name: 'counter', description: 'The counter output.' },
							],
						},
					],
				},
			],
		}),
	);
	await prepareExamples({ cwd: options.cwd, componentRoot: options.component });
	const source = readFileSync(
		join(options.cwd, 'stories/generated/maxlength.stories.js'),
		'utf8',
	);
	assert.match(source, /'counter-part'|"counter-part"/);
	assert.match(source, /::part\(counter\)/);
	assert.match(source, /css shadow parts/);
});

test('emitted CSF story IDs match planned IDs for accepted numeric and hyphenated example IDs', async (t) => {
	const options = fixture(t);
	options.data.examples = ['step2', 'item-2', 'trailing-', 'two--hyphens'].map(
		(id) => ({ ...options.data.examples[0], id, title: `Example ${id}` }),
	);
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	await prepareExamples({ cwd: options.cwd, componentRoot: options.component });
	const fileName = join(options.cwd, 'stories/generated/maxlength.stories.js');
	const csf = loadCsf(readFileSync(fileName, 'utf8'), {
		fileName,
		makeTitle: (title) => title,
	}).parse();
	const plan = await planExamples({
		cwd: options.cwd,
		componentRoot: options.component,
	});
	assert.deepEqual(
		csf.stories.map((story) => story.id),
		Object.values(plan.components[0].storyIds),
	);
});

function fixture(t) {
	const root = mkdtempSync(join(tmpdir(), 'storybook-examples-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const component = join(root, 'component');
	const catalog = join(root, 'catalog');
	mkdirSync(join(component, 'examples'), { recursive: true });
	mkdirSync(join(component, 'demo'));
	writeFileSync(join(component, 'define.js'), 'export {};\n');
	writeFileSync(join(component, 'custom-elements.json'), '{"modules": []}');
	mkdirSync(catalog);
	writeFileSync(
		join(component, 'package.json'),
		JSON.stringify({
			name: '@aarongustafson/form-maxlength-progress',
			version: '1.3.0',
		}),
	);
	const data = {
		schemaVersion: 1,
		repository: 'aarongustafson/form-maxlength-progress',
		component: {
			package: '@aarongustafson/form-maxlength-progress',
			tagName: 'form-maxlength-progress',
			version: '1.3.0',
			registrationExport: './define.js',
		},
		styles: '',
		examples: [
			{
				id: 'default-counter',
				title: 'Default counter',
				lang: 'en',
				dir: 'ltr',
				labels: { live: 'Live example', code: 'HTML' },
				html: '<textarea></textarea>',
				description: '',
				styles: '',
				behavior: null,
				sources: [],
			},
			{
				id: 'french-translation',
				title: 'French translation',
				lang: 'fr',
				dir: 'ltr',
				labels: { live: 'Exemple interactif', code: 'HTML' },
				html: '<textarea></textarea>',
				description: '',
				styles: '',
				behavior: null,
				sources: [],
			},
			{ id: 'cdn', storybook: false },
		],
	};
	writeFileSync(join(component, 'examples/catalog.json'), JSON.stringify(data));
	return { root, component, cwd: catalog, data };
}

test('installed-artifact browser discovery stays opt-in for custom datalist enrollments without an installed default catalog', (t) => {
	const options = fixture(t);
	const repository = fileURLToPath(new URL('../', import.meta.url));
	mkdirSync(join(options.cwd, 'stories/generated'), { recursive: true });
	writeFileSync(
		join(options.cwd, 'stories/generated/examples-dynamic-datalist.stories.js'),
		'',
	);
	const enrollmentPath = saveEnrollment(options, [
		enrollment({
			name: 'dynamic-datalist',
			package: '@aarongustafson/dynamic-datalist',
			catalogPath: 'examples/selected.json',
		}),
	]);
	writeFileSync(
		join(options.component, 'examples/selected.json'),
		JSON.stringify(options.data),
	);
	const env = { ...process.env, STORYBOOK_EXAMPLES_CONFIG: enrollmentPath };
	delete env.STORYBOOK_MAXLENGTH_ROOT;
	delete env.STORYBOOK_MAXLENGTH_CATALOG;
	delete env.STORYBOOK_INSTALLED_ARTIFACT_TESTS;
	const result = spawnSync(
		process.execPath,
		[
			join(repository, 'node_modules/@playwright/test/cli.js'),
			'test',
			'--list',
			'--pass-with-no-tests',
			'--config',
			join(repository, 'playwright.config.js'),
			'test/module-assets.spec.js',
		],
		{ cwd: options.cwd, env, encoding: 'utf8' },
	);
	assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
	assert.doesNotMatch(result.stdout, /installed datalist/);
});

test('JavaScript source without live behavior metadata remains display-only code', () => {
	assert.equal(
		sourceCode({
			sources: [{ language: 'javascript', file: 'setup.js', code: 'setup();' }],
		}),
		'<script type="module">\nsetup();\n</script>',
	);
});

test('preparation generates discoverable stories and copies only eligible component content', async (t) => {
	const options = fixture(t);
	const result = await prepareExamples({
		cwd: options.cwd,
		componentRoot: options.component,
	});
	assert.equal(result.count, 2);
	const story = readFileSync(
		join(options.cwd, 'stories/generated/maxlength.stories.js'),
		'utf8',
	);
	assert.match(story, /export const DefaultCounter/);
	assert.match(story, /export const FrenchTranslation/);
	assert.doesNotMatch(story, /export const Cdn/);
	assert.ok(
		story.indexOf('DefaultCounter') < story.indexOf('FrenchTranslation'),
	);
	assert.match(story, /Component examples\/Maxlength progress/);
});

test('planning Vite assets does not replace or remove generated stories', async (t) => {
	const options = fixture(t);
	const input = { cwd: options.cwd, componentRoot: options.component };
	await prepareExamples(input);
	const generated = join(options.cwd, 'stories/generated/maxlength.stories.js');
	const baseline = readFileSync(generated, 'utf8');
	options.data.examples[0].title = 'Planned but not written';
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	const { planExamples } = await import('../scripts/prepare-examples.js');
	const plan = await planExamples(input);
	assert.match(plan.components[0].outputs[0][1], /Planned but not written/);
	assert.equal(readFileSync(generated, 'utf8'), baseline);
});

test('accepted hyphen-separated IDs generate valid exports and refuse normalized collisions before writes', async (t) => {
	const options = fixture(t);
	options.data.examples[0].id = 'default--counter';
	options.data.examples[1].id = 'french-translation-';
	const save = () =>
		writeFileSync(
			join(options.component, 'examples/catalog.json'),
			JSON.stringify(options.data),
		);
	const prepare = () =>
		prepareExamples({ cwd: options.cwd, componentRoot: options.component });
	save();
	assert.equal((await prepare()).count, 2);
	const output = join(options.cwd, 'stories/generated/maxlength.stories.js');
	const baseline = readFileSync(output, 'utf8');
	assert.match(baseline, /export const DefaultCounter/);
	assert.match(baseline, /export const FrenchTranslation/);
	options.data.examples[1].id = 'default-counter';
	save();
	await assert.rejects(prepare(), /Duplicate generated story.*DefaultCounter/);
	assert.equal(readFileSync(output, 'utf8'), baseline);
});

test('preparation rejects mismatched artifacts before changing generated stories', async (t) => {
	const options = fixture(t);
	options.data.component.version = '0.0.0';
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	await assert.rejects(
		prepareExamples({ cwd: options.cwd, componentRoot: options.component }),
		/version/,
	);
	assert.equal(
		existsSync(join(options.cwd, 'stories/generated/maxlength.stories.js')),
		false,
	);
});

test('preparation imports each named behavior from its demo-relative module, not embedded source', async (t) => {
	const options = fixture(t);
	mkdirSync(join(options.cwd, 'stories/generated'), { recursive: true });
	writeFileSync(
		join(options.cwd, 'stories/generated/maxlength-behavior.js'),
		'throw new Error("Obsolete copied module");',
	);
	for (const [index, example] of options.data.examples.slice(0, 2).entries()) {
		const file = `behavior-${index}.js`;
		example.live = { behavior: { file, export: 'initialize' } };
		example.behaviorPath = `../examples/${file}`;
		example.behavior = 'throw new Error("Do not execute catalog text");';
		writeFileSync(
			join(options.component, 'examples', file),
			'export function initialize(root) { return () => {}; }\n',
		);
	}
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	await prepareExamples({ cwd: options.cwd, componentRoot: options.component });
	const story = readFileSync(
		join(options.cwd, 'stories/generated/maxlength.stories.js'),
		'utf8',
	);
	for (const index of [0, 1]) {
		assert.match(
			story,
			new RegExp(
				`initialize as mount${index}\\s*}\\s*from ['"]\\.\\./\\.\\./\\.\\./component/examples/behavior-${index}\\.js['"]`,
			),
		);
	}
	assert.doesNotMatch(story, /Do not execute catalog text/);
	assert.equal(
		existsSync(join(options.cwd, 'stories/generated/maxlength-behavior.js')),
		false,
	);
});

test('preparation rejects missing or escaping behavior modules before writing output', async (t) => {
	const options = fixture(t);
	const example = options.data.examples[0];
	example.live = { behavior: { file: 'behavior.js', export: 'mount' } };
	for (const [path, message] of [
		[null, /behaviorPath/],
		['https://example.test/behavior.js', /relative behaviorPath/],
		['../examples/missing.js', /behavior module.*missing/i],
		['../../outside.js', /outside.*component/i],
	]) {
		example.behaviorPath = path;
		writeFileSync(
			join(options.component, 'examples/catalog.json'),
			JSON.stringify(options.data),
		);
		await assert.rejects(
			prepareExamples({ cwd: options.cwd, componentRoot: options.component }),
			message,
		);
		assert.equal(existsSync(join(options.cwd, 'stories/generated')), false);
	}
	writeFileSync(join(options.root, 'outside.js'), 'export function mount() {}');
	symlinkSync(
		join(options.root, 'outside.js'),
		join(options.component, 'examples/linked.js'),
	);
	example.behaviorPath = '../examples/linked.js';
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	await assert.rejects(
		prepareExamples({ cwd: options.cwd, componentRoot: options.component }),
		/outside.*component/i,
	);
});

test('preparation excludes document opt-outs and refuses unsupported eligible contexts and assets', async (t) => {
	const options = fixture(t);
	options.data.examples[2] = {
		id: 'document-example',
		storybook: false,
		live: { context: 'document' },
	};
	const prepare = () =>
		prepareExamples({ cwd: options.cwd, componentRoot: options.component });
	const save = () =>
		writeFileSync(
			join(options.component, 'examples/catalog.json'),
			JSON.stringify(options.data),
		);
	save();
	assert.equal((await prepare()).count, 2);
	const output = join(options.cwd, 'stories/generated/maxlength.stories.js');
	const baseline = readFileSync(output, 'utf8');
	options.data.examples[2].storybook = true;
	save();
	await assert.rejects(prepare(), /document.*not supported/i);
	assert.equal(readFileSync(output, 'utf8'), baseline);
	options.data.examples[2].storybook = false;
	options.data.assets = [
		{ file: 'image.png', output: 'examples/assets/image.png' },
	];
	save();
	await assert.rejects(prepare(), /asset.*mapping/i);
	assert.equal(readFileSync(output, 'utf8'), baseline);
});

test('declared JS helpers map compiled output bytes without authored inputs and serve unchanged relative modules', async (t) => {
	const options = fixture(t);
	const bytes = 'export { answer } from "./responses.js";\n';
	mkdirSync(join(options.component, 'examples/assets'));
	writeFileSync(join(options.component, 'examples/assets/mock-api.js'), bytes);
	writeFileSync(
		join(options.component, 'examples/assets/responses.js'),
		'export const answer = 42;\n',
	);
	options.data.assets = ['mock-api', 'responses'].map((name) => ({
		file: `assets/${name}.js`,
		output: `examples/assets/${name}.js`,
	}));
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	const { assets } = await prepareExamples({
		cwd: options.cwd,
		componentRoot: options.component,
	});
	const { exampleAssetsPlugin } = await import('../scripts/example-assets.js');
	const prefix = 'component-assets/form-maxlength-progress/examples/assets/';
	assert.equal(assets.length, 2);
	assert.equal(assets[0].fileName, `${prefix}mock-api.js`);
	assert.equal(assets[0].source.toString(), bytes);
	const server = await createServer({
		configFile: false,
		root: options.cwd,
		server: { host: '127.0.0.1', port: 0 },
		plugins: [exampleAssetsPlugin(assets)],
	});
	t.after(() => server.close());
	await server.listen();
	const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
	for (const asset of assets) {
		const response = await fetch(new URL(asset.fileName, base));
		assert.match(response.headers.get('content-type'), /javascript/);
		assert.deepEqual(Buffer.from(await response.arrayBuffer()), asset.source);
	}
	assert.equal(
		(await fetch(new URL(`${prefix}undeclared.js`, base))).status,
		404,
	);
	await build({
		configFile: false,
		root: options.cwd,
		logLevel: 'silent',
		plugins: [exampleAssetsPlugin(assets)],
		build: {
			outDir: 'dist',
			lib: { entry: join(options.component, 'define.js'), formats: ['es'] },
		},
	});
	for (const asset of assets)
		assert.deepEqual(
			readFileSync(join(options.cwd, 'dist', asset.fileName)),
			asset.source,
		);
	await assert.rejects(
		build({
			configFile: false,
			root: options.cwd,
			logLevel: 'silent',
			plugins: [
				{
					name: 'collision',
					generateBundle() {
						this.emitFile({
							type: 'asset',
							fileName: assets[0].fileName,
							source: 'other',
						});
					},
				},
				exampleAssetsPlugin(assets),
			],
			build: {
				write: false,
				lib: { entry: join(options.component, 'define.js'), formats: ['es'] },
			},
		}),
		/asset.*collision/i,
	);
});

test('declared media, SVG, presentation and CSS assets keep their bytes, MIME types and generated URL context', async (t) => {
	const options = fixture(t);
	const inputs = [
		['sample.mp4', Buffer.from([0, 255, 1, 128]), 'video/mp4'],
		['frame.html', Buffer.from('<h1>Presentation</h1>'), 'text/html'],
		['frame.css', Buffer.from('body { color: CanvasText; }'), 'text/css'],
		[
			'image.svg',
			Buffer.from(
				'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="navy"/></svg>',
			),
			'image/svg+xml',
		],
	];
	mkdirSync(join(options.component, 'examples/assets'));
	for (const [name, bytes] of inputs)
		writeFileSync(join(options.component, 'examples/assets', name), bytes);
	options.data.assets = inputs.map(([name]) => ({
		file: `media/${name}`,
		output: `examples/assets/${name}`,
	}));
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	const { assets } = await prepareExamples({
		cwd: options.cwd,
		componentRoot: options.component,
	});
	const generated = readFileSync(
		join(options.cwd, 'stories/generated/maxlength.stories.js'),
		'utf8',
	);
	assert.match(generated, /demoBase:\s*["']demo\/["']/);
	const { exampleAssetsPlugin } = await import('../scripts/example-assets.js');
	const server = await createServer({
		configFile: false,
		root: options.cwd,
		server: { host: '127.0.0.1', port: 0 },
		plugins: [exampleAssetsPlugin(assets)],
	});
	t.after(() => server.close());
	await server.listen();
	const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
	for (const [index, [name, bytes, type]] of inputs.entries()) {
		const output = `examples/assets/${name}`;
		const url = `component-assets/form-maxlength-progress/${output}`;
		assert.ok(generated.includes(output));
		assert.ok(generated.includes(url));
		const response = await fetch(new URL(url, base));
		assert.ok(response.headers.get('content-type').startsWith(type));
		assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
		assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
		assert.equal(assets[index].fileName, url);
	}
	assert.equal(
		(
			await fetch(
				new URL('component-assets/form-maxlength-progress/missing.mp4', base),
			)
		).status,
		404,
	);
	await build({
		configFile: false,
		root: options.cwd,
		logLevel: 'silent',
		plugins: [exampleAssetsPlugin(assets)],
		build: {
			outDir: 'dist',
			lib: { entry: join(options.component, 'define.js'), formats: ['es'] },
		},
	});
	for (const asset of assets)
		assert.deepEqual(
			readFileSync(join(options.cwd, 'dist', asset.fileName)),
			asset.source,
		);
});

test('JS asset validation fails before replacing output on unsafe paths, missing files, symlinks, kinds and collisions', async (t) => {
	const options = fixture(t);
	const prepare = () =>
		prepareExamples({ cwd: options.cwd, componentRoot: options.component });
	await prepare();
	const generated = join(options.cwd, 'stories/generated/maxlength.stories.js');
	const baseline = readFileSync(generated, 'utf8');
	mkdirSync(join(options.component, 'examples/assets'));
	writeFileSync(
		join(options.component, 'examples/assets/mock.js'),
		'export {};\n',
	);
	symlinkSync('mock.js', join(options.component, 'examples/assets/link.js'));
	symlinkSync('assets', join(options.component, 'examples/linked'));
	const valid = { file: 'assets/mock.js', output: 'examples/assets/mock.js' };
	const publicFile = join(
		options.cwd,
		'public/component-assets/form-maxlength-progress/examples/assets/mock.js',
	);
	mkdirSync(join(publicFile, '..'), { recursive: true });
	writeFileSync(publicFile, 'existing public file');
	for (const [assets, message] of [
		[[valid], /asset.*collision/i],
		[[{ ...valid, output: '../outside.js' }], /asset.*path/i],
		[
			[{ ...valid, output: 'examples/../examples/assets/mock.js' }],
			/asset.*path/i,
		],
		[[{ ...valid, output: '/absolute.js' }], /asset.*path/i],
		[[{ ...valid, output: 'examples/assets/%2e%2e.js' }], /asset.*path/i],
		[[{ ...valid, output: 'examples/assets/mock.js?raw' }], /asset.*path/i],
		[[{ ...valid, output: 'examples\\assets\\mock.js' }], /asset.*path/i],
		[[{ ...valid, file: 'https://example.test/helper.js' }], /asset.*path/i],
		[[{ ...valid, output: 'examples/assets/missing.js' }], /asset.*missing/i],
		[[{ ...valid, output: 'examples/assets/link.js' }], /asset.*symlink/i],
		[[{ ...valid, output: 'examples/linked/mock.js' }], /asset.*symlink/i],
		[[{ ...valid, output: 'examples/assets/image.png' }], /asset.*mapping/i],
		[[{ ...valid, output: 'examples/assets/mock.html' }], /asset.*mapping/i],
		[[{ ...valid, kind: 'document' }], /asset.*mapping/i],
		[{}, /assets.*array/i],
	]) {
		options.data.assets = assets;
		writeFileSync(
			join(options.component, 'examples/catalog.json'),
			JSON.stringify(options.data),
		);
		await assert.rejects(prepare(), message);
		assert.equal(readFileSync(generated, 'utf8'), baseline);
	}
	rmSync(publicFile);
	options.data.assets = [valid, valid];
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	await assert.rejects(prepare(), /asset.*collision/i);
	assert.equal(readFileSync(generated, 'utf8'), baseline);
	options.data.assets = [valid];
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	await prepare();
	const linkedRoot = join(options.root, 'linked-component');
	symlinkSync(options.component, linkedRoot);
	await assert.rejects(
		prepareExamples({ cwd: options.cwd, componentRoot: linkedRoot }),
		/asset.*symlink/i,
	);
});

test('explicit local mode reports a missing catalog with an actionable diagnostic', async (t) => {
	const options = fixture(t);
	rmSync(join(options.component, 'examples/catalog.json'));
	await assert.rejects(
		prepareExamples({ cwd: options.cwd, componentRoot: options.component }),
		/Missing example catalog.*build.*explicit/is,
	);
});

test('unenrolled mode does not silently discover sibling or installed catalogs', async (t) => {
	const options = fixture(t);
	cpSync(
		options.component,
		join(options.cwd, 'node_modules/@aarongustafson/form-maxlength-progress'),
		{ recursive: true },
	);
	const result = await prepareExamples({ cwd: options.cwd });
	assert.equal(result.count, 0);
	assert.equal(result.mode, 'disabled');
	assert.equal(
		existsSync(join(options.cwd, 'stories/generated/maxlength.stories.js')),
		false,
	);
});

test('explicit published enrollment consumes its selected catalog and fails without replacing stories when missing', async (t) => {
	const options = fixture(t);
	const installed = join(
		options.cwd,
		'node_modules/@aarongustafson/form-maxlength-progress',
	);
	cpSync(options.component, installed, { recursive: true });
	const catalogPath = 'examples/catalog.json';
	const result = await prepareExamples({ cwd: options.cwd, catalogPath });
	assert.equal(result.count, 2);
	assert.equal(result.mode, 'published');
	const output = join(options.cwd, 'stories/generated/maxlength.stories.js');
	const baseline = readFileSync(output, 'utf8');
	rmSync(installed, { recursive: true });
	await assert.rejects(
		prepareExamples({ cwd: options.cwd, catalogPath }),
		/Missing example catalog.*install.*explicit/is,
	);
	assert.equal(readFileSync(output, 'utf8'), baseline);
});

test('catalog enrollment rejects empty values and paths outside the package', async (t) => {
	const options = fixture(t);
	for (const catalogPath of ['', '../../outside.json']) {
		await assert.rejects(
			prepareExamples({
				cwd: options.cwd,
				componentRoot: options.component,
				catalogPath,
			}),
			/catalog.*(?:nonempty|outside)/i,
		);
	}
});

function enrollment(overrides = {}) {
	return {
		name: 'form-maxlength-progress',
		package: '@aarongustafson/form-maxlength-progress',
		title: 'Component examples/Maxlength progress',
		runtimeRoot: './component',
		catalogPath: 'examples/catalog.json',
		demoBase: 'demo/',
		registrationExport: './define.js',
		cemPath: 'custom-elements.json',
		...overrides,
	};
}

function saveEnrollment(options, components) {
	const file = join(options.root, 'enrollment.json');
	writeFileSync(file, JSON.stringify({ schemaVersion: 1, components }));
	return file;
}

test('explicit enrollment uses each component and its configured catalog, demo base, registration and manifest', async (t) => {
	const options = fixture(t);
	const second = join(options.root, 'second');
	cpSync(options.component, second, { recursive: true });
	const data = structuredClone(options.data);
	data.repository = 'aarongustafson/dynamic-datalist';
	data.component.package = '@aarongustafson/dynamic-datalist';
	data.component.tagName = 'dynamic-datalist';
	data.component.registrationExport = './register.js';
	data.publicFiles = ['register.js', 'api.json'];
	data.examples[0].live = {
		behavior: { file: 'behavior.js', export: 'mount' },
	};
	data.examples[0].behaviorPath = '../../behaviors/setup.js';
	mkdirSync(join(second, 'compiled'));
	mkdirSync(join(second, 'site/demo'), { recursive: true });
	mkdirSync(join(second, 'behaviors'));
	writeFileSync(
		join(second, 'package.json'),
		JSON.stringify({
			name: data.component.package,
			version: data.component.version,
		}),
	);
	writeFileSync(join(second, 'compiled/use-cases.json'), JSON.stringify(data));
	writeFileSync(join(second, 'register.js'), 'export {};\n');
	writeFileSync(join(second, 'api.json'), '{"modules": []}');
	writeFileSync(
		join(second, 'behaviors/setup.js'),
		'export function mount() {}\n',
	);
	const enrollmentPath = saveEnrollment(options, [
		enrollment(),
		enrollment({
			name: 'dynamic-datalist',
			package: data.component.package,
			title: 'Component examples/Dynamic datalist',
			runtimeRoot: './second',
			catalogPath: 'compiled/use-cases.json',
			demoBase: 'site/demo/',
			registrationExport: './register.js',
			cemPath: 'api.json',
		}),
	]);
	const result = await prepareExamples({ cwd: options.cwd, enrollmentPath });
	assert.equal(result.count, 4);
	const generated = join(options.cwd, 'stories/generated');
	assert.match(
		readFileSync(join(generated, 'maxlength.stories.js'), 'utf8'),
		/Component examples\/Maxlength progress/,
	);
	const story = readFileSync(
		join(generated, 'examples-dynamic-datalist.stories.js'),
		'utf8',
	);
	assert.match(story, /@aarongustafson\/dynamic-datalist\/register\.js/);
	assert.match(story, /component: 'dynamic-datalist'/);
	assert.match(story, /\.\.\/\.\.\/\.\.\/second\/behaviors\/setup\.js/);
	assert.match(story, /github\.com\/aarongustafson\/dynamic-datalist#readme/);
});

test('colliding generated story and Docs IDs fail before any output is replaced or removed', async (t) => {
	const options = fixture(t);
	const second = join(options.root, 'second');
	cpSync(options.component, second, { recursive: true });
	const data = structuredClone(options.data);
	data.component.package = '@aarongustafson/dynamic-datalist';
	data.component.tagName = 'dynamic-datalist';
	writeFileSync(
		join(second, 'package.json'),
		JSON.stringify({
			name: data.component.package,
			version: data.component.version,
		}),
	);
	const catalogFile = join(second, 'examples/catalog.json');
	writeFileSync(catalogFile, JSON.stringify(data));
	const selected = [
		enrollment(),
		enrollment({
			name: 'dynamic-datalist',
			package: data.component.package,
			title: 'Custom/Suggestions',
			runtimeRoot: './second',
		}),
	];
	const enrollmentPath = saveEnrollment(options, selected);
	await prepareExamples({ cwd: options.cwd, enrollmentPath });
	const generated = join(options.cwd, 'stories/generated');
	writeFileSync(
		join(generated, 'maxlength-behavior.js'),
		'retained on failure',
	);
	const snapshot = () =>
		Object.fromEntries(
			readdirSync(generated).map((file) => [
				file,
				readFileSync(join(generated, file), 'utf8'),
			]),
		);
	const before = snapshot();
	for (const title of [
		selected[0].title,
		'Component examples/Maxlength_progress',
	]) {
		selected[1].title = title;
		saveEnrollment(options, selected);
		await assert.rejects(
			prepareExamples({ cwd: options.cwd, enrollmentPath }),
			/duplicate generated Storybook ID.*maxlength-progress--default-counter.*form-maxlength-progress.*dynamic-datalist/is,
		);
		assert.deepEqual(snapshot(), before);
	}
	data.examples[0].id = 'different-example';
	data.examples[1].id = 'another-example';
	writeFileSync(catalogFile, JSON.stringify(data));
	await assert.rejects(
		planExamples({ cwd: options.cwd, enrollmentPath }),
		/duplicate generated Storybook ID.*--docs/is,
	);
	assert.deepEqual(snapshot(), before);
	selected[1].title = 'Custom/Suggestions';
	saveEnrollment(options, selected);
	const valid = await planExamples({ cwd: options.cwd, enrollmentPath });
	assert.equal(
		valid.components[0].storyIds['default-counter'],
		'component-examples-maxlength-progress--default-counter',
	);
	assert.equal(
		valid.components[1].storyIds['different-example'],
		'custom-suggestions--different-example',
	);
});

test('handwritten CSF story and Docs IDs reject catalog collisions before writes without executing stories', async (t) => {
	const options = fixture(t);
	const selected = enrollment();
	const enrollmentPath = saveEnrollment(options, [selected]);
	await prepareExamples({ cwd: options.cwd, enrollmentPath });
	const generated = join(options.cwd, 'stories/generated');
	writeFileSync(join(generated, 'maxlength-behavior.js'), 'retain on refusal');
	const snapshot = () =>
		Object.fromEntries(
			readdirSync(generated).map((file) => [
				file,
				readFileSync(join(generated, file), 'utf8'),
			]),
		);
	const before = snapshot();
	const authored = join(options.cwd, 'stories/authored');
	mkdirSync(authored);
	writeFileSync(
		join(authored, 'welcome.stories.js'),
		`
		import preview from '../../.storybook/preview.js';
		throw new Error('Story source must never execute during planning');
		const meta = preview.meta({ title: 'Introduction' });
		export const Welcome = meta.story({});
		export default meta;
	`,
	);
	writeFileSync(
		join(authored, 'explicit.stories.js'),
		`
		export default { id: 'reserved-playground', title: 'A different title' };
		export const Named = { parameters: { __id: 'reserved-playground--custom' } };
	`,
	);
	writeFileSync(
		join(authored, 'docs.stories.js'),
		`
		export default { title: 'Authored reference', tags: ['autodocs'] };
		export const Example = {};
	`,
	);
	writeFileSync(
		join(authored, 'automatic.stories.js'),
		`
		export default {};
		export const Basic = {};
	`,
	);
	for (const [title, id, expected] of [
		['Introduction', 'welcome', 'introduction--welcome'],
		['Reserved playground', 'custom', 'reserved-playground--custom'],
		['Authored reference', 'docs', 'authored-reference--docs'],
		['authored/automatic', 'basic', 'authored-automatic--basic'],
	]) {
		selected.title = title;
		saveEnrollment(options, [selected]);
		options.data.examples[0].id = id;
		writeFileSync(
			join(options.component, 'examples/catalog.json'),
			JSON.stringify(options.data),
		);
		await assert.rejects(
			prepareExamples({ cwd: options.cwd, enrollmentPath }),
			(error) =>
				/duplicate.*Storybook ID/i.test(error.message) &&
				error.message.includes(expected) &&
				error.message.includes('.stories.js'),
		);
		assert.deepEqual(snapshot(), before);
	}
	selected.title = 'Distinct published examples';
	saveEnrollment(options, [selected]);
	await prepareExamples({ cwd: options.cwd, enrollmentPath });
	assert.equal(
		(await planExamples({ cwd: options.cwd, enrollmentPath })).components[0]
			.storyIds.basic,
		'distinct-published-examples--basic',
	);
});

test('the tabs Playground initializes when a selected CEM omits optional cssParts', async (t) => {
	const options = fixture(t);
	const repository = fileURLToPath(new URL('../', import.meta.url));
	const stubs = {
		lit: 'export const html = () => {};',
		'storybook/test': 'export const fn = () => () => {};',
		'@aarongustafson/tabbed-interface/define.js': 'export {};',
		'../.storybook/preview.js':
			'export default { meta: (annotations) => ({ ...annotations, story: (story) => story }) };',
		'./workbench.js':
			'export const componentDocs = () => ""; export const escapeAttribute = (value) => value;',
		'@aarongustafson/tabbed-interface/custom-elements.json':
			'export default {modules:[{declarations:[{tagName:"tabbed-interface"}]}]};',
	};
	const result = await build({
		configFile: false,
		root: options.cwd,
		logLevel: 'silent',
		plugins: [
			{
				name: 'selected-manifest-fixture',
				enforce: 'pre',
				resolveId(id) {
					if (Object.hasOwn(stubs, id))
						return `\0fixture:${Object.keys(stubs).indexOf(id)}`;
				},
				load(id) {
					if (id.startsWith('\0fixture:'))
						return Object.values(stubs)[Number(id.slice('\0fixture:'.length))];
				},
			},
		],
		build: {
			write: false,
			lib: {
				entry: join(repository, 'stories/tabs.stories.js'),
				formats: ['es'],
			},
		},
	});
	const chunk = [result]
		.flat()
		.flatMap((bundle) => bundle.output)
		.find((file) => file.type === 'chunk' && file.isEntry);
	const story = await import(
		`data:text/javascript;base64,${Buffer.from(chunk.code).toString('base64')}`
	);
	assert.equal(story.default.component, 'tabbed-interface');
	assert.equal(story.Default.name, 'Playground');
	assert.equal(
		Object.values(story.default.argTypes).some(
			(type) => type.table?.category === 'css shadow parts',
		),
		false,
	);
});

test('enrollment fails before replacing stories for missing, escaping or mismatched runtime inputs', async (t) => {
	const options = fixture(t);
	const selected = enrollment();
	const enrollmentPath = saveEnrollment(options, [selected]);
	await prepareExamples({ cwd: options.cwd, enrollmentPath });
	const output = join(options.cwd, 'stories/generated/maxlength.stories.js');
	assert.ok(
		existsSync(output),
		'explicit enrollment must generate its stories',
	);
	const baseline = readFileSync(output, 'utf8');
	for (const [field, value, message] of [
		['registrationExport', './missing.js', /registration.*missing/i],
		['registrationExport', './other.js', /registration.*mismatch/i],
		['cemPath', 'missing.json', /manifest.*missing/i],
		['cemPath', '../outside.json', /manifest.*outside/i],
		['demoBase', '../outside/', /demo base.*outside/i],
		['catalogPath', 'missing.json', /missing example catalog/i],
	]) {
		writeFileSync(join(options.component, 'other.js'), 'export {};\n');
		saveEnrollment(options, [{ ...selected, [field]: value }]);
		await assert.rejects(
			prepareExamples({ cwd: options.cwd, enrollmentPath }),
			message,
		);
		assert.equal(readFileSync(output, 'utf8'), baseline);
	}
});

test('a published inline catalog resolves behavior from a logical unpublished demo base', async (t) => {
	const options = fixture(t);
	options.data.examples[0].live = {
		behavior: { file: 'setup.js', export: 'mount' },
	};
	options.data.examples[0].behaviorPath = '../examples/setup.js';
	writeFileSync(
		join(options.component, 'examples/setup.js'),
		'export function mount() { return () => {}; }\n',
	);
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	const installed = join(
		options.cwd,
		'node_modules/@aarongustafson/form-maxlength-progress',
	);
	cpSync(options.component, installed, { recursive: true });
	rmSync(join(installed, 'demo'), { recursive: true });
	const prepare = () =>
		prepareExamples({
			cwd: options.cwd,
			catalogPath: 'examples/catalog.json',
		});
	const result = await prepare();
	assert.equal(result.mode, 'published');
	assert.equal(result.count, 2);
	const output = join(options.cwd, 'stories/generated/maxlength.stories.js');
	const baseline = readFileSync(output, 'utf8');
	assert.match(
		baseline,
		/node_modules\/@aarongustafson\/form-maxlength-progress\/examples\/setup\.js/,
	);
	rmSync(join(installed, 'examples/setup.js'));
	await assert.rejects(prepare(), /behavior module.*missing/i);
	assert.equal(readFileSync(output, 'utf8'), baseline);
});

test('duplicate enrollment and conflicting legacy selection are actionable errors', async (t) => {
	const options = fixture(t);
	const selected = enrollment();
	const enrollmentPath = saveEnrollment(options, [selected, selected]);
	await assert.rejects(
		prepareExamples({ cwd: options.cwd, enrollmentPath }),
		/duplicate.*enrollment/i,
	);
	saveEnrollment(options, [selected]);
	await assert.rejects(
		prepareExamples({
			cwd: options.cwd,
			enrollmentPath,
			componentRoot: options.component,
		}),
		/duplicate.*enrollment.*MAXLENGTH/i,
	);
});

test('removing explicit enrollment removes only adapter-owned generated files', async (t) => {
	const options = fixture(t);
	const enrollmentPath = saveEnrollment(options, [enrollment()]);
	await prepareExamples({ cwd: options.cwd, enrollmentPath });
	const generated = join(options.cwd, 'stories/generated');
	assert.ok(existsSync(join(generated, 'maxlength.stories.js')));
	writeFileSync(
		join(generated, 'examples-dynamic-datalist.stories.js'),
		'stale',
	);
	writeFileSync(join(generated, 'examples-dynamic-datalist-data.js'), 'stale');
	writeFileSync(join(generated, 'unrelated.js'), 'keep');
	assert.equal((await prepareExamples({ cwd: options.cwd })).mode, 'disabled');
	assert.equal(existsSync(join(generated, 'maxlength.stories.js')), false);
	assert.equal(
		existsSync(join(generated, 'examples-dynamic-datalist.stories.js')),
		false,
	);
	assert.equal(
		existsSync(join(generated, 'examples-dynamic-datalist-data.js')),
		false,
	);
	assert.equal(readFileSync(join(generated, 'unrelated.js'), 'utf8'), 'keep');
});

async function configuredStorybook(t, enrollmentPath) {
	const previous = Object.fromEntries(
		[
			'STORYBOOK_EXAMPLES_CONFIG',
			'STORYBOOK_MAXLENGTH_ROOT',
			'STORYBOOK_MAXLENGTH_CATALOG',
		].map((name) => [name, process.env[name]]),
	);
	delete process.env.STORYBOOK_MAXLENGTH_ROOT;
	delete process.env.STORYBOOK_MAXLENGTH_CATALOG;
	process.env.STORYBOOK_EXAMPLES_CONFIG = enrollmentPath;
	t.after(() => {
		for (const [name, value] of Object.entries(previous)) {
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
	});
	return (
		await import(
			`../.storybook/main.js?config=${encodeURIComponent(enrollmentPath)}`
		)
	).default;
}

test('Storybook selects configured runtime and CEM roots together', async (t) => {
	const options = fixture(t);
	const enrollmentPath = saveEnrollment(options, [
		enrollment({ cemPath: 'api.json' }),
	]);
	writeFileSync(join(options.component, 'api.json'), '{"modules": []}');
	const config = await configuredStorybook(t, enrollmentPath);
	assert.equal(
		config.framework.options.customElementsManifest[0],
		join(options.component, 'api.json'),
	);
	const generated = fileURLToPath(
		new URL('../stories/generated/', import.meta.url),
	);
	const snapshot = () =>
		existsSync(generated)
			? Object.fromEntries(
					readdirSync(generated).map((file) => [
						file,
						readFileSync(join(generated, file), 'utf8'),
					]),
				)
			: {};
	const before = snapshot();
	const vite = await config.viteFinal({});
	assert.deepEqual(
		snapshot(),
		before,
		'Vite configuration must not write application stories',
	);
	assert.ok(
		vite.resolve.alias.some(
			(alias) =>
				alias.find === '@aarongustafson/form-maxlength-progress' &&
				alias.replacement === options.component,
		),
	);
});

test('handwritten registration and CEM imports build from the enrolled entry points', async (t) => {
	const options = fixture(t);
	const enrollmentPath = saveEnrollment(options, [
		enrollment({ registrationExport: './register.js', cemPath: 'api.json' }),
	]);
	rmSync(join(options.component, 'define.js'));
	writeFileSync(
		join(options.component, 'register.js'),
		"export const registration = 'enrolled-runtime';\n",
	);
	writeFileSync(
		join(options.component, 'api.json'),
		JSON.stringify({
			modules: [
				{
					declarations: [
						{
							tagName: 'form-maxlength-progress',
							cssParts: [{ name: 'counter', description: 'Enrolled CSS part' }],
						},
					],
				},
			],
		}),
	);
	options.data.component.registrationExport = './register.js';
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	const entry = join(options.cwd, 'probe.js');
	writeFileSync(
		entry,
		`
import { registration } from '@aarongustafson/form-maxlength-progress/define.js';
import manifest from '@aarongustafson/form-maxlength-progress/custom-elements.json';
export { registration, manifest };
`,
	);
	const config = await configuredStorybook(t, enrollmentPath);
	const vite = await config.viteFinal({});
	const result = await build({
		...vite,
		configFile: false,
		root: options.cwd,
		logLevel: 'silent',
		build: { write: false, lib: { entry, formats: ['es'] } },
	});
	const chunk = (Array.isArray(result) ? result : [result])
		.flatMap((result) => result.output)
		.find((file) => file.type === 'chunk' && file.isEntry);
	const module = await import(
		`data:text/javascript;base64,${Buffer.from(chunk.code).toString('base64')}`
	);
	assert.equal(module.registration, 'enrolled-runtime');
	assert.equal(
		module.manifest.modules[0]?.declarations[0]?.cssParts[0]?.description,
		'Enrolled CSS part',
	);
});

test('catalogs without repository use explicit package repository metadata for their README links', async (t) => {
	const options = fixture(t);
	delete options.data.repository;
	options.data.component.package = '@aarongustafson/dynamic-datalist';
	options.data.component.tagName = 'dynamic-datalist';
	options.data.examples[0].description = 'Read ../README.md';
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	const enrollmentPath = saveEnrollment(options, [
		enrollment({
			name: 'dynamic-datalist',
			package: '@aarongustafson/dynamic-datalist',
			title: 'Component examples/Dynamic datalist',
		}),
	]);
	for (const repository of [
		{ type: 'git', url: 'git+https://github.com/example-owner/reference.git' },
		'https://github.com/example-owner/reference',
	]) {
		writeFileSync(
			join(options.component, 'package.json'),
			JSON.stringify({
				name: options.data.component.package,
				version: options.data.component.version,
				repository,
			}),
		);
		await prepareExamples({ cwd: options.cwd, enrollmentPath });
		const generated = join(options.cwd, 'stories/generated');
		assert.match(
			readFileSync(
				join(generated, 'examples-dynamic-datalist.stories.js'),
				'utf8',
			),
			/github\.com\/example-owner\/reference#readme/,
		);
		assert.match(
			readFileSync(
				join(generated, 'examples-dynamic-datalist-data.js'),
				'utf8',
			),
			/github\.com\/example-owner\/reference\/blob\/main\/README\.md/,
		);
	}
});

test('malformed explicit enrollment fails with configuration diagnostics', async (t) => {
	const options = fixture(t);
	const enrollmentPath = join(options.root, 'enrollment.json');
	for (const value of [
		null,
		{ schemaVersion: 2, components: [] },
		{ schemaVersion: 1, components: [null] },
	]) {
		writeFileSync(enrollmentPath, JSON.stringify(value));
		await assert.rejects(
			prepareExamples({ cwd: options.cwd, enrollmentPath }),
			/invalid.*enrollment.*config|invalid component enrollment/i,
		);
	}
});

test('enrollment requires an actual package and catalog version, not two missing versions', async (t) => {
	const options = fixture(t);
	delete options.data.component.version;
	writeFileSync(
		join(options.component, 'examples/catalog.json'),
		JSON.stringify(options.data),
	);
	writeFileSync(
		join(options.component, 'package.json'),
		JSON.stringify({ name: options.data.component.package }),
	);
	await assert.rejects(
		prepareExamples({
			cwd: options.cwd,
			enrollmentPath: saveEnrollment(options, [enrollment()]),
		}),
		/version mismatch/i,
	);
});
