/**
 * The glossary (/ordabok) and the subject index (/atridiordasskra) list their words in Icelandic
 * alphabetical order. Chromium has no Icelandic collation: until 2026-12-24 both pages asked it for
 * one, got the English, and put Ö after Ó and á among the a's.
 *
 * The expected order is Node's, which has the Icelandic. Only words of letters, spaces and hyphens
 * are compared, so a word with a formula or a symbol in it cannot fail the test by how that sorts.
 */
import { test, expect, type Page } from '@playwright/test';
import { bookWith } from './helpers/content-fixtures';

const icelandic = new Intl.Collator('is');

const PAGES = [
	{
		label: 'the glossary',
		url: (book: string) => `/${book}/ordabok/`,
		book: bookWith('glossary'),
		words: '.glossary-term-title',
		letters: '.glossary-letter-btn'
	},
	{
		label: 'the subject index',
		url: (book: string) => `/${book}/atridiordasskra/`,
		book: bookWith('index'),
		words: '.index-term-primary',
		letters: '.index-letter-btn'
	}
];

/** What the page lists under a selector, in its order */
async function listed(page: Page, selector: string): Promise<string[]> {
	await expect(page.locator(selector).first()).toBeVisible({ timeout: 15000 });
	return (await page.locator(selector).allTextContents()).map((text) => text.trim());
}

test('Node has the Icelandic order the tests below compare with', () => {
	expect(['ö', 'þ', 'á', 'b', 'a'].sort(icelandic.compare)).toEqual(['a', 'á', 'b', 'þ', 'ö']);
});

for (const { label, url, book, words, letters } of PAGES) {
	test.describe(`Icelandic order: ${label}`, () => {
		test.skip(!book, 'no synced book has one');

		test('its words', async ({ page }) => {
			await page.goto(url(book!));
			const plain = (await listed(page, words)).filter((word) => /^[\p{L} -]+$/u.test(word));
			expect(plain.length).toBeGreaterThan(1);
			expect(plain).toEqual([...plain].sort(icelandic.compare));
		});

		test('its row of letters', async ({ page }) => {
			await page.goto(url(book!));
			const row = await listed(page, letters);
			expect(row).toEqual([...row].sort(icelandic.compare));
		});
	});
}
