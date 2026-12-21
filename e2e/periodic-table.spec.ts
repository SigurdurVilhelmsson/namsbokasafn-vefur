/**
 * The periodic table's element dialog from the keyboard (code review M14, June 2026).
 *
 * The dialog's inner box stopped every keydown, so with focus inside it (after a click on
 * 'Næsta frumefni', say) Escape and the arrow keys did nothing. The arrows must still move
 * one element per press: the dialog and the window both listen while it is open.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { publishedBook } from './helpers/content-fixtures';

/** The dated official list the names follow, so a later change of name edits the list, not this test */
const OFFICIAL = JSON.parse(
	readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib', 'data', 'element-names.visindavefur-89909.json'), 'utf-8')
) as { elements: { n: number; official: string[] }[] };
const lithium = OFFICIAL.elements.find((e) => e.n === 3)?.official[0] ?? '';

/** Chemistry, the published book, has the periodic table (book.ts features.periodicTable) */
const BOOK = publishedBook();

/** The element's Icelandic name, as its table cell labels it ('Vetni (H), sætistala 1') */
const nameOf = async (page: Page, atomicNumber: number) =>
	((await page.locator(`[data-atomic-number="${atomicNumber}"]`).getAttribute('aria-label')) ?? '').split(' (')[0];

test.describe('The periodic table dialog, keyboard only (M14)', () => {
	test.skip(!BOOK, 'no published book is synced');

	test('with focus inside the dialog, the arrows move one element and Escape closes it', async ({ page }) => {
		await page.goto(`/${BOOK}/lotukerfi/`);
		await page.waitForLoadState('networkidle');
		await page.locator('[data-atomic-number="1"]').click();

		const dialog = page.getByRole('dialog');
		const title = dialog.locator('#element-modal-title');
		await expect(dialog).toBeVisible();

		await dialog.getByRole('button', { name: 'Næsta frumefni' }).click();
		await expect(title).toHaveText(await nameOf(page, 2));

		await page.keyboard.press('ArrowRight');
		await expect(title).toHaveText(await nameOf(page, 3));
		await page.keyboard.press('ArrowLeft');
		await expect(title).toHaveText(await nameOf(page, 2));

		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
	});
});

test.describe('The periodic table writes numbers and names as Icelandic does (2026-12-21)', () => {
	test.skip(!BOOK, 'no published book is synced');

	test('a decimal comma throughout, and [98] for technetium, in the table and its dialog', async ({ page }) => {
		await page.goto(`/${BOOK}/lotukerfi/`);
		const cells = page.locator('[data-atomic-number]');
		await expect(cells).toHaveCount(118);
		await expect(page.locator('[data-atomic-number="43"]')).toContainText('[98]');
		await expect(page.locator('[data-atomic-number="1"]')).toContainText('1,01');
		expect((await cells.allInnerTexts()).filter((t) => /\d\.\d/.test(t))).toEqual([]);

		const dialog = page.getByRole('dialog');
		const value = (label: string) => dialog.locator('.pte-detail-row', { has: page.locator('dt', { hasText: label }) }).locator('dd');
		await page.locator('[data-atomic-number="43"]').click();
		await expect(value('Atómmassi')).toHaveText('[98]');
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await page.locator('[data-atomic-number="1"]').click();
		await expect(value('Rafneikvæðni')).toHaveText('2,2');
	});

	test('a former name still finds its element', async ({ page }) => {
		await page.goto(`/${BOOK}/lotukerfi/`);
		const input = page.getByLabel('Leita að frumefni');
		// Typing before hydration is lost, so retry until the count answers
		await expect(async () => {
			await input.fill('');
			await input.fill('litíum');
			await expect(page.getByText('1 fundust')).toBeVisible({ timeout: 1000 });
		}).toPass();
		await expect(page.locator('[data-atomic-number="3"]')).not.toHaveClass(/opacity-25/);
		await expect(page.locator('[data-atomic-number="11"]')).toHaveClass(/opacity-25/);
	});

	test('lithium carries its name from the official list', async ({ page }) => {
		await page.goto(`/${BOOK}/lotukerfi/`);
		const name = lithium.charAt(0).toUpperCase() + lithium.slice(1);
		await expect(page.locator('[data-atomic-number="3"]')).toHaveAttribute('aria-label', `${name} (Li), sætistala 3`);
	});
});
