import { error, isHttpError } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { loadTableOfContents, findChapterBySlug } from '$lib/utils/contentLoader';
import { books, getBook } from '$lib/types/book';
import { linkedTermIndexes } from '$lib/utils/printGlossary';
import { loadGlossaryTerms, loadLinkedSections } from '$lib/utils/printLoaders';

export const prerender = true;

export async function entries() {
	const { readFileSync, existsSync } = await import('node:fs');
	return books.flatMap((book) => {
		const dir = `static/content/${book.slug}`;
		if (!existsSync(`${dir}/toc.json`) || !existsSync(`${dir}/glossary.json`)) return [];
		const toc: { chapters?: { number: number }[] } = JSON.parse(readFileSync(`${dir}/toc.json`, 'utf-8'));
		return (toc.chapters ?? []).map((chapter) => ({
			bookSlug: book.slug,
			chapterSlug: String(chapter.number).padStart(2, '0')
		}));
	});
}

/**
 * The glossary entries that one chapter links to, for the end of the chapter's own PDF, where the
 * book's glossary is not. They keep the ids they have in the book's, which the links name.
 */
export const load: PageLoad = async ({ params, fetch }) => {
	const { bookSlug, chapterSlug } = params;
	const book = getBook(bookSlug);
	if (!book) error(404, 'Bók fannst ekki');

	try {
		const chapter = findChapterBySlug(await loadTableOfContents(bookSlug, fetch), chapterSlug);
		if (!chapter) error(404, 'Kafli fannst ekki');

		const terms = await loadGlossaryTerms(bookSlug, fetch);
		const sections = await loadLinkedSections(bookSlug, chapter, terms, fetch);
		const linked = linkedTermIndexes(sections.map(({ article }) => article).join(''));
		return { bookTitle: book.title, chapter, entries: linked.map((n) => ({ n, ...terms[n] })) };
	} catch (e) {
		if (isHttpError(e)) throw e;
		console.error('Print chapter glossary load error:', e);
		error(500, 'Gat ekki hlaðið prentskjali');
	}
};
