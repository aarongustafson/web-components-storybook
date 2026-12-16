import { readFileSync } from 'node:fs';
import { resolve, relative, isAbsolute, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const maxlengthPackage = '@aarongustafson/form-maxlength-progress';

export function requireContained(root, file, label) {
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

export function componentPath(component, value, label) {
	if (
		typeof value !== 'string' ||
		!value.trim() ||
		/^(?:[A-Za-z][\w+.-]*:|[\\/])/.test(value) ||
		/[\\?#]/.test(value)
	) {
		throw new Error(`${label} must be a nonempty component-relative path.`);
	}
	const file = resolve(component, value);
	requireContained(component, file, label);
	return file;
}

export function readExampleEnrollments({
	cwd = root,
	componentRoot,
	catalogPath,
	enrollmentPath,
} = {}) {
	const entries = [];
	if (enrollmentPath !== undefined) {
		if (typeof enrollmentPath !== 'string' || !enrollmentPath.trim()) {
			throw new Error(
				'STORYBOOK_EXAMPLES_CONFIG must name an enrollment JSON file.',
			);
		}
		const file = resolve(cwd, enrollmentPath);
		let config;
		try {
			config = JSON.parse(readFileSync(file, 'utf8'));
		} catch (error) {
			if (error instanceof SyntaxError) {
				throw new Error(`Invalid enrollment JSON in ${file}.`, {
					cause: error,
				});
			}
			throw error;
		}
		if (
			!config ||
			config.schemaVersion !== 1 ||
			!Array.isArray(config.components)
		) {
			throw new Error(
				`Invalid enrollment config ${file}: expected schemaVersion 1 and a components array.`,
			);
		}
		for (const entry of config.components) {
			if (
				!entry ||
				typeof entry.name !== 'string' ||
				!/^[a-z][a-z0-9-]*$/.test(entry.name) ||
				typeof entry.package !== 'string' ||
				!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(
					entry.package,
				) ||
				typeof entry.title !== 'string' ||
				!entry.title.trim() ||
				typeof entry.runtimeRoot !== 'string' ||
				!entry.runtimeRoot.trim()
			) {
				throw new Error(
					`Invalid component enrollment in ${file}: name, package, title and runtimeRoot are required.`,
				);
			}
			entries.push({
				...entry,
				runtimeRoot: resolve(dirname(file), entry.runtimeRoot),
				mode: 'configured',
			});
		}
	}
	if (componentRoot !== undefined || catalogPath !== undefined) {
		if (
			componentRoot !== undefined &&
			(typeof componentRoot !== 'string' || !componentRoot.trim())
		) {
			throw new Error('The explicit local component root must be nonempty.');
		}
		entries.push({
			name: 'form-maxlength-progress',
			package: maxlengthPackage,
			title: 'Component examples/Maxlength progress',
			runtimeRoot:
				componentRoot === undefined
					? resolve(cwd, 'node_modules', maxlengthPackage)
					: resolve(cwd, componentRoot),
			catalogPath: catalogPath ?? 'examples/catalog.json',
			demoBase: 'demo/',
			registrationExport: './define.js',
			cemPath: 'custom-elements.json',
			mode: componentRoot === undefined ? 'published' : 'local',
		});
	}
	const names = new Set();
	const packages = new Set();
	for (const entry of entries) {
		if (names.has(entry.name) || packages.has(entry.package)) {
			throw new Error(
				`Duplicate component enrollment: ${entry.name}. Select each package once; do not combine its config entry with STORYBOOK_MAXLENGTH_ROOT/CATALOG.`,
			);
		}
		names.add(entry.name);
		packages.add(entry.package);
		componentPath(entry.runtimeRoot, entry.catalogPath, 'Catalog');
		componentPath(entry.runtimeRoot, entry.demoBase, 'Demo base');
		componentPath(entry.runtimeRoot, entry.cemPath, 'Manifest');
		componentPath(entry.runtimeRoot, entry.registrationExport, 'Registration');
		if (!entry.registrationExport.startsWith('./')) {
			throw new Error(
				`Registration for ${entry.name} must be an explicit ./ import.`,
			);
		}
	}
	return entries;
}

export function enrollmentOptionsFromEnvironment(env = process.env) {
	const legacy =
		env.STORYBOOK_MAXLENGTH_ROOT !== undefined ||
		env.STORYBOOK_MAXLENGTH_CATALOG !== undefined;
	return {
		componentRoot: env.STORYBOOK_MAXLENGTH_ROOT,
		catalogPath: env.STORYBOOK_MAXLENGTH_CATALOG,
		enrollmentPath:
			env.STORYBOOK_EXAMPLES_CONFIG ??
			(legacy ? undefined : resolve(root, '.storybook/examples.json')),
	};
}

export function enrollmentsFromEnvironment(env = process.env) {
	return readExampleEnrollments(enrollmentOptionsFromEnvironment(env));
}
