/**
 * Three of chemistry's tables are wider than an A4 column in the type every other table prints in:
 * §2.3's (Tafla 2.4), §20.1's alkanes and appendix M's. Pressing Ctrl+P cut them at the page's
 * edge, by 68, 197 and 138 px: §20.1's lost its sixth column, appendix M's 29 of its formulas. On
 * the /print pages the PDFs are made from, §20.1's and appendix M's lose their right edge, 38 and
 * 2 px, in the Literata that section text prints in there since 2026-12-24. [USER]'s ruling
 * (2026-12-13) is that they print in smaller type: app.css's print block and print.css size each
 * by its table's id. Each test prints the page at an A4 page area and checks, by the table's id,
 * that the table and its formulas lie inside it; a control puts the table back in the usual type
 * and expects the same detector to see the cut. If chemistry is synced and a table's id is missing
 * (a source refresh renamed it), the test fails rather than skipping, since the rule then
 * reaches nothing.
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { syncedBooks } from './helpers/content-fixtures';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'content');
const chemistrySynced = syncedBooks().includes('efnafraedi-2e');

// [label, the table's id (from OpenStax's CNXML), whether the /print pages cut it in their usual type]
const TABLES = [
	['§2.3 (Tafla 2.4)', 'fs-idm87646592', false],
	['§20.1', 'fs-idp53743808', true],
	['appendix M', 'fs-idp343615296', true]
] as const;

// A4 less app.css's 2 cm @page margins (the Ctrl+P surface), and less print.css's 22 mm side
// margins (the /print pages), in CSS px
const A4_COLUMN = { width: 642, height: 1000 };
const A4_PDF_COLUMN = { width: 627, height: 1000 };

interface Toc {
	chapters?: { number: number; slug?: string; sections?: { file?: string }[] }[];
	appendices?: { letter: string; file?: string }[];
}

/**
 * The reader page and the /print page that hold the table with this id, found in the synced
 * content rather than named here (a title correction renames a section's file), or null
 */
function pagesHolding(id: string): { reader: string; print: string } | null {
	const holds = (file: string) => existsSync(file) && readFileSync(file, 'utf-8').includes(` id="${id}"`);
	for (const slug of syncedBooks()) {
		const toc = JSON.parse(readFileSync(join(CONTENT, slug, 'toc.json'), 'utf-8')) as Toc;
		for (const chapter of toc.chapters ?? []) {
			const number = String(chapter.number).padStart(2, '0');
			for (const section of chapter.sections ?? []) {
				if (section.file && holds(join(CONTENT, slug, 'chapters', chapter.slug || number, section.file))) {
					return { reader: `/${slug}/kafli/${number}/${section.file.slice(0, -5)}/`, print: `/print/${slug}/kafli/${number}/` };
				}
			}
		}
		for (const appendix of toc.appendices ?? []) {
			if (appendix.file && holds(join(CONTENT, slug, 'chapters', appendix.file))) {
				return { reader: `/${slug}/vidauki/${appendix.letter}/`, print: `/print/${slug}/vidauki/` };
			}
		}
	}
	return null;
}

/**
 * Under the media in effect, the table with this id: how many the page holds, how wide it is, how
 * far it passes the page area's edge or the edge of a box that clips it (its own, if it is a scroll
 * box), and how many of its drawn formulas pass that edge. The viewport is the page area
 */
const fit = (page: Page, id: string) =>
	page.evaluate((id) => {
		const found = document.querySelectorAll(`table[id="${id}"]`);
		if (found.length !== 1) return { found: found.length };
		const table = found[0] as HTMLTableElement;
		let edge = document.documentElement.getBoundingClientRect().right;
		for (let a = table.parentElement; a && a !== document.documentElement; a = a.parentElement) {
			const cs = getComputedStyle(a);
			if (cs.overflowX !== 'visible') edge = Math.min(edge, a.getBoundingClientRect().right - parseFloat(cs.borderRightWidth));
		}
		const box = table.getBoundingClientRect();
		const own = getComputedStyle(table).overflowX !== 'visible' ? table.scrollWidth - table.clientWidth : 0;
		const formulas = [...table.querySelectorAll('mjx-container > svg')]
			.map((svg) => svg.getBoundingClientRect())
			.filter((r) => r.width > 0 && r.height > 0);
		return {
			found: 1,
			width: Math.round(box.width),
			cut: Math.round(Math.max(0, box.right - edge, own)),
			formulas: formulas.length,
			formulasCut: formulas.filter((r) => r.right > edge + 0.5).length
		};
	}, id);

/** Gives the table an inline type size (null: removes it), so a control can print it in the usual type */
const setTableType = (page: Page, id: string, size: string | null) =>
	page.evaluate(
		([id, size]) => {
			const table = document.getElementById(id!)!;
			if (size) table.style.fontSize = size;
			else table.style.removeProperty('font-size');
		},
		[id, size]
	);

async function expectWhole(page: Page, id: string) {
	const printed = await fit(page, id);
	expect(printed, `table #${id} in print`).toEqual({
		found: 1,
		width: expect.any(Number),
		cut: 0,
		formulas: expect.any(Number),
		formulasCut: 0
	});
	expect(printed.width, `table #${id} is drawn`).toBeGreaterThan(0);
}

test.describe('Ctrl+P on an A4 page prints the three widest tables whole', () => {
	test.use({ viewport: A4_COLUMN, serviceWorkers: 'block' });

	for (const [label, id] of TABLES) {
		const pages = pagesHolding(id);

		test(`${label}: table #${id} and its formulas lie inside the page area`, async ({ page }) => {
			test.skip(!chemistrySynced, 'Chemistry is not synced');
			// With chemistry synced, a missing id is a failure: the print rule keyed on it reaches nothing
			expect(pages, `a synced chemistry page holds table #${id}`).not.toBeNull();
			await page.goto(pages!.reader);
			await expect(page.locator(`div.reading-content table[id="${id}"]`)).toBeAttached({ timeout: 15000 });
			await page.emulateMedia({ media: 'print' });
			await page.evaluate(() => document.fonts.ready);
			await expectWhole(page, id);
			// The control: in the 10pt type every other table prints in, the same detector sees it cut
			await setTableType(page, id, '10pt');
			expect((await fit(page, id)).cut, `table #${id} in 10pt type`).toBeGreaterThan(0);
		});
	}
});

test.describe("The /print pages print §20.1's and appendix M's tables whole", () => {
	test.use({ viewport: A4_PDF_COLUMN, serviceWorkers: 'block' });

	for (const [label, id, cutOnPrintPages] of TABLES) {
		if (!cutOnPrintPages) continue;
		const pages = pagesHolding(id);

		// generate-pdfs.js prints these pages under screen media; print.css applies regardless
		test(`${label}: table #${id} lies inside the page area`, async ({ page }) => {
			test.skip(!chemistrySynced, 'Chemistry is not synced');
			// With chemistry synced, a missing id is a failure: the print rule keyed on it reaches nothing
			expect(pages, `a synced chemistry page holds table #${id}`).not.toBeNull();
			await page.goto(pages!.print);
			await expect(page.locator(`table[id="${id}"]`)).toBeAttached({ timeout: 15000 });
			await page.evaluate(() => document.fonts.ready);
			await expectWhole(page, id);
			// The control: in the type print.css gives every table, the same detector sees it cut
			await setTableType(page, id, '0.95em');
			expect((await fit(page, id)).cut, `table #${id} in print.css's usual table type`).toBeGreaterThan(0);
		});
	}
});
