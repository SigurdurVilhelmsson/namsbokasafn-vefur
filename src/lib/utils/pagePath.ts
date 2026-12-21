import { books, type BookConfig } from '$lib/types/book';

/**
 * An internal page address in its final form:
 * pagePath('efnafraedi-2e', 'kafli', '06', '6-4-rafeindabygging') is
 * '/efnafraedi-2e/kafli/06/6-4-rafeindabygging/'.
 *
 * trailingSlash is 'always' (src/routes/+layout.ts): every page lives at an address that ends in
 * '/', and nginx answers the address without it with a 301. So a link without the slash costs a
 * crawler, and a reader's hard load, an extra hop, and search engines list both forms (Search
 * Console listed both for many pages, 2026-12-21). e2e/internal-links.spec.ts fails on a link
 * in the build that is not in its final form.
 *
 * A segment's own leading and trailing slashes are dropped ('/lotukerfi' and 'lotukerfi' give the
 * same address) and empty segments are skipped. Put a query or a fragment after it:
 * `${pagePath(book, 'ordabok')}?search=…`.
 */
export function pagePath(...segments: Array<string | number>): string {
	const parts = segments.map((s) => String(s).replace(/^\/+|\/+$/g, '')).filter((s) => s !== '');
	return parts.length ? `/${parts.join('/')}/` : '/';
}

/**
 * Where an appendix lives: its interactive page when the book maps it to one (`book.ts`'s
 * `interactiveAppendices`, or the table of contents' `componentPath`), else /vidauki/<letter>/.
 * Appendix A of chemistry is the periodic table; linking /vidauki/A/ sent the reader through a
 * redirect stub.
 */
export function appendixHref(
	bookSlug: string,
	appendix: { letter: string; isInteractive?: boolean; componentPath?: string | null },
	registry: BookConfig[] = books
): string {
	const configured = registry
		.find((book) => book.slug === bookSlug)
		?.interactiveAppendices?.find((a) => a.letter === appendix.letter);
	if (configured) return pagePath(bookSlug, configured.componentPath);
	if (appendix.isInteractive && appendix.componentPath) return pagePath(bookSlug, appendix.componentPath);
	return pagePath(bookSlug, 'vidauki', appendix.letter);
}
