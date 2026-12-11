/**
 * Figure images sit on a white card in the dark theme (efni C140 ㊶).
 *
 * Every composed vector figure from efni is line art on a transparent background, so on
 * the dark page its black lines would be drawn straight onto near-black. The light theme
 * gives them the same white ground without the card's padding (fix/reader-print-and-layout:
 * some figures use white as if it were the paper, which the warm page showed as white shapes).
 *
 * Their size: efni's composed figures are SVGs that declare their print size, and they fill the
 * column in both themes ([USER] ruling 2026-12-10, efni §C162), as live's do. OpenStax's own
 * figures are rasters, and keep the size efni's H1 attributes give them.
 */

import { test, expect, type Page } from '@playwright/test';
import { sectionsContaining } from './helpers/content-fixtures';

type Theme = 'light' | 'dark';

/** Reader URL of a section with figures, picked from the synced content. */
const SECTION = sectionsContaining('<figure', 1)[0];

/** Store the theme the way the Settings dialog does, before the page's scripts run. */
async function seedTheme(page: Page, theme: Theme): Promise<void> {
	await page.addInitScript((t) => {
		const key = 'namsbokasafn:settings';
		let stored: Record<string, unknown>;
		try {
			stored = JSON.parse(localStorage.getItem(key) || '{}');
		} catch {
			stored = {};
		}
		localStorage.setItem(key, JSON.stringify({ ...stored, theme: t }));
	}, theme);
}

/**
 * Open the section in a stored theme, and wait until hydration has applied it.
 *
 * Hydration runs after the load event that `goto` waits for, and two things there set the
 * `dark` class from the stored theme: the settings store when it loads (`settings.ts`), then
 * the root layout's theme `$effect` (`+layout.svelte`). A class the test added by hand before
 * them was removed again, and on a slow runner the image was measured without its card
 * (2 of 5 CI runs on 2026-11-01). With the theme stored, both agree with it, so the class
 * appearing is the wait, and nothing removes it afterwards. The light theme cannot race this
 * way (it is the default, and nothing adds the class), but opens the same way.
 */
async function openInTheme(page: Page, theme: Theme): Promise<void> {
	await seedTheme(page, theme);
	await page.goto(SECTION);
	const html = page.locator('html');
	const dark = /(^|\s)dark(\s|$)/;
	if (theme === 'dark') await expect(html).toHaveClass(dark, { timeout: 15000 });
	else await expect(html).not.toHaveClass(dark);
}

/** Background and left padding of the first figure image in the reading column. */
async function figureImage(page: Page) {
	const img = page.locator('.reading-content figure img').first();
	await expect(img).toBeAttached({ timeout: 15000 });
	return img.evaluate((el) => {
		const s = getComputedStyle(el);
		return { background: s.backgroundColor, padding: s.paddingLeft };
	});
}

/** SVG markup of `w` × `h` CSS px, line art like efni's composed figures. */
function svgMarkup(w: number, h: number): string {
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
		`<rect width="${w}" height="${h}" fill="none" stroke="black"/></svg>`
	);
}

/**
 * The two kinds of figure image the reader meets. OpenStax's own figures are rasters (JPG), and
 * keep the size H1's attributes give them. efni composes every translated figure as an SVG, and
 * those fill the column ([USER] ruling 2026-12-10, efni §C162): app.css keys that on the `src`
 * ending in `.svg`, so the SVG here is served from a `.svg` address, and the raster is a PNG.
 */
type Kind = 'raster' | 'svg';

/** Where the SVG figure is served from (`serveSvg`), and the addresses held open, so the image never loads. */
const SVG_IMAGE = '/dark-figure-card-figure.svg';
const PENDING_IMAGE: Record<Kind, string> = {
	raster: '/dark-figure-card-pending.png',
	svg: '/dark-figure-card-pending.svg'
};

/** Serve `SVG_IMAGE` as a `w` × `h` SVG. */
async function serveSvg(page: Page, w: number, h: number): Promise<void> {
	await page.route(`**${SVG_IMAGE}`, (route) =>
		route.fulfill({ contentType: 'image/svg+xml', body: svgMarkup(w, h) })
	);
}

/**
 * Put a figure at the top of the reading column whose image carries the `width` and
 * `height` attributes efni's H1 adds (register §C201: the CSS px the image displays at),
 * and measure it: the image's content box (the picture), its outer box (with the card's
 * padding) and the column. `load: false` measures it before its image arrives. A raster is
 * drawn in the page; an SVG needs `serveSvg` first.
 */
