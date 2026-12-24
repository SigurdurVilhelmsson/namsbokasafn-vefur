/**
 * A step list (efni's <ol class="stepwise">, OpenStax's 'Step 1.' in worked examples) counts
 * 'Skref 1.', 'Skref 2.' and so on, on all three surfaces: the reader, Ctrl+P and the /print pages
 * the PDFs are made from. The label is a list marker, so it is in no element and no innerText: these
 * tests read it from the browser's layout, as drawn, and from its accessibility tree, as spoken.
 */
import { test, expect, type Page } from '@playwright/test';
import { sectionsScored } from './helpers/content-fixtures';

const stepLists = (html: string) => html.match(/<ol\b[^>]*\sclass="(?:[^"]*\s)?stepwise[\s"]/g)?.length ?? 0;
/** Numbered lists that are not step lists and bring no marker of their own, as efni writes them */
const plainLists = (html: string) => html.match(/<ol(?:\s+id="[^"]*")?>/g)?.length ?? 0;
/** A section that has both kinds: its plain lists must keep their plain numbers */
const WITH_BOTH = sectionsScored((html) => (stepLists(html) ? plainLists(html) : 0), 1);
const PAGES = [...new Set([...sectionsScored(stepLists, 2), ...WITH_BOTH])];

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

interface NumberedList {
	id: string;
	steps: boolean;
	/** The label of each item as it is drawn, and as a screen reader is told it */
	drawn: string[];
	spoken: string[];
	/** Where each drawn label starts and ends, in px from the page's left edge */
	at: { left: number; right: number }[];
}

/** Every numbered list in the book's text that has an id, with its items' labels */
async function numberedLists(page: Page): Promise<NumberedList[]> {
	const cdp = await page.context().newCDPSession(page);
	const { documents, strings } = await cdp.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
	await cdp.send('Accessibility.enable');
	const spoken = new Map(
		(await cdp.send('Accessibility.getFullAXTree')).nodes
			.filter((node) => node.role?.value === 'ListMarker')
			.map((node) => [node.backendDOMNodeId, String(node.name?.value ?? '')])
	);
	// Left open on purpose: closing it takes the page out of the print media Playwright emulates

	const { nodes, layout } = documents[0];
	const parent = nodes.parentIndex!;
	const attributes = (node: number) => {
		const flat = (nodes.attributes?.[node] ?? []).map((i) => strings[i]);
		return Object.fromEntries(flat.flatMap((name, i) => (i % 2 ? [] : [[name, flat[i + 1]]])));
	};
	const lists = new Map<number, NumberedList>();
	for (const [i, marker] of nodes.pseudoType!.index.entries()) {
		if (strings[nodes.pseudoType!.value[i]] !== 'marker') continue;
		const list = parent[parent[marker]];
		const { id, class: classes = '' } = attributes(list);
		if (strings[nodes.nodeName![list]] !== 'OL' || !id) continue;
		// A marker has a box and, inside it, its text: the text is what is drawn
		const box = layout.nodeIndex.findIndex((node, j) => node === marker && layout.text[j] >= 0);
		if (box < 0) continue;
		const [left, , width] = layout.bounds[box];
		const entry = lists.get(list) ?? { id, steps: classes.split(/\s+/).includes('stepwise'), drawn: [], spoken: [], at: [] };
		entry.drawn.push(strings[layout.text[box]]);
		entry.spoken.push(spoken.get(nodes.backendNodeId![marker]) ?? '(not in the accessibility tree)');
		entry.at.push({ left, right: left + width });
		lists.set(list, entry);
	}
	return [...lists.values()];
}

/** For each step list, by id: its number of items, where the text around it starts, and where each item's own text does */
const stepsIn = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll('article ol.stepwise')].map((list) => {
			const textStart = (el: Element) => {
				const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
				const range = document.createRange();
				let node = walker.nextNode();
				while (node && !node.textContent?.trim()) node = walker.nextNode();
				range.selectNodeContents(node!);
				return range.getClientRects()[0].left + window.scrollX;
			};
			const paragraph = [...list.parentElement!.children].find((el) => el.matches('p:not(.example-label, .para-title)'));
			return {
				id: list.id,
				items: list.children.length,
				paragraph: paragraph ? textStart(paragraph) : null,
				texts: [...list.children].map(textStart)
			};
		})
	);

for (const [surface, viewport, media, pageFor] of SURFACES) {
	test.describe(`Step lists: ${surface}`, () => {
		test.use({ viewport, serviceWorkers: 'block' });

		test("each step reads 'Skref 1.', 'Skref 2.' …, from where the text around it starts", async ({ page }) => {
			test.skip(PAGES.length === 0, 'No synced section has a step list');
			test.setTimeout(120000);
			for (const url of new Set(PAGES.map(pageFor))) {
				await page.goto(url);
				await expect(page.locator('article ol.stepwise').first()).toBeAttached({ timeout: 30000 });
				await page.emulateMedia({ media });
				await page.evaluate(() => document.fonts.ready);
				const labels = await numberedLists(page);
				const steps = await stepsIn(page);
				expect(await page.evaluate((m) => matchMedia(m).matches, media), `measured under ${media}`).toBe(true);
				expect(steps.length, `${url}: step lists`).toBeGreaterThan(0);
				for (const { id, items, paragraph, texts } of steps) {
					const list = labels.find((l) => l.id === id);
					const expected = Array.from({ length: items }, (_, i) => `Skref ${i + 1}. `);
					expect(list?.drawn, `${url} #${id}, drawn`).toEqual(expected);
					expect(list?.spoken, `${url} #${id}, spoken`).toEqual(expected);
					// The label opens the item's first line, and its text follows it there
					for (const [i, { left, right }] of list!.at.entries()) {
						if (paragraph !== null)
							expect(Math.abs(left - paragraph), `${url} #${id} step ${i + 1}, label from the paragraphs' edge`).toBeLessThan(1.5);
						expect(texts[i] - right, `${url} #${id} step ${i + 1}, text after its label`).toBeGreaterThan(-0.5);
					}
				}
			}
		});
	});
}

test("an ordinary numbered list beside a step list keeps its plain '1.'", async ({ page }) => {
	test.skip(WITH_BOTH.length === 0, 'No synced section has both kinds of list');
	await page.goto(WITH_BOTH[0]);
	await expect(page.locator('article ol.stepwise').first()).toBeAttached({ timeout: 30000 });
	const plain = (await numberedLists(page)).filter((list) => !list.steps && /^\d/.test(list.drawn[0]));
	expect(plain.length).toBeGreaterThan(0);
	for (const list of plain) expect(list.drawn).toEqual(list.drawn.map((_, i) => `${i + 1}. `));
});
