/**
 * The reading area: nothing in the book text is cut off, and the reader's settings reach the
 * chapter-end pages, tables and captions (fix/reading-area-overflow-and-settings, 2026-12-09).
 *
 * Each test here fails without the fix it guards: on main, or, for the equation in a list, with
 * the first version of these rules, which let a centred equation hang past a list's left edge.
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
		// The drawings are black line art on a transparent ground, so they show whatever they sit
		// on: the nearest background behind each one must set black off by WCAG's 3:1 for graphics
		const grounds = await page.evaluate(() => {
			const channel = (c: number) => {
				const s = c / 255;
				return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
			};
			return [
				...document.querySelectorAll('div.reading-content .answer-entry .media-inline img')
			].map((img) => {
				for (let el: Element | null = img; el; el = el.parentElement) {
					const [r, g, b, a = 1] = (
						getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? []
					).map(Number);
					if (a > 0) {
						const lum = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
						return { src: img.getAttribute('src'), contrast: (lum + 0.05) / 0.05 };
					}
				}
				return { src: img.getAttribute('src'), contrast: 1 };
			});
		});
		expect(grounds.length, 'the page has no drawing in an answer').toBeGreaterThan(0);
		expect(grounds.filter((g) => g.contrast < 3)).toEqual([]);
	});
});
