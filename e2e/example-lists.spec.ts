/**
 * A list in an example box stops where the example's paragraphs do, on all three surfaces: the
 * reader, Ctrl+P and the /print pages the PDFs are made from. aside.example has no side padding of
 * its own: each paragraph brings 30px (10px up to 768px), and lists brought none at the right, so on
 * a desktop their text ran to within 2 px of the box's border, 30 px past the paragraphs around it.
 */
import { test, expect, type Page } from '@playwright/test';
import { sectionsScored } from './helpers/content-fixtures';

const EXAMPLE = /<aside\b[^>]*\sclass="(?:[^"]*\s)?example(?:\s[^"]*)?"[\s\S]*?<\/aside>/g;
const listsInExamples = (html: string) =>
	(html.match(EXAMPLE) ?? []).reduce((sum, example) => sum + example.split(/<[ou]l\b/).length - 1, 0);
/** An example list holding inline maths is a scroll box on screen, with rules of its own: check one too */
const mathsListsInExamples = (html: string) =>
	(html.match(EXAMPLE) ?? []).filter((example) => /<li\b[^>]*>(?:(?!<\/li>|<p\b|<div\b)[\s\S])*<mjx-container/.test(example)).length;
const PAGES = [...new Set([...sectionsScored(listsInExamples, 2), ...sectionsScored(mathsListsInExamples, 2)])];

/** The /print page of the chapter a section belongs to */
const printPageOf = (url: string) => url.replace(/^\/([^/]+)\/kafli\/(\d+)\/.*$/, '/print/$1/kafli/$2/');

// The page areas are A4 less app.css's 2 cm @page margins, and less print.css's 22 mm side margins;
// the PDFs are printed under screen media
const SURFACES = [
	['the reader on a desktop', { width: 1280, height: 900 }, 'screen', (url: string) => url],
	['the reader on a phone', { width: 390, height: 844 }, 'screen', (url: string) => url],
	['Ctrl+P', { width: 642, height: 1000 }, 'print', (url: string) => url],
	['the /print pages', { width: 627, height: 1000 }, 'screen', printPageOf]
] as const;

interface ExampleList {
	what: string;
	/** Its items hold maths directly, so in the reader it is a scroll box (content.css) */
	holdsMaths: boolean;
	scrolls: boolean;
	/** How far inside the example's border the list's text may run, and how far its paragraphs' may, at the right */
	inset: number;
	paragraphs: number;
	/** How far the list's rightmost line of text passes that */
	past: number;
}

/** Every list that sits directly in an example */
const exampleLists = (page: Page): Promise<ExampleList[]> =>
	page.evaluate(() => {
		const contentRight = (el: Element) => {
			const cs = getComputedStyle(el);
			return el.getBoundingClientRect().right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
		};
		return [...document.querySelectorAll('article aside.example > :is(ol, ul)')].map((list) => {
			const example = list.parentElement!;
			const edge = example.getBoundingClientRect().right - parseFloat(getComputedStyle(example).borderRightWidth);
			const paragraph = [...example.children].find((el) => el.matches('p:not(.example-label, .para-title)'))!;
			let right = -Infinity;
			const walker = document.createTreeWalker(list, NodeFilter.SHOW_TEXT);
			const range = document.createRange();
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				// A display equation has a scroll box of its own, and MathJax's copy for screen readers is clipped
				if (!node.textContent?.trim() || node.parentElement?.closest('.equation, mjx-container, math')) continue;
				range.selectNodeContents(node);
				for (const rect of range.getClientRects()) right = Math.max(right, rect.right);
			}
			return {
				what: `${list.tagName.toLowerCase()} in #${example.id}`,
				holdsMaths: list.matches(':has(> li > mjx-container, > li > span > mjx-container)'),
				scrolls: getComputedStyle(list).overflowX === 'auto',
				inset: edge - contentRight(list),
				paragraphs: edge - contentRight(paragraph),
				past: right - contentRight(list)
			};
		});
	});

for (const [surface, viewport, media, pageFor] of SURFACES) {
	test.describe(`Lists in example boxes: ${surface}`, () => {
		test.use({ viewport, serviceWorkers: 'block' });

		test("their text stops where the example's paragraphs do", async ({ page }) => {
			test.skip(PAGES.length === 0, 'No synced section has a list in an example');
			test.setTimeout(120000);
			const lists: ExampleList[] = [];
			for (const url of new Set(PAGES.map(pageFor))) {
				await page.goto(url);
				await expect(page.locator('article aside.example').first()).toBeAttached({ timeout: 30000 });
				await page.emulateMedia({ media });
				await page.evaluate(() => document.fonts.ready);
				lists.push(...(await exampleLists(page)).map((list) => ({ ...list, what: `${url} ${list.what}` })));
			}
			expect(lists.length, 'lists checked').toBeGreaterThan(0);
			// The paragraphs' own inset is what the lists are held to, so it must be one
			expect(Math.min(...lists.map((list) => list.paragraphs)), "the paragraphs' inset").toBeGreaterThanOrEqual(10);
			// In the reader the lists with inline maths scroll, and are held to the same edge. Whether the
			// content has one is not this test's business
			if (surface.startsWith('the reader'))
				expect(lists.filter((list) => list.holdsMaths !== list.scrolls), 'lists with maths scroll').toEqual([]);
			expect(lists.filter((list) => Math.abs(list.inset - list.paragraphs) > 0.5 || list.past > 0.5)).toEqual([]);
		});
	});
}
