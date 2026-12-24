import { error, isHttpError } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { books, getBook } from '$lib/types/book';
import { loadGlossaryTerms } from '$lib/utils/printLoaders';

export const prerender = true;

export async function entries() {
	const { existsSync } = await import('node:fs');
	const list: Array<{ bookSlug: string }> = [];
	for (const book of books) {
		if (existsSync(`static/content/${book.slug}/glossary.json`)) list.push({ bookSlug: book.slug });
	}
	return list;
}

/**
 * Back-of-book glossary page for the full-book PDF. generate-pdfs.js renders
 * this once and merges it after the appendices. Terms are collated in Icelandic
 * order and given stable `gloss-N` ids that content `<dfn>` terms link to
 * (Task 3.4 term-linking, via `linkGlossaryTerms` in the chapter loader).
 */
export const load: PageLoad = async ({ params, fetch }) => {
	const { bookSlug } = params;
	const book = getBook(bookSlug);
	if (!book) error(404, 'Bók fannst ekki');
	try {
		const terms = await loadGlossaryTerms(bookSlug, fetch);
		const entries = terms.map((term, n) => ({ n, ...term }));
		return { bookTitle: book.title, bookSubtitle: book.subtitle, entries };
	} catch (e) {
		if (isHttpError(e)) throw e;
		console.error('Print glossary load error:', e);
		error(500, 'Gat ekki hlaðið prentskjali');
	}
};
