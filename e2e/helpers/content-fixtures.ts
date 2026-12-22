/**
 * Pick gating-test fixtures from the SYNCED CONTENT rather than hardcoding slugs.
 *
 * Why: the gating specs assert that a capability's sidebar link appears for a book
 * that has it and is absent for a book that does not. Hardcoding "book X has no
 * index" bakes in a fact about the sister repo's content that goes stale the moment
 * that book gains one — and then the spec fails while the app is correct.
 *
 * That is not hypothetical. `index-gating.spec.ts` hardcoded edlisfraedi-2e as the
 * no-index book; efni later shipped a physics index (its GI-1 work), and both index
 * tests went red in CI with the app behaving exactly as designed.
 * `glossary-gating.spec.ts` carried the same trap for orverufraedi's glossary.
 *
 * Content lives in `static/content/<slug>/toc.json`, which is gitignored and synced
 * from namsbokasafn-efni at build time, so the answer must be read at run time.
 *
 * Paths resolve against `import.meta.url`, never `process.cwd()` — the same rule the
 * rest of the project follows, so this keeps working regardless of where the runner
 * is invoked from.
 */

import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PUBLISHED_BOOKS, isRetired } from '../../scripts/lib/published-books.js';
import type { SectionType } from '../../src/lib/types/content';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = join(HERE, '..', '..', 'static', 'content');

/** A capability gated by a key on toc.json. */
export type Capability = 'index' | 'glossary';

interface Toc {
	index?: unknown;
	glossary?: unknown;
	chapters?: {
		number: number;
		slug?: string;
		sections?: { file?: string; title?: string; reviewed?: boolean; type?: string; metadata?: { objectives?: string[] } }[];
	}[];
	frontMatter?: { file?: string }[];
	answerKey?: { chapter: number | string; file?: string }[];
}

function readToc(slug: string): Toc | null {
	const file = join(CONTENT_DIR, slug, 'toc.json');
	if (!existsSync(file)) return null;
	try {
		return JSON.parse(readFileSync(file, 'utf-8')) as Toc;
	} catch {
		return null;
	}
}

/**
 * Book slugs with a readable toc.json, sorted so fixture choice is deterministic
 * across runs and machines. A retired book is skipped: a dev machine's
 * static/content keeps it after retirement (CI never syncs it), and the app
 * answers 404 for it, so picking it fails every gating test on that machine.
 *
 * Throws when no content is present at all: that means the sync step did not run,
 * which is a broken test setup and must fail loudly rather than silently skipping
 * every gating test into a green build.
 */
export function syncedBooks(): string[] {
	if (!existsSync(CONTENT_DIR)) {
		throw new Error(
			`No synced content at ${CONTENT_DIR}. Run: node scripts/sync-content.js --source ../namsbokasafn-efni`
		);
	}
	const slugs = readdirSync(CONTENT_DIR, { withFileTypes: true })
		.filter((e) => e.isDirectory())
		.map((e) => e.name)
		.filter((slug) => !isRetired(slug) && readToc(slug) !== null)
		.sort();

	if (slugs.length === 0) {
		throw new Error(
			`No book has a readable toc.json under ${CONTENT_DIR}. Content sync appears incomplete.`
		);
	}
	return slugs;
}

/** First synced book that HAS the capability, or null if none does. */
export function bookWith(capability: Capability): string | null {
	return syncedBooks().find((slug) => readToc(slug)?.[capability] != null) ?? null;
}

/** First synced book that LACKS the capability, or null if every book has it. */
export function bookWithout(capability: Capability): string | null {
	return syncedBooks().find((slug) => readToc(slug)?.[capability] == null) ?? null;
}

/**
 * Reader URLs of the section pages whose published HTML contains `marker` most
 * often, across every synced book (editor artifacts such as `*.html.backup.*`
 * are skipped): the pages most likely to exercise markup a
 * test is about, picked from the content rather than from a hardcoded slug (a
 * title correction renames the file, and with it the URL). Ties break on the
 * URL, so the choice is deterministic.
 */
export function sectionsContaining(marker: string, limit: number): string[] {
	return sectionsBy((html) => html.split(marker).length - 1, limit);
}

/**
 * Like sectionsContaining, for markup a fixed string cannot name: the section pages
 * matching `pattern` most often (it is made global, so every match counts).
 */
export function sectionsMatching(pattern: RegExp, limit: number): string[] {
	const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
	return sectionsBy((html) => html.match(global)?.length ?? 0, limit);
}

