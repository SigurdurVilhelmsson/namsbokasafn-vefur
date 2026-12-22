/**
 * The URLs the sitemap lists, derived from the books in the content directory.
 * The book registry (src/lib/types/book.ts, read through book-config.js) decides
 * the per-book features: /lotukerfi/ is listed only for a book that declares
 * `features.periodicTable`, since every other book's page names that book's
 * table as its canonical (src/lib/utils/periodicTableHead.ts).
 *
 * It lists only the books on the publication allowlist (PUBLISHED_BOOKS) that
 * are in the content directory. The books paused on 2026-08-22 stay live but are
 * not listed ([USER]'s ruling of 2026-12-21: stop advertising a paused book, don't
 * take it down), and a retired book is not served at all; a dev machine's
 * static/content keeps both, so the filter is by slug.
 *
 * Each appendix is listed at /vidauki/<letter>/, except one that is a redirect
 * to an interactive page (the book's `interactiveAppendices`, or the table of
 * contents' `isInteractive`): chemistry's appendix A is its periodic table.
 *
 * Decision: docs/decisions/2026-12-21-seo-one-address-heads-and-sitemap.md
 */

import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { isPublished } from './published-books.js';

export const BASE_URL = 'https://namsbokasafn.is';

/** Static pages that don't depend on content */
const STATIC_PAGES = ['/', '/feedback', '/for-teachers', '/personuvernd'];

/**
 * Per-book tool pages (relative to /{bookSlug}). Not listed: the pages that show
 * the reader's own data (/bokamerki, /greining, /markmid, /nam, /yfirlit), which
 * carry noindex ([USER], 2026-12-21).
 */
const BOOK_PAGES = [
	'', // book home
	'/ordabok',
	'/minniskort',
	'/lotukerfi',
	'/prof',
	'/atridiordasskra'
];

/**
 * Every URL to list, in sitemap order. Throws if `contentDir` cannot be read.
 * @param {string} contentDir the synced content directory (static/content)
 * @param {Array<{ slug: string, features?: { periodicTable?: boolean },
 *   interactiveAppendices?: Array<{ letter: string }> }>} registry
 *   the book registry, as loadBookConfig() returns it
 * @param {{ published?: (slug: string) => boolean }} [options] which books to list; the
 *   publication allowlist unless a test says otherwise
 * @returns {string[]}
 */
export function sitemapUrls(contentDir, registry, { published = isPublished } = {}) {
	if (!Array.isArray(registry)) throw new TypeError('sitemapUrls needs the book registry');
	const hasPeriodicTable = (slug) =>
		registry.some((book) => book.slug === slug && book.features?.periodicTable === true);
	const isRedirectAppendix = (slug, appendix) =>
		appendix.isInteractive === true ||
		registry.some(
			(book) =>
				book.slug === slug &&
				(book.interactiveAppendices ?? []).some((a) => a.letter === appendix.letter)
		);

	const urls = STATIC_PAGES.map((page) => `${BASE_URL}${page}`);

	const books = readdirSync(contentDir, { withFileTypes: true })
		.filter((d) => d.isDirectory() && published(d.name))
		.map((d) => d.name);

	for (const bookSlug of books) {
		let toc;
		try {
			toc = JSON.parse(readFileSync(join(contentDir, bookSlug, 'toc.json'), 'utf-8'));
		} catch {
			console.warn(`Skipping ${bookSlug}: no toc.json found`);
			continue;
		}

		// Add book-level pages
		for (const page of BOOK_PAGES) {
			if (page === '/lotukerfi' && !hasPeriodicTable(bookSlug)) continue;
			urls.push(`${BASE_URL}/${bookSlug}${page}`);
		}

		// Add chapter and section pages
		for (const chapter of toc.chapters || []) {
			const chapterSlug = String(chapter.number).padStart(2, '0');
			urls.push(`${BASE_URL}/${bookSlug}/kafli/${chapterSlug}`);

			for (const section of chapter.sections || []) {
				const sectionSlug = section.file.replace('.html', '');
				urls.push(`${BASE_URL}/${bookSlug}/kafli/${chapterSlug}/${sectionSlug}`);
			}
		}

		// Answer key pages: one per chapter the table of contents gives an answer key, as the
		// route prerenders them (a chapter without one has no page)
		for (const entry of toc.answerKey || []) {
			urls.push(`${BASE_URL}/${bookSlug}/svarlykill/${entry.chapter}`);
		}

		// Appendices with a page of their own
		for (const appendix of toc.appendices || []) {
			if (isRedirectAppendix(bookSlug, appendix)) continue;
			urls.push(`${BASE_URL}/${bookSlug}/vidauki/${appendix.letter}`);
		}
	}

	// trailingSlash is 'always' (src/routes/+layout.ts): the canonical URL ends
	// in '/', and the live site answers 301 to the URL without it
	return urls.map((url) => (url.endsWith('/') ? url : `${url}/`));
}
