import { expect } from '@playwright/test';

export async function waitForStoryReady(frame, storyId) {
	await expect
		.poll(() =>
			frame
				.locator('body')
				.evaluate(
					(_, id) =>
						window.__STORYBOOK_PREVIEW__?.storyRenders?.find(
							(render) => render.id === id,
						)?.phase,
					storyId,
				),
		)
		.toBe('finished');
}
