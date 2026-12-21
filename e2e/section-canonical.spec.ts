/**
 * One address per section (SEO PR 2, 2026-12-21).
 *
 * The bare number (/kafli/06/6-4/) and an unpadded chapter (/kafli/6/…) are never prerendered.
 * nginx answers them with the SPA shell (`try_files $uri $uri/ /200.html`), and the app then
 * rendered the section under that address and named it as its own canonical. Now the app sends
 * each on to the address the sitemap lists. (The server's own 301 comes with SEO PR 5.)
 *
 * `vite preview` does not do what nginx does here: it answers an unprerendered address under a
 * prerendered route with its 404 page, so the app never runs the section's load. Each test
 * therefore serves /200.html for the short address itself, as nginx would.
 *
 * The section is derived from the synced content, never hardcoded.
 */

import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { firstModuleSection, publishedBook } from './helpers/content-fixtures';

const book = publishedBook();
const long = book ? firstModuleSection(book) : null;
// "/efnafraedi-2e/kafli/01/1-1-efnafraedi-i-samhengi/" -> its parts
const match = long?.match(/^\/([^/]+)\/kafli\/(\d+)\/((\d+)-(\d+))-[^/]+\/$/);

/** Open `path` the way the live site serves it: the SPA shell, since no file lives there */
async function openAsNginxWould(page: Page, request: APIRequestContext, path: string) {
	const shell = await (await request.get('/200.html')).text();
	const pathname = path.split('?')[0];
	await page.route(
		(url) => url.pathname === pathname,
		(route) => route.fulfill({ status: 200, contentType: 'text/html', body: shell })
	);
	await page.goto(path);
}

test.describe('A section under a short address', () => {
	test.skip(!match, 'no published book with a numbered module section is synced');

	const [, slug, chapter, number] = match ?? [];
	const bare = `/${slug}/kafli/${chapter}/${number}/`;
	const unpadded = (long ?? '').replace(`/kafli/${chapter}/`, `/kafli/${parseInt(chapter ?? '0', 10)}/`);

	test('the bare number lands on the long address', async ({ page, request }) => {
		await openAsNginxWould(page, request, bare);
		await expect(page).toHaveURL(new RegExp(`${long}$`));
	});

	test('the page there names the long address as canonical', async ({ page, request }) => {
		await openAsNginxWould(page, request, bare);
		await expect(page).toHaveURL(new RegExp(`${long}$`));
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://namsbokasafn.is${long}`);
	});

	test('an unpadded chapter lands on the long address', async ({ page, request }) => {
		test.skip(unpadded === long, 'the chapter number has no leading zero to drop');
		await openAsNginxWould(page, request, unpadded);
		await expect(page).toHaveURL(new RegExp(`${long}$`));
	});

	test('the query string comes along', async ({ page, request }) => {
		await openAsNginxWould(page, request, `${bare}?lestur=sidur`);
		await expect(page).toHaveURL(new RegExp(`${long}\\?lestur=sidur$`));
	});

	// CONTROL: the canonical address itself is prerendered and stays put
	test('the long address stays where it is', async ({ page }) => {
		await page.goto(long ?? '/');
		await expect(page.locator('h1').first()).toBeVisible({ timeout: 15000 });
		await expect(page).toHaveURL(new RegExp(`${long}$`));
	});
});
