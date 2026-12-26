/**
 * Arriving at a section with a '#': a link from another page, a shared address, an equation's
 * copied link. The target is shown from its first line under the header when it is taller than
 * the room between the header and the corner controls, and in the middle of the window when it
 * fits. Until 2026-12-26 every target was centred, so one that did not fit lost its top: a
 * worked example its title, a sub-section its heading and half its text. And a font that came
 * in during the scroll moved the target out from under it: §6.2's Dæmi 6.4 by 715 px on a phone.
 */
import { test, expect, type Page } from '@playwright/test';
import { sectionsContaining } from './helpers/content-fixtures';
import { seedSettings } from './helpers/seedSettings';

const [SECTION] = sectionsContaining('class="example"', 1);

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
