import { resolve } from 'node:path';

const localRoot = process.env.STORYBOOK_MAXLENGTH_ROOT
	? resolve(process.env.STORYBOOK_MAXLENGTH_ROOT)
	: null;

/** @type {import('@storybook/web-components-vite').StorybookConfig} */
export default {
	stories: ['../stories/**/*.stories.js'],
	addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
	framework: {
		name: '@storybook/web-components-vite',
		options: {
			customElementsManifest: [
				localRoot
					? resolve(localRoot, 'custom-elements.json')
					: '../node_modules/@aarongustafson/form-maxlength-progress/custom-elements.json',
				'../node_modules/@aarongustafson/tabbed-interface/custom-elements.json',
				'../node_modules/@aarongustafson/dynamic-datalist/custom-elements.json',
			],
		},
	},
	staticDirs: ['../public'],
	core: { disableTelemetry: true },
	async viteFinal(config) {
		return {
			...config,
			resolve: {
				...config.resolve,
				alias: [
					...(Array.isArray(config.resolve?.alias)
						? config.resolve.alias
						: Object.entries(config.resolve?.alias ?? {}).map(
								([find, replacement]) => ({ find, replacement }),
							)),
					...(localRoot
						? [
								{
									find: /^@aarongustafson\/form-maxlength-progress\/(.+)$/,
									replacement: `${localRoot}/$1`,
								},
							]
						: []),
				],
			},
			base: './',
		};
	},
};
