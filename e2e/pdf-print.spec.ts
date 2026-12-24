/**
 * scripts/generate-pdfs.js prints each /print route with printToPdf
 * (scripts/lib/pdf-print.js), which waits for every image before page.pdf(). efni
 * marks every <img> loading="lazy", so a figure below the first screen is not even
 * requested when the page's load and networkidle fire, and page.pdf() did not wait
 * for the loads it starts: chapter 10 printed 112, 108 and 105 pages on three runs
 * of one commit, with figures missing (PDF plan, Task 4.3's note).
 *
 * These print a small page served through page.route(), so they need no dev server
 * and no synced content: a lazy figure far below the first screen whose response
 * is held back, as a large figure's is.
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/test';
import { PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import { harvestDests } from '../scripts/lib/pdf-links.js';
import { printToPdf } from '../scripts/lib/pdf-print.js';
import { linkRects } from './helpers/pdf-link-rects';

const ORIGIN = 'http://pdf-print.test';

// A 2×2 red PNG.
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGM4oaEBRAwQCgAhLgRhHuBtwgAAAABJRU5ErkJggg==',
	'base64'
);

/**
 * Serve a page whose figures sit below 6,000 px of text, each answered after its
 * own delay (null: answer 404).
 */
async function serveFigures(page: Page, figures: Record<string, number | null>) {
	const imgs = Object.keys(figures)
		.map((name) => `<img src="/${name}" alt="" width="400" height="300" loading="lazy">`)
		.join('\n');
	await page.route(`${ORIGIN}/**`, async (route) => {
		const path = new URL(route.request().url()).pathname;
		if (path === '/') {
			return route.fulfill({
				contentType: 'text/html',
				body: `<!doctype html><html><body><div style="height: 6000px">Texti</div>${imgs}</body></html>`
			});
		}
		const delay = figures[path.slice(1)];
		if (delay === null || delay === undefined) return route.fulfill({ status: 404, body: '' });
		await new Promise((resolve) => setTimeout(resolve, delay));
		return route.fulfill({ contentType: 'image/png', body: PNG }).catch(() => {});
	});
}

/** How many raster images a PDF's pages draw. */
async function imageCount(file: string): Promise<number> {
	const doc = await PDFDocument.load(readFileSync(file), { updateMetadata: false });
	let count = 0;
	for (const page of doc.getPages()) {
		const resources = page.node.Resources();
		const xobjects = resources && doc.context.lookup(resources.get(PDFName.of('XObject')));
		if (!(xobjects instanceof PDFDict)) continue;
		for (const [, ref] of xobjects.entries()) {
			const xobject = doc.context.lookup(ref);
			if (!(xobject instanceof PDFRawStream)) continue;
			if (xobject.dict.get(PDFName.of('Subtype'))?.toString() === '/Image') count++;
		}
	}
	return count;
}

test.describe('printToPdf waits for every image', () => {
	test('a lazy figure whose response is slow is in the PDF', async ({ page }) => {
		await serveFigures(page, { 'a.png': 1500, 'b.png': 2500 });
		const out = test.info().outputPath('slow.pdf');
		const report = await printToPdf(page, `${ORIGIN}/`, out);
		expect(await imageCount(out)).toBe(2);
		expect(report).toEqual({ total: 2, loaded: 2, failed: [], unfinished: [] });
	});

	test('an image that fails stops the print, naming it', async ({ page }) => {
		await serveFigures(page, { 'a.png': 0, 'missing.png': null });
		const out = test.info().outputPath('failed.pdf');
		await expect(printToPdf(page, `${ORIGIN}/`, out)).rejects.toThrow(
			/1 of 2 images did not load \(1 failed, 0 still loading\)[\s\S]*failed to load: http:\/\/pdf-print\.test\/missing\.png/
		);
		expect(existsSync(out)).toBe(false);
	});

	test('an image still loading at the bound stops the print, naming it', async ({ page }) => {
		await serveFigures(page, { 'a.png': 0, 'stuck.png': 5000 });
		const out = test.info().outputPath('stuck.pdf');
		await expect(printToPdf(page, `${ORIGIN}/`, out, { imageTimeoutMs: 1000 })).rejects.toThrow(
			/1 of 2 images did not load \(0 failed, 1 still loading\)[\s\S]*still loading after 1 s: http:\/\/pdf-print\.test\/stuck\.png/
		);
		expect(existsSync(out)).toBe(false);
	});
});

