/**
 * A scaled-down drawing inside a paragraph is capped at 60% of the box it sits in, as one between
 * paragraphs is ([USER] ruling 2026-12-10, efni's B11a), except in a table cell, where it keeps its
 * own size up to the cell's width (efni's B11a-td).
 *
 * efni writes a drawing that stays inside an example or exercise paragraph, or a table cell, as
 * `<span class="scaled-down"><img width height></span>`. For a drawing of class `scaled-down` its
 * width attribute is 60% of its original picture's width (efni's B1b and B1c), and the cap keeps it
 * within 60% of its box: together, OpenStax's 0.6 x min(own width, box). efni writes a
 * `scaled-down-30` drawing the same way, at its print size, so the cap reaches it too (efni's B7).
 *
 * Each drawing here is a raster drawn in the page, sized against the box it is put in. Below 60% of
 * the box the cap does nothing; above it the cap holds the drawing at 60% of the box, where
 * Tailwind's own `max-width: 100%` would let it fill the box.
 */

import { test, expect, type Page } from '@playwright/test';
import { sectionsContaining } from './helpers/content-fixtures';
import { seedSettings } from './helpers/seedSettings';

type Theme = 'light' | 'dark';

/** Reader URL of a module section, picked from the synced content: its tables are styled as a section's. */
const SECTION = sectionsContaining('<article class="cnx-module"', 1)[0];

/** Open the section in a stored theme, and wait until hydration has applied it (dark-figure-card.spec.ts says why). */
async function openInTheme(page: Page, theme: Theme): Promise<void> {
	await seedSettings(page, { theme });
	await page.goto(SECTION);
	const html = page.locator('html');
	const dark = /(^|\s)dark(\s|$)/;
	if (theme === 'dark') await expect(html).toHaveClass(dark, { timeout: 15000 });
	else await expect(html).not.toHaveClass(dark);
	await expect(page.locator('.reading-content article.cnx-module').first()).toBeAttached({
		timeout: 15000
	});
}

/** What one drawing measured: its drawn size, its attributes, and the content width of its box. */
interface Drawing {
	width: number;
	height: number;
	attrWidth: number;
	attrHeight: number;
	box: number;
}

/**
 * Put `markup` at the top of the section's article and measure each `<img>` in it.
 *
 * Each image's `data-w` and `data-h` are fractions of a reference width: the content width of its
 * paragraph, or for a drawing in a table cell the article's (an empty cell has almost no width
 * before its image is sized). They become its width and height attributes, as efni's renderer
 * writes them, and a raster of that size is drawn and decoded before it is measured. Its box (its
 * paragraph or cell) is measured after the image has loaded: the width the cap resolves against.
 *
 * The box comes from `clientWidth`, a whole number of pixels, so it can be up to a pixel off the
 * width the browser resolves against (0.31 px in a table cell when measured). Subtracting borders
 * from `getBoundingClientRect()` is worse there, a pixel off, because a collapsed border counts
 * half. So a size checked against a box is allowed 1 px: with and without the cap, every drawing
 * here differs by at least a fifth of its box.
 */
async function placeAndMeasure(page: Page, markup: string): Promise<Record<string, Drawing>> {
	return page.evaluate(async (markup) => {
		const article = document.querySelector('.reading-content article.cnx-module')!;
		const holder = document.createElement('div');
		holder.innerHTML = markup;
		article.prepend(holder);
		const contentWidth = (el: Element) => {
			const s = getComputedStyle(el);
			return el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
		};
		const boxOf = (img: Element) => {
			let el = img.parentElement!;
			while (getComputedStyle(el).display.startsWith('inline')) el = el.parentElement!;
			return contentWidth(el);
		};
		const out: Record<string, Drawing> = {};
		for (const img of Array.from(holder.querySelectorAll('img'))) {
			const ref = img.closest('td, th') ? contentWidth(article) : boxOf(img);
			const w = Math.round(Number(img.getAttribute('data-w')) * ref);
			const h = Math.round(Number(img.getAttribute('data-h')) * ref);
			img.setAttribute('width', String(w));
			img.setAttribute('height', String(h));
			img.setAttribute('alt', '');
			const canvas = document.createElement('canvas');
			canvas.width = w;
			canvas.height = h;
			canvas.getContext('2d')!.strokeRect(0.5, 0.5, w - 1, h - 1);
			(img as HTMLImageElement).src = canvas.toDataURL('image/png');
			await (img as HTMLImageElement).decode();
		}
		for (const img of Array.from(holder.querySelectorAll('img'))) {
			const r = img.getBoundingClientRect();
			out[img.id] = {
				width: r.width,
				height: r.height,
				attrWidth: Number(img.getAttribute('width')),
				attrHeight: Number(img.getAttribute('height')),
				box: boxOf(img)
			};
		}
		return out;
	}, markup);
}

/** The height a drawing of `d`'s attributes takes when drawn at `d.width`. */
const heightAt = (d: Drawing) => (d.width * d.attrHeight) / d.attrWidth;

