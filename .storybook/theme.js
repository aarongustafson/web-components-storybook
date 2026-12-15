import { create } from 'storybook/theming';

export function previewColorScheme(background) {
	return background === 'light' || background === 'dark'
		? background
		: undefined;
}

// Storybook's theme utilities require RGB values, not CSS system-color keywords.
const probe = document.createElement('span');
probe.style.cssText =
	'color: CanvasText; background: Canvas; color-scheme: light dark';
document.documentElement.append(probe);
const canvasText = getComputedStyle(probe).color;
const canvas = getComputedStyle(probe).backgroundColor;
probe.style.color = 'LinkText';
const linkText = getComputedStyle(probe).color;
probe.remove();

export default create({
	brandTitle: 'Web Components',
	brandUrl: '?path=/story/introduction--welcome',
	brandTarget: '_self',
	colorPrimary: linkText,
	colorSecondary: linkText,
	appBg: canvas,
	appContentBg: canvas,
	appPreviewBg: canvas,
	appHoverBg: canvas,
	appBorderColor: canvasText,
	textColor: canvasText,
	textInverseColor: canvas,
	barBg: canvas,
	barTextColor: canvasText,
	barHoverColor: linkText,
	barSelectedColor: linkText,
	buttonBg: canvas,
	buttonBorder: canvasText,
	inputBg: canvas,
	inputBorder: canvasText,
	inputTextColor: canvasText,
	fontBase:
		'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
});
