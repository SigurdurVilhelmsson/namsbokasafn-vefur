/**
 * Ctrl+P on a section page prints the book's text whole (app.css's @media print block; the
 * worklist's bl-print-glossary-terms). Before the fix the block hid every [role="button"], which
 * took the in-text glossary terms with it, since the tooltip action gives each term that role (17
 * of §1.2's 18 on efni's ② preview), and every <aside>, which took the book's notes and examples
 * with the app's own chrome. The /print/* PDF routes use static/styles/print.css and are not this.
 */
import { test, expect, type Page } from '@playwright/test';
import {
	chapterEndPagesScored,
	publishedBook,
	sectionsContaining,
	sectionsScored,
	tocSectionUrls
} from './helpers/content-fixtures';
import { seedSettings } from './helpers/seedSettings';

const BOOK = publishedBook();

/** Reader URL of a module section of the published book by its number ('1.2'), or null */
function sectionUrl(number: string): string | null {
	if (!BOOK) return null;
	const [chapter, section] = number.split('.');
	const file = tocSectionUrls(BOOK).find((u) => new RegExp(`/${chapter}-${section}-[^/]+\\.html$`).test(u));
	const m = file?.match(/\/chapters\/([^/]+)\/([^/]+)\.html$/);
	return m ? `/${BOOK}/kafli/${m[1]}/${m[2]}/` : null;
}

const URL_1_2 = sectionUrl('1.2');

/** Whether each element the selector finds renders under the media in effect: a box, not display: none */
const rendering = (page: Page, selector: string) =>
	page.evaluate(
		(sel) =>
			Array.from(document.querySelectorAll<HTMLElement>(sel), (el) => ({
				what: `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} ${el.textContent?.trim().slice(0, 30) ?? ''}`,
				shown: getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0
			})),
		selector
	);

/** Opens the section and waits until the tooltip action has marked its terms with role="button" */
async function openWithTerms(page: Page, url: string) {
	await page.goto(url);
	await expect(page.locator('.reading-content').first()).toBeVisible({ timeout: 15000 });
	await expect(page.locator('article.cnx-module dfn.term[role="button"]').first()).toBeAttached({ timeout: 15000 });
}

async function expectBookTextPrinted(page: Page) {
	const terms = await rendering(page, 'article.cnx-module dfn.term');
	const asides = await rendering(page, 'article.cnx-module aside');
	expect(terms.length, "§1.2's glossary terms").toBeGreaterThan(5);
	expect(asides.length, "§1.2's notes").toBeGreaterThan(0);
	expect(terms.filter((t) => !t.shown).map((t) => t.what), 'terms hidden in print').toEqual([]);
	expect(asides.filter((a) => !a.shown).map((a) => a.what), 'asides hidden in print').toEqual([]);
}

test.describe('Ctrl+P on a section prints the glossary terms and the notes', () => {
	test.skip(!URL_1_2, 'No §1.2 synced');
	test.use({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });

	test('scrolled: every term and every aside of §1.2 renders in print', async ({ page }) => {
		await openWithTerms(page, URL_1_2!);
		await page.emulateMedia({ media: 'print' });
		await expectBookTextPrinted(page);
	});

	test('paged, after beforeprint: every term and every aside of §1.2 renders in print', async ({ page }) => {
		await seedSettings(page, { readingMode: 'paged' });
		await openWithTerms(page, URL_1_2!);
		await expect(page.getByRole('navigation', { name: 'Síðuflakk' })).toBeVisible({ timeout: 15000 });
		await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
		await page.emulateMedia({ media: 'print' });
		await expectBookTextPrinted(page);
	});

	// fix/print-header: the block hid every <header>, the section's own included, so a printed
	// section had no title
	for (const mode of ['scrolled', 'paged'] as const) {
		test(`${mode}: the section's title prints, the app's header does not, and the objectives print once`, async ({
			page
		}) => {
			if (mode === 'paged') await seedSettings(page, { readingMode: 'paged' });
			await openWithTerms(page, URL_1_2!);
			if (mode === 'paged') {
				await expect(page.getByRole('navigation', { name: 'Síðuflakk' })).toBeVisible({ timeout: 15000 });
				await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
			}
			await page.emulateMedia({ media: 'print' });
			const titles = await rendering(page, 'article.cnx-module h1');
			expect(titles, "§1.2's title").toHaveLength(1);
			expect(titles[0].shown, `${titles[0].what} renders in print`).toBe(true);
			const printed = await page.evaluate(() => {
				const shown = (el: Element) => getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
				const app = document.querySelector('header.header');
				return {
					appHeader: app ? shown(app) : false,
					// The page's own objectives box, and the content's copy hidden beside it (hideStaticObjectives)
					objectives: Array.from(document.querySelectorAll('h2, h3')).filter(
						(h) => h.textContent?.trim() === 'Námsmarkmið' && shown(h)
					).length
				};
			});
			expect(printed).toEqual({ appHeader: false, objectives: 1 });
		});
	}

	// A control: the fix frees the book's text, not the app's chrome, which stays off paper
	test("the app's own asides, its nav and its buttons stay out of print", async ({ page }) => {
		await seedSettings(page, { sidebarOpen: true });
		await openWithTerms(page, URL_1_2!);
		await page.emulateMedia({ media: 'print' });
		const chrome = await page.evaluate(() => {
			const hidden = (el: Element | null) => !el || getComputedStyle(el).display === 'none';
			return {
				sidebar: hidden(document.querySelector('aside.sidebar')),
				notice: hidden(document.querySelector('aside.preview-banner')),
				nav: Array.from(document.querySelectorAll('nav')).every(hidden),
				buttons: Array.from(document.querySelectorAll('button')).every(hidden)
			};
		});
		expect(chrome).toEqual({ sidebar: true, notice: true, nav: true, buttons: true });
	});
});

