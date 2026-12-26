/**
 * Arriving at a section with a '#': a link from another page, a shared address, an equation's
 * copied link. The target is shown from its first line under the header when it is taller than
 * the room between the header and the corner controls, and in the middle of the window when it
 * fits. Until 2026-12-26 every target was centred, so one that did not fit lost its top: a
 * worked example its title, a sub-section its heading and half its text. And a font that came
 * in during the scroll moved the target out from under it: §6.2's Dæmi 6.4 by 715 px on a phone.
 *
 * In page mode the pager opens the target's page and scrolls, and nothing else may: a smooth
 * scroll still moving when the pager jumped to its page carried the page past it, by hundreds
 * of pixels, up or down.
 */
import { test, expect, type Page } from '@playwright/test';
import { PAGE_BUDGET } from '../src/lib/utils/pager';
import { sectionsContaining } from './helpers/content-fixtures';
import { seedSettings } from './helpers/seedSettings';

// No trace, for the late-fonts test in page mode: while Playwright records one, a smooth scroll
// seldom carries past the pager's jump, and the test passes with the fault in (4 of 6 runs even
// without the trace's screenshots; 0 of 6 with no trace)
test.use({ trace: 'off' });

const [SECTION, OTHER] = sectionsContaining('class="example"', 2);

const WINDOWS = [
	['a phone', { width: 390, height: 664 }],
	['a desktop', { width: 1280, height: 720 }]
] as const;

interface Placed {
	top: number;
	bottom: number;
	/** The header's lower edge, and the top of the bottom corner controls' strip */
	from: number;
	to: number;
}

/** The first element matching `selector` with an id and more than a window of page below it, by whether it fits */
async function pickTarget(page: Page, selector: string, fits: boolean): Promise<string | null> {
	await page.goto(SECTION);
	await expect(page.locator('.reading-content')).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	return page.evaluate(
		({ selector, fits }) => {
			const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(document.documentElement);
			const room = innerHeight - parseFloat(scrollPaddingTop) - parseFloat(scrollPaddingBottom);
			const found = [...document.querySelectorAll<HTMLElement>(selector)].find((el) => {
				const { top, bottom, height } = el.getBoundingClientRect();
				const reachable = top > innerHeight && bottom + innerHeight < document.documentElement.scrollHeight;
				// Not within 40 px of the limit, where a font's rounding would decide
				return el.id && reachable && (fits ? height > 0 && height < room - 40 : height > room + 40);
			});
			return found?.id ?? null;
		},
		{ selector: `.reading-content ${selector}`, fits }
	);
}

/** Opens the section at #id as a new page load and says where the target stands once scrolled to */
async function arriveAt(page: Page, id: string): Promise<Placed> {
	await page.goto('about:blank'); // the same address with another '#' would load nothing
	await page.goto(`${SECTION}#${id}`);
	// The highlight goes on with the scroll, which 'reduce' makes a jump
	await expect(page.locator('.answer-link-highlight')).toHaveAttribute('id', id);
	return page.evaluate((id) => {
		const { top, bottom } = document.getElementById(id)!.getBoundingClientRect();
		const from = document.querySelector('header')!.getBoundingClientRect().bottom;
		return { top, bottom, from, to: innerHeight - parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) };
	}, id);
}

/** Where the target's top stands once the page has stood still for half a second */
async function restingTop(page: Page, id: string): Promise<number> {
	return page.evaluate(async (id) => {
		const top = () => document.getElementById(id)!.getBoundingClientRect().top;
		let [last, still] = [top(), 0];
		while (still < 5) {
			await new Promise((resolve) => setTimeout(resolve, 100));
			const now = top();
			still = now === last ? still + 1 : 0;
			last = now;
		}
		return last;
	}, id);
}

