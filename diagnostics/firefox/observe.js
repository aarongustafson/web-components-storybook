import { appendFileSync, mkdirSync } from 'node:fs';

const logs = new WeakMap();

export async function beginObservation({ page }, info) {
	mkdirSync(info.outputDir, { recursive: true });
	const path = info.outputPath('observations.jsonl');
	const record = (kind, data) =>
		appendFileSync(
			path,
			JSON.stringify({ at: Date.now(), kind, ...data }) + '\n',
		);
	logs.set(info, { path, record });
	record('test', { title: info.title, retry: info.retry });
	page.on('console', (message) => {
		const text = message.text();
		if (text.startsWith('__FF_DIAG__')) {
			try {
				record('probe', JSON.parse(text.slice('__FF_DIAG__'.length)));
			} catch (error) {
				record('probeParseError', { text, error: error.message });
			}
		} else if (['warning', 'error'].includes(message.type())) {
			record('console', {
				type: message.type(),
				text,
				location: message.location(),
			});
		}
	});
	page.on('pageerror', (error) =>
		record('pageerror', {
			name: error.name,
			message: error.message,
			stack: error.stack,
		}),
	);
	page.on('framenavigated', (frame) =>
		record('navigation', {
			url: frame.url(),
			main: frame === page.mainFrame(),
		}),
	);
	page.on('request', (request) => {
		if (request.isNavigationRequest())
			record('documentRequest', { url: request.url() });
	});
	page.on('requestfailed', (request) =>
		record('requestfailed', { url: request.url(), failure: request.failure() }),
	);
	await page.addInitScript(() => {
		const documentId = Math.random().toString(36).slice(2);
		const identities = new WeakMap();
		let nextIdentity = 0;
		const identity = (object) => {
			if (!object) return null;
			if (!identities.has(object)) identities.set(object, ++nextIdentity);
			return identities.get(object);
		};
		const worker = (value) =>
			value
				? {
						identity: identity(value),
						scriptURL: value.scriptURL,
						state: value.state,
						isController: value === navigator.serviceWorker?.controller,
					}
				: null;
		const registration = (value) =>
			value
				? {
						identity: identity(value),
						scope: value.scope,
						active: worker(value.active),
						installing: worker(value.installing),
						waiting: worker(value.waiting),
					}
				: null;
		const exception = (error) =>
			error
				? {
						name: error.name,
						message: error.message ?? String(error),
						stack: error.stack,
						code: error.code,
					}
				: null;
		globalThis.__ffDiag = (event, details = {}) => {
			try {
				console.debug(
					'__FF_DIAG__' +
						JSON.stringify({
							documentId,
							href: location.href,
							browserTime: performance.now(),
							event,
							controller: worker(navigator.serviceWorker?.controller),
							renders: window.__STORYBOOK_PREVIEW__?.storyRenders?.map(
								({ id, phase, torndown }) => ({ id, phase, torndown }),
							),
							site: details.site,
							registration: registration(details.registration),
							registrations: details.registrations?.map(registration),
							error: exception(details.error),
							message: details.message,
							filename: details.filename,
							line: details.line,
							column: details.column,
							sourceWorker: worker(details.sourceWorker),
							render: details.render
								? {
										id: details.render.id,
										phase: details.render.phase,
										torndown: details.render.torndown,
									}
								: undefined,
							callerStack: new Error(event).stack,
						}),
				);
			} catch {
				// Diagnostics must never replace application behavior.
			}
		};
		__ffDiag('document:init');
		navigator.serviceWorker?.getRegistrations().then(
			(registrations) => __ffDiag('document:registrations', { registrations }),
			(error) => __ffDiag('document:registrations:rejected', { error }),
		);
		for (const type of [
			'DOMContentLoaded',
			'load',
			'pageshow',
			'pagehide',
			'beforeunload',
		]) {
			addEventListener(type, () => __ffDiag(`document:${type}`));
		}
		navigator.serviceWorker?.addEventListener('controllerchange', () =>
			__ffDiag('worker:controllerchange'),
		);
		navigator.serviceWorker?.addEventListener('message', (event) => {
			__ffDiag('worker:message', {
				message: event.data?.type,
				sourceWorker: event.source,
			});
		});
		addEventListener('error', (event) =>
			__ffDiag('document:error', {
				error: event.error,
				message: event.message,
				filename: event.filename,
				line: event.lineno,
				column: event.colno,
			}),
		);
		addEventListener('unhandledrejection', (event) =>
			__ffDiag('document:unhandledrejection', { error: event.reason }),
		);
	});
}

export async function finishObservation({ page }, info) {
	const entry = logs.get(info);
	entry?.record('result', {
		status: info.status,
		expectedStatus: info.expectedStatus,
		frames: page.frames().map((frame) => frame.url()),
	});
	if (entry) {
		await info.attach('firefox-observations', {
			path: entry.path,
			contentType: 'application/x-ndjson',
		});
	}
}