// fix/print-formulas: the block hid every [aria-hidden="true"], and MathJax marks each formula's
// drawing that way (the MathML beside it, clipped to 1px, is what a screen reader reads), so a
// printed page had no formulas at all. The PDFs were never affected: /print is captured under
// screen media.
const FORMULAS = 'article mjx-container';
const countFormulas = (html: string) => html.split('<mjx-container').length - 1;
const FORMULA_PAGES = [
	['the section with the most formulas', sectionsContaining('<mjx-container', 1)[0]],
	['the exercises page with the most formulas', chapterEndPagesScored('exercises', countFormulas, 1)[0]]
] as const;

/** Each formula in the page's article: whether its drawing renders, and how wide the MathML copy beside it is */
const formulas = (page: Page) =>
	page.evaluate(
		(sel) =>
			Array.from(document.querySelectorAll<HTMLElement>(sel), (el, i) => {
				const r = el.getBoundingClientRect();
				const copy = el.nextElementSibling?.matches('math.assistive-mathml') ? el.nextElementSibling : null;
				return {
					i,
					drawn: getComputedStyle(el).display !== 'none' && r.width > 0 && r.height > 0,
					copyWidth: copy ? copy.getBoundingClientRect().width : null
				};
			}),
		FORMULAS
	);

test.describe('Ctrl+P prints the formulas', () => {
	test.use({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });

	for (const [label, url] of FORMULA_PAGES) {
		test(`${label}: every formula prints, once, and an aria-hidden element that is not a formula does not`, async ({
			page
		}) => {
			test.skip(!url, 'No such page synced');
			await page.goto(url!);
			await expect(page.locator(FORMULAS).first()).toBeAttached({ timeout: 15000 });
			// Formulas in a collapsed answer are not drawn on screen either, so the set to check is the drawn one
			const onScreen = new Set((await formulas(page)).filter((f) => f.drawn).map((f) => f.i));
			expect(onScreen.size, 'formulas drawn on screen').toBeGreaterThan(10);
			// The control: print must still hide what is aria-hidden and not a formula
			await page.evaluate(() => {
				const decor = document.createElement('span');
				decor.id = 'e2e-aria-hidden-control';
				decor.setAttribute('aria-hidden', 'true');
				decor.textContent = '◆◆◆';
				document.querySelector('article')!.prepend(decor);
			});
			await page.emulateMedia({ media: 'print' });
			const printed = await formulas(page);
			expect(
				printed.filter((f) => onScreen.has(f.i) && !f.drawn).map((f) => f.i),
				'formulas drawn on screen and missing in print'
			).toEqual([]);
			// The MathML copy stays clipped, so no formula prints twice
			expect(
				printed.filter((f) => f.copyWidth !== null && f.copyWidth > 1).map((f) => f.i),
				'MathML copies drawn in print'
			).toEqual([]);
			expect(printed.filter((f) => f.copyWidth !== null).length, 'formulas with a MathML copy').toBeGreaterThan(10);
			expect(await rendering(page, '#e2e-aria-hidden-control'), 'the control').toEqual([
				expect.objectContaining({ shown: false })
			]);
		});
	}
});

// fix/print-formulas, second part: paper does not scroll. At an A4 column, a formula wider than the
// box around it was cut where that box ends (a paragraph's, an equation's, a table's, <main>'s), and
// so was a table that the formulas in its cells held wider than the column, since module tables are
// scroll boxes. The section's case fails without the formula rule; the exercises page's, without
// the print tables' cell padding
const A4_COLUMN = { width: 642, height: 1000 }; // A4 less @page's 2 cm margins, in CSS px
const widestFormula = (html: string) =>
	Math.max(0, ...[...html.matchAll(/<svg[^>]*?\bwidth="([\d.]+)ex"/g)].map((m) => Number(m[1])));
