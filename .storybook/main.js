import { resolve } from 'node:path';
import {
	enrollmentsFromEnvironment,
	enrollmentOptionsFromEnvironment,
} from '../scripts/example-enrollment.js';
import { planExamples } from '../scripts/prepare-examples.js';
import { exampleAssetsPlugin } from '../scripts/example-assets.js';

const enrollments = enrollmentsFromEnvironment();
const packages = [
	'@aarongustafson/form-maxlength-progress',
	'@aarongustafson/tabbed-interface',
	'@aarongustafson/dynamic-datalist',
];

/** @type {import('@storybook/web-components-vite').StorybookConfig} */
export default {
	stories: ['../stories/**/*.stories.js'],
	addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
	framework: {
		name: '@storybook/web-components-vite',
		options: {
			customElementsManifest: [
				...packages.map((name) => {
					const entry = enrollments.find((entry) => entry.package === name);
					return entry
						? resolve(entry.runtimeRoot, entry.cemPath)
						: `../node_modules/${name}/custom-elements.json`;
				}),
				...enrollments
					.filter((entry) => !packages.includes(entry.package))
					.map((entry) => resolve(entry.runtimeRoot, entry.cemPath)),
			],
		},
	},
	staticDirs: ['../public'],
	core: { disableTelemetry: true },
	async viteFinal(config) {
		const { entries, components } = await planExamples(
			enrollmentOptionsFromEnvironment(),
		);
		const assets = components.flatMap((component) => component.assets);
		return {
			...config,
			define: {
				...config.define,
				__COMPONENT_STORIES__: JSON.stringify(
					Object.fromEntries(
						entries.map((entry, index) => [
							entry.name,
							components[index].storyIds,
						]),
					),
				),
			},
			plugins: [...(config.plugins ?? []), exampleAssetsPlugin(assets)],
			resolve: {
				...config.resolve,
				alias: [
					...enrollments.map((entry) => ({
						find: `${entry.package}/define.js`,
						replacement: resolve(entry.runtimeRoot, entry.registrationExport),
					})),
					...enrollments.map((entry) => ({
						find: `${entry.package}/custom-elements.json`,
						replacement: resolve(entry.runtimeRoot, entry.cemPath),
					})),
					...(Array.isArray(config.resolve?.alias)
						? config.resolve.alias
						: Object.entries(config.resolve?.alias ?? {}).map(
								([find, replacement]) => ({ find, replacement }),
							)),
					...enrollments.map((entry) => ({
						find: entry.package,
						replacement: entry.runtimeRoot,
					})),
				],
			},
			base: './',
		};
	},
};
