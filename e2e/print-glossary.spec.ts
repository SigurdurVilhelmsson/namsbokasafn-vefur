/**
 * The PDFs' glossary: /print/<book>/ordabok, merged after the appendices, and the chapters' links
 * to it. An entry's id is its place in the sorted glossary (`gloss-N`, printGlossary.ts), so the
 * chapter that writes `#gloss-N` and the page that shows `gloss-N` must sort alike. They did not:
 * Node sorts Icelandic, while Chromium has no Icelandic collation and falls back to English, and
 * the print pages ran their load again in the browser. The glossary was redrawn in English order
 * ('áhorfendajón' among the a's, 'örástand' among the o's) while the chapters kept Node's numbers,
 * and 389 of chemistry's 545 term links opened another term's entry (2026-12-24). The print pages
 * run no script since then (src/routes/print/+layout.ts).
 *
 * A chapter's own PDF does not hold that glossary, so it gets one of its own: /print/<book>/kafli/
 * <NN>/ordabok, the entries its text links to, under the same ids. Until 2026-12-24 it had none, and
 * a term link there opened the word it stands on.
 *
 * These read the built pages in the browser, after they have loaded, and the last one the PDF that
 * generate-pdfs.js makes of a chapter and its glossary.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { PDFDocument, PDFNumber } from 'pdf-lib';
import { appendChapterGlossary, harvestDests } from '../scripts/lib/pdf-links.js';
import { printToPdf } from '../scripts/lib/pdf-print.js';
import {
	normalizeTermKey,
	extractEnglishKey,
	sortGlossaryTerms,
	type GlossaryTerm
} from '../src/lib/utils/printGlossary';
import { bookWith } from './helpers/content-fixtures';
import { linkRects } from './helpers/pdf-link-rects';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'content');
const book = bookWith('glossary');

const readJson = <T>(...path: string[]) => JSON.parse(readFileSync(join(CONTENT, ...path), 'utf-8')) as T;

interface Entry {
	id: string;
	term: string;
	english: string;
}

/** A chapter's print page */
const chapterUrl = (number: number) => `/print/${book}/kafli/${String(number).padStart(2, '0')}/`;

const chapterNumbers = () =>
	readJson<{ chapters: { number: number }[] }>(book!, 'toc.json').chapters.map((chapter) => chapter.number);

/** The names of the entries that the term links on the chapter page shown open, each once */
async function linkedNames(page: Page): Promise<string[]> {
	const names = await page
		.locator('a.glossary-link')
		.evaluateAll((anchors) => anchors.map((a) => (a.getAttribute('href') ?? '').slice(1)));
	return [...new Set(names)];
}

/** A glossary page's entries as it shows them, in the order it shows them: the book's, or a chapter's */
async function shownEntries(page: Page, url = `/print/${book}/ordabok/`): Promise<Entry[]> {
	await page.goto(url, { waitUntil: 'networkidle' });
	return page.locator('.print-glossary dt').evaluateAll((entries) =>
		entries.map((dt) => {
			const english = dt.querySelector('.gloss-en')?.textContent ?? '';
			const term = (dt.textContent ?? '').replace(english, '');
			return { id: dt.id, term: term.trim(), english: english.replace(/^\s*·\s*/, '').trim() };
		})
	);
}

