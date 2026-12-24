/**
 * A formula shows the ink MathJax draws outside its drawing's own box, on all three surfaces: the
 * reader, Ctrl+P and the /print pages the PDFs are made from.
 *
 * MathJax's own stylesheet sets `overflow: visible` on each drawing. The maths here is pre-rendered,
 * so MathJax never runs and never adds it, and a browser clips an inline <svg> by default. efni's
 * inline maths comes in pieces, and the piece holding a lone × can be 0.036ex wide: on 2026-12-23
 * four × signs of chapter 6 were drawn on no surface ("2,179   10⁻¹⁸ J"). content.css now carries
 * MathJax's rule; src/lib/content-css.test.ts keeps it outside every @media block.
 *
 * Ink is checked by pixels: a drawing's bounding box says nothing of what the clip took. A picture of
 * the paragraph is compared with one where the drawing is hidden: the same picture means that nothing
 * of it was drawn. The control puts the browser's own clip back, and the two must then be the same.
 */
import { test, expect, type Locator, type Page } from '@playwright/test';
import { sectionsScored } from './helpers/content-fixtures';

/** A piece narrower than 100 of MathJax's units (a tenth of an em) that draws a glyph: all of it is overflow */
const NARROW_PIECE = /<svg\b[^>]*\sviewBox="[-\d.]+ [-\d.]+ \d{1,2}(?:\.\d+)? [-\d.]+"[^>]*>(?:(?!<defs|<\/svg>)[\s\S])*<(?:use|path)\b/g;
const NARROW_PAGE = sectionsScored((html) => html.match(NARROW_PIECE)?.length ?? 0, 1)[0];
/** Any section with maths, to put the test's own formula on */
const MATHS_PAGE = sectionsScored((html) => html.split('<mjx-container').length - 1, 1)[0];

/** The /print page of the chapter a section belongs to */
const printPageOf = (url: string) => url.replace(/^\/([^/]+)\/kafli\/(\d+)\/.*$/, '/print/$1/kafli/$2/');

// [surface, the page area, the media, the page to open for a section]. A4 less app.css's 2 cm @page
// margins, and less print.css's 22 mm side margins; the PDFs are printed under screen media
const SURFACES = [
	['the reader', { width: 1280, height: 900 }, 'screen', (url: string) => url],
	['Ctrl+P', { width: 642, height: 1000 }, 'print', (url: string) => url],
	['the /print pages', { width: 627, height: 1000 }, 'screen', printPageOf]
] as const;

/** As efni publishes a lone ×: the glyph is in the first piece, 16 units wide, and its room in the second */
const LONE_TIMES = `<p id="e2e-times">2,179 <span class="math-inline"><mjx-container aria-hidden="true" class="MathJax" jax="SVG" overflow="overflow"><svg style="vertical-align: -0.566ex;" width="0.036ex" height="2.262ex" role="img" focusable="false" viewBox="0 -750 16 1000"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><path d="M630 32C630 39 628 44 623 49L422 250L623 451C628 456 630 461 630 468C630 481 620 491 607 491C600 491 595 489 590 484L389 283L188 484C183 489 178 491 171 491C158 491 148 481 148 468C148 461 150 456 155 451L356 250L155 49C150 44 148 39 148 32C148 19 158 9 171 9C178 9 183 11 188 16L389 217L590 16C595 11 600 9 607 9C620 9 630 19 630 32Z"></path></g></svg><svg style="vertical-align: -0.566ex;" width="2.213ex" height="2.262ex" role="img" focusable="false" viewBox="0 -750 978 1000"></svg></mjx-container></span> 10 J</p>`;

async function open(page: Page, url: string, media: 'screen' | 'print') {
	await page.goto(url);
	await expect(page.locator('article mjx-container').first()).toBeAttached({ timeout: 30000 });
	await page.emulateMedia({ media });
	// Nothing but the drawing may change between two pictures
	await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
	await page.evaluate(() => document.fonts.ready);
}

