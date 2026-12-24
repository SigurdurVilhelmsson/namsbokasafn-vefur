/**
 * The reading area: nothing in the book text is cut off, a focus ring inside a scroll box keeps
 * its sides, and the reader's settings reach the chapter-end pages, tables and captions
 * (fix/reading-area-overflow-and-settings, 2026-12-09). Inside an example the ring's room comes
 * out of the text, so a box there stays inside the example's border (ruled 2026-12-13).
 *
 * Each test here fails without the fix it guards: on main, or, for the equation in a list, with
 * the first version of these rules, which let a centred equation hang past a list's left edge;
 * for the focus ring and the chapter-end tables, without the rules content.css adds for them.
 * <main> clips sideways (overflow-x: clip, the book layout), so maths wider than the text column
 * was cut off with no way to scroll to it, and the old phone test (phone-layout.spec.ts) could
 * not see that: the page itself never widened, only its content was cut. The detector below
 * looks for exactly that.
 */

import { test, expect, type Browser, type Page } from '@playwright/test';
import { chapterEndPagesScored, sectionsScored } from './helpers/content-fixtures';
import { seedSettings } from './helpers/seedSettings';
import { textContrast } from './helpers/contrast';
import { findCutContent } from './helpers/cutContent';
import { findRingCuts } from './helpers/focusRing';

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 900 };

/** Inline formulas at least this wide (MathJax ex) are well past a phone's text column (about 40ex). */
const WIDE_EX = 48;
/** A block's opening tag, or an inline formula with its width: one pass keeps the enclosing block. */
const BLOCK_OR_MATHS =
	/<(p|td|th|li|dd|dt|figcaption|caption|h[1-6]|div)\b[^>]*>|<span class="math-inline"[^>]*>\s*<mjx-container\b[^>]*>\s*<svg\b[^>]*?\swidth="([\d.]+)ex"/g;
/** Wide inline formulas in running text (a paragraph or a list item), where only the reading-area rules give them a scroll box. */
const wideInlineMaths = (html: string): number => {
	let block = '';
	let count = 0;
	for (const m of html.matchAll(BLOCK_OR_MATHS)) {
		if (m[1]) block = m[1];
		else if ((block === 'p' || block === 'li') && parseFloat(m[2]) >= WIDE_EX) count++;
	}
	return count;
};

/** The pages with the most wide inline maths, picked from the synced content. */
const MATHS_PAGES = [
	...sectionsScored(wideInlineMaths, 3),
	...chapterEndPagesScored('exercises', wideInlineMaths, 2),
	...chapterEndPagesScored('answer-key', wideInlineMaths, 2)
];

/** Undoes the reading-area rules, to show that a page still has something they keep from being cut. */
const NEUTRALISE = `div.reading-content article :is(p, dd, figcaption, ol, ul) { overflow: visible !important; }
div.reading-content { overflow-wrap: normal !important; }`;

/** A list item's tags, a display equation's opening tag, or a formula with its width. */
const LIST_OR_EQUATION =
	/<(\/?)li\b[^>]*>|<div\b[^>]*\sclass="equation\b|<svg\b[^>]*?\swidth="([\d.]+)ex"/g;
/** The widest display equation (MathJax ex) inside a list item, its first formula after the opening tag. */
const widestListEquation = (html: string): number => {
	let depth = 0;
	let inEquation = false;
	let widest = 0;
	for (const m of html.matchAll(LIST_OR_EQUATION)) {
		if (m[2] !== undefined) {
			if (inEquation) widest = Math.max(widest, parseFloat(m[2]));
			inEquation = false;
		} else if (m[0].startsWith('<div')) inEquation = depth > 0;
		else depth += m[1] ? -1 : 1;
	}
	return widest;
};

/**
 * The sections with the widest display equations in a list item. A list whose items hold inline
 * maths is a scroll box, and from 1280px app.css centres a display equation on its column: in
 * such a list a wide one would hang past the box's left edge, where no scroll reaches. Not every
 * list with such an equation is a scroll box (its items may hold no inline maths of their own),
 * so the test checks each page live and measures only those where one is.
 */
const LIST_EQUATION_PAGES = sectionsScored(widestListEquation, 6);

/** Undoes the reset that keeps an equation in a box within its column: centred, as app.css has it. */
const RECENTRE = `div.reading-content article :is(p, dd, figcaption, ol, ul) .equation-wrapper {
  width: fit-content !important; max-width: min(58rem, calc(100vw - 6rem)) !important;
  left: 50% !important; transform: translateX(-50%) !important; }`;

/** Maths paragraphs holding a link or a glossary term: something that takes focus inside a box. */
const focusablesInMaths = (html: string): number =>
	html
		.split(/<p\b/)
		.slice(1)
		.filter((chunk) => {
			const para = chunk.slice(0, chunk.indexOf('</p>'));
			return para.includes('<mjx-container') && /<a\s[^>]*href|<dfn\b/.test(para);
		}).length;

/**
 * Display equations in lists that become boxes (all the list-equation pages: not every one has a
 * list box, so the test asserts that some list box was checked), terms and links in maths
 * paragraphs, and the exercises page with the most of those, where at phone width links lose a side
 * of their ring without the room.
 */
const RING_EXERCISES = chapterEndPagesScored('exercises', focusablesInMaths, 1);
const RING_PAGES = [
	...new Set([...LIST_EQUATION_PAGES, ...sectionsScored(focusablesInMaths, 2), ...RING_EXERCISES])
];

const mathsCount = (html: string) => html.split('<mjx-container').length - 1;

