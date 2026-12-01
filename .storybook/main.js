/** @type {import('@storybook/web-components-vite').StorybookConfig} */
export default {
	stories: ['../stories/**/*.stories.js'],
	addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
	framework: {
		name: '@storybook/web-components-vite',
		options: {
			customElementsManifest: [
				'../node_modules/@aarongustafson/form-maxlength-progress/custom-elements.json',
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
			base: './',
		};
	},
};