async function sizedFigure(
	page: Page,
	w: number,
	h: number,
	{ kind = 'raster', load = true }: { kind?: Kind; load?: boolean } = {}
) {
	await expect(page.locator('.reading-content').first()).toBeAttached({ timeout: 15000 });
	return page.evaluate(
		async ({ w, h, kind, load, svgSrc, pendingSrc }) => {
			let src = pendingSrc;
			if (load && kind === 'svg') src = svgSrc;
			if (load && kind === 'raster') {
				const canvas = document.createElement('canvas');
				canvas.width = w;
				canvas.height = h;
				canvas.getContext('2d')!.strokeRect(0.5, 0.5, w - 1, h - 1);
				src = canvas.toDataURL('image/png');
			}
			const figure = document.createElement('figure');
			const img = document.createElement('img');
			img.setAttribute('width', String(w));
			img.setAttribute('height', String(h));
			img.setAttribute('alt', '');
			img.src = src;
			figure.append(img);
			document.querySelector('.reading-content')!.prepend(figure);
			if (load) await img.decode();
			const s = getComputedStyle(img);
			const box = img.getBoundingClientRect();
			const px = (v: string) => parseFloat(v);
			return {
				content: {
					width: Math.round(box.width - px(s.paddingLeft) - px(s.paddingRight)),
					height: Math.round(box.height - px(s.paddingTop) - px(s.paddingBottom))
				},
				outer: Math.round(box.width),
				column: Math.round(figure.getBoundingClientRect().width)
			};
		},
		{ w, h, kind, load, svgSrc: SVG_IMAGE, pendingSrc: PENDING_IMAGE[kind] }
	);
}

/** The height a `w` × `h` picture takes when drawn `width` wide, as the content box rounds it. */
function heightAt(width: number, w: number, h: number): number {
	return Math.round((width * h) / w);
}

test.describe('Figure images in the dark theme', () => {
	test.skip(!SECTION, 'No synced section with a figure');

	test('sit on a white card', async ({ page }) => {
		await openInTheme(page, 'dark');
		expect(await figureImage(page)).toEqual({ background: 'rgb(255, 255, 255)', padding: '8px' });
	});

	// The control: the card's padding is the dark theme's alone. The white ground is both themes'
	test('the light theme gives them the white ground without the card', async ({ page }) => {
		await openInTheme(page, 'light');
		expect(await figureImage(page)).toEqual({ background: 'rgb(255, 255, 255)', padding: '0px' });
	});

	// The card's padding must sit outside the size the attributes give. Tailwind's preflight
	// makes every element border-box, so without `box-sizing: content-box` the 8 px padding
	// went inside the width attribute: a 156 px figure drew at 140 × 108 (measured
	// 2026-11-07), while without the attributes it draws at 156 × 120.
	test('a raster keeps the size its width and height attributes give it, the card outside it', async ({
		page
	}) => {
		await openInTheme(page, 'dark');
		const figure = await sizedFigure(page, 156, 120);
		expect(figure.content).toEqual({ width: 156, height: 120 });
		expect(figure.outer).toBe(156 + 16);
	});

	test('a raster wider than the column stays inside it, card included', async ({ page }) => {
		await openInTheme(page, 'dark');
		const figure = await sizedFigure(page, 4000, 2000);
		expect(figure.outer).toBe(figure.column);
		expect(figure.content.width).toBe(figure.column - 16);
	});

	// H1's point: the attributes reserve the image's box before it loads, so nothing moves
	// when it arrives. `width: auto` would undo the shrink above but lose this.
	test('a raster reserves the same box before its image arrives', async ({ page }) => {
		await page.route(`**${PENDING_IMAGE.raster}`, () => {});
		await openInTheme(page, 'dark');
		const figure = await sizedFigure(page, 156, 120, { load: false });
		expect(figure.content).toEqual({ width: 156, height: 120 });
	});

	// [USER] ruling 2026-12-10: translated figures fill the column, as live's do. The SVG's
	// attributes are its print size (156 px here), narrower than any column; the card stays
	// inside the column, and the picture keeps the attributes' shape.
	test('an SVG fills the column, card included', async ({ page }) => {
		await serveSvg(page, 156, 120);
		await openInTheme(page, 'dark');
		const figure = await sizedFigure(page, 156, 120, { kind: 'svg' });
		expect(figure.outer).toBe(figure.column);
		expect(figure.content.width).toBe(figure.column - 16);
		expect(Math.abs(figure.content.height - heightAt(figure.column - 16, 156, 120))).toBeLessThanOrEqual(1);
	});

	// H1's point again, for the filled box: the attributes still give it its shape before the
	// image arrives, so nothing moves when it does
	test('an SVG reserves the same column-wide box before its image arrives', async ({ page }) => {
		await page.route(`**${PENDING_IMAGE.svg}`, () => {});
		await openInTheme(page, 'dark');
		const figure = await sizedFigure(page, 156, 120, { kind: 'svg', load: false });
		expect(figure.outer).toBe(figure.column);
		expect(figure.content.width).toBe(figure.column - 16);
		expect(Math.abs(figure.content.height - heightAt(figure.column - 16, 156, 120))).toBeLessThanOrEqual(1);
	});

	// The control for the dark arm: without the card, the SVG takes the whole column
	test('in the light theme an SVG takes the whole column', async ({ page }) => {
		await serveSvg(page, 156, 120);
		await openInTheme(page, 'light');
		const figure = await sizedFigure(page, 156, 120, { kind: 'svg' });
		expect(figure.content.width).toBe(figure.column);
		expect(figure.outer).toBe(figure.column);
		expect(Math.abs(figure.content.height - heightAt(figure.column, 156, 120))).toBeLessThanOrEqual(1);
	});
});
