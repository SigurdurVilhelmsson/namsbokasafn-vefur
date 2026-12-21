/**
 * Content loading utilities
 *
 * No in-memory cache — the service worker (NetworkFirst for HTML/JSON)
 * handles caching correctly, serving fresh content when online and
 * falling back to cache when offline.
 */

import type { TableOfContents, SectionContent, SectionMetadata, Appendix, Chapter } from '$lib/types/content';
import { browser } from '$app/environment';
import { migrateRenamedSections } from '$lib/stores/sectionRenameMigration';

/**
 * Custom error for content loading failures
 */
export class ContentLoadError extends Error {
	readonly isOffline: boolean;
	readonly statusCode: number;

	constructor(message: string, statusCode: number = 0, isOffline: boolean = false) {
		super(message);
		this.name = 'ContentLoadError';
		this.statusCode = statusCode;
		this.isOffline = isOffline;
	}
}

/**
 * Check if we're likely offline
 */
function checkOffline(): boolean {
	return browser && !navigator.onLine;
}


/**
 * Load table of contents for a book
 */
export async function loadTableOfContents(
	bookSlug: string,
	fetchFn: typeof fetch = fetch
): Promise<TableOfContents> {
	try {
		const response = await fetchFn(`/content/${bookSlug}/toc.json`);
		if (!response.ok) {
			const isOffline = checkOffline();
			throw new ContentLoadError(
				isOffline
					? 'Gat ekki hlaðið efnisyfirliti. Þú ert án nettengingar.'
					: 'Gat ekki hlaðið efnisyfirliti',
				response.status,
				isOffline
			);
		}
		const toc: TableOfContents = await response.json();
		// Carry the reader's saved state across renamed sections before anything
		// renders from this table of contents (browser only; idempotent)
		migrateRenamedSections(bookSlug, toc);
		return toc;
	} catch (e) {
		if (e instanceof ContentLoadError) throw e;
		const isOffline = checkOffline();
		throw new ContentLoadError(
			isOffline
				? 'Gat ekki hlaðið efnisyfirliti. Þú ert án nettengingar.'
				: 'Gat ekki hlaðið efnisyfirliti',
			0,
			isOffline
		);
	}
}

/**
 * Extract page-data JSON from HTML content
 * HTML files may include embedded metadata in a script tag with id="page-data"
 */
function extractHtmlPageData(html: string): {
	moduleId?: string;
	chapter?: number;
	section?: string;
	title?: string;
	equations?: string[];
	terms?: Record<string, string>;
} {
	const match = html.match(/<script[^>]*id="page-data"[^>]*>([\s\S]*?)<\/script>/);
	if (!match) return {};
	try {
		return JSON.parse(match[1]);
	} catch {
		return {};
	}
}

/**
 * Extract title from HTML content (from h1 or title tag)
 */
function extractHtmlTitle(html: string): string {
	// Try h1 first
	const h1Match = html.match(/<h1[^>]*>([^<]+)<\/h1>/);
	if (h1Match) return h1Match[1].trim();

	// Try title tag
	const titleMatch = html.match(/<title>([^<]+)<\/title>/);
	if (titleMatch) return titleMatch[1].trim();

	return '';
}

/**
 * Extract article content from HTML (the main content without wrapper)
 */
function extractHtmlArticleContent(html: string): string {
	// Extract content between <article> and </article>
	const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/);
	if (articleMatch) return articleMatch[0];

	// Fallback: extract body content
	const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/);
	if (bodyMatch) return bodyMatch[1];

	return html;
}

/**
 * Load section content for a book
 *
 * Loads pre-rendered HTML content with embedded metadata.
 * If preloadedMetadata is provided (from toc.json), it will be used instead of
 * extracting metadata from the HTML at runtime.
 */
