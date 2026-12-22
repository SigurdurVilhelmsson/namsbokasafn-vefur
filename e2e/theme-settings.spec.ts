/**
 * Theme & Settings Persistence Tests
 * Tests: theme toggle, dark mode persistence across page reload, font settings
 */

import { test, expect, type Page } from '@playwright/test';
import { firstAnswerKeyPage, firstModuleSection, publishedBook } from './helpers/content-fixtures';

test.describe('Theme Toggle', () => {
	test('should toggle dark mode on landing page', async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('heading', { name: /Námsbækur/i })).toBeVisible({
			timeout: 15000
		});

		// Initially should be light mode (no 'dark' class on html)
		const isDarkInitially = await page.evaluate(() =>
			document.documentElement.classList.contains('dark')
		);
		expect(isDarkInitially).toBe(false);

		// Click theme toggle
		const themeToggle = page.locator('button.theme-toggle');
		await expect(themeToggle).toBeVisible();
		await themeToggle.click();

		// Should now be dark mode
		const isDarkAfterToggle = await page.evaluate(() =>
			document.documentElement.classList.contains('dark')
		);
		expect(isDarkAfterToggle).toBe(true);
	});

	test('should persist theme across page reload', async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('heading', { name: /Námsbækur/i })).toBeVisible({
			timeout: 15000
		});

		// Toggle to dark mode
		const themeToggle = page.locator('button.theme-toggle');
		await themeToggle.click();

		// Verify dark class is set
		await expect(page.locator('html.dark')).toBeAttached();

		// Verify localStorage was updated
		const storedSettings = await page.evaluate(() =>
			localStorage.getItem('namsbokasafn:settings')
		);
		expect(storedSettings).toBeTruthy();
		const parsed = JSON.parse(storedSettings!);
		expect(parsed.theme).toBe('dark');

		// Reload the page
		await page.reload();
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('heading', { name: /Námsbækur/i })).toBeVisible({
			timeout: 15000
		});

		// Should still be dark mode after reload
		const isDarkAfterReload = await page.evaluate(() =>
			document.documentElement.classList.contains('dark')
		);
		expect(isDarkAfterReload).toBe(true);
	});

	test('should persist theme when navigating between pages', async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('heading', { name: /Námsbækur/i })).toBeVisible({
			timeout: 15000
		});

		// Toggle to dark mode
		const themeToggle = page.locator('button.theme-toggle');
		await themeToggle.click();
		await expect(page.locator('html.dark')).toBeAttached();

		// Navigate to a book
		const bookLink = page.getByRole('link', { name: /Efnafræði/i }).first();
		if (await bookLink.isVisible({ timeout: 5000 }).catch(() => false)) {
			await bookLink.click();
			await page.waitForLoadState('networkidle');

			// Dark mode should persist on book page
			const isDark = await page.evaluate(() =>
				document.documentElement.classList.contains('dark')
			);
			expect(isDark).toBe(true);
		}
	});

	test('should have accessible theme toggle button', async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('heading', { name: /Námsbækur/i })).toBeVisible({
			timeout: 15000
		});

		const themeToggle = page.locator('button[aria-label="Skipta um þema"]');
		await expect(themeToggle).toBeVisible();
		await expect(themeToggle).toBeEnabled();
	});
});

