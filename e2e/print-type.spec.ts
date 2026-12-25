/**
 * The PDFs' type, on the /print pages they are made from: the book's text is set in Literata and
 * its headings in Bricolage Grotesque (docs/plans/2026-07-01-pdf-redesign-plan.md, "Typography").
 * Until 2026-12-24 only the chapter-end pages were. Section text took the sans fallback in
 * content.css's `article.cnx-module` rule, which asks for the reader's chosen face, and the /print
 * pages have none. The chapter-end pages' titles and the summary's headings printed as plain text:
 * print.css's heading rules named the section articles only. And titles in example boxes printed at
 * 18pt, larger than a section's headings, since content.css's rule for them outranks print.css's.
 *
 * The type's size depends on the page's width too. Where anything is wider than the page area,
 * page.pdf() shrinks the whole print to fit it, with no warning: a web address in a footnote of
 * §2.2 that did not break printed all of chapter 2 at 92% of its size, and at 82% in Literata.
 *
 * And a book is often copied in black and white, where the accent's amber is a pale grey: 2.9:1 on
 * the paper and 2.5:1 in an example's box. That carries a large heading, not the small text.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { syncedBooks } from './helpers/content-fixtures';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'content');
const BRAND_FACES = ['Bricolage Grotesque', 'JetBrains Mono', 'Literata'];

interface Toc {
	chapters?: { number: number; sections?: { file?: string }[] }[];
	appendices?: unknown[];
	glossary?: unknown;
}

/**
 * The /print page of the first synced chapter that has a summary, the one of that book's
 * appendices, all of that book's (every chapter's and its glossary's, and the appendices'), and
 * the ones that are not a chapter's: the cover with the contents, the colophon and the glossary
 */
function printPages(): { chapter?: string; appendices?: string; all: string[]; rest: string[] } {
	for (const slug of syncedBooks()) {
		const toc = JSON.parse(readFileSync(join(CONTENT, slug, 'toc.json'), 'utf-8')) as Toc;
		const urlOf = (c: { number: number }) => `/print/${slug}/kafli/${String(c.number).padStart(2, '0')}/`;
		const chapter = toc.chapters?.find((c) => c.sections?.some((s) => s.file?.endsWith('-summary.html')));
		if (!chapter) continue;
		const appendices = toc.appendices?.length ? `/print/${slug}/vidauki/` : undefined;
		const glossaries = toc.glossary ? toc.chapters!.map((c) => `${urlOf(c)}ordabok/`) : [];
		return {
			chapter: urlOf(chapter),
			appendices,
			all: [...toc.chapters!.map(urlOf), ...(appendices ? [appendices] : []), ...glossaries],
			rest: ['bok', 'colophon', ...(toc.glossary ? ['ordabok'] : [])].map((route) => `/print/${slug}/${route}/`)
		};
	}
	return { all: [], rest: [] };
}

const PAGES = printPages();
// A4 less print.css's 22 mm side margins, in CSS px
const PAGE_AREA = { width: 627, height: 1000 };

/** Under screen media, as generate-pdfs.js prints */
async function openPrintPage(page: Page, url: string) {
	await page.goto(url, { waitUntil: 'load' });
	await page.evaluate(() => document.fonts.ready);
}

/** The faces asked for by the text of the section articles, formulas aside, each with a sample */
const facesAskedFor = (page: Page) =>
	page.evaluate(() => {
		const faces: Record<string, string> = {};
		for (const article of document.querySelectorAll('article.cnx-module')) {
			const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				const text = node.textContent!.trim();
				const el = node.parentElement!;
				if (!text || el.closest('mjx-container, math') || !el.checkVisibility()) continue;
				faces[getComputedStyle(el).fontFamily.split(',')[0].replaceAll('"', '')] ??= text.slice(0, 60);
			}
		}
		return faces;
	});

/** The fonts the browser drew an element's own text with: a face that did not load is not among them */
async function fontsDrawn(page: Page, selector: string): Promise<string[]> {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('DOM.enable');
	await cdp.send('CSS.enable');
	const { root } = await cdp.send('DOM.getDocument');
	const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
	const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
	return fonts.map((font) => font.familyName);
}

/**
 * The small text that is paler than WCAG's 4.5:1 on the ground it stands on, as '<class or tag> <colour>',
 * with its contrast and a sample. Small is under 14pt in bold and 18pt otherwise, by the size of the
 * text a raised or lowered character belongs to
 */
