/**
 * Icelandic alphabetical order, for lists that are sorted in the browser.
 *
 * The browser cannot be asked for it: Chromium has no Icelandic collation, so
 * `Intl.Collator('is')` and `localeCompare(…, 'is')` quietly give the English
 * order there (á among the a's, ö among the o's). Node has it, which is why the
 * PDFs' glossary is sorted there (printGlossary.ts) and why a unit test in Node
 * does not show the fault.
 */

/** Everything that sorts by its place here; the rest, Greek and symbols, comes after. */
const ORDER = " -–'’.,()/*0123456789aábcdðeéfghiíjklmnoópqrstuúvwxyýzþæöå";

const RANK = new Map([...ORDER].map((character, index) => [character, index]));

/** Letters that Icelandic order treats as one of its own */
const SAME_AS: Record<string, string> = { ä: 'æ', ø: 'ö' };

function rankOf(character: string): number {
	const own = RANK.get(SAME_AS[character] ?? character);
	if (own !== undefined) return own;
	// Another accented letter sorts as its base letter: 'â' as 'a'
	const base = character.normalize('NFD')[0];
	return RANK.get(base) ?? ORDER.length + base.codePointAt(0)!;
}

const ranksOf = (text: string) => Array.from(text.normalize('NFC').toLowerCase(), rankOf);

/** Compares two words for `sort()` by the Icelandic alphabet, taking no notice of case. */
export function compareIcelandic(a: string, b: string): number {
	const [first, second] = [ranksOf(a), ranksOf(b)];
	const differs = first.findIndex((rank, i) => rank !== second[i]);
	if (differs === -1) return first.length - second.length;
	return differs < second.length ? first[differs] - second[differs] : 1;
}