test.describe('Settings Persistence', () => {
	// The settings seam (S6.1, D02): a fresh profile stores the version and the profile-age
	// marker, and no setting until the reader chooses one
	test('a fresh visit stores only the marker', async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('heading', { name: /Námsbækur/i })).toBeVisible({
			timeout: 15000
		});

		const stored = await page.evaluate(() => localStorage.getItem('namsbokasafn:settings'));
		expect(stored).toBe('{"_version":1,"_born":1}');
	});

	test("a profile saved before the seam keeps its values, and the reader's next choice adds only itself", async ({
		page
	}) => {
		const legacy = {
			theme: 'dark',
			fontSize: 'large',
			fontFamily: 'serif',
			lineHeight: 'normal',
			lineWidth: 'medium',
			sidebarOpen: false,
			shortcutPreferences: {},
			bionicReading: false,
			glossaryHighlighting: true,
			showTermEnglish: true
		};
		await page.addInitScript((value) => {
			if (!sessionStorage.getItem('seeded')) {
				localStorage.setItem('namsbokasafn:settings', value);
				sessionStorage.setItem('seeded', '1');
			}
		}, JSON.stringify(legacy));
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await expect(page.locator('html.dark')).toBeAttached();

		await page.locator('button.theme-toggle').click();
		await expect(page.locator('html.dark')).not.toBeAttached();
		const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('namsbokasafn:settings') || '{}'));
		expect(stored).toEqual({ _version: 1, _born: 0, ...legacy, theme: 'light' });
	});

	test('should have default light theme on fresh visit', async ({ page }) => {
		// Clear storage before navigating
		await page.goto('/');
		await page.evaluate(() => localStorage.clear());
		await page.reload();
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('heading', { name: /Námsbækur/i })).toBeVisible({
			timeout: 15000
		});

		const isDark = await page.evaluate(() =>
			document.documentElement.classList.contains('dark')
		);
		expect(isDark).toBe(false);
	});
});

const SECTION = (() => {
	const book = publishedBook();
	return book ? firstModuleSection(book) : null;
})();

/** A page whose book layout, with its default width class, is prerendered */
const ANSWER_KEY = (() => {
	const book = publishedBook();
	return book ? firstAnswerKeyPage(book) : null;
})();

// ---------------------------------------------------------------------------------------
// The stored theme and line width apply before the page draws (plan step S6.2, register UI-22)
// ---------------------------------------------------------------------------------------

