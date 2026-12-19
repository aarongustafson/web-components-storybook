import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from '@playwright/test';
import { toId } from 'storybook/internal/csf';
import { enrollmentsFromEnvironment } from '../scripts/example-enrollment.js';

export const catalogs = enrollmentsFromEnvironment().map((entry) => ({
	...entry,
	examples: JSON.parse(
		readFileSync(resolve(entry.runtimeRoot, entry.catalogPath), 'utf8'),
	).examples.filter((example) => example.storybook !== false),
}));

export const selectedCatalog = (name) =>
	catalogs.find((entry) => entry.name === name);
export const hasExample = (name, id) =>
	selectedCatalog(name)?.examples.some((example) => example.id === id) ?? false;
export const storyId = (name, id) => toId(selectedCatalog(name).title, id);
export const docsId = (name) => storyId(name, 'docs');
export const docsTitle = (name) =>
	selectedCatalog(name).title.split('/').at(-1);
export const storyFrame = (name, id) => {
	const selected = storyId(name, id);
	return `iframe[src*="id=${selected}&"], iframe[src$="id=${selected}"]`;
};

export function catalogTest(name, requiredExamples, title, run) {
	const selected = selectedCatalog(name);
	const available =
		selected?.examples.length &&
		requiredExamples.every((id) => hasExample(name, id));
	(available ? test : test.skip)(title, run);
}