/** An aside, a list, a caption, a paragraph or a div opening or closing; or a formula. */
const EXAMPLE_BOX_SCAN = /<(\/?)(aside|ol|ul|figcaption|p|div)\b([^>]*)>|<mjx-container\b/g;
const EXAMPLE_CLASS = /\bclass="(?:[^"]*\s)?example(?:\s[^"]*)?"/;
/**
 * The lists and captions inside an example that are boxes: a caption holding maths, or a list
 * holding a formula with nothing but its item between them (in a paragraph or an equation's own
 * div it is not the list's). A formula in a span of its own counts as the item's, as the CSS has
 * it. The test finds the boxes on the page itself; this only picks the pages.
 */
const boxesInExamples = (html: string): number => {
	const open: { tag: string; example: boolean; maths: boolean }[] = [];
	let count = 0;
	for (const m of html.matchAll(EXAMPLE_BOX_SCAN)) {
		if (!m[2]) {
			let wrapped = false;
			for (let i = open.length - 1; i >= 0; i--) {
				const el = open[i];
				if (el.tag === 'figcaption') el.maths = true;
				else if (el.tag === 'ol' || el.tag === 'ul') {
					if (!wrapped) el.maths = true;
					wrapped = true;
				} else if (el.tag === 'p' || el.tag === 'div') wrapped = true;
			}
		} else if (!m[1]) {
			open.push({ tag: m[2], example: m[2] === 'aside' && EXAMPLE_CLASS.test(m[3]), maths: false });
		} else {
			const i = open.map((el) => el.tag).lastIndexOf(m[2]);
			if (i < 0) continue;
			const [el] = open.splice(i, 1);
			const box = el.tag === 'figcaption' || el.tag === 'ol' || el.tag === 'ul';
			if (box && el.maths && open.some((a) => a.example)) count++;
		}
	}
	return count;
};
/**
 * The sections with a list or caption that is a box inside an example. An example has no side
 * padding of its own, so there a caption's room is padding alone and its text moves in by it; a
 * list beside the example's paragraphs has padding like theirs, which holds the ring already.
 */
const EXAMPLE_BOX_PAGES = sectionsScored(boxesInExamples, 8);

/**
 * A page for each place the room is written differently. The section with the most maths has only
 * note and example paragraphs in its boxes, which keep their own padding and get no room: it checks
 * that the room stays out of them. The widest list-equation page carries the room in module text
 * and in a list that is a box. Then exercises; the answer key, whose own rule sets margin: 0; key
 * terms, whose definitions are indented; and the lists and captions in examples.
 */
const ROOM_PAGES = [
	...new Set([
		...sectionsScored(mathsCount, 1),
		...LIST_EQUATION_PAGES.slice(0, 1),
		...chapterEndPagesScored('exercises', mathsCount, 1),
		...chapterEndPagesScored('answer-key', mathsCount, 1),
		...chapterEndPagesScored('glossary', mathsCount, 1),
		...EXAMPLE_BOX_PAGES
	])
];

/** A reader page in a fresh context: scrolled (so every block is laid out) unless `settings` says otherwise. */
async function openReader(
	browser: Browser,
	url: string,
	viewport: { width: number; height: number },
	settings: Record<string, unknown> = {}
): Promise<Page> {
	const context = await browser.newContext({ viewport });
	await seedSettings(context, { readingMode: 'scrolled', ...settings });
	const page = await context.newPage();
	await page.goto(url);
	await expect(page.locator('div.reading-content article').first()).toBeAttached({
		timeout: 15000
	});
	await page.evaluate(() => document.fonts.ready);
	return page;
}

/**
 * Opens every "check your knowledge" answer on the page (practiceReveal's toggles), so the text
 * a reader sees after pressing 'Sýna svar' is laid out and checked too: closed, it is display:
 * none and the detector skips it.
 */
async function revealAnswers(page: Page): Promise<void> {
	await page.evaluate(() => {
		for (const button of document.querySelectorAll<HTMLButtonElement>(
			'div.reading-content button[aria-controls][aria-expanded="false"]'
		)) {
			const target = document.getElementById(button.getAttribute('aria-controls') ?? '');
			if (target?.matches('aside.check-knowledge-answer')) button.click();
		}
	});
	await expect(
		page.locator('div.reading-content aside.check-knowledge-answer.practice-answer--hidden')
	).toHaveCount(0);
}

/** The cuts on `page`, one line each; and a guard that the detector saw the page's text at all. */
async function cutsOn(page: Page, where: string): Promise<string[]> {
	const { cuts, checked } = await page.evaluate(findCutContent);
	expect(checked, `${where}: the detector found no text to check`).toBeGreaterThan(0);
	return cuts.map(
		(c) => `${where}: ${c.what} "${c.sample}" cut ${c.px}px at the ${c.side} by ${c.by}`
	);
}

/** The layout root, once hydration has applied the stored settings to its classes. */
async function settled(page: Page, ...classes: string[]) {
	const root = page.locator('div.min-h-screen:has(#main-content)');
	for (const cls of classes) await expect(root).toHaveClass(new RegExp(`(^|\\s)${cls}(\\s|$)`));
	return root;
}

/**
 * Takes out the room content.css gives the boxes for the focus ring, or puts it back, and returns
 * how many rules it changed: the reading-area rules whose inline end margin is negative. Through
 * the CSSOM, so exactly those declarations go, and every box keeps its own padding and margins.
 */
async function setRoom(page: Page, on: boolean): Promise<number> {
	return page.evaluate((on) => {
		const store = window as unknown as { roomTakenOut?: [CSSStyleRule, string][] };
		if (on) {
			const taken = store.roomTakenOut ?? [];
			for (const [rule, text] of taken) rule.style.cssText = text;
			store.roomTakenOut = [];
			return taken.length;
		}
		const taken: [CSSStyleRule, string][] = [];
		const walk = (rules: CSSRuleList) => {
			for (const rule of rules) {
				if (rule instanceof CSSStyleRule) {
					const end = rule.style.getPropertyValue('margin-inline-end').trim();
					if (rule.selectorText.startsWith('div.reading-content') && end.startsWith('-')) {
						taken.push([rule, rule.style.cssText]);
						rule.style.removeProperty('padding-inline');
						rule.style.removeProperty('margin-inline');
					}
				} else if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules);
			}
		};
		for (const sheet of document.styleSheets)
			if (sheet.href && new URL(sheet.href).pathname.endsWith('/styles/content.css'))
				walk(sheet.cssRules);
		store.roomTakenOut = taken;
		return taken.length;
	}, on);
}

/**
 * A reading-area box inside an example other than a paragraph (a list or a caption), by its left
 * and right edges relative to the article: its border box, the edge it clips at (its padding box),
 * its text (its content box), and the padding box of its example; its side padding; and its top
 * and bottom.
 */
interface ExampleBox {
	what: string;
	tag: string;
	border: number[];
	clip: number[];
	content: number[];
	example: number[];
	padding: number[];
	top: number;
	bottom: number;
}

/**
 * Where every text run and every formula drawing of the article is, relative to the article, and
 * which box inside an example holds it (its index in `exampleBoxes`, or -1); the side padding of
 * each reading-area box, to show whether there was room to take out; and the boxes inside examples.
 */
function textLayout(): {
	runs: { sample: string; box: number[]; inExample: number }[];
	padding: string[];
	exampleBoxes: ExampleBox[];
	exampleLists: number;
} {
	const article = document.querySelector('div.reading-content article')!;
	const origin = article.getBoundingClientRect();
	const at = (r: DOMRect) => [r.left, r.top, r.right, r.bottom].map((v, i) => v - (i % 2 ? origin.top : origin.left));
	const boxes = [...article.querySelectorAll('p, dd, figcaption, ol, ul')].filter(
		(el) => getComputedStyle(el).overflowX === 'auto'
	);
	// A paragraph or a list directly in an example keeps its own padding and gets no room: the
	// captions do
	const ownPadding = 'aside.example p, aside.example > :is(ol, ul)';
	const inExamples = boxes.filter((el) => el.closest('aside.example') && !el.matches(ownPadding));
	const exampleLists = boxes.filter((el) => el.matches('aside.example > :is(ol, ul)')).length;
	const holder = (node: Node) => inExamples.findIndex((box) => box.contains(node));
	const runs: { sample: string; box: number[]; inExample: number }[] = [];
	const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const text = node.textContent ?? '';
		if (!text.trim() || node.parentElement?.closest('mjx-container, script, style')) continue;
		range.selectNodeContents(node);
		for (const rect of range.getClientRects())
			runs.push({ sample: text.trim().slice(0, 40), box: at(rect), inExample: holder(node) });
	}
	for (const svg of article.querySelectorAll('mjx-container > svg'))
		runs.push({ sample: 'formula', box: at(svg.getBoundingClientRect()), inExample: holder(svg) });
	const padding = boxes
		.map((el) => getComputedStyle(el))
		.map((cs) => `${cs.paddingLeft} ${cs.paddingRight}`);
	// Edges from the computed borders and padding, not clientLeft and clientWidth, which round
	const sides = (el: Element, prefix: 'border' | 'padding') => {
		const cs = getComputedStyle(el);
		const side = (s: string) => parseFloat(cs.getPropertyValue(prefix === 'border' ? `border-${s}-width` : `padding-${s}`));
		return [side('left'), side('right')];
	};
	const exampleBoxes = inExamples.map((el) => {
		const example = el.closest('aside.example')!;
		const r = el.getBoundingClientRect();
		const e = example.getBoundingClientRect();
		const [bl, br] = sides(el, 'border');
		const [pl, pr] = sides(el, 'padding');
		const [xl, xr] = sides(example, 'border');
		const tag = el.tagName.toLowerCase();
		const id = el.id || el.closest('figure')?.id || '';
		return {
			what: `${tag}${id ? ` (#${id})` : ''} in example #${example.id}`,
			tag,
			border: [r.left, r.right].map((v) => v - origin.left),
			clip: [r.left + bl, r.right - br].map((v) => v - origin.left),
			content: [r.left + bl + pl, r.right - br - pr].map((v) => v - origin.left),
			example: [e.left + xl, e.right - xr].map((v) => v - origin.left),
			padding: [pl, pr],
			top: r.top - origin.top,
			bottom: r.bottom - origin.top
		};
	});
	return { runs, padding, exampleBoxes, exampleLists };
}

test.describe('Reading area: nothing cut off', () => {
	test.skip(MATHS_PAGES.length === 0, 'No synced page has inline maths wider than a phone column');

	test('the detector sees letters cut on every side, in a scroll box too, and only letters (control)', async ({
		browser
	}) => {
		const page = await openReader(browser, MATHS_PAGES[0], PHONE);
		const { bandAboveHamar, scrolledBy } = await page.evaluate(() => {
			const article = document.querySelector('div.reading-content article')!;
			const make = (tag: string, css: string, text: string, id = '') => {
				const el = document.createElement(tag);
				el.style.cssText = css;
				el.textContent = text;
				el.id = id;
				return el;
			};
			// Raised 14 px inside a two-line-high box: the accent of the Á goes past the top edge
			const top = make('p', 'overflow: hidden; line-height: 2', '');
			top.append(make('span', 'position: relative; top: -14px', 'ÁSTA-TOPPUR'));
			// A line box one em high: the clip takes the empty band of the font box above and
			// below the letters, and no letter
			const band = make('p', 'overflow: hidden; line-height: 1', 'Hamar');
			// 60 px past the left edge of a box that hides its overflow
			const left = make('p', 'overflow: hidden', '', 'stjorn-vinstri');
			left.append(make('span', 'position: relative; left: -60px', 'VINSTRI-KANTUR'));
			// A box that scrolls sideways cuts at its top like any clip, on the axis it hides...
			const scrollTop = make(
				'p',
				'overflow-x: auto; overflow-y: hidden; line-height: 2',
				'',
				'stjorn-skrun-toppur'
			);
			scrollTop.append(make('span', 'position: relative; top: -14px', 'ÁSTA-SKRUN'));
			// ...and before its start on the axis it scrolls, where no scroll reaches...
			const scrollStart = make(
				'p',
				'overflow-x: auto; overflow-y: hidden',
				'',
				'stjorn-skrun-upphaf'
			);
			scrollStart.append(make('span', 'position: relative; left: -60px', 'SKRUN-UPPHAF'));
			// ...but what it has scrolled out of sight is not cut: the reader can scroll back to it
			const scrolled = make(
				'p',
				'overflow-x: auto; white-space: nowrap',
				'Skrunað-burt '.repeat(40),
				'stjorn-skrunad'
			);
			// A box that scrolls up and down cuts before its start in the same way, at its top
			const scrollTopStart = make(
				'p',
				'overflow-x: hidden; overflow-y: auto; line-height: 2',
				'',
				'stjorn-y-upphaf'
			);
			scrollTopStart.append(make('span', 'position: relative; top: -14px', 'ÁSTA-YSKRUN'));
			// The first line again at opacity 0, as an equation's copy buttons are until hover: not
			// drawn, so not checked
			const faded = make(
				'div',
				'white-space: nowrap; opacity: 0',
				'Ósýnilegt-hlið '.repeat(40),
				'stjorn-ogegnsae'
			);
			article.prepend(
				make('div', 'white-space: nowrap', 'Stjórnlína-hlið '.repeat(40)),
				make('p', 'overflow: hidden; height: 4px', 'Stjórnlína-botn'),
				top,
				band,
				left,
				scrollTop,
				scrollStart,
				scrolled,
				scrollTopStart,
				faded
			);
			scrolled.scrollLeft = scrolled.scrollWidth;
			const range = document.createRange();
			range.selectNodeContents(band.firstChild!);
			return {
				bandAboveHamar: band.getBoundingClientRect().top - range.getBoundingClientRect().top,
				scrolledBy: scrolled.scrollLeft
			};
		});
		const { cuts } = await page.evaluate(findCutContent);
		const cutOf = (sample: string) => cuts.find((c) => c.sample.startsWith(sample));
		expect(cutOf('Stjórnlína-hlið')?.side).toBe('right');
		expect(cutOf('Stjórnlína-botn')?.side).toBe('bottom');
		expect(cutOf('ÁSTA-TOPPUR')?.side).toBe('top');
		expect(cutOf('VINSTRI-KANTUR')).toMatchObject({ side: 'left', by: 'p#stjorn-vinstri' });
		expect(cutOf('ÁSTA-SKRUN')).toMatchObject({ side: 'top', by: 'p#stjorn-skrun-toppur' });
		expect(cutOf('SKRUN-UPPHAF')).toMatchObject({ side: 'left', by: 'p#stjorn-skrun-upphaf' });
		expect(cutOf('ÁSTA-YSKRUN')).toMatchObject({ side: 'top', by: 'p#stjorn-y-upphaf' });
		// The nulls below mean something only if the same line, drawn, is cut (the first case
		// above), the clip really takes part of the font box, and the box really scrolled its
		// text past its left edge
		expect(cutOf('Ósýnilegt-hlið')).toBeUndefined();
		expect(bandAboveHamar, 'the clip takes part of the font box above "Hamar"').toBeGreaterThan(2);
		expect(cutOf('Hamar')).toBeUndefined();
		expect(scrolledBy, 'the box scrolled its text past its left edge').toBeGreaterThan(100);
		expect(cutOf('Skrunað-burt')).toBeUndefined();
	});

	test('at phone width, nothing in the book text is cut off', async ({ browser }) => {
		test.setTimeout(240000);
		const found: string[] = [];
		for (const url of MATHS_PAGES) {
			const page = await openReader(browser, url, PHONE);
			await revealAnswers(page);
			// Counterfactual: without the reading-area rules this page loses content, so the clean
			// result below is about the rules, not about a page with nothing to cut.
			const neutraliser = await page.addStyleTag({ content: NEUTRALISE });
			const without = await cutsOn(page, url);
			expect(
				without.length,
				`${url} has nothing to cut even without the reading-area rules`
			).toBeGreaterThan(0);
			await neutraliser.evaluate((el) => (el as ChildNode).remove());
			found.push(...(await cutsOn(page, url)));
			await page.context().close();
		}
		expect(found).toEqual([]);
	});

	test('at desktop width, nothing in the book text is cut off', async ({ browser }) => {
		test.setTimeout(240000);
		const found: string[] = [];
		for (const url of MATHS_PAGES) {
			const page = await openReader(browser, url, DESKTOP);
			await revealAnswers(page);
			found.push(...(await cutsOn(page, url)));
			await page.context().close();
		}
		expect(found).toEqual([]);
	});

	test('at desktop width in a narrow column, an equation in a list stays in reach', async ({
		browser
	}) => {
		test.setTimeout(240000);
		const found: string[] = [];
		let boxed = 0;
		let cutWhenCentred = 0;
		for (const url of LIST_EQUATION_PAGES) {
			for (const fontSize of ['medium', 'xlarge']) {
				const page = await openReader(browser, url, DESKTOP, { lineWidth: 'narrow', fontSize });
				await expect(page.locator('html')).toHaveAttribute('data-line-width', 'narrow');
				await settled(page, `font-size-${fontSize}`);
				const holdsOne = await page.evaluate(() =>
					[...document.querySelectorAll('div.reading-content article :is(ol, ul)')].some(
						(list) =>
							getComputedStyle(list).overflowX === 'auto' &&
							!!list.querySelector('.equation-wrapper')
					)
				);
				if (holdsOne) {
					boxed++;
					await revealAnswers(page);
					const recentre = await page.addStyleTag({ content: RECENTRE });
					cutWhenCentred += (await cutsOn(page, url)).length;
					await recentre.evaluate((el) => (el as ChildNode).remove());
					found.push(...(await cutsOn(page, `${url} (${fontSize}, narrow)`)));
				}
				await page.context().close();
			}
		}
		expect(boxed, 'no page has a list that scrolls and holds a display equation').toBeGreaterThan(
			0
		);
		// Counterfactual: centred, as app.css centres them outside a box, these equations are cut,
		// so the clean result below is about keeping them in the column
		expect(cutWhenCentred, 'centring the equations cuts nothing off').toBeGreaterThan(0);
		expect(found).toEqual([]);
	});

	test('paged, the page holding a wide formula cuts nothing off', async ({ browser }) => {
		// The paragraph holding the widest inline formula on a module section, found scrolled,
		// among those a reader sees without opening an answer
		let target: { url: string; id: string } | undefined;
		for (const url of MATHS_PAGES.filter(
			(u) => u.includes('/kafli/') && !/-exercises\/$/.test(u)
		)) {
			const scrolled = await openReader(browser, url, PHONE);
			const id = await scrolled.evaluate((wide) => {
				let best = { id: '', ex: 0 };
				for (const svg of document.querySelectorAll(
					'div.reading-content article p[id] span.math-inline svg'
				)) {
					const ex = parseFloat(svg.getAttribute('width') ?? '');
					const holder = svg.closest('p[id]');
					if (holder?.checkVisibility() && ex >= wide && ex > best.ex) best = { id: holder.id, ex };
				}
				return best.id;
			}, WIDE_EX);
			await scrolled.context().close();
			if (id) {
				target = { url, id };
				break;
			}
		}
		test.skip(!target, 'No module section has a paragraph with a wide inline formula');
		const { url, id } = target!;
		// The pager opens on the page that holds a deep link's element
		const page = await openReader(browser, `${url}?lestur=sidur#${id}`, PHONE, {
			readingMode: 'paged'
		});
		await expect(page.locator('[data-page-index]')).toBeAttached({
			timeout: 15000
		});
		await expect(page.locator(`[id="${id}"]`)).toBeVisible();
		expect(await cutsOn(page, `${url}#${id} paged`)).toEqual([]);
	});
});

test.describe('Reading area: a focus ring in a scroll box', () => {
	test.skip(RING_PAGES.length === 0, 'No synced page has something that takes focus in a box');

	test('keeps its left and right sides', async ({ browser }) => {
		test.setTimeout(420000);
		const found: string[] = [];
		let checked = 0;
		let inList = 0;
		let onExercises = 0;
		let cutWithoutRoom = 0;
		for (const url of RING_PAGES) {
			for (const viewport of [PHONE, DESKTOP]) {
				const page = await openReader(browser, url, viewport);
				await revealAnswers(page);
				expect(await setRoom(page, false), 'content.css gives the boxes no room').toBeGreaterThan(0);
				cutWithoutRoom += (await page.evaluate(findRingCuts)).cuts.length;
				await setRoom(page, true);
				const rings = await page.evaluate(findRingCuts);
				expect(rings.drawn, `${url}: a focused element drew no ring`).toBe(rings.checked);
				checked += rings.checked;
				inList += (rings.inBox.ol ?? 0) + (rings.inBox.ul ?? 0);
				if (RING_EXERCISES.includes(url) && viewport === PHONE) onExercises += rings.checked;
				found.push(
					...rings.cuts.map(
						(c) => `${url} (${viewport.width}px): ${c.what} cut ${c.px}px at the ${c.side} by ${c.by}`
					)
				);
				await page.context().close();
			}
		}
		expect(checked, 'no box holds anything that takes focus').toBeGreaterThan(0);
		expect(inList, 'no list box holds anything that takes focus').toBeGreaterThan(0);
		if (RING_EXERCISES.length)
			expect(onExercises, 'the exercises page has nothing that takes focus in a box at phone width').toBeGreaterThan(0);
		// Counterfactual: without the room these rings are cut at the side, so the clean result
		// below is about the room
		expect(cutWithoutRoom, 'without the room no ring is cut at the side').toBeGreaterThan(0);
		expect(found).toEqual([]);
	});

	test('the room for it moves no text, except in a caption in an example, where the text moves in by it', async ({
		browser
	}) => {
		test.setTimeout(480000);
		const moved: string[] = [];
		const wrong: string[] = [];
		const roomed = new Set<string>();
		const inExamples: Record<string, number> = {};
		let exampleLists = 0;
		const px = (sides: number[]) => sides.map((v) => v.toFixed(1)).join('/');
		const off = (a: number, b: number) => Math.abs(a - b) > 0.5;
		for (const url of ROOM_PAGES) {
			for (const viewport of [PHONE, DESKTOP]) {
				const page = await openReader(browser, url, viewport);
				await revealAnswers(page);
				const withRoom = await page.evaluate(textLayout);
				expect(await setRoom(page, false), 'content.css gives the boxes no room').toBeGreaterThan(0);
				const withoutRoom = await page.evaluate(textLayout);
				await setRoom(page, true);
				// A page whose boxes all keep their own padding (notes, examples) has no room to take
				// out; across the pages, some must, or an unmoved text below would mean nothing
				if (withRoom.padding.some((sides, i) => sides !== withoutRoom.padding[i])) roomed.add(url);
				const where = `${url} (${viewport.width}px)`;

				// Inside an example, which has no side padding of its own: the box keeps its edges, so
				// it clips inside the example's border, and its text moves in by the room
				const boxes = withRoom.exampleBoxes;
				exampleLists += withRoom.exampleLists;
				expect(withoutRoom.exampleBoxes.length, `${where}: the boxes in examples differ`).toBe(boxes.length);
				boxes.forEach((box, i) => {
					const bare = withoutRoom.exampleBoxes[i];
					const room = [box.padding[0] - bare.padding[0], box.padding[1] - bare.padding[1]];
					const name = `${where}: ${box.what}`;
					inExamples[box.tag] = (inExamples[box.tag] ?? 0) + 1;
					if (room[0] + room[1] <= 0) wrong.push(`${name} has no room`);
					if (off(box.border[0], bare.border[0]) || off(box.border[1], bare.border[1]))
						wrong.push(`${name}: its edges moved from ${px(bare.border)} to ${px(box.border)}`);
					if (off(box.content[0], bare.content[0] + room[0]) || off(box.content[1], bare.content[1] - room[1]))
						wrong.push(
							`${name}: its text, at ${px(bare.content)}, moved to ${px(box.content)}, not in by the room (${px(room)})`
						);
					if (box.clip[0] < box.example[0] - 0.5 || box.clip[1] > box.example[1] + 0.5)
						wrong.push(`${name}: it clips at ${px(box.clip)}, past the example's padding edge at ${px(box.example)}`);
				});

				// Elsewhere no text moves, but for the lines a box in an example re-wrapped, which move
				// what follows it down by its change in height
				const outside = withRoom.runs.filter((run) => run.inExample < 0);
				const bareOutside = withoutRoom.runs.filter((run) => run.inExample < 0);
				expect(bareOutside.length, `${where}: lines broke differently`).toBe(outside.length);
				outside.forEach((run, i) => {
					const bare = bareOutside[i];
					const down = boxes.reduce((sum, box, j) => {
						const b = withoutRoom.exampleBoxes[j];
						return b.bottom <= bare.box[1] + 0.5 ? sum + (box.bottom - box.top) - (b.bottom - b.top) : sum;
					}, 0);
					const by = Math.max(...run.box.map((v, k) => Math.abs(v - bare.box[k] - (k % 2 ? down : 0))));
					if (by > 0.5) moved.push(`${where}: "${run.sample}" moved ${by.toFixed(1)}px`);
				});
				await page.context().close();
			}
		}
		expect(roomed.size, 'no page has a box with room to take out').toBeGreaterThan(0);
		expect(inExamples.figcaption ?? 0, 'no caption in an example was measured').toBeGreaterThan(0);
		// These lists are among the text that must not have moved: their room is their own padding
		expect(exampleLists, 'no list in an example is a box').toBeGreaterThan(0);
		expect(wrong).toEqual([]);
		expect(moved).toEqual([]);
	});
});

test.describe('Reading area: chapter-end tables', () => {
	const tableCount = (html: string) => html.split('<table').length - 1;
	const TABLE_PAGES = [
		...chapterEndPagesScored('exercises', tableCount, 20),
		...chapterEndPagesScored('answer-key', tableCount, 20),
		...chapterEndPagesScored('summary', tableCount, 20)
	];
	/** Takes back content.css's rule for these tables: no scroll box, as before. */
	const UNBOX = `div.reading-content article.chapter-resource table {
  display: table !important; overflow: visible !important; }`;
	test.skip(TABLE_PAGES.length === 0, 'No synced chapter-end page has a table');

	test('above phone width, a table too wide for the column scrolls instead of being cut off', async ({
		browser
	}) => {
		test.setTimeout(360000);
		const found: string[] = [];
		const cutWithoutRule: Record<string, number> = {};
		// Above 640px, where app.css's phone rule stops: just above it at the default settings, and
		// where the chosen face and the text size make them wider than the column
		const SETTINGS = [
			{ width: 641, lineWidth: 'medium', xlargeOpenDyslexic: false },
			{ width: 1024, lineWidth: 'medium', xlargeOpenDyslexic: true },
			{ width: 1280, lineWidth: 'narrow', xlargeOpenDyslexic: true }
		];
		for (const { width, lineWidth, xlargeOpenDyslexic } of SETTINGS) {
			const setting = `${width}px, ${xlargeOpenDyslexic ? 'xlarge OpenDyslexic' : 'default size and face'}, ${lineWidth}`;
			cutWithoutRule[setting] = 0;
			for (const url of TABLE_PAGES) {
				const page = await openReader(
					browser,
					url,
					{ width, height: 900 },
					xlargeOpenDyslexic ? { fontSize: 'xlarge', fontFamily: 'opendyslexic', lineWidth } : { lineWidth }
				);
				if (xlargeOpenDyslexic) await settled(page, 'font-size-xlarge', 'font-opendyslexic');
				await expect(page.locator('html')).toHaveAttribute('data-line-width', lineWidth);
				const unbox = await page.addStyleTag({ content: UNBOX });
				cutWithoutRule[setting] += (await cutsOn(page, url)).length;
				await unbox.evaluate((el) => (el as ChildNode).remove());
				found.push(...(await cutsOn(page, `${url} (${setting})`)));
				await page.context().close();
			}
		}
		// Counterfactual, for each setting: without the rule these pages lose table text there, so the
		// clean result below is about the rule at each of them
		for (const [setting, cuts] of Object.entries(cutWithoutRule))
			expect(cuts, `${setting}: no table is cut even without the rule`).toBeGreaterThan(0);
		expect(found).toEqual([]);
	});
});

test.describe('Reading area: the reader settings reach every page', () => {
	const exercises = chapterEndPagesScored(
		'exercises',
		(html) => (html.includes('<table') ? 1 : 0),
		1
	)[0];
	const answerKey = chapterEndPagesScored(
		'answer-key',
		(html) => html.split('class="answer-entry"').length - 1,
		1
	)[0];
	const tables = sectionsScored(
		(html) =>
			/<th\b/.test(html) && html.includes('<caption') && html.includes('<figcaption') ? 1 : 0,
		1
	)[0];
	/** A chapter-end figure caption: app.css sizes those, content.css the module ones. */
	const endFigcaption = chapterEndPagesScored(
		'exercises',
		(html) => (html.includes('<figcaption') ? 1 : 0),
		1
	)[0];
	const drawings = chapterEndPagesScored(
		'answer-key',
		(html) => html.split('class="media-inline').length - 1,
		1
	)[0];
	const sectionDrawings = sectionsScored(
		(html) => html.split('class="media-inline').length - 1,
		1
	)[0];

	/**
	 * Many drawings are black line art on a transparent ground, so they show whatever they sit on;
	 * others bring their own ground. For each image the selector finds: the share of its picture that
	 * is see-through (drawn in a canvas at its own size; lazy images are loaded for it), and the
	 * nearest background behind it: its colour, and its contrast with black
	 */
	const seeThroughGrounds = (page: Page, selector: string) =>
		page.evaluate(async (sel) => {
			const channel = (c: number) => {
				const s = c / 255;
				return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
			};
			const clearShare = async (img: HTMLImageElement) => {
				const probe = new Image();
				probe.src = img.src;
				try {
					await probe.decode();
				} catch {
					return 0;
				}
				const w = probe.naturalWidth || 300;
				const h = probe.naturalHeight || 150;
				const canvas = document.createElement('canvas');
				canvas.width = w;
				canvas.height = h;
				const ctx = canvas.getContext('2d')!;
				ctx.drawImage(probe, 0, 0, w, h);
				const data = ctx.getImageData(0, 0, w, h).data;
				let clear = 0;
				for (let i = 3; i < data.length; i += 4) if (data[i] < 16) clear++;
				return clear / (w * h);
			};
			const contrast = (img: Element) => {
				for (let el: Element | null = img; el; el = el.parentElement) {
					const [r, g, b, a = 1] = (
						getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? []
					).map(Number);
					if (a > 0) {
						const lum = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
						return (lum + 0.05) / 0.05;
					}
				}
				return 1;
			};
			const ground = (img: Element) => {
				for (let el: Element | null = img; el; el = el.parentElement) {
					const colour = getComputedStyle(el).backgroundColor;
					const [, , , a = 1] = (colour.match(/[\d.]+/g) ?? []).map(Number);
					if (a > 0) return colour;
				}
				return 'none';
			};
			const images = [...document.querySelectorAll<HTMLImageElement>(sel)];
			const all = await Promise.all(
				images.map(async (img) => ({
					src: img.getAttribute('src'),
					clear: await clearShare(img),
					contrast: contrast(img),
					ground: ground(img)
				}))
			);
			// Line art on a transparent ground is three quarters see-through or more; a drawing with its
			// own ground, less than a tenth
			return all.filter((g) => g.clear >= 0.3);
		}, selector);

	for (const fontFamily of ['serif', 'sans', 'opendyslexic'] as const) {
		test(`chapter-end pages use the chosen face (${fontFamily})`, async ({ browser }) => {
			const urls = [exercises, answerKey].filter(Boolean);
			test.skip(urls.length === 0, 'No synced exercises or answer-key page');
			for (const url of urls) {
				const page = await openReader(browser, url, DESKTOP, { fontFamily });
				await settled(page, `font-${fontFamily}`);
				const faces = await page.evaluate(() => {
					const first = (list: string) =>
						list.split(',')[0].replace(/["']/g, '').trim().toLowerCase();
					const article = document.querySelector('div.reading-content article.chapter-resource')!;
					const root = document.querySelector('#main-content')!.closest('.min-h-screen')!;
					return {
						article: first(getComputedStyle(article).fontFamily),
						chosen: first(getComputedStyle(root).getPropertyValue('--font-family-base'))
					};
				});
				expect(faces.article, url).toBe(faces.chosen);
				await page.context().close();
			}
		});
	}

	test('table and caption text grows with the text size, as body text does', async ({
		browser
	}) => {
		const urls = [...new Set([tables, exercises, endFigcaption].filter(Boolean))];
		test.skip(urls.length === 0, 'No synced page with a table');
		const sizes = async (url: string, fontSize: string) => {
			const page = await openReader(browser, url, PHONE, { fontSize });
			await settled(page, `font-size-${fontSize}`);
			const px = await page.evaluate(() => {
				const size = (sel: string) => {
					const el = document.querySelector(`div.reading-content article ${sel}`);
					return el ? parseFloat(getComputedStyle(el).fontSize) : null;
				};
				return {
					body: size('main p'),
					td: size('table td'),
					th: size('table th'),
					caption: size('table caption'),
					figcaption: size('figure figcaption')
				};
			});
			await page.context().close();
			return px;
		};
		for (const url of urls) {
			const medium = await sizes(url, 'medium');
			const xlarge = await sizes(url, 'xlarge');
			const growth = xlarge.body! / medium.body!;
			expect(growth, `${url}: body text did not grow`).toBeGreaterThan(1.1);
			for (const part of ['td', 'th', 'caption', 'figcaption'] as const) {
				if (medium[part] === null) continue;
				expect(
					xlarge[part]! / medium[part]!,
					`${url}: ${part} ${medium[part]}px -> ${xlarge[part]}px`
				).toBeCloseTo(growth, 2);
			}
		}
	});

	test('answer-key boxes are readable in the dark theme', async ({ browser }) => {
		test.skip(!answerKey, 'No synced answer-key page');
		const page = await openReader(browser, answerKey, PHONE, { theme: 'dark' });
		await expect(page.locator('html')).toHaveClass(/(^|\s)dark(\s|$)/);
		expect(await textContrast(page, 'div.reading-content .answer-entry p')).toBeGreaterThanOrEqual(
			4.5
		);
	});

	test('answer-key drawings stay visible in the dark theme', async ({ browser }) => {
		test.skip(!drawings, 'No synced answer key has a drawing');
		const page = await openReader(browser, drawings, PHONE, { theme: 'dark' });
		await expect(page.locator('html')).toHaveClass(/(^|\s)dark(\s|$)/);
		// The nearest background behind each see-through one must set black off by WCAG's 3:1 for
		// graphics
		const grounds = await seeThroughGrounds(
			page,
			'div.reading-content .answer-entry .media-inline img'
		);
		expect(grounds.length, 'the page has no see-through drawing in an answer').toBeGreaterThan(0);
		expect(grounds.filter((g) => g.contrast < 3)).toEqual([]);
	});

	// fix/reader-print-and-layout: the card was the answer keys' alone, so the see-through drawings
	// between paragraphs (98 of the 270 inline images outside figures and answer keys, on 32 pages)
	// put black ink on the dark page. The page has the most inline images; the browser decides which
	// of them are see-through
	test('drawings between paragraphs stay visible in the dark theme', async ({ browser }) => {
		test.skip(!sectionDrawings, 'No synced section has a drawing between paragraphs');
		const page = await openReader(browser, sectionDrawings, PHONE, { theme: 'dark' });
		await expect(page.locator('html')).toHaveClass(/(^|\s)dark(\s|$)/);
		const grounds = await seeThroughGrounds(
			page,
			'div.reading-content article .media-inline img'
		);
		expect(grounds.length, 'the page has no see-through drawing between paragraphs').toBeGreaterThan(
			0
		);
		expect(grounds.filter((g) => g.contrast < 3)).toEqual([]);
	});

	// fix/reader-print-and-layout: figures and drawings are drawn for a white page, and some use white
	// as if it were the paper (white boxes behind molecules, white haloes around spheres), which the
	// warm page and the notes' grounds showed as white shapes. The page has see-through ones of both
	// kinds, two of the figures in a note
	for (const [kind, selector] of [
		['figures', 'div.reading-content article figure img'],
		['drawings between paragraphs', 'div.reading-content article .media-inline img']
	] as const) {
		test(`see-through ${kind} sit on white in the light theme`, async ({ browser }) => {
			test.skip(!sectionDrawings, 'No synced section has a drawing between paragraphs');
			const page = await openReader(browser, sectionDrawings, PHONE, { theme: 'light' });
			await expect(page.locator('html')).not.toHaveClass(/(^|\s)dark(\s|$)/);
			const grounds = await seeThroughGrounds(page, selector);
			expect(grounds.length, `the page has no see-through ${kind}`).toBeGreaterThan(0);
			expect(grounds.filter((g) => g.ground !== 'rgb(255, 255, 255)')).toEqual([]);
		});
	}
});

// fix/reader-print-and-layout: the answer-key route wrapped ContentRenderer, which is the reading
// area (div.reading-content), in a second one, so the reading area's padding counted twice: the
// text column was 32px narrower than any other page's on a phone, 48px on a desktop
test.describe('Reading area: the answer key has the column every other page has', () => {
	const answerKey = chapterEndPagesScored(
		'answer-key',
		(html) => html.split('class="answer-entry"').length - 1,
		1
	)[0];
	const exercises = chapterEndPagesScored('exercises', mathsCount, 1)[0];

	for (const [label, viewport] of [
		['phone', PHONE],
		['desktop', DESKTOP]
	] as const) {
		test(`${label}: the answer key's text column is as wide as an exercises page's`, async ({
			browser
		}) => {
			test.skip(!answerKey || !exercises, 'No synced answer key or exercises page');
			const widths: number[] = [];
			for (const url of [answerKey, exercises]) {
				const page = await openReader(browser, url, viewport);
				widths.push(
					await page
						.locator('div.reading-content article')
						.first()
						.evaluate((a) => a.getBoundingClientRect().width)
				);
				await page.context().close();
			}
			expect(widths[0], `${answerKey} against ${exercises}`).toBe(widths[1]);
		});
	}
});
