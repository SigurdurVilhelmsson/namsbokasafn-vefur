/**
 * What the print pages of a chapter and of the glossaries read alike, so a chapter's term links
 * and the glossary made for its PDF come from the same matching (printGlossary.ts).
 */
import type { Chapter, Section } from '$lib/types/content';
import { getChapterPath } from './contentLoader';
import { extractArticle } from './printContent';
import { buildTermIndex, linkGlossaryTerms, sortGlossaryTerms, type GlossaryTerm } from './printGlossary';

/** The book's glossary in Icelandic order, so an entry's place is its N in `gloss-N`. Empty if it has none. */
export async function loadGlossaryTerms(bookSlug: string, fetchFn: typeof fetch): Promise<GlossaryTerm[]> {
	const res = await fetchFn(`/content/${bookSlug}/glossary.json`);
	return res.ok ? sortGlossaryTerms((await res.json()).terms ?? []) : [];
}

/** Each of the chapter's pages as its article, with its terms linked to their entries among `terms` */
export async function loadLinkedSections(
	bookSlug: string,
	chapter: Chapter,
	terms: GlossaryTerm[],
	fetchFn: typeof fetch
): Promise<{ section: Section; article: string }[]> {
	const index = buildTermIndex(terms);
	const linked: { section: Section; article: string }[] = [];
	for (const section of chapter.sections) {
		const res = await fetchFn(`/content/${bookSlug}/chapters/${getChapterPath(chapter)}/${section.file}`);
		if (!res.ok) continue; // tolerate missing files (e.g., partial books) — don't break the build
		linked.push({ section, article: linkGlossaryTerms(extractArticle(await res.text()), index) });
	}
	return linked;
}