/** Reader URLs of the module sections `count` scores above 0, most first, ties by URL */
export function sectionsScored(count: (html: string) => number, limit: number): string[] {
	return sectionsBy(count, limit);
}

function sectionsBy(count: (html: string) => number, limit: number): string[] {
	const found: { url: string; count: number }[] = [];
	for (const slug of syncedBooks()) {
		const chaptersDir = join(CONTENT_DIR, slug, 'chapters');
		if (!existsSync(chaptersDir)) continue;
		for (const chapter of readdirSync(chaptersDir, { withFileTypes: true })) {
			// Numbered chapters only: front matter (00) and appendices route elsewhere.
			if (!chapter.isDirectory() || !/^\d+$/.test(chapter.name) || chapter.name === '00') continue;
			for (const file of readdirSync(join(chaptersDir, chapter.name))) {
				// Module sections only ("1-4-maelingar.html"): rollups route elsewhere.
				if (!/^\d+-\d+-.+\.html$/.test(file)) continue;
				const score = count(readFileSync(join(chaptersDir, chapter.name, file), 'utf-8'));
				if (score > 0) {
					found.push({ url: `/${slug}/kafli/${chapter.name}/${file.slice(0, -5)}/`, count: score });
				}
			}
		}
	}
	return found
		.sort((a, b) => b.count - a.count || a.url.localeCompare(b.url))
		.slice(0, limit)
		.map((f) => f.url);
}

/**
 * A chapter-end page: an exercises, summary or key-terms rollup (its TOC type; key terms are
 * 'glossary'), or an answer key.
 */
export type ChapterEndKind = 'exercises' | 'summary' | 'glossary' | 'answer-key';

/**
 * Reader URLs of the chapter-end pages of one kind whose published HTML `count` scores above 0,
 * most first, ties by URL: sectionsScored's twin for the pages it skips. Rollups are the TOC
 * sections of that type, answer keys the entries of toc.answerKey, so every URL is one the
 * reader routes.
 */
export function chapterEndPagesScored(kind: ChapterEndKind, count: (html: string) => number, limit: number): string[] {
	const found: { url: string; count: number }[] = [];
	for (const slug of syncedBooks()) {
		const toc = readToc(slug);
		const pages: { url: string; file: string }[] = [];
		if (kind === 'answer-key') {
			for (const entry of toc?.answerKey ?? []) {
				if (!entry.file) continue;
				pages.push({ url: `/${slug}/svarlykill/${entry.chapter}/`, file: join(CONTENT_DIR, slug, 'chapters', entry.file) });
			}
		} else {
			for (const chapter of toc?.chapters ?? []) {
				const number = String(chapter.number).padStart(2, '0');
				for (const section of chapter.sections ?? []) {
					if (section.type !== kind || !section.file) continue;
					pages.push({
						url: `/${slug}/kafli/${number}/${section.file.slice(0, -5)}/`,
						file: join(CONTENT_DIR, slug, 'chapters', chapter.slug || number, section.file)
					});
				}
			}
		}
		for (const page of pages) {
			if (!existsSync(page.file)) continue;
			const score = count(readFileSync(page.file, 'utf-8'));
			if (score > 0) found.push({ url: page.url, count: score });
		}
	}
	return found
		.sort((a, b) => b.count - a.count || a.url.localeCompare(b.url))
		.slice(0, limit)
		.map((f) => f.url);
}

/** A glossary entry as published in `static/content/<book>/glossary.json`. */
export interface GlossaryTerm {
	term: string;
	definition: string;
	english?: string;
}

/** The synced glossary of `slug`, or [] when the book has none. */
export function glossaryTerms(slug: string): GlossaryTerm[] {
	const file = join(CONTENT_DIR, slug, 'glossary.json');
	if (!existsSync(file)) return [];
	const data = JSON.parse(readFileSync(file, 'utf-8')) as { terms?: GlossaryTerm[] };
	return data.terms ?? [];
}

/** First synced book whose toc.json lists front matter (chapters/00), or null. */
export function bookWithFrontMatter(): string | null {
	return (
		syncedBooks().find((slug) => {
			const toc = readToc(slug);
			return (toc?.frontMatter?.length ?? 0) > 0;
		}) ?? null
	);
}

