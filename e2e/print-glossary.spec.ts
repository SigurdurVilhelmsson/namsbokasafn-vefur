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
 * These read the built pages in the browser, after they have loaded.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import {
	normalizeTermKey,
	extractEnglishKey,
	sortGlossaryTerms,
	type GlossaryTerm
} from '../src/lib/utils/printGlossary';
import { bookWith } from './helpers/content-fixtures';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'content');
const book = bookWith('glossary');

const readJson = <T>(...path: string[]) => JSON.parse(readFileSync(join(CONTENT, ...path), 'utf-8')) as T;

interface Entry {
	id: string;
	term: string;
	english: string;
}

/** The glossary's entries as the page shows them, in the order it shows them. */
async function shownEntries(page: Page): Promise<Entry[]> {
	await page.goto(`/print/${book}/ordabok/`, { waitUntil: 'networkidle' });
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
});