export async function loadSectionContent(
	bookSlug: string,
	chapterSlug: string,
	sectionFile: string,
	fetchFn: typeof fetch = fetch,
	preloadedMetadata?: SectionMetadata
): Promise<SectionContent> {
	let response: Response;
	try {
		response = await fetchFn(`/content/${bookSlug}/chapters/${chapterSlug}/${sectionFile}`);
	} catch {
		const isOffline = checkOffline();
		throw new ContentLoadError(
			isOffline
				? 'Gat ekki hlaðið kafla. Þú ert án nettengingar og efnið er ekki í skyndiminni.'
				: `Gat ekki hlaðið kafla: ${chapterSlug}/${sectionFile}`,
			0,
			isOffline
		);
	}

	if (!response.ok) {
		const isOffline = checkOffline();
		throw new ContentLoadError(
			isOffline
				? 'Gat ekki hlaðið kafla. Þú ert án nettengingar og efnið er ekki í skyndiminni.'
				: `Gat ekki hlaðið kafla: ${chapterSlug}/${sectionFile}`,
			response.status,
			isOffline
		);
	}

	const fileContent = await response.text();

	// HTML content: pre-rendered from CNXML pipeline
	const pageData = extractHtmlPageData(fileContent);
	const articleContent = extractHtmlArticleContent(fileContent);

	// Get title from preloaded metadata, page-data, or extract from HTML
	const title = preloadedMetadata?.title || pageData.title || extractHtmlTitle(fileContent);

	// Get section number from preloaded metadata or page-data
	const section = preloadedMetadata?.section || pageData.section || '';

	// Get chapter number from preloaded metadata or page-data
	const chapter = preloadedMetadata?.chapter || pageData.chapter || 0;

	const sectionContent: SectionContent = {
		title,
		section,
		chapter,
		objectives: preloadedMetadata?.objectives || [],
		content: articleContent,
		readingTime: preloadedMetadata?.readingTime || 5,
		difficulty: preloadedMetadata?.difficulty,
		keywords: preloadedMetadata?.keywords,
		prerequisites: preloadedMetadata?.prerequisites,
		source: preloadedMetadata?.source
	};

	return sectionContent;
}

// ============================================
// Path generation helpers
// (chapters: zero-padded number; sections: HTML filename basename)
// ============================================

/**
 * Get URL path segment for a chapter (zero-padded number)
 * Example: chapter 2 → "02"
 */
export function getChapterPath(chapter: { number: number; slug?: string }): string {
  return String(chapter.number).padStart(2, '0');
}

/**
 * Get URL path segment for a section: the rendered HTML filename basename
 * (matches efni's filenames + OpenStax URLs, e.g. "1-1-chemistry-in-context").
 * Example: file "1-1-efnafraedi.html" → "1-1-efnafraedi".
 * Fallbacks for fileless sections: explicit slug, then the numbered form.
 */
export function getSectionPath(section: { number: string; slug?: string; file?: string; type?: string }): string {
  // Canonical slug = the rendered HTML filename basename, for ALL sections
  // (numbered and unnumbered alike). This matches the filenames produced by the
  // content repo's cnxml-render and OpenStax's own URL scheme
  // (e.g. "1-1-chemistry-in-context"). Numbered sections previously used the
  // bare number ("1-1"), which diverged from both and broke intra-content links.
  if (section.file) {
    return section.file.replace(/\.html$/, '');
  }

  // Fallbacks for sections without a file (e.g. synthetic entries / test fixtures):
  // explicit slug, then the numbered form, then empty.
  if (section.slug) {
    return section.slug;
  }
  if (section.number && section.number !== '') {
    return section.number.replace('.', '-');
  }
  return '';
}

/**
 * Get folder name for chapter (used for file system paths)
 * In v2, this is the zero-padded number; in v1, it was the slug
 */
export function getChapterFolder(chapter: { number: number; slug?: string }): string {
  // Use slug if present (v1 format), otherwise use padded number (v2)
  return chapter.slug || getChapterPath(chapter);
}

/**
 * The one address of a section, as the sitemap and the prerenderer write it: the zero-padded
 * chapter number ("00" for front matter) and the section's file basename. findSectionBySlug
 * also resolves the bare number ("6-4"), an unpadded chapter ("6") and a split-slug book's
 * "{n}-exercises"; the section route sends those on to this address.
 */
export function canonicalSectionPath(
  chapter: { number: number },
  section: { number: string; slug?: string; file?: string; type?: string }
): { chapterSlug: string; sectionSlug: string } {
  return { chapterSlug: getChapterPath(chapter), sectionSlug: getSectionPath(section) };
}

// ============================================
// Chapter and section lookup functions
// ============================================

/**
 * Find chapter by path (supports both v1 slugs and v2 numbers)
 * @param toc - Table of contents
 * @param path - Chapter path (e.g., "02" or "02-atom-og-sameindir")
 */
export function findChapterBySlug(toc: TableOfContents, path: string) {
  // First try exact slug match (v1)
  const bySlug = toc.chapters.find((chapter) => chapter.slug === path);
  if (bySlug) return bySlug;

  // Then try number match (v2) - path might be "02" or "2"
  const num = parseInt(path, 10);
  if (!isNaN(num)) {
    return toc.chapters.find((chapter) => chapter.number === num);
  }

  return undefined;
}

/**
 * Find section by path (supports both v1 slugs and v2 numbers)
 * @param toc - Table of contents
 * @param chapterPath - Chapter path (e.g., "02" or "02-atom-og-sameindir")
 * @param sectionPath - Section path (e.g., "2-1" or "2-1-fyrstu-hugmyndir")
 */