/** Every file a downloaded book must serve offline, derived from the synced content. */
export interface OfflineFileSet {
	/** Reader-visible URLs (`/content/...`) of every page under chapters/ plus glossary/index. */
	pages: string[];
	/** URLs of every local image those pages reference, de-duplicated. */
	images: string[];
	/** An image file of the book that no page references, or null (a control: never downloaded). */
	unreferencedImage: string | null;
	/** Sum of the disk bytes of pages + images. */
	bytes: number;
}

function walkFiles(dir: string): string[] {
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? walkFiles(join(dir, e.name)) : [join(dir, e.name)]
	);
}

const IMAGE_EXT = /\.(png|jpg|jpeg|gif|svg|webp)$/;

/**
 * The offline file set of `slug`, computed independently of the app's own manifest
 * builder so a test using it runs (and fails) against code that has no manifest.
 */
export function offlineFileSet(slug: string): OfflineFileSet {
	const staticDir = join(CONTENT_DIR, '..');
	const bookDir = join(CONTENT_DIR, slug);
	const toUrl = (abs: string) => '/' + abs.slice(staticDir.length + 1).split('\\').join('/');
	const htmlFiles = walkFiles(join(bookDir, 'chapters')).filter((f) => f.endsWith('.html'));
	const jsonFiles = ['glossary.json', 'index.json']
		.map((f) => join(bookDir, f))
		.filter((f) => existsSync(f));
	const images = new Set<string>();
	for (const file of htmlFiles) {
		for (const [, src] of readFileSync(file, 'utf-8').matchAll(/<img\b[^>]*?\ssrc=["']([^"']+)["']/g)) {
			if (/^(?:[a-z]+:|\/\/)/i.test(src)) continue;
			const abs = src.startsWith('/') ? join(staticDir, src) : join(dirname(file), src);
			if (existsSync(abs)) images.add(abs);
		}
	}
	const referenced = new Set([...images].map(toUrl));
	const unreferenced =
		walkFiles(join(bookDir, 'chapters'))
			.filter((f) => IMAGE_EXT.test(f))
			.map(toUrl)
			.sort()
			.find((u) => !referenced.has(u)) ?? null;
	const pageFiles = [...htmlFiles, ...jsonFiles];
	const bytes = [...pageFiles, ...images].reduce((sum, f) => sum + statSync(f).size, 0);
	return {
		pages: pageFiles.map(toUrl).sort(),
		images: [...referenced].sort(),
		unreferencedImage: unreferenced,
		bytes
	};
}

/** The synced book with the most referenced images, with its count, or null. */
export function bookWithMostImages(): { slug: string; count: number } | null {
	let best: { slug: string; count: number } | null = null;
	for (const slug of syncedBooks()) {
		const count = offlineFileSet(slug).images.length;
		if (!best || count > best.count) best = { slug, count };
	}
	return best;
}

/**
 * The first book on the publication allowlist that is synced here, or null. CI syncs only
 * published books, so this is the same book in CI and in a checkout that also holds the
 * frozen ones, unlike `syncedBooks()[0]`, which sorts them all.
 */
export function publishedBook(): string | null {
	const synced = new Set(syncedBooks());
	return PUBLISHED_BOOKS.find((slug: string) => synced.has(slug)) ?? null;
}

/** Reader URL of the first module section ("1-1-…", not the "1-0-" introduction) of the book's first numbered chapter, or null. */
export function firstModuleSection(slug: string): string | null {
	for (const chapter of readToc(slug)?.chapters ?? []) {
		const file = chapter.sections?.map((s) => s.file).find((f) => f && /^\d+-[1-9]\d*-.+\.html$/.test(f));
		if (file) return `/${slug}/kafli/${String(chapter.number).padStart(2, '0')}/${file.slice(0, -5)}/`;
	}
	return null;
}

/**
 * Reader URL of the book's first answer-key page, or null. Its prerendered HTML holds the book
 * layout, with its default width class, but no `.reading-content`: the answer key's reading area,
 * like a section's, arrives only when the app renders it.
 */
export function firstAnswerKeyPage(slug: string): string | null {
	const entry = readToc(slug)?.answerKey?.[0];
	return entry ? `/${slug}/svarlykill/${entry.chapter}/` : null;
}

/** Title of the section `firstModuleSection()` picks, or null. */
export function firstModuleSectionTitle(slug: string): string | null {
	for (const chapter of readToc(slug)?.chapters ?? []) {
		const section = chapter.sections?.find((s) => s.file && /^\d+-[1-9]\d*-.+\.html$/.test(s.file));
		if (section) return section.title ?? null;
	}
	return null;
}

