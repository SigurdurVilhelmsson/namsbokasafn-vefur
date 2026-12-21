/**
 * nginx's two maps as the build carries them (scripts/lib/nginx-maps.js, SEO PR 5): the
 * deploy's own refusals, and every numbered section's short addresses and every /content/
 * file's Link checked against the build's tables of contents and pages. nginx itself is
 * not in CI; scripts/check-nginx-maps.js --live --after-apply checks the server.
 */

import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { publishedBook } from './helpers/content-fixtures';
import { nginxMapCoverage, nginxMapProblems, parseMap } from '../scripts/lib/nginx-maps.js';
import { sitemapLocs } from '../scripts/lib/sitemap-heads.js';

test.describe('nginx maps in the build', () => {
	test('are safe to deploy', () => {
		expect(nginxMapProblems('build')).toEqual([]);
	});

	test("cover every section's short address and every content file's page", () => {
		expect(nginxMapCoverage('build')).toEqual([]);
	});

	// The 301 must land on the address the sitemap lists, not on another form of it
	test("send a published book's short addresses to addresses the sitemap lists", () => {
		const book = publishedBook();
		test.skip(!book, 'no published book is synced');
		const listed = new Set(sitemapLocs(readFileSync('build/sitemap.xml', 'utf-8')));
		const rows = parseMap(readFileSync('build/_nginx/section-redirects.map', 'utf-8'), 'redirect').rows;
		const targets = [...new Set(rows.filter(([key]) => key.startsWith(`/${book}/`)).map(([, target]) => target))];
		expect(targets.length).toBeGreaterThan(0);
		expect(targets.filter((target) => !listed.has(`https://namsbokasafn.is${target}`))).toEqual([]);
	});
});