export function findSectionBySlug(toc: TableOfContents, chapterPath: string, sectionPath: string) {
  // Front matter (e.g. preface / formáli): lives in chapter dir "00" and is not
  // part of toc.chapters. Resolve it to a synthetic chapter {number: 0} so the
  // section page's navigation logic flows naturally (no previous; next = Chapter 1).
  if (toc.frontMatter?.length && parseInt(chapterPath, 10) === 0) {
    const section =
      toc.frontMatter.find((s) => s.file && s.file.replace(/\.html$/, '') === sectionPath) ??
      toc.frontMatter.find((s) => s.slug === sectionPath);
    if (section) {
      const chapter: Chapter = {
        number: 0,
        title: toc.frontMatter[0]?.title ?? 'Formáli',
        sections: toc.frontMatter
      };
      return { chapter, section };
    }
  }

  const chapter = findChapterBySlug(toc, chapterPath);
  if (!chapter) return null;

  // Canonical match: file basename for ANY section (numbered or not), matching
  // getSectionPath. e.g. sectionPath "1-1-efnafraedi" ↔ file "1-1-efnafraedi.html".
  let section = chapter.sections.find((s) => {
    if (!s.file) return false;
    return s.file.replace(/\.html$/, '') === sectionPath;
  });
  if (section) return { chapter, section };

  // Explicit slug field (older TOCs / fixtures that carry a `slug`).
  section = chapter.sections.find((s) => s.slug === sectionPath);
  if (section) return { chapter, section };

  // Legacy short numbered form ("1-1" → "1.1"). Retained so the handful of
  // pre-cutover short links still resolve via the SPA fallback; not emitted by
  // getSectionPath or prerendered anymore.
  const sectionNumber = sectionPath.replaceAll('-', '.');
  section = chapter.sections.find((s) => s.number === sectionNumber);
  if (section) return { chapter, section };

  // Split-slug books (physics/organic/microbiology) never emit a combined
  // `{n}-exercises.html`; they compile per-type exercises pages instead
  // (e.g. `4-conceptual-questions.html`). Consumers that build `{n}-exercises`
  // (svarlykill back-button, answer-number links) would otherwise 404. Resolve
  // it to the chapter's first exercises-type section. Books with a real
  // `{n}-exercises.html` matched above, so this only fires for split-slug books.
  if (/^\d+-exercises$/.test(sectionPath)) {
    section = chapter.sections.find((s) => s.type === 'exercises');
    if (section) return { chapter, section };
  }

  return null;
}

// ============================================
// Appendix helpers
// ============================================

/**
 * Get URL path segment for an appendix
 * Example: appendix with letter "A" → "A"
 */
export function getAppendixPath(appendix: Appendix): string {
  return appendix.letter;
}

/**
 * Find appendix by letter
 */
export function findAppendixByLetter(toc: TableOfContents, letter: string): Appendix | undefined {
  if (!toc.appendices) return undefined;
  return toc.appendices.find((a) => a.letter.toUpperCase() === letter.toUpperCase());
}

/**
 * Load appendix content
 */
export async function loadAppendixContent(
  bookSlug: string,
  appendixFile: string,
  fetchFn: typeof fetch = fetch
): Promise<SectionContent> {
  let response: Response;
  try {
    response = await fetchFn(`/content/${bookSlug}/chapters/${appendixFile}`);
  } catch {
    const isOffline = checkOffline();
    throw new ContentLoadError(
      isOffline
        ? 'Gat ekki hlaðið viðauka. Þú ert án nettengingar.'
        : `Gat ekki hlaðið viðauka: ${appendixFile}`,
      0,
      isOffline
    );
  }

  if (!response.ok) {
    const isOffline = checkOffline();
    throw new ContentLoadError(
      isOffline
        ? 'Gat ekki hlaðið viðauka. Þú ert án nettengingar.'
        : `Gat ekki hlaðið viðauka: ${appendixFile}`,
      response.status,
      isOffline
    );
  }

  const fileContent = await response.text();

  // HTML content: pre-rendered from CNXML pipeline
  const pageData = extractHtmlPageData(fileContent);
  const articleContent = extractHtmlArticleContent(fileContent);
  const title = pageData.title || extractHtmlTitle(fileContent);

  const sectionContent: SectionContent = {
    title,
    section: '',  // Appendices don't have section numbers
    chapter: 0,   // Appendices don't belong to chapters
    objectives: [],
    content: articleContent,
    readingTime: 5
  };

  return sectionContent;
}
