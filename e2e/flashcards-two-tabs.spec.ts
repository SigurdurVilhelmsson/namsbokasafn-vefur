/**
 * A flashcard session belongs to the tab it runs in (June code review, M5). Both tabs share
 * localStorage, and until M5 the storage event replaced the whole state of the other tab, its
 * running session included. Kept apart from flashcards.spec.ts, whose 5 tests M4's exit
 * criterion counts.
 */
import { test, expect, type Page } from '@playwright/test';
import { STORAGE_KEY, openFlashcards } from './helpers/flashcards';

const question = (page: Page) => page.getByRole('region', { name: 'Spurning', exact: true });
const startButton = (page: Page) => page.getByRole('button', { name: 'Æfa', exact: true });

/** Cards done so far: the progress bar's value (the counter's text is also in the live region) */
const expectCardsDone = (page: Page, done: number) =>
	expect(page.getByRole('progressbar', { name: 'Framvinda náms' })).toHaveAttribute('aria-valuenow', String(done));

async function rateCard(page: Page) {
	await page.getByRole('button', { name: 'Man það', exact: true }).click();
	await page.getByRole('button', { name: /^Rétt/ }).click();
}

const reviewsStored = (page: Page) =>
	page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').reviewHistory?.length ?? 0, STORAGE_KEY);

test.describe('Flashcards in two tabs', () => {
	test('a running session stays on its card when another tab finishes and leaves its own', async ({ page, context }) => {
		await openFlashcards(page, { seed: true });
		await startButton(page).click();
		await rateCard(page);
		await expectCardsDone(page, 1);

		// The second tab resumes the stored session, finishes it and goes back to the decks
		const other = await context.newPage();
		await openFlashcards(other, { seed: true });
		await expectCardsDone(other, 1);
		await rateCard(other);
		await other.getByRole('button', { name: 'Til baka' }).click();
		await expect(startButton(other)).toBeVisible();

		await expectCardsDone(page, 1);
		await expect(question(page)).toBeVisible();

		// And it can still be finished: the third review joins the other tab's
		await rateCard(page);
		await expect(page.getByRole('heading', { name: 'Vel gert!' })).toBeVisible();
		expect(await reviewsStored(page)).toBe(3);
	});

	test('a tab on the deck list stays there when another tab starts a session', async ({ page, context }) => {
		await openFlashcards(page, { seed: true });
		const other = await context.newPage();
		await openFlashcards(other, { seed: true });
		await expect(startButton(page)).toBeVisible();

		await startButton(other).click();
		await rateCard(other);
		await expectCardsDone(other, 1);

		// The review has reached this tab: one card is left to study
		await expect.poll(() => reviewsStored(page)).toBe(1);
		await expect(startButton(page)).toBeVisible();
		await expect(question(page)).toHaveCount(0);
	});
});
