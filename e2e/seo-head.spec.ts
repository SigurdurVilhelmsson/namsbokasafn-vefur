/**
 * Search-engine head tags, one sample of each page type.
 *
 * Found 2026-10-04 on namsbokasafn.is: 339 of 360 pages carried two
 * <meta name="description"> (a site-wide default plus the page's own), the
 * colophon had no Open Graph tags, and canonical / og:url pointed at the URL
 * without its trailing slash, which answers 301 (trailingSlash is 'always').
 */

import { test, expect, type Page } from '@playwright/test';
import { sectionsContaining, syncedBooks } from './helpers/content-fixtures';

async function head(page: Page, path: string) {
	await page.goto(path);
	// Wait for the page itself (the landing page has no <main>)
	await expect(page.locator('h1').first()).toBeVisible({ timeout: 15000 });
	return page.evaluate(() => ({
		descriptions: [...document.querySelectorAll('meta[name="description"]')].map(
			(m) => m.getAttribute('content') ?? ''
		),
		canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
		ogUrl: document.querySelector('meta[property="og:url"]')?.getAttribute('content') ?? null,
		ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? null
	}));
}

const book = syncedBooks()[0];
const section = sectionsContaining('<p', 1)[0];
const PAGES = [
	'/',
	'/personuvernd/',
	'/feedback/',
	'/for-teachers/',
	`/${book}/`,
	`/${book}/leyfi/`,
	`/${book}/minniskort/`,
	...(section ? [section] : [])
];

for (const path of PAGES) {
	test(`${path} has one description and slash-terminated canonical URLs`, async ({ page }) => {
		const h = await head(page, path);
		expect(h.descriptions).toHaveLength(1);
		expect(h.descriptions[0].length).toBeGreaterThan(20);
		expect(h.canonical).toBe(`https://namsbokasafn.is${path}`);
		expect(h.ogUrl).toBe(`https://namsbokasafn.is${path}`);
		expect(h.ogTitle).toBeTruthy();
	});
}

/**
 * The head of the SERVED HTML, read with no script run: what a crawler that runs no
 * JavaScript sees. The tests above read the head after the app has run. Until 2026-12
 * /lotukerfi/ was not prerendered, so it went out as the SPA shell with no title,
 * description or canonical; its title and description are [USER]'s wording (2026-12-21).
 */
test.describe('Periodic table head in the served HTML', () => {
	let served = '';

	test.beforeAll(async ({ request }) => {
		const response = await request.get('/efnafraedi-2e/lotukerfi/');
		served = (await response.text()).split('</head>')[0];
	});

	test('carries the title', () => {
		expect(served).toContain('<title>Lotukerfið á íslensku – gagnvirkt, 118 frumefni | Námsbókasafn</title>');
	});

	test('carries the description', () => {
		expect(served).toMatch(
			/<meta name="description" content="Gagnvirkt lotukerfi á íslensku með öllum 118 frumefnunum\. Smelltu/
		);
	});

	test('names itself as canonical', () => {
		expect(served).toContain('<link rel="canonical" href="https://namsbokasafn.is/efnafraedi-2e/lotukerfi/"');
	});
});
