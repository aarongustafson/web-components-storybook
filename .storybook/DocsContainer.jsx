import React, { useCallback, useEffect, useRef } from 'react';
import { DocsContainer } from '@storybook/addon-docs/blocks';
import { GLOBALS_UPDATED } from 'storybook/internal/core-events';
import { previewColorScheme } from './theme.js';

export default function WorkbenchDocsContainer({
	children,
	context,
	...props
}) {
	const examples = useRef(null);
	const scheme = useRef();
	const apply = useCallback((frame) => {
		const root = frame.contentDocument?.documentElement;
		if (root) {
			root.style.colorScheme = scheme.current ?? '';
		}
	}, []);

	useEffect(() => {
		const story = context.componentStories()[0];
		const update = () => {
			// Isolated stories emit globals too; only use the enclosing Docs context.
			const { globals } = context.getStoryContext(story);
			const nextScheme = previewColorScheme(globals.backgrounds?.value);
			if (scheme.current === nextScheme) {
				return;
			}
			scheme.current = nextScheme;
			examples.current.querySelectorAll('.sb-story iframe').forEach(apply);
		};

		update();
		context.channel.on(GLOBALS_UPDATED, update);
		return () => {
			context.channel.off(GLOBALS_UPDATED, update);
		};
	}, [context, apply]);

	return (
		<DocsContainer context={context} {...props}>
			<div
				ref={examples}
				onLoadCapture={({ target }) => {
					if (
						target instanceof HTMLIFrameElement &&
						target.matches('.sb-story iframe')
					) {
						apply(target);
					}
				}}
			>
				{children}
			</div>
		</DocsContainer>
	);
}
