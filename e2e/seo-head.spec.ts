/**
 * Search-engine head tags, one sample of each page type.
 *
 * Found 2026-10-04 on namsbokasafn.is: 339 of 360 pages carried two
 * <meta name="description"> (a site-wide default plus the page's own), the
 * colophon had no Open Graph tags, and canonical / og:url pointed at the URL
 * without its trailing slash, which answers 301 (trailingSlash is 'always').
 */

import { test, expect, type Page } from '@playwright/test';
import { publishedBook, sectionsContaining, syncedBooks } from './helpers/content-fixtures';
import { checkSitemapBuild, headProblems } from '../scripts/lib/sitemap-heads.js';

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

/**
 * SEO PR 4 (2026-12-21): the tool pages are prerendered, so a crawler reads their head without
 * running the app. The five pages of the reader's own data carry noindex and are not in the
 * sitemap ([USER]'s ruling of 2026-12-21).
 */
test.describe('Tool pages in the served HTML', () => {
	const book = publishedBook();
	const TOOLS: Array<[string, boolean]> = [
		['ordabok', true],
		['minniskort', true],
		['prof', true],
		['atridiordasskra', true],
		['bokamerki', false],
		['greining', false],
		['markmid', false],
		['nam', false],
		['yfirlit', false]
	];

	for (const [route, indexed] of TOOLS) {
		test(`/${route}/ carries its title, description and canonical${indexed ? '' : ', and noindex'}`, async ({ request }) => {
			test.skip(!book, 'no published book is synced');
			const res = await request.get(`/${book}/${route}/`);
			expect(res.status()).toBe(200);
			expect(headProblems(await res.text(), `https://namsbokasafn.is/${book}/${route}/`)).toEqual(
				indexed ? [] : ['noindex']
			);
		});
	}

	// Reads build/ itself: vite preview serves .svelte-kit/output, and build/sitemap.xml is the file
	// that ships
	test('every address in the sitemap is a built page with its whole head and no noindex', () => {
		const { urls, problems } = checkSitemapBuild('build');
		expect(urls).toBeGreaterThan(100);
		expect(
			problems.slice(0, 40).map((p) => `${p.url}: ${p.problems.join('; ')}`),
			`${problems.length} addresses in the sitemap have a problem`
		).toEqual([]);
	});
});