test.describe('Pre-paint: the stored theme and line width apply before the app runs (UI-22)', () => {
	test.use({ serviceWorkers: 'block' });

	const KEY = 'namsbokasafn:settings';

	/** Abort every script the build emits, so only app.html's inline scripts can run */
	const blockAppScripts = (page: Page) => page.route('**/_app/immutable/**/*.js', (route) => route.abort());

	/** Store a settings value before any page script runs, and record <html> at DOMContentLoaded */
	async function prepare(page: Page, stored: string) {
		await page.addInitScript(
			([key, value]) => {
				localStorage.setItem(key, value);
				document.addEventListener('DOMContentLoaded', () => {
					const html = document.documentElement;
					(window as unknown as { atDomContentLoaded: unknown }).atDomContentLoaded = {
						dark: html.classList.contains('dark'),
						lineWidth: html.getAttribute('data-line-width')
					};
				});
			},
			[KEY, stored]
		);
	}

	const atDomContentLoaded = (page: Page) =>
		page.evaluate(() => (window as unknown as { atDomContentLoaded: unknown }).atDomContentLoaded);

	const storedNow = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);

	/** A width token resolved in the page, e.g. var(--line-width-narrow) */
	const token = (page: Page, name: string) =>
		page.evaluate((n) => {
			const probe = document.createElement('div');
			probe.style.maxWidth = `var(${n})`;
			document.body.append(probe);
			const value = getComputedStyle(probe).maxWidth;
			probe.remove();
			return value;
		}, name);

	/**
	 * With the app's JavaScript blocked: the max-width a reading area gets where the book layout puts
	 * one. No page prerenders a reading area: a section's and an answer key's arrive when the app
	 * renders them. (The answer key's used to be prerendered empty, a second one around the app's,
	 * which doubled its padding.) So a probe stands in for it, inside the element that carries the
	 * layout's prerendered width class, which the stored width must outrank. With the app running
	 * the real one exists, and the test there reads it (realReadingWidth)
	 */
	const probeReadingWidth = (page: Page) =>
		page.evaluate(() => {
			const layout = document.querySelector('[class*="line-width-"]');
			if (!layout) return 'no prerendered book layout';
			const probe = document.createElement('div');
			probe.className = 'reading-content';
			layout.append(probe);
			const value = getComputedStyle(probe).maxWidth;
			probe.remove();
			return value;
		});

	/** With the app running: the max-width of the reading area the app rendered, the one a reader sees */
	async function realReadingWidth(page: Page) {
		const area = page.locator('div.reading-content');
		await expect(area, 'the reading area the app rendered').toHaveCount(1);
		return area.evaluate((el) => getComputedStyle(el).maxWidth);
	}

	test("with the app's JavaScript blocked, a stored 'dark' makes <html> dark at DOMContentLoaded", async ({
		page
	}) => {
		// Saved before the seam: had the app run, it would have rewritten this with _version and _born
		const seed = '{"theme":"dark"}';
		await prepare(page, seed);
		await blockAppScripts(page);
		await page.goto('/', { waitUntil: 'load' });

		expect(await storedNow(page), "the app's JavaScript never ran").toBe(seed);
		expect(await atDomContentLoaded(page)).toEqual({ dark: true, lineWidth: null });
		expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
	});

	test("with the app's JavaScript blocked, a stored 'narrow' sets the reading width before the app runs", async ({
		page
	}) => {
		test.skip(!ANSWER_KEY, 'no published book with an answer key is synced');
		const seed = '{"lineWidth":"narrow"}';
		await prepare(page, seed);
		await blockAppScripts(page);
		await page.goto(ANSWER_KEY!, { waitUntil: 'load' });

		expect(await storedNow(page), "the app's JavaScript never ran").toBe(seed);
		expect(await atDomContentLoaded(page)).toEqual({ dark: false, lineWidth: 'narrow' });
		const narrow = await token(page, '--line-width-narrow');
		expect(narrow, 'the prerendered default is a different width').not.toBe(await token(page, '--line-width-medium'));
		expect(await probeReadingWidth(page)).toBe(narrow);
	});

	test('with the app running, a stored width still gives way to the reader\'s next choice', async ({ page }) => {
		test.skip(!SECTION, 'no published book is synced');
		await prepare(page, '{"_version":1,"_born":1,"lineWidth":"narrow"}');
		await page.goto(SECTION!);
		await page.waitForLoadState('networkidle');
		expect(await realReadingWidth(page)).toBe(await token(page, '--line-width-narrow'));

		await page.getByRole('button', { name: 'Stillingar', exact: true }).filter({ visible: true }).first().click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('group', { name: 'Línubreidd', exact: true }).getByRole('radio', { name: /Breitt/ }).click();
		await expect.poll(() => realReadingWidth(page)).toBe(await token(page, '--line-width-wide'));
	});
});

// ---------------------------------------------------------------------------------------
// Settings groups say which option is selected (plan step S1.3, register UI-03)
// ---------------------------------------------------------------------------------------

const SEGMENTS = {
	Línubil: { key: 'lineHeight', labels: { normal: 'Venjulegt', relaxed: 'Rýmra', loose: 'Rúmt' } },
	Línubreidd: { key: 'lineWidth', labels: { narrow: 'Þröngt', medium: 'Miðlungs', wide: 'Breitt' } }
} as const;

async function openSettings(page: Page) {
	await page.goto(SECTION!);
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Stillingar', exact: true }).filter({ visible: true }).first().click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	return dialog;
}

async function stored(page: Page, key: string): Promise<string> {
	return page.evaluate((k) => JSON.parse(localStorage.getItem('namsbokasafn:settings') || '{}')[k], key);
}