test.describe('the print glossary', () => {
	test.skip(!book, 'no synced book has a glossary');

	test('is in Icelandic order', async ({ page }) => {
		const { terms } = readJson<{ terms: GlossaryTerm[] }>(book!, 'glossary.json');
		const shown = (await shownEntries(page)).map((entry) => entry.term);
		expect(shown).toEqual(sortGlossaryTerms(terms).map((t) => t.term.trim()));
	});

	test("every chapter's term links name their own entry", async ({ page }) => {
		test.setTimeout(180000); // every chapter of the book
		await page.route(/\.(svg|png|jpe?g|webp)$/i, (route) => route.abort()); // only the text is read
		const entries = new Map((await shownEntries(page)).map((entry) => [entry.id, entry]));
		const { chapters } = readJson<{ chapters: { number: number }[] }>(book!, 'toc.json');

		const wrong: string[] = [];
		let links = 0;
		for (const { number } of chapters) {
			await page.goto(`/print/${book}/kafli/${String(number).padStart(2, '0')}/`, { waitUntil: 'load' });
			const found = await page.locator('a.glossary-link').evaluateAll((anchors) =>
				anchors.map((a) => ({
					id: (a.getAttribute('href') ?? '').slice(1),
					text: a.textContent ?? '',
					english: a.querySelector('dfn')?.getAttribute('data-en') ?? ''
				}))
			);
			links += found.length;
			for (const { id, text, english } of found) {
				const entry = entries.get(id);
				const ok =
					entry !== undefined &&
					(normalizeTermKey(entry.term) === normalizeTermKey(text) ||
						[extractEnglishKey(text), english.trim().toLowerCase()].includes(entry.english.toLowerCase()));
				if (!ok) wrong.push(`ch. ${number}: '${text}' opens ${entry ? `'${entry.term}'` : 'nothing'}`);
			}
		}

		expect(links).toBeGreaterThan(0);
		expect(wrong).toEqual([]);
	});

	test("a chapter's own glossary holds the terms it links to and no others, as the book shows them", async ({ page }) => {
		test.setTimeout(180000); // every chapter of the book
		await page.route(/\.(svg|png|jpe?g|webp)$/i, (route) => route.abort()); // only the text is read
		const all = await shownEntries(page);

		const wrong: Record<string, { missing: string[]; extra: string[] }> = {};
		for (const number of chapterNumbers()) {
			await page.goto(chapterUrl(number), { waitUntil: 'load' });
			const names = new Set(await linkedNames(page));
			const shown = await shownEntries(page, `${chapterUrl(number)}ordabok/`);
			const expected = all.filter((entry) => names.has(entry.id));
			if (JSON.stringify(shown) === JSON.stringify(expected)) continue;
			const ids = new Set(shown.map((entry) => entry.id));
			wrong[`ch. ${number}`] = {
				missing: expected.filter((entry) => !ids.has(entry.id)).map((entry) => entry.term),
				extra: shown.filter((entry) => !names.has(entry.id)).map((entry) => entry.term)
			};
		}
		expect(wrong).toEqual({});
	});

	test("a term link in a chapter's PDF lands on the term's entry", async ({ page }) => {
		test.setTimeout(180000);
		await page.emulateMedia({ media: 'screen' }); // as generate-pdfs.js prints
		// The figures' size does not matter here, and a chapter's can be hundreds of MB
		await page.route(/\/content\/.*\.(svg|png|jpe?g|webp)$/i, (route) =>
			route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' })
		);
		// Each entry's headword as a link to itself: the PDF then says where the entry is drawn
		await page.route(/\/kafli\/\d+\/ordabok\/$/, async (route) => {
			const response = await route.fetch();
			const body = (await response.text()).replace(
				/(<dt id="(gloss-\d+)"[^>]*>)([\s\S]*?)(<\/dt>)/g,
				'$1<a href="#$2" style="color: inherit; text-decoration: none">$3</a>$4'
			);
			return route.fulfill({ response, body });
		});

		let number: number | undefined;
		for (const candidate of chapterNumbers()) {
			await page.goto(chapterUrl(candidate), { waitUntil: 'load' });
			if ((await linkedNames(page)).length > 1) {
				number = candidate;
				break;
			}
		}
		test.skip(number === undefined, 'no synced chapter links to two terms');

		const print = async (url: string, name: string) => {
			const out = test.info().outputPath(name);
			await printToPdf(page, new URL(url, page.url()).href, out);
			return PDFDocument.load(readFileSync(out), { updateMetadata: false });
		};
		const chapter = await print(chapterUrl(number!), 'chapter.pdf');
		const textPages = chapter.getPageCount();
		await appendChapterGlossary(chapter, await print(`${chapterUrl(number!)}ordabok/`, 'glossary.pdf'));
		const pdf = await PDFDocument.load(await chapter.save(), { updateMetadata: false });

		const links = linkRects(pdf).filter((link) => link.name.startsWith('gloss-'));
		const entries = new Map(
			links
				.filter((link) => link.pageIndex >= textPages && link.width > 5)
				.reverse() // a headword on two lines is two links: keep the first
				.map((link) => [link.name, link])
		);
		const dests = harvestDests(pdf);
		const inText = links.filter((link) => link.pageIndex < textPages);
		expect(inText.length).toBeGreaterThan(1);

		const off = inText.flatMap(({ name }) => {
			const entry = entries.get(name);
			const { pageIndex, params } = dests.get(name)!;
			const [left, top] = params.slice(1, 3).map((n) => (n as PDFNumber).asNumber());
			const lands =
				entry?.pageIndex === pageIndex && Math.abs(entry.left - left) < 3 && Math.abs(entry.top - top) < 6;
			return lands ? [] : [{ name, opens: { pageIndex, left, top }, entry }];
		});
		expect(off).toEqual([]);
	});
});
