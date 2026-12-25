/**
 * Where the PDFs break a page: scripts/generate-pdfs.js prints the /print pages, and
 * static/styles/print.css says what stays together there. The scan of chemistry's published
 * PDFs of 2026-12-25 found the question that ends an example ('Prófaðu þekkingu þína') cut from
 * its own title or its answer, and a picture in §19.3 cut in two.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { harvestDests } from '../scripts/lib/pdf-links.js';
import { wrapExampleQuestions } from '../src/lib/utils/printContent';
import { syncedBooks } from './helpers/content-fixtures';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '..', 'static', 'content');

interface Toc {
	chapters?: { number: number; sections?: { file?: string }[] }[];
}

/** The print page of the first synced chapter with a question in an example */
function chapterWithQuestions(): string | undefined {
	for (const slug of syncedBooks()) {
		const toc = JSON.parse(readFileSync(join(CONTENT, slug, 'toc.json'), 'utf-8')) as Toc;
		for (const { number, sections } of toc.chapters ?? []) {
			const nn = String(number).padStart(2, '0');
			const asks = (file: string) =>
				readFileSync(join(CONTENT, slug, 'chapters', nn, file), 'utf-8').includes('check-knowledge-answer');
			if (sections?.some((s) => s.file && asks(s.file))) return `/print/${slug}/kafli/${nn}/`;
		}
	}
}

const CHAPTER = chapterWithQuestions();
const PAGE_HEIGHT = 964; // A4 less print.css's margins, in CSS px, on every page but a print's first
const TALLEST_PICTURE = 832; // print.css's 22 cm

/** The print page of a chapter, for its stylesheets, with `html` in place of its content */
async function openPrintPageWith(page: Page, html: string) {
	await page.emulateMedia({ media: 'screen' }); // as generate-pdfs.js prints
	await page.route(/\/content\/.*\.(svg|png|jpe?g|webp)$/i, (route) => route.abort()); // not needed here
	await page.goto(CHAPTER!);
	await page.evaluate((content) => (document.body.innerHTML = content), html);
	await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((img) => img.decode())]));
}

const print = async (page: Page) => PDFDocument.load(await page.pdf({ format: 'A4', preferCSSPageSize: true }));

