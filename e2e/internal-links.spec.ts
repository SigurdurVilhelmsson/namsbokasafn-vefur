/**
 * Internal links in their final form (SEO PR 3, 2026-12-21; plan in
 * docs/decisions/2026-12-21-seo-one-address-heads-and-sitemap.md).
 *
 * Every page lives at an address that ends in '/' (trailingSlash 'always'), and nginx answers the
 * form without it with a 301. A link without the slash, or to a redirect stub, costs a crawler and
 * a reader's hard load an extra hop, and search engines list both addresses.
 *
 * The first test reads build/ itself (`vite preview` serves .svelte-kit/output, not build/): the
 * links the app wrote into every prerendered page (scripts/lib/internal-links.js). The book text is
 * efni's and is not read. The others check links the app writes only in the browser, which no
 * build holds; src/lib/utils/internalLinks.test.ts reads the source for the rest.
 */

import { test, expect } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scanInternalLinks } from '../scripts/lib/internal-links.js';
import { firstAnswerKeyPage, firstModuleSection, publishedBook, sectionOfType } from './helpers/content-fixtures';

/** The per-book routes with `prerender = false`: pages nginx serves through /200.html */
function spaRoutes(): string[] {
	const dir = join('src', 'routes', '[bookSlug]');
	return readdirSync(dir).filter((name) => {
		const load = join(dir, name, '+page.ts');
		return existsSync(load) && /export const prerender = false/.test(readFileSync(load, 'utf8'));
	});
}

/** The path of an address, before any query or fragment */
const pathOf = (href: string) => href.split(/[?#]/, 1)[0];
/** A page, not a file: its last segment has no dot */
const isPage = (href: string) => !pathOf(href).split('/').pop()!.includes('.');

test.describe('Internal links in their final form', () => {
	test('every link the built pages carry ends in a slash and names a page that is not a stub', () => {
		const { pages, links, problems } = scanInternalLinks('build', { spaRoutes: spaRoutes() });
		expect(pages).toBeGreaterThan(100);
		expect(links).toBeGreaterThan(1000);
		expect(
			problems.slice(0, 40).map((p) => `${p.page}: ${p.href} (${p.problem})`),
			`${problems.length} links are not in their final form`
		).toEqual([]);
	});

	test('a section page links every page by its final address once the app runs', async ({ page }) => {
		const book = publishedBook();
		const url = book ? firstModuleSection(book) : null;
		test.skip(!url, 'no published book with a numbered module section is synced');

		await page.goto(url!);
		await expect(page.locator('.reading-content')).toBeVisible();
		const hrefs = await page
			.locator('a[href^="/"]')
			.evaluateAll((anchors) =>
				anchors.filter((a) => !a.closest('.reading-content')).map((a) => a.getAttribute('href')!)
			);
		const pages = hrefs.filter(isPage);
		expect(pages.length).toBeGreaterThan(10);
		expect(pages.filter((href) => !pathOf(href).endsWith('/'))).toEqual([]);
	});

	test("an exercise links its answer by the answer key's final address", async ({ page }) => {
		const book = publishedBook();
		const url = book ? sectionOfType(book, 'exercises') : null;
		test.skip(!url, 'no published book with an exercises page is synced');

		await page.goto(url!);
		const link = page.locator('.eoc-exercise a.exercise-number-link').first();
		await expect(link).toBeAttached();
		expect(await link.getAttribute('href')).toMatch(new RegExp(`^/${book}/svarlykill/\\d+/#.+$`));
	});

	test('an answer links back to its exercise by its final address, and the exercise is there', async ({ page }) => {
		const book = publishedBook();
		const url = book ? firstAnswerKeyPage(book) : null;
		test.skip(!url, 'no published book with an answer key is synced');

		await page.goto(url!);
		const link = page.locator('.answer-entry a.exercise-number-link').first();
		await expect(link).toBeAttached();
		const href = (await link.getAttribute('href'))!;
		expect(href).toMatch(new RegExp(`^/${book}/kafli/\\d{2}/[^/]+/#.+$`));
		const [path, id] = href.split('#');
		await expect(page.getByRole('link', { name: 'Til baka í æfingar' })).toHaveAttribute('href', path);

		await link.click();
		await expect(page).toHaveURL((u) => u.pathname === path && u.hash === `#${id}`);
		await expect(page.locator(`[id="${id}"]`)).toBeAttached();
	});
});
