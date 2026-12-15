import assert from 'node:assert/strict';
import {
	mkdtempSync,
	mkdirSync,
	writeFileSync,
	readFileSync,
	rmSync,
	existsSync,
	cpSync,
	symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { prepareExamples } from '../scripts/prepare-examples.js';
import { sourceCode } from '../adapter/component-examples.js';

function fixture(t) {
	const root = mkdtempSync(join(tmpdir(), 'storybook-examples-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const component = join(root, 'component');
	const catalog = join(root, 'catalog');
	mkdirSync(join(component, 'examples'), { recursive: true });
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