/**
 * URL path of every chapter section file, in table-of-contents order: exactly the files the
 * search index fetches (`searchIndex.ts`, `doBuildIndex`). Front matter and appendices are
 * not indexed.
 */
export function tocSectionUrls(slug: string): string[] {
	const urls: string[] = [];
	for (const chapter of readToc(slug)?.chapters ?? []) {
		const folder = chapter.slug || String(chapter.number).padStart(2, '0');
		for (const section of chapter.sections ?? []) {
			urls.push(`/content/${slug}/chapters/${folder}/${section.file}`);
		}
	}
	return urls;
}

/** Reader URL of the book's first section of a given type ('glossary', 'summary', …), or null. */
export function sectionOfType(slug: string, type: string): string | null {
	for (const chapter of readToc(slug)?.chapters ?? []) {
		const section = chapter.sections?.find((s) => s.type === type && s.file);
		if (section?.file) return `/${slug}/kafli/${String(chapter.number).padStart(2, '0')}/${section.file.slice(0, -5)}/`;
	}
	return null;
}

/**
 * Reader URL of the published book's first chapter rollup of a TOC type ('summary',
 * 'exercises', 'glossary' for key terms, 'equations' for key equations), or null. It
 * reads the type the reader's policy reads (readerPolicy.isRollup), not the file name.
 */
export function rollupSection(type: SectionType): string | null {
	const book = publishedBook();
	return book ? sectionOfType(book, type) : null;
}

/** Reader URL of the book's first front-matter page (the Formáli, chapter 00), or null. */
export function frontMatterSection(slug: string): string | null {
	const file = readToc(slug)?.frontMatter?.[0]?.file;
	return file ? `/${slug}/kafli/00/${file.slice(0, -5)}/` : null;
}

/** Reader URL of the book's module section with the longest title (a stress case for one-line layouts), or null. */
export function longestTitledSection(slug: string): string | null {
	let best: { url: string; length: number } | null = null;
	for (const chapter of readToc(slug)?.chapters ?? []) {
		for (const section of chapter.sections ?? []) {
			if (!section.file || !/^\d+-[1-9]\d*-.+\.html$/.test(section.file)) continue;
			const length = (section.title ?? '').length;
			if (!best || length > best.length) {
				best = { url: `/${slug}/kafli/${String(chapter.number).padStart(2, '0')}/${section.file.slice(0, -5)}/`, length };
			}
		}
	}
	return best?.url ?? null;
}

/**
 * Reader URL of the book's first module section that is still machine-translated
 * (no `reviewed: true` in toc.json, so the page shows the MT notice), or null.
 */
export function machineTranslatedSection(slug: string): string | null {
	for (const chapter of readToc(slug)?.chapters ?? []) {
		const section = chapter.sections?.find((s) => !s.reviewed && s.file && /^\d+-[1-9]\d*-.+\.html$/.test(s.file));
		if (section?.file) return `/${slug}/kafli/${String(chapter.number).padStart(2, '0')}/${section.file.slice(0, -5)}/`;
	}
	return null;
}

/** A section that lists objectives and a chapter introduction, for the ticks-on-removed-objectives tests. */
export interface ObjectiveFixture {
	module: { chapter: string; slug: string; objectives: string[] };
	introduction: { chapter: string; slug: string };
	/** The book's objective count once every introduction's list is emptied, as efni's H2 ships it. */
	totalWithoutIntroductions: number;
}

/** The book's first non-introduction section with objectives and its first introduction, or null. */
export function objectiveFixture(slug: string): ObjectiveFixture | null {
	let module: ObjectiveFixture['module'] | null = null;
	let introduction: ObjectiveFixture['introduction'] | null = null;
	let totalWithoutIntroductions = 0;
	for (const chapter of readToc(slug)?.chapters ?? []) {
		const folder = String(chapter.number).padStart(2, '0');
		for (const section of chapter.sections ?? []) {
			if (!section.file) continue;
			const sectionSlug = section.file.slice(0, -5);
			const objectives = section.metadata?.objectives ?? [];
			if (section.type === 'introduction') {
				introduction ??= { chapter: folder, slug: sectionSlug };
				continue;
			}
			totalWithoutIntroductions += objectives.length;
			if (objectives.length) module ??= { chapter: folder, slug: sectionSlug, objectives };
		}
	}
	return module && introduction ? { module, introduction, totalWithoutIntroductions } : null;
}