const mostColumns = (html: string) =>
	Math.max(
		0,
		...html
			.split('<tr')
			.slice(1)
			.map((row) => row.split('</tr>')[0].split('<td').length - 1)
	);
const MOST_COLUMNS = chapterEndPagesScored('exercises', mostColumns, 1)[0];
const A4_PAGES = [
	['the section with the widest formula', sectionsScored(widestFormula, 1)[0]],
	['the exercises page with the most table columns', MOST_COLUMNS]
] as const;

/** Under the media in effect: each drawn formula and each table that passes the edge of a box that clips it */
const clipped = (page: Page) =>
	page.evaluate(() => {
		const clipOf = (el: Element) => {
			for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
				const cs = getComputedStyle(a);
				if (cs.overflowX !== 'visible') {
					const b = a.getBoundingClientRect();
					return {
						left: b.left + parseFloat(cs.borderLeftWidth),
						right: b.right - parseFloat(cs.borderRightWidth)
					};
				}
			}
			return null;
		};
		const cuts: string[] = [];
		let checked = 0;
		document.querySelectorAll('article mjx-container > svg').forEach((svg, i) => {
			const b = svg.getBoundingClientRect();
			if (!b.width || !b.height) return;
			checked++;
			const clip = clipOf(svg.parentElement!);
			const cut = clip ? Math.max(b.right - clip.right, clip.left - b.left) : 0;
			if (cut > 0.5) cuts.push(`formula ${i}: ${Math.round(b.width)}px wide, cut ${Math.round(cut)}px`);
		});
		document.querySelectorAll<HTMLTableElement>('article table').forEach((t, i) => {
			const b = t.getBoundingClientRect();
			if (!b.width) return;
			checked++;
			const own = getComputedStyle(t).overflowX !== 'visible' ? t.scrollWidth - t.clientWidth : 0;
			const clip = clipOf(t);
			const cut = Math.max(own, clip ? b.right - clip.right : 0);
			if (cut > 0.5) cuts.push(`table ${i}: ${Math.round(b.width)}px wide, cut ${Math.round(cut)}px`);
		});
		return { checked, cuts };
	});

test.describe('Ctrl+P on an A4 page cuts nothing off', () => {
	test.use({ viewport: A4_COLUMN, serviceWorkers: 'block' });

	for (const [label, url] of A4_PAGES) {
		test(`${label}: no formula and no table passes the edge of a box that clips it`, async ({
			page
		}) => {
			test.skip(!url, 'No such page synced');
			await page.goto(url!);
			await expect(page.locator('article').first()).toBeAttached({ timeout: 15000 });
			await page.evaluate(() => document.fonts.ready);
			// The control: on screen the same detector finds what a scroll box holds past its edge
			const onScreen = await clipped(page);
			expect(onScreen.cuts.length, 'cuts the detector sees on screen').toBeGreaterThan(0);
			await page.emulateMedia({ media: 'print' });
			const printed = await clipped(page);
			expect(printed.checked, 'formulas and tables checked').toBeGreaterThan(5);
			expect(printed.cuts).toEqual([]);
		});
	}
});

// fix/print-tables: an A4 column printed above 100% (or A5, or wider margins) is under 640px, where
// app.css's phone rules make every table a scroll box that does not wrap. Paper does not scroll, so
// in print the reading area's tables stay tables, and wrap
const A4_AT_110 = { width: 584, height: 1000 };

test.describe('Ctrl+P at 110% keeps the tables as tables', () => {
	test.use({ viewport: A4_AT_110, serviceWorkers: 'block' });

	test('the exercises page with the most table columns: no table is a scroll box, and each wraps', async ({
		page
	}) => {
		test.skip(!MOST_COLUMNS, 'No such page synced');
		await page.goto(MOST_COLUMNS!);
		await expect(page.locator('article').first()).toBeAttached({ timeout: 15000 });
		const tables = () =>
			page.evaluate(() =>
				[...document.querySelectorAll('div.reading-content article table')].map((t, i) => {
					const cs = getComputedStyle(t);
					return `table ${i}: ${cs.display}, overflow-x ${cs.overflowX}, white-space ${cs.whiteSpace}`;
				})
			);
		// The control: on screen, at this width, the phone rules make them scroll boxes
		const onScreen = await tables();
		expect(
			onScreen.filter((t) => t.endsWith('white-space nowrap')).length,
			'tables that do not wrap on screen'
		).toBeGreaterThan(0);
		await page.emulateMedia({ media: 'print' });
		const printed = await tables();
		expect(printed.length, 'tables checked').toBeGreaterThan(0);
		expect(printed.filter((t) => !t.endsWith(': table, overflow-x visible, white-space normal'))).toEqual(
			[]
		);
	});
});