const paleSmallText = (page: Page) =>
	page.evaluate(() => {
		const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
		const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
		const rgba = (colour: string) => {
			ctx.clearRect(0, 0, 1, 1);
			ctx.fillStyle = colour;
			ctx.fillRect(0, 0, 1, 1);
			return [...ctx.getImageData(0, 0, 1, 1).data];
		};
		const luminance = (colour: string) => {
			const [r, g, b] = rgba(colour).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const ground = (el: Element | null): string => {
			for (; el; el = el.parentElement) {
				const { backgroundColor } = getComputedStyle(el);
				if (rgba(backgroundColor)[3] === 255) return backgroundColor;
			}
			return '#fff';
		};
		const pale: Record<string, { contrast: number; sample: string }> = {};
		let read = 0;
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const text = node.textContent!.trim();
			const el = node.parentElement!;
			if (!text || el.closest('svg, math, script, style, .toc-anchor-targets') || !el.checkVisibility()) continue;
			read++;
			const { color, fontWeight } = getComputedStyle(el);
			const size = parseFloat(getComputedStyle(el.closest(':not(sup, sub, sup *, sub *)')!).fontSize) * 0.75;
			if (size >= 18 || (size >= 14 && Number(fontWeight) >= 700)) continue;
			const [lighter, darker] = [luminance(color), luminance(ground(el))].sort((a, b) => b - a);
			const contrast = (lighter + 0.05) / (darker + 0.05);
			if (contrast < 4.5) {
				pale[`${el.className || el.tagName.toLowerCase()} ${color}`] ??= { contrast: Number(contrast.toFixed(2)), sample: text.slice(0, 40) };
			}
		}
		return { read, pale };
	});

const SECTION_HEADING = 'article.cnx-module section[id]:not(.footnotes) > h2';

/** How a heading is set */
const headingStyle = (page: Page, selector: string) =>
	page
		.locator(selector)
		.first()
		.evaluate((heading) => {
			const { fontFamily, fontSize, fontWeight, lineHeight, color, marginBottom } = getComputedStyle(heading);
			return { fontFamily, fontSize, fontWeight, lineHeight, color, marginBottom };
		});

test.describe("The PDFs' type", () => {
	// Only the type is read, so no page waits for its figures
	test.beforeEach(({ page }) => page.route(/\.(svg|png|jpe?g|webp)$/i, (route) => route.abort()));

	for (const [label, url] of [
		["a chapter's sections", PAGES.chapter],
		['the appendices', PAGES.appendices]
	] as const) {
		test(`the text of ${label} asks for no face but the book's own`, async ({ page }) => {
			test.skip(!url, 'no synced book has one');
			await openPrintPage(page, url!);
			const faces = await facesAskedFor(page);
			expect(Object.keys(faces)).toContain('Literata');
			expect(Object.fromEntries(Object.entries(faces).filter(([face]) => !BRAND_FACES.includes(face)))).toEqual({});
		});
	}

	test("a section's paragraph is drawn in Literata", async ({ page }) => {
		test.skip(!PAGES.chapter, 'no synced chapter has a summary');
		await openPrintPage(page, PAGES.chapter!);
		expect(await fontsDrawn(page, 'article.cnx-module section > p')).toEqual(['Literata']);
	});

	test('is never shrunk: nothing in the book is wider than the page area', async ({ page }) => {
		test.skip(!PAGES.all.length, 'no synced chapter has a summary');
		test.setTimeout(180000); // every chapter of the book
		await page.setViewportSize(PAGE_AREA);
		const tooWide: Record<string, number> = {};
		for (const url of PAGES.all) {
			await openPrintPage(page, url);
			const width = await page.evaluate(() => document.documentElement.scrollWidth);
			if (width > PAGE_AREA.width) tooWide[url] = width;
		}
		expect(tooWide).toEqual({});
	});

	test('is dark enough where it is small to read in black and white', async ({ page }) => {
		test.skip(!PAGES.chapter, 'no synced chapter has a summary');
		const pale: Record<string, unknown> = {};
		for (const url of [PAGES.chapter!, ...(PAGES.appendices ? [PAGES.appendices] : []), ...PAGES.rest]) {
			await openPrintPage(page, url);
			const found = await paleSmallText(page);
			expect(found.read, `${url} has no text`).toBeGreaterThan(0);
			if (Object.keys(found.pale).length) pale[url] = found.pale;
		}
		expect(pale).toEqual({});
	});

	for (const [label, chapterEnd, section] of [
		["a chapter summary's title is", 'article.summary header h1', 'article.cnx-module header h1'],
		["the exercise page's title is", 'article.exercises header h1', 'article.cnx-module header h1'],
		["the answer page's title is", 'article.answer-key header h1', 'article.cnx-module header h1'],
		["a chapter summary's section headings are", 'article.summary section > h2', SECTION_HEADING]
	] as const) {
		test(`${label} set as a section's`, async ({ page }) => {
			test.skip(!PAGES.chapter, 'no synced chapter has a summary');
			await openPrintPage(page, PAGES.chapter!);
			expect(await headingStyle(page, chapterEnd)).toEqual(await headingStyle(page, section));
		});
	}

	for (const [label, heading] of [
		["an example's title is", 'aside.example > h4'],
		["an example's 'Svar:' is", 'aside.example aside.note > h4']
	] as const) {
		test(`${label} smaller than a section's heading, and larger than the text`, async ({ page }) => {
			test.skip(!PAGES.chapter, 'no synced chapter has a summary');
			await openPrintPage(page, PAGES.chapter!);
			const sizeOf = async (selector: string) => parseFloat((await headingStyle(page, selector)).fontSize);
			const size = await sizeOf(`article.cnx-module ${heading}`);
			expect(size).toBeLessThan(await sizeOf(SECTION_HEADING));
			expect(size).toBeGreaterThan(await sizeOf('article.cnx-module section > p'));
		});
	}
});
