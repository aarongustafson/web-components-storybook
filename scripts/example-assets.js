import { lstat, readFile, realpath } from 'node:fs/promises';
import { resolve, relative, sep, extname } from 'node:path';
import { componentPath, requireContained } from './example-enrollment.js';

const prefix = 'component-assets/';
const assetPath =
	/^(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:js|css|html|mp4|svg)$/;
const contentTypes = {
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.html': 'text/html; charset=utf-8',
	'.mp4': 'video/mp4',
	'.svg': 'image/svg+xml',
};

async function inspectPath(root, file, label) {
	const paths = [root];
	for (const segment of relative(root, file).split(sep)) {
		paths.push(resolve(paths.at(-1), segment));
	}
	let info;
	for (const path of paths) {
		try {
			info = await lstat(path);
		} catch (error) {
			if (error.code === 'ENOENT') return;
			throw error;
		}
		if (info.isSymbolicLink())
			throw new Error(`${label} must not contain a symlink: ${path}`);
	}
	return info;
}

export async function readExampleAssets(entry, catalog, cwd, eligible) {
	if (catalog.assets !== undefined && !Array.isArray(catalog.assets))
		throw new Error(`Example assets for ${entry.name} must be an array.`);
	if (!eligible) return [];
	const assets = [];
	const names = new Set();
	for (const asset of catalog.assets ?? []) {
		if (
			!asset ||
			typeof asset !== 'object' ||
			Object.keys(asset).some((key) => key !== 'file' && key !== 'output') ||
			typeof asset.file !== 'string' ||
			typeof asset.output !== 'string'
		) {
			throw new Error(
				`Unsupported example asset mapping for ${entry.name}; only declared file/output pairs are supported.`,
			);
		}
		const file = componentPath(
			entry.runtimeRoot,
			asset.output,
			'Asset output path',
		);
		componentPath(entry.runtimeRoot, asset.file, 'Asset authored path');
		if (
			!assetPath.test(asset.output) ||
			!assetPath.test(asset.file) ||
			extname(asset.output) !== extname(asset.file)
		) {
			throw new Error(
				`Unsupported example asset path or mapping for ${entry.name}; use canonical relative .js, .css, .html, .mp4 or .svg paths with matching extensions.`,
			);
		}
		const fileName = `${prefix}${entry.name}/${asset.output}`;
		const key = fileName.toLowerCase();
		if (names.has(key))
			throw new Error(`Example asset URL collision: ${fileName}`);
		names.add(key);
		const publicRoot = resolve(cwd, 'public');
		if (
			await inspectPath(
				publicRoot,
				resolve(publicRoot, fileName),
				'Public asset destination',
			)
		)
			throw new Error(
				`Example asset URL collision with a public file: ${fileName}`,
			);
		const info = await inspectPath(entry.runtimeRoot, file, 'Example asset');
		if (!info?.isFile())
			throw new Error(`Example asset is missing or not a file: ${file}`);
		requireContained(
			await realpath(entry.runtimeRoot),
			await realpath(file),
			'Example asset',
		);
		assets.push({
			fileName,
			output: asset.output,
			source: await readFile(file),
		});
	}
	return assets;
}

export function exampleAssetsPlugin(assets) {
	const files = new Map(
		assets.map((asset) => [
			`/${asset.fileName}`,
			{
				source: asset.source,
				contentType: contentTypes[extname(asset.fileName)],
			},
		]),
	);
	return {
		name: 'component-example-module-assets',
		configureServer(server) {
			server.middlewares.use((request, response, next) => {
				const path = request.url?.split('?')[0];
				if (!path?.startsWith(`/${prefix}`)) return next();
				const asset = files.get(path);
				if (!asset) {
					response.statusCode = 404;
					response.end('Undeclared example asset');
					return;
				}
				response.setHeader('Content-Type', asset.contentType);
				response.setHeader('X-Content-Type-Options', 'nosniff');
				response.end(asset.source);
			});
		},
		generateBundle(_, bundle) {
			for (const { fileName, source } of assets) {
				if (bundle[fileName])
					throw new Error(`Example asset URL collision in build: ${fileName}`);
				this.emitFile({ type: 'asset', fileName, source });
			}
		},
	};
}
