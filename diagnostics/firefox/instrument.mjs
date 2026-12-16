import { parse } from 'acorn';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const isFunction = (node) =>
	[
		'ArrowFunctionExpression',
		'FunctionExpression',
		'FunctionDeclaration',
	].includes(node.type);

function visit(node, callback, parent) {
	callback(node, parent);
	for (const [key, value] of Object.entries(node)) {
		if (key === 'loc') continue;
		for (const child of Array.isArray(value) ? value : [value]) {
			if (
				child &&
				typeof child === 'object' &&
				typeof child.type === 'string'
			) {
				visit(child, callback, node);
			}
		}
	}
}

export function instrumentSource(source, file) {
	const ast = parse(source, {
		ecmaVersion: 'latest',
		sourceType: 'module',
		locations: true,
	});
	const parents = new WeakMap();
	const text = (node) => source.slice(node.start, node.end);
	const containingFunction = (node) => {
		for (let parent = parents.get(node); parent; parent = parents.get(parent)) {
			if (isFunction(parent)) return parent;
		}
	};
	const functions = [];
	visit(ast, (node, parent) => {
		if (parent) parents.set(node, parent);
		if (isFunction(node) && node.body) {
			const body = text(node.body);
			if (
				body.includes('navigator.serviceWorker.getRegistrations()') &&
				body.includes('navigator.serviceWorker.controller') &&
				body.includes('location.reload()')
			)
				functions.push(node);
		}
	});
	const mswFunctions = functions.filter(
		(candidate) =>
			!functions.some(
				(other) =>
					other !== candidate &&
					other.start > candidate.start &&
					other.end < candidate.end,
			),
	);
	const sites = [];
	const edits = [];
	const counts = {
		mswMatching: 0,
		mswReload: 0,
		mswUpdate: 0,
		storybookTeardownReload: 0,
		otherReload: 0,
	};
	const addSite = (node, kind) => {
		const offset = node.start;
		const { line, column } = node.loc.start;
		const site = {
			kind,
			file,
			offset,
			line,
			column: column + 1,
			original: text(node),
			context: source.slice(
				Math.max(0, offset - 220),
				Math.min(source.length, node.end + 220),
			),
		};
		sites.push(site);
		return JSON.stringify({ kind, file, offset, line, column: column + 1 });
	};
	const registrationNames = new Map();
	for (const fn of mswFunctions) {
		const declarations = [];
		visit(fn.body, (node) => {
			if (
				node.type === 'VariableDeclarator' &&
				node.init &&
				text(node.init).includes('navigator.serviceWorker.getRegistrations()')
			) {
				declarations.push(node);
			}
		});
		if (declarations.length !== 1 || declarations[0].id.type !== 'Identifier') {
			throw new Error(`Ambiguous MSW registration list in ${file}`);
		}
		const declaration = declarations[0];
		registrationNames.set(fn, declaration.id.name);
		let statement = declaration;
		while (statement.type !== 'VariableDeclaration' && parents.has(statement))
			statement = parents.get(statement);
		const site = addSite(statement, 'msw:matching');
		edits.push({
			start: statement.end,
			end: statement.end,
			text: `;globalThis.__ffDiag?.("msw:matching",{registrations:${declaration.id.name},site:${site}});`,
		});
		counts.mswMatching++;
	}
	visit(ast, (node) => {
		if (
			node.type !== 'CallExpression' ||
			node.callee.type !== 'MemberExpression'
		)
			return;
		const property = node.callee;
		const receiver = property.object;
		const fn = containingFunction(node);
		const inMsw = mswFunctions.includes(fn);
		if (
			property.property.name === 'reload' &&
			((receiver.type === 'Identifier' && receiver.name === 'location') ||
				(receiver.type === 'MemberExpression' &&
					receiver.property.name === 'location'))
		) {
			const method = fn && parents.get(fn);
			const pendingTeardown =
				method?.type === 'MethodDefinition' &&
				method.key.name === 'teardown' &&
				text(fn.body).includes('isPending()');
			const kind = inMsw
				? 'reload:msw-controller-absent'
				: pendingTeardown
					? 'reload:storybook-pending-teardown'
					: 'reload:other';
			const site = addSite(node, kind);
			const details = inMsw
				? `registrations:${registrationNames.get(fn)},`
				: pendingTeardown
					? 'render:this,'
					: '';
			edits.push({
				start: node.start,
				end: node.end,
				text: `(globalThis.__ffDiag?.(${JSON.stringify(kind)},{${details}site:${site}}),${text(node)})`,
			});
			counts[
				inMsw
					? 'mswReload'
					: pendingTeardown
						? 'storybookTeardownReload'
						: 'otherReload'
			]++;
		}
		if (inMsw && property.property.name === 'update') {
			const site = addSite(node, 'msw:update');
			const details = `registration:${text(receiver)},site:${site}`;
			edits.push({
				start: node.start,
				end: node.end,
				text: `(globalThis.__ffDiag?.("msw:update:before",{${details}}),${text(node)}.catch(_ffCapturedError=>{globalThis.__ffDiag?.("msw:update:rejected",{${details},error:_ffCapturedError});throw _ffCapturedError}))`,
			});
			counts.mswUpdate++;
		}
	});
	let code = source;
	let limit = source.length;
	for (const edit of edits.sort((a, b) => b.start - a.start)) {
		if (edit.end > limit)
			throw new Error(`Overlapping diagnostic edits in ${file}`);
		code = code.slice(0, edit.start) + edit.text + code.slice(edit.end);
		limit = edit.start;
	}
	return { code, counts, sites };
}

async function main() {
	const root = resolve('storybook-static');
	const output = resolve(
		'diagnostic-results',
		process.env.FIREFOX_DIAGNOSTIC_MODE ?? 'unknown',
	);
	const files = await readdir(root, { recursive: true });
	const manifest = [];
	const totals = {
		mswMatching: 0,
		mswReload: 0,
		mswUpdate: 0,
		storybookTeardownReload: 0,
		otherReload: 0,
	};
	for (const name of files.filter((name) => name.endsWith('.js'))) {
		const path = resolve(root, name);
		const original = await readFile(path, 'utf8');
		if (!original.includes('reload')) continue;
		const result = instrumentSource(original, name);
		if (!result.sites.length) continue;
		const backup = resolve(output, 'original-bundles', name);
		await mkdir(resolve(backup, '..'), { recursive: true });
		await writeFile(backup, original);
		await writeFile(path, result.code);
		manifest.push({
			file: name,
			originalSha256: hash(original),
			observedSha256: hash(result.code),
			counts: result.counts,
			sites: result.sites,
		});
		for (const key of Object.keys(totals)) totals[key] += result.counts[key];
	}
	await mkdir(output, { recursive: true });
	await writeFile(
		resolve(output, 'instrumentation.json'),
		JSON.stringify(
			{
				build: relative(process.cwd(), root),
				totals,
				files: manifest,
				limitation:
					'Generated-bundle-only observation; the ignored MSW update rejection is logged and rethrown on a derived promise, adding one microtask to its unhandled rejection. No branch condition, worker file, timeout, assertion, or production source is changed.',
			},
			null,
			2,
		),
	);
	for (const key of [
		'mswMatching',
		'mswReload',
		'mswUpdate',
		'storybookTeardownReload',
	]) {
		if (totals[key] !== 1)
			throw new Error(`Expected one ${key} site, found ${totals[key]}`);
	}
	console.log(JSON.stringify({ diagnosticSites: totals }));
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
	await main();
}