/** A two-column table whose first cell holds `cell`, the second a long line of text. */
const tableWith = (cell: string) =>
	'<table><tbody><tr>' +
	`<td>${cell}</td>` +
	'<td>' +
	'Lengri texti í hinum dálknum, svo að taflan fylli línuna og dálkarnir skipti breiddinni á milli sín. '.repeat(3) +
	'</td>' +
	'</tr></tbody></table>';

/** The background colour of each `<img>` in `markup`, put at the top of the section's article. */
async function groundsOf(page: Page, markup: string): Promise<Record<string, string>> {
	return page.evaluate((markup) => {
		const holder = document.createElement('div');
		holder.innerHTML = markup;
		document.querySelector('.reading-content article.cnx-module')!.prepend(holder);
		return Object.fromEntries(
			Array.from(holder.querySelectorAll('img')).map((img) => [img.id, getComputedStyle(img).backgroundColor])
		);
	}, markup);
}

/**
 * A drawing that stays inside a paragraph or a table cell sits on white, as an inline drawing
 * between paragraphs does: most are line art on a transparent background, which the dark page
 * would swallow. efni writes one as `span.scaled-down`, or unclassed, as a bare image in the
 * paragraph or cell.
 */
test.describe('A drawing inside a paragraph or a table cell', () => {
	test.skip(!SECTION, 'No synced module section');

	for (const theme of ['light', 'dark'] as const) {
		test(`in the ${theme} theme sits on white`, async ({ page }) => {
			await openInTheme(page, theme);
			const grounds = await groundsOf(
				page,
				'<p><span class="scaled-down"><img id="span" width="40" height="20" alt=""></span></p>' +
					'<p>(a) <img id="bare" width="40" height="20" alt=""></p>' +
					tableWith('<img id="cell" width="40" height="20" alt="">') +
					'<div><img id="other" width="40" height="20" alt=""></div>'
			);
			expect(grounds.span).toBe('rgb(255, 255, 255)');
			expect(grounds.bare).toBe('rgb(255, 255, 255)');
			expect(grounds.cell).toBe('rgb(255, 255, 255)');
			// The control: an image in none of those places gets no ground from this rule
			expect(grounds.other).toBe('rgba(0, 0, 0, 0)');
		});
	}
});

test.describe('A scaled-down drawing inside a paragraph', () => {
	test.skip(!SECTION, 'No synced module section');

	for (const theme of ['light', 'dark'] as const) {
		test(`in the ${theme} theme, draws at 60% of its paragraph, in its own shape`, async ({ page }) => {
			await openInTheme(page, theme);
			const { capped } = await placeAndMeasure(
				page,
				'<p><span class="scaled-down"><img id="capped" data-w="0.8" data-h="0.4"></span></p>'
			);
			expect(Math.abs(capped.width - 0.6 * capped.box)).toBeLessThanOrEqual(1);
			expect(Math.abs(capped.height - heightAt(capped))).toBeLessThanOrEqual(1);
		});
	}

	// The control: the same drawing in a span without the class keeps its own size
	test('without the class keeps its own size', async ({ page }) => {
		await openInTheme(page, 'light');
		const { plain } = await placeAndMeasure(
			page,
			'<p><span><img id="plain" data-w="0.8" data-h="0.4"></span></p>'
		);
		expect(Math.abs(plain.width - plain.attrWidth)).toBeLessThanOrEqual(0.5);
		expect(Math.abs(plain.height - plain.attrHeight)).toBeLessThanOrEqual(0.5);
	});

	// The min() half of OpenStax's size: under 60% of its box, a drawing keeps the size efni gives it
	test('narrower than 60% of its paragraph keeps its own size', async ({ page }) => {
		await openInTheme(page, 'light');
		const { narrow } = await placeAndMeasure(
			page,
			'<p><span class="scaled-down"><img id="narrow" data-w="0.4" data-h="0.2"></span></p>'
		);
		expect(Math.abs(narrow.width - narrow.attrWidth)).toBeLessThanOrEqual(0.5);
	});

	// In a table cell the 60% would resolve against the cell, which our table layout makes narrower
	// than OpenStax's, so there the drawing keeps its own size up to the cell's width (efni's
	// B11a-td). The drawing is wider than the whole article, so it is wider than any cell the table
	// can give it; the same markup in a paragraph of the same article is the control
	test('in a table cell keeps its own size up to the cell, where a paragraph caps it', async ({
		page
	}) => {
		await openInTheme(page, 'light');
		const { cell, para } = await placeAndMeasure(
			page,
			tableWith('<span class="scaled-down"><img id="cell" data-w="1.2" data-h="0.3"></span>') +
				'<p><span class="scaled-down"><img id="para" data-w="1.2" data-h="0.3"></span></p>'
		);
		expect(cell.attrWidth).toBeGreaterThan(cell.box);
		expect(Math.abs(cell.width - cell.box)).toBeLessThanOrEqual(1);
		expect(Math.abs(cell.height - heightAt(cell))).toBeLessThanOrEqual(1);
		expect(Math.abs(para.width - 0.6 * para.box)).toBeLessThanOrEqual(1);
	});
});
