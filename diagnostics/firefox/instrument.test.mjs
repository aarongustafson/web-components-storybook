import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { instrumentSource } from './instrument.mjs';

test('marks the actual MSW reload branch and preserves a rejected update', async () => {
	const source = `globalThis.getWorker=async()=>{
let registrations=await navigator.serviceWorker.getRegistrations().then(items=>items.filter(Boolean));
!navigator.serviceWorker.controller&&registrations.length>0&&location.reload();
let[registration]=registrations;
if(registration)return registration.update(),[registration.active,registration];
};`;
	const result = instrumentSource(source, 'fixture.js');
	assert.equal(result.counts.mswMatching, 1);
	assert.equal(result.counts.mswReload, 1);
	assert.equal(result.counts.mswUpdate, 1);
	assert.match(result.code, /msw:update:rejected/);
	const events = [];
	const error = new Error('registration no longer usable');
	const registration = {
		active: {},
		update: () => Promise.reject(error),
	};
	const global = { __ffDiag: (event) => events.push(event) };
	const run = new Function(
		'globalThis',
		'navigator',
		'location',
		result.code + ';return globalThis.getWorker();',
	);
	const unhandled = [];
	// Observe the rejection callback without introducing an unhandled
	// rejection into Node's own test runner.
	assert.match(result.code, /throw _ffCapturedError/);
	registration.update = () => ({
		catch(callback) {
			try {
				callback(error);
			} catch (caught) {
				unhandled.push(caught);
			}
		},
	});
	assert.deepEqual(
		await run(
			global,
			{
				serviceWorker: {
					controller: null,
					getRegistrations: async () => [registration],
				},
			},
			{ reload: () => events.push('native:reload') },
		),
		[registration.active, registration],
	);
	assert.deepEqual(events, [
		'msw:matching',
		'reload:msw-controller-absent',
		'native:reload',
		'msw:update:before',
		'msw:update:rejected',
	]);
	assert.equal(unhandled[0], error);
});

test('marks pending Storybook teardown at the original call without causing it', () => {
	const source = `class Render {async teardown(){for(let i=0;i<3;i++){if(!this.isPending())return;await new Promise(r=>setTimeout(r,0))}window?.location?.reload?.()}}`;
	const result = instrumentSource(source, 'preview.js');
	assert.equal(result.counts.storybookTeardownReload, 1);
	assert.match(result.code, /reload:storybook-pending-teardown/);
	assert.match(result.code, /window\?\.location\?\.reload\?\.\(\)/);
});

test('does not instrument unrelated update calls or non-location reload methods', () => {
	const source = 'registration.update(); module.reload();';
	const result = instrumentSource(source, 'other.js');
	assert.equal(result.code, source);
	assert.equal(result.sites.length, 0);
});