for (const [name, viewport] of WINDOWS) {
	test(`Fonts that arrive during the scroll do not move the target away, on ${name}`, async ({ browser }) => {
		test.skip(!SECTION, 'No synced section has a worked example');
		const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
		await seedSettings(context, { readingMode: 'scrolled' });
		const page = await context.newPage();
		const id = await pickTarget(page, 'aside.example', false);
		test.skip(!id, `No example in ${SECTION} is taller than this window`);

		// The fonts wait until the scroll, smooth here, has begun
		let release = () => {};
		const begun = new Promise<void>((resolve) => (release = resolve));
		await page.route('**/*.woff2', async (route) => {
			await begun;
			await route.continue();
		});
		await page.goto('about:blank');
		await page.goto(`${SECTION}#${id}`, { waitUntil: 'commit' }); // 'load' waits for the fonts
		await expect(page.locator('.answer-link-highlight')).toHaveAttribute('id', id!);
		const before = await page.evaluate((id) => document.getElementById(id)!.getBoundingClientRect().top + scrollY, id!);
		release();
		await page.evaluate(() => document.fonts.ready);
		const top = await restingTop(page, id!);
		const after = await page.evaluate((id) => document.getElementById(id)!.getBoundingClientRect().top + scrollY, id!);
		expect(Math.abs(after - before), 'the control: the fonts moved the target').toBeGreaterThan(60);
		expect(top, 'below the header').toBeGreaterThanOrEqual(56);
		expect(top, 'and near it').toBeLessThan(56 + 60);
		await context.close();
	});

	test.describe(`A link to a place in a section, on ${name}`, () => {
		test.skip(!SECTION, 'No synced section has a worked example');
		test.use({ viewport, contextOptions: { reducedMotion: 'reduce' }, serviceWorkers: 'block' });
		// Scrolled, whatever mode the run seeds: the pager opens the target's page itself
		test.beforeEach(({ page }) => seedSettings(page, { readingMode: 'scrolled' }));

		for (const [what, selector] of [
			['a worked example', 'aside.example'],
			['a sub-section', 'section']
		] as const) {
			test(`${what} taller than the window opens at its first line`, async ({ page }) => {
				const id = await pickTarget(page, selector, false);
				test.skip(!id, `No ${selector} in ${SECTION} is taller than this window`);
				const { top, from } = await arriveAt(page, id!);
				expect(top, 'below the header').toBeGreaterThanOrEqual(from);
				expect(top, 'and near it').toBeLessThan(from + 60);
			});
		}

		test('a target that fits is whole, in the middle', async ({ page }) => {
			const id = await pickTarget(page, 'figure, .equation, p', true);
			test.skip(!id, `Nothing in ${SECTION} fits this window`);
			const { top, bottom, from, to } = await arriveAt(page, id!);
			expect(top, 'below the header').toBeGreaterThanOrEqual(from);
			expect(bottom, 'above the corner controls').toBeLessThanOrEqual(to);
			expect(Math.abs((top + bottom) / 2 - viewport.height / 2), 'centred').toBeLessThan(5);
		});
	});
}

/** Opens the address in page mode for this visit: the link's mode outranks the seeded one */
const PAGED = '?lestur=sidur';
/** A worked example that starts its page: one right after a heading shares the heading's page */
const OPENING_EXAMPLE = ':not(h2, h3, h4) + aside.example';

/** Waits until the pager shows its page, and for the page to stand still */
async function pagerSettled(page: Page, id: string): Promise<number> {
	await expect(page.locator('[data-paged-section]')).toHaveAttribute('data-paged-section', /^(ready|end)$/, { timeout: 15000 });
	return restingTop(page, id);
}

/** How far the page's top stands from where a page turn puts it, under the header */
async function offPageTop(page: Page): Promise<number> {
	return page.evaluate((gap) => {
		const top = document.querySelector('[data-paged-section]')!.getBoundingClientRect().top;
		return top - document.querySelector('header')!.getBoundingClientRect().bottom - gap;
	}, PAGE_BUDGET.headerGap);
}