/**
 * Each print page ends with a hidden block of links to its own anchors, which gives every anchor a
 * destination in the PDF. Where the text ended flush with its last page, that block fell on a page
 * of its own: chemistry's chapter 8 had a blank page after it (2026-12-24).
 */
test.describe("print.css's hidden link targets", () => {
	const PRINT_CSS = readFileSync(fileURLToPath(new URL('../static/styles/print.css', import.meta.url)), 'utf-8');
	// A4 less print.css's margins on the first page (28 mm above, 22 mm below)
	const PAGE_HEIGHT = '247mm';

	/** Print text that ends flush with its first page, with or without the hidden block after it. */
	async function printFlushPage(page: Page, targets: string) {
		await page.route(`${ORIGIN}/**`, (route) =>
			route.fulfill({
				contentType: 'text/html',
				body: `<!doctype html><html><head><style>${PRINT_CSS}</style></head><body><div class="print-document">
					<article id="sec-1" style="height: ${PAGE_HEIGHT}">Texti</article>${targets}</div></body></html>`
			})
		);
		await page.emulateMedia({ media: 'screen' }); // as generate-pdfs.js prints
		const out = test.info().outputPath('flush.pdf');
		await printToPdf(page, `${ORIGIN}/`, out);
		return PDFDocument.load(readFileSync(out), { updateMetadata: false });
	}

	const TARGETS = '<div class="toc-anchor-targets" aria-hidden="true"><a href="#sec-1">·</a></div>';

	test('control: text that fills one page prints one page', async ({ page }) => {
		expect((await printFlushPage(page, '')).getPageCount()).toBe(1);
	});

	test('add no page after text that ends flush with the last one', async ({ page }) => {
		expect((await printFlushPage(page, TARGETS)).getPageCount()).toBe(1);
	});

	test('still give the anchor a destination', async ({ page }) => {
		expect([...harvestDests(await printFlushPage(page, TARGETS)).keys()]).toEqual(['sec-1']);
	});
});

/**
 * Where a link lands. Chromium writes a destination as if the page had no margins, so every jump in
 * the PDFs opened a margin too high, 20 mm: a glossary link showed the entries above the one it
 * names (2026-12-24). A link that is its own target shows both ends: the link's rectangle is where
 * the target is drawn, and the destination is where the PDF opens.
 */
test.describe("printToPdf's destinations", () => {
	const PRINT_CSS = readFileSync(fileURLToPath(new URL('../static/styles/print.css', import.meta.url)), 'utf-8');
	const target = (id: string, above: number) =>
		`<div style="height: ${above}mm"></div><p style="margin: 0"><a id="${id}" href="#${id}">${id}</a></p>`;

	test('are where their targets are drawn, on the first page and on the others', async ({ page }) => {
		await page.route(`${ORIGIN}/**`, (route) =>
			route.fulfill({
				contentType: 'text/html',
				body: `<!doctype html><html><head><style>${PRINT_CSS}</style></head><body><div class="print-document">
					<section>${target('first-page-top', 0)}${target('first-page', 100)}</section>
					<section style="break-before: page">${target('second-page-top', 0)}${target('second-page', 100)}</section>
					<section style="break-before: page; column-count: 2; column-fill: auto; height: 100mm">
						${target('column-1', 40)}<div style="break-before: column"></div>${target('column-2', 60)}
					</section></div></body></html>`
			})
		);
		await page.emulateMedia({ media: 'screen' }); // as generate-pdfs.js prints
		const out = test.info().outputPath('destinations.pdf');
		await printToPdf(page, `${ORIGIN}/`, out);

		const doc = await PDFDocument.load(readFileSync(out), { updateMetadata: false });
		const dests = harvestDests(doc);
		const links = linkRects(doc);
		expect(links.map((link) => link.name).sort()).toEqual(
			['column-1', 'column-2', 'first-page', 'first-page-top', 'second-page', 'second-page-top'].sort()
		);
		// In points. Chromium draws on whole pixels, so up to about one; without the margins, 57 to 79.
		const off = links
			.map(({ name, pageIndex, left, top }) => {
				const { pageIndex: opens, params } = dests.get(name)!;
				const [x, y] = params.slice(1, 3).map((n) => (n as PDFNumber).asNumber());
				return { name, pages: opens - pageIndex, right: x - left, up: y - top };
			})
			.filter(({ pages, right, up }) => pages !== 0 || Math.abs(right) > 2 || Math.abs(up) > 2);
		expect(off).toEqual([]);
	});
});
