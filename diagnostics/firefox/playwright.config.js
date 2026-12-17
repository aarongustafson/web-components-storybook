import baseline from '../../playwright.config.js';
import { fileURLToPath } from 'node:url';

const mode = process.env.FIREFOX_DIAGNOSTIC_MODE;
if (!['default', 'installed'].includes(mode))
	throw new Error('Select one diagnostic mode.');
const smoke = process.env.FIREFOX_DIAGNOSTIC_SMOKE === '1';
const outputName = smoke ? `${mode}-smoke` : mode;

export default {
	...baseline,
	testDir: './tests',
	testMatch: smoke
		? 'server-smoke.diagnostic.js'
		: mode === 'default'
			? 'native-prefix.diagnostic.js'
			: 'installed-prefix.diagnostic.js',
	outputDir: `../../diagnostic-results/${outputName}/test-results`,
	retries: 0,
	reporter: [
		['list'],
		[
			'json',
			{
				outputFile: fileURLToPath(
					new URL(
						`../../diagnostic-results/${outputName}/playwright.json`,
						import.meta.url,
					),
				),
			},
		],
	],
	use: {
		...baseline.use,
		baseURL: 'http://127.0.0.1:6198',
		trace: 'on',
	},
	webServer: {
		...baseline.webServer,
		command:
			'npx serve storybook-static --config ../serve.json --listen tcp://127.0.0.1:6198 --no-clipboard --no-request-logging',
		cwd: fileURLToPath(new URL('../..', import.meta.url)),
		url: 'http://127.0.0.1:6198',
	},
};
