import { books, type BookConfig } from '$lib/types/book';

const SITE = 'https://namsbokasafn.is';

/**
 * The canonical address of a book's periodic table page (/<book>/lotukerfi/).
 *
 * Every book's page renders the same table from the same element data; only the book's
 * chrome differs. A book that declares `features.periodicTable` is its own canonical, and the
 * sitemap lists /lotukerfi/ for exactly those books (scripts/lib/sitemap.js). Any other book's
 * page points at the first registered book that declares it, so search engines see one table,
 * not four copies. With no such book, each page is its own canonical.
 */
export function periodicTableCanonical(bookSlug: string, registry: BookConfig[] = books): string {
	const own = registry.find((book) => book.slug === bookSlug);
	const home = own?.features?.periodicTable
		? own
		: registry.find((book) => book.features?.periodicTable);
	return `${SITE}/${home?.slug ?? bookSlug}/lotukerfi/`;
}