test.describe('A question that ends an example, in the PDFs', () => {
	test.skip(!CHAPTER, 'No synced chapter has a question in an example');

	const block = (height: number) => `<div style="height: ${height}px"></div>`;
	const words = (lines: number) => `<p>${'Spurning sem tekur sinn tíma að lesa. '.repeat(lines * 2)}</p>`;
	const table = `<table><tbody>${'<tr><td>1</td><td>2</td></tr>'.repeat(6)}</tbody></table>`;
	const question = (id: string, asked: string) => `<p id="${id}-title" class="para-title"><strong>Prófaðu þekkingu þína</strong></p>
		<p id="${id}-question">Spurning</p>${asked}
		<aside id="${id}-answer" class="note note-default check-knowledge-answer"><h4>Svar:</h4><p>42</p></aside>`;

	/** An example at the top of a page, whose problem and solution are `height` px tall */
	const example = (height: number, asked: string[]) => `<section style="break-before: page"><aside class="example">
		<p id="h${height}-label" class="example-label">Dæmi</p>${block(height / 4)}
		<p class="para-title"><strong>Lausn</strong></p>${block(height / 4)}${block(height / 4)}${block(height / 4 - 1)}
		<div id="h${height}-end" style="height: 1px"></div>
		${asked.map((content, i) => question(`h${height}-q${i}`, content)).join('')}</aside></section>`;

	// A paragraph of six lines or a table could itself be broken, and Chromium then broke before or
	// inside the answer rather than before the title, with every break but that one avoided
	for (const [label, asked] of [
		['a short question', [block(60)]],
		['a long paragraph', [words(8)]],
		['a table', [table]],
		['two questions', [block(60), table]]
	] as const) {
		const questions = asked.length;
		test(`is on one page with its title and its answer, wherever the page ends: ${label}`, async ({ page }) => {
			// From an example that fits on a page to one that takes more than two
			const heights = Array.from({ length: 45 }, (_, i) => 200 + i * 40);
			const parts = heights.flatMap((h) => [
				`h${h}-label`,
				`h${h}-end`,
				...Array.from({ length: questions }, (_, i) => ['title', 'question', 'answer'].map((part) => `h${h}-q${i}-${part}`)).flat()
			]);
			await openPrintPageWith(
				page,
				`<article class="cnx-module"><main>${wrapExampleQuestions(heights.map((h) => example(h, [...asked])).join(''))}</main></article>
				<div class="toc-anchor-targets">${parts.map((id) => `<a href="#${id}">·</a>`).join('')}</div>`
			);
			const dests = harvestDests(await print(page));
			const pageOf = (id: string) => dests.get(id)!.pageIndex;

			// The pages end above the question in some examples, and below it in others
			const apart = heights.map((h) => pageOf(`h${h}-q0-title`) !== pageOf(`h${h}-label`));
			expect(new Set(apart).size, 'the sweep crosses no page end').toBe(2);

			const cut = heights.flatMap((h) =>
				Array.from({ length: questions }, (_, i) => {
					const pages = ['title', 'question', 'answer'].map((part) => pageOf(`h${h}-q${i}-${part}`) - pageOf(`h${h}-label`));
					return new Set(pages).size > 1 ? [`${h} px, question ${i + 1}: title, question, answer on pages ${pages}`] : [];
				}).flat()
			);
			expect(cut).toEqual([]);
		});
	}

	test('moves to the next page alone, where the problem and its solution fit on this one', async ({ page }) => {
		// 200 px are taken above the example, and its problem and solution need about 600 of the 764 left
		await openPrintPageWith(
			page,
			`<article class="cnx-module"><main><section>${block(PAGE_HEIGHT)}</section><section style="break-before: page">${block(200)}
			<div id="above"></div>${wrapExampleQuestions(example(500, [block(60)]).replace('break-before: page', ''))}</section></main></article>
			<div class="toc-anchor-targets">${['above', 'h500-label', 'h500-end', 'h500-q0-title'].map((id) => `<a href="#${id}">·</a>`).join('')}</div>`
		);
		const dests = harvestDests(await print(page));
		const from = dests.get('above')!.pageIndex;
		expect(['h500-label', 'h500-end', 'h500-q0-title'].map((id) => dests.get(id)!.pageIndex - from)).toEqual([0, 0, 1]);
	});

	test("is one block on a chapter's print page", async ({ page }) => {
		await page.route(/\.(svg|png|jpe?g|webp)$/i, (route) => route.abort());
		await page.goto(CHAPTER!, { waitUntil: 'load' });
		const questions = await page.locator('aside.example .check-knowledge-answer').count();
		expect(questions).toBeGreaterThan(0);
		await expect(page.locator('aside.example > .check-knowledge:has(> .para-title:first-child):has(> .check-knowledge-answer:last-child)')).toHaveCount(questions);
	});
});

test.describe('A tall picture outside a figure, in the PDFs', () => {
	test.skip(!CHAPTER, 'No synced chapter has a question in an example');

	/** How many pages of the PDF draw a raster image */
	function pagesWithImage(doc: PDFDocument): number {
		return doc.getPages().filter((page) => {
			const xobjects = doc.context.lookup(page.node.Resources()!.get(PDFName.of('XObject')));
			if (!(xobjects instanceof PDFDict)) return false;
			return xobjects.entries().some(([, ref]) => {
				const xobject = doc.context.lookup(ref);
				return xobject instanceof PDFRawStream && xobject.dict.get(PDFName.of('Subtype'))?.toString() === '/Image';
			});
		}).length;
	}

	/** A page with a photo of §19.3's shape, 573 by 1420, as efni writes a picture between paragraphs */
	async function openTallPicture(page: Page) {
		await openPrintPageWith(page, '<article class="cnx-module"><main><section id="host"><p>Texti</p></section></main></article>');
		await page.evaluate(async () => {
			const canvas = Object.assign(document.createElement('canvas'), { width: 573, height: 1420 });
			canvas.getContext('2d')!.fillRect(0, 0, 573, 1420);
			document
				.getElementById('host')!
				.insertAdjacentHTML('beforeend', `<div class="media-inline"><img src="${canvas.toDataURL()}" width="573" height="1420" alt="" /></div>`);
			await document.images[0].decode();
		});
	}

	test('is drawn on one page', async ({ page }) => {
		await openTallPicture(page);
		expect(pagesWithImage(await print(page))).toBe(1);
	});

	test('is at most 22 cm tall, and keeps its shape', async ({ page }) => {
		await openTallPicture(page);
		const { width, height, fit } = await page.locator('.media-inline img').evaluate((img) => {
			const box = img.getBoundingClientRect();
			return { width: box.width, height: box.height, fit: getComputedStyle(img).objectFit };
		});
		expect(height).toBeLessThanOrEqual(TALLEST_PICTURE);
		// A box of another shape stretches the picture, unless it is fitted inside
		expect(Math.abs(width / height - 573 / 1420) < 0.01 || fit === 'contain', 'stretched').toBe(true);
	});
});