for (const [name, viewport] of WINDOWS) {
	test.describe(`In page mode, a link to a place in a section, on ${name}`, () => {
		test.skip(!SECTION, 'No synced section has a worked example');
		test.use({ viewport, serviceWorkers: 'block' }); // motion on: it is a smooth scroll that did the harm
		// Scrolled, so that pickTarget sees the whole section; each arrival pages by its address
		test.beforeEach(({ page }) => seedSettings(page, { readingMode: 'scrolled' }));

		test('opens at the top of its page when the fonts arrive late', async ({ page }) => {
			const id = await pickTarget(page, OPENING_EXAMPLE, false);
			test.skip(!id, `No example in ${SECTION} is taller than this window`);

			// The pager waits for the fonts. They come once a scroll is well under way, or, when
			// nothing scrolls (as it should be), after long enough for one to have been
			let release = () => {};
			const underWay = new Promise<void>((resolve) => (release = resolve));
			await page.route('**/*.woff2', async (route) => {
				await underWay;
				await route.continue();
			});
			await page.goto('about:blank');
			await page.goto(`${SECTION}${PAGED}#${id}`, { waitUntil: 'commit' }); // 'load' waits for the fonts
			// Watched in the page, frame by frame: a scroll lasts well under a second, and one that
			// has slowed down carries the page nowhere. The highlight goes on as the scroll would start
			await page.waitForFunction(() => {
				const seen = window as unknown as { highlightedAt?: number };
				if (document.querySelector('.answer-link-highlight')) seen.highlightedAt ??= performance.now();
				return scrollY > 300 || performance.now() - (seen.highlightedAt ?? Infinity) > 1000;
			});
			release();

			const top = await pagerSettled(page, id!);
			expect(Math.abs(await offPageTop(page)), 'the page stands where a turn puts it').toBeLessThanOrEqual(2);
			expect(top, 'the target begins below the header').toBeGreaterThanOrEqual(56);
			expect(top, 'and in the upper half of the window').toBeLessThan(viewport.height / 2);
		});

		test('opens there from another section too, without a page load', async ({ page }) => {
			const id = await pickTarget(page, OPENING_EXAMPLE, false);
			test.skip(!id, `No example in ${SECTION} is taller than this window`);
			test.skip(!OTHER, 'Only one synced section has a worked example');
			await page.goto(OTHER + PAGED);
			await expect(page.locator('nav.paged-nav')).toBeVisible({ timeout: 15000 });
			await page.evaluate((href) => {
				(window as unknown as { sameDocument: boolean }).sameDocument = true;
				const link = document.createElement('a');
				link.href = href;
				document.querySelector('main')!.append(link);
				link.click();
			}, `${SECTION}#${id}`);
			await expect(page.locator(`[id="${id}"]`)).toBeAttached({ timeout: 15000 });
			await pagerSettled(page, id!);
			expect(await page.evaluate(() => 'sameDocument' in window), 'the control: no page load').toBe(true);
			expect(Math.abs(await offPageTop(page)), 'the page stands where a turn puts it').toBeLessThanOrEqual(2);
		});
	});
}

test('In page mode, a target low on a page taller than the window comes into view', async ({ browser }) => {
	test.setTimeout(120000);
	// A short window, where most worked examples run past its bottom
	const context = await browser.newContext({ viewport: { width: 390, height: 500 }, serviceWorkers: 'block' });
	await seedSettings(context, { readingMode: 'scrolled' });
	const page = await context.newPage();
	for (const url of sectionsContaining('class="example"', 4)) {
		await page.goto(url);
		await expect(page.locator('.reading-content article')).toBeVisible();
		await page.evaluate(() => document.fonts.ready);
		const ids = await page.evaluate(() =>
			[...document.querySelectorAll<HTMLElement>('.reading-content aside.example')].flatMap((example) => {
				const { top } = example.getBoundingClientRect();
				const low = [...example.querySelectorAll<HTMLElement>('p[id]')].filter(
					(p) => p.getBoundingClientRect().top - top > innerHeight
				);
				return low.length ? [low[0].id, low.at(-1)!.id] : [];
			})
		);
		for (const id of ids.slice(0, 6)) {
			await page.goto('about:blank');
			await page.goto(`${url}${PAGED}#${id}`);
			await pagerSettled(page, id);
			const { top, below, bar } = await page.evaluate((id) => {
				const target = document.getElementById(id)!.getBoundingClientRect();
				const content = document.querySelector('[data-paged-section]')!.getBoundingClientRect();
				const header = document.querySelector('header')!.getBoundingClientRect().bottom;
				return {
					top: target.top - header,
					below: target.top - content.top,
					bar: document.querySelector('nav.paged-nav')!.getBoundingClientRect().top - header
				};
			}, id);
			if (below < 500) continue; // in view with the page at its top: says nothing
			expect(top, `${id} below the header`).toBeGreaterThanOrEqual(0);
			expect(top, `${id} above the pager's bar`).toBeLessThan(bar);
			await context.close();
			return;
		}
	}
	await context.close();
	test.skip(true, 'No paragraph stands a window down its page');
});