/** Whether any of the drawing is painted: whether hiding it changes a picture of the text around it */
async function painted(page: Page, svg: Locator): Promise<boolean> {
	const clip = await svg.evaluate((el) => {
		el.parentElement!.scrollIntoView({ block: 'center' });
		const r = el.getBoundingClientRect();
		// The glyph is at most an em wide, and starts at the drawing's left edge
		return { x: r.left - 4, y: r.top - 4, width: 40, height: r.height + 8 };
	});
	const shown = await page.screenshot({ clip });
	expect(shown.equals(await page.screenshot({ clip })), 'the page is still').toBe(true);
	await svg.evaluate((el) => ((el as SVGElement).style.visibility = 'hidden'));
	const without = await page.screenshot({ clip });
	await svg.evaluate((el) => (el as SVGElement).style.removeProperty('visibility'));
	return !shown.equals(without);
}

/** The control: with the browser's own clip put back, nothing of the drawing is painted */
async function paintedWhenClipped(page: Page, svg: Locator): Promise<boolean> {
	await svg.evaluate((el) => (el as SVGElement).style.setProperty('overflow', 'hidden', 'important'));
	const result = await painted(page, svg);
	await svg.evaluate((el) => (el as SVGElement).style.removeProperty('overflow'));
	return result;
}

for (const [surface, viewport, media, pageFor] of SURFACES) {
	test.describe(`A formula's ink outside its own box: ${surface}`, () => {
		test.use({ viewport, serviceWorkers: 'block' });
		// A chapter's /print page holds every formula of the chapter, and took 20 s on a fast machine
		test.beforeEach(() => test.setTimeout(180000));

		test('a × whose drawing is next to no width is painted', async ({ page }) => {
			test.skip(!MATHS_PAGE, 'No synced section has maths');
			await open(page, pageFor(MATHS_PAGE), media);
			await page.evaluate((html) => document.querySelector('article')!.insertAdjacentHTML('afterbegin', html), LONE_TIMES);
			const times = page.locator('#e2e-times mjx-container > svg').first();
			expect(await paintedWhenClipped(page, times), 'the control: clipped, it is not painted').toBe(false);
			expect(await painted(page, times)).toBe(true);
		});

		test('every such piece the book publishes is painted', async ({ page }) => {
			test.skip(!NARROW_PAGE, 'No synced section has a glyph in a drawing of next to no width');
			await open(page, pageFor(NARROW_PAGE), media);
			const indexes = await page.evaluate(() =>
				[...document.querySelectorAll<SVGSVGElement>('article mjx-container > svg')].flatMap((svg, i) => {
					const draws = [...svg.querySelectorAll('use, path')].some((el) => !el.closest('defs'));
					return svg.viewBox.baseVal.width < 100 && draws && svg.getClientRects().length > 0 ? [i] : [];
				})
			);
			expect(indexes.length, 'narrow pieces on the page').toBeGreaterThan(0);
			for (const i of indexes) {
				const piece = page.locator('article mjx-container > svg').nth(i);
				expect(await paintedWhenClipped(page, piece), `the control: piece ${i}, clipped, is not painted`).toBe(false);
				expect(await painted(page, piece), `piece ${i}`).toBe(true);
			}
		});

		// The pieces MathJax nests inside a drawing (the straight part of a tall bracket or a long arrow)
		// are cut to length by their own clip, so the rule must reach the drawing alone
		test('no drawing clips its ink, and the pieces nested in one still do', async ({ page }) => {
			test.skip(!MATHS_PAGE, 'No synced section has maths');
			await open(page, pageFor(MATHS_PAGE), media);
			await page.evaluate(() =>
				document
					.querySelector('article mjx-container > svg')!
					.insertAdjacentHTML('beforeend', '<svg id="e2e-nested" width="10" height="10" viewBox="0 0 10 10"></svg>')
			);
			const overflow = await page.evaluate(() => {
				const kinds = (selector: string) => [
					...new Set([...document.querySelectorAll(selector)].map((el) => getComputedStyle(el).overflow))
				];
				return { drawings: kinds('article mjx-container > svg'), nested: kinds('article mjx-container svg svg') };
			});
			expect(overflow).toEqual({ drawings: ['visible'], nested: ['hidden'] });
		});
	});
}