test.describe('Settings groups say which option is selected (UI-03)', () => {
	test.use({ serviceWorkers: 'block' });

	for (const viewport of [
		{ width: 390, height: 844 },
		{ width: 1280, height: 800 }
	]) {
		test(`at ${viewport.width} px: Leturgerð, Línubil and Línubreidd are named groups`, async ({ page }) => {
			test.skip(!SECTION, 'no published book is synced');
			await page.setViewportSize(viewport);
			const dialog = await openSettings(page);
			for (const name of ['Leturgerð', 'Línubil', 'Línubreidd']) {
				await expect(dialog.getByRole('group', { name, exact: true })).toBeVisible();
			}
		});

		for (const [group, { key, labels }] of Object.entries(SEGMENTS)) {
			// Since S11.3 the groups are radios (SegmentedControl): checked, not aria-pressed
			test(`at ${viewport.width} px: ${group} checks the stored value's radio, with a check mark`, async ({
				page
			}) => {
				test.skip(!SECTION, 'no published book is synced');
				await page.setViewportSize(viewport);
				const dialog = await openSettings(page);
				const fieldset = dialog.getByRole('group', { name: group, exact: true });
				const radio = (text: string) => fieldset.getByRole('radio', { name: text, exact: true });
				const label = (value: string) => labels[value as keyof typeof labels];

				/** With nothing stored (S6.1: a fresh profile stores no setting), the default is in effect: one radio is checked */
				const pressed = async () => {
					const values: string[] = [];
					for (const [v, text] of Object.entries(labels)) {
						if (await radio(text).isChecked()) values.push(v);
					}
					expect(values, 'exactly one option is checked').toHaveLength(1);
					return values[0];
				};
				const inEffect = async () => (await stored(page, key)) ?? (await pressed());

				const check = async () => {
					const value = await inEffect();
					for (const [v, text] of Object.entries(labels)) {
						if (v === value) await expect(radio(text), `${text}`).toBeChecked();
						else await expect(radio(text), `${text}`).not.toBeChecked();
						const segment = fieldset.locator('label').filter({ hasText: text });
						await expect(segment.locator('svg'), `${text}'s check mark`).toHaveCount(v === value ? 1 : 0);
					}
				};

				await check();
				const current = await inEffect();
				const target = Object.keys(labels).find((v) => v !== current)!;
				await radio(label(target)).click();
				await expect.poll(() => stored(page, key)).toBe(target);
				await check();
			});
		}
	}

	test('the Leturgerð radios take the ring colour (--focus-ring), not the browser default', async ({ page }) => {
		test.skip(!SECTION, 'no published book is synced');
		const dialog = await openSettings(page);
		const radio = dialog.getByRole('group', { name: 'Leturgerð', exact: true }).getByRole('radio').first();
		const { accent, token } = await radio.evaluate((el) => {
			// Resolve --focus-ring beside the radio, then remove the probe.
			const probe = document.createElement('span');
			probe.style.color = 'var(--focus-ring)';
			el.parentElement!.append(probe);
			const token = getComputedStyle(probe).color;
			probe.remove();
			return { accent: getComputedStyle(el).accentColor, token };
		});
		expect(accent, 'not the browser default').not.toBe('auto');
		expect(accent, 'var(--focus-ring)').toBe(token);
	});

	// The switches are named by their visible labels (WCAG 2.5.3) and described by their
	// help lines, so PED-27's disclaimer under the bionic switch is heard too.
	for (const [name, description] of [
		['Orðasafnsmerkingar', 'Undirstrika hugtök úr orðasafni í texta'],
		['Enskt heiti hugtaka', /^Sýna enska heitið á eftir hugtaki/],
		['Feitletra upphaf orða', 'Útlitsstilling. Ekki hefur verið sýnt að hún bæti lestur']
	] as const) {
		test(`the '${name}' switch is named by its label and described by its help line`, async ({ page }) => {
			test.skip(!SECTION, 'no published book is synced');
			const dialog = await openSettings(page);
			const sw = dialog.getByRole('switch', { name, exact: true });
			await expect(sw).toBeVisible();
			await expect(sw).toHaveAccessibleDescription(description);
			const checked = await sw.getAttribute('aria-checked');
			await sw.click();
			await expect(sw, 'the name stays the same when the switch flips').toHaveAccessibleName(name);
			await expect(sw).toHaveAttribute('aria-checked', checked === 'true' ? 'false' : 'true');
			await sw.click();
		});
	}
});
