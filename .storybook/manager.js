import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming';

addons.setConfig({
	theme: create({
		base: 'light',
		brandTitle: 'Web Components',
		brandUrl: '?path=/story/introduction--welcome',
		brandTarget: '_self',
		colorPrimary: '#9b3d20',
		colorSecondary: '#176658',
		appBg: '#f6f5f0',
		appContentBg: '#fffefa',
		appPreviewBg: '#fffefa',
		textColor: '#202c28',
		barSelectedColor: '#176658',
		fontBase:
			'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
	}),
	showOnboarding: false,
});
