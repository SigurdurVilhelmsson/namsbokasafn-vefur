/**
 * Per-book translation CREDIT (who/what did the translating), distinct from the
 * licence/provenance attribution in book.ts.
 *
 * Why a separate module (not a new field on BookAttribution): the credit model differs
 * by translation METHOD, and we have a rich, role-separated breakdown for exactly one
 * book (chemistry). Forcing role-fields onto the schema would make us invent data for
 * the other books or break the validation gate — the opposite of "fail loud, never
 * guess". So this module carries the rich block ONLY where it genuinely exists; every
 * other book gets a method-accurate one-liner derived from its existing data.
 *
 * Accuracy principle (method-based, not blanket): the chemistry first draft is MACHINE
 * translation (Erlendur/Miðeind), and the text its preview publishes is that MT reviewed
 * by an AI pass (efni's Fable layer, efni decision 2026-12-04-chemistry-preview-publishes-
 * fable-layer). No human review has happened yet, so the block credits the machine and the
 * AI pass and names no one for ritstjórn/yfirlestur ([USER], 2026-12-08); a reviewer line
 * comes back when that review happens. Raw machine-translated previews
 * credit the machine only (no reviewer claim). Manually translated content credits the
 * human translator, but no published book is manually translated today: biology, the one
 * book that names a human translator, moved to machine translation first under efni's
 * [LEAD] decision of 2026-07-25, and as a `status: 'preview'` book it gets the machine
 * credit (R6-2). We never claim yfirlestur where it has not happened.
 *
 * All strings Icelandic (UI language); inserted verbatim from editorial copy.
 */

export interface CreditLine {
	label: string;
	value: string;
}

/**
 * The honest credit for raw machine-translated content (the project-wide engine).
 * Single source of truth so the rendered MT floor and the data in book.ts can't drift.
 */
export const MACHINE_TRANSLATION_CREDIT = 'Íslensk vélþýðing (Erlendur, Miðeind)';

export interface BookCreditDetail {
	/** Verbatim "Um þessa þýðingu" prose, rendered on the colophon (/leyfi). */
	prefaceParagraphs: string[];
	/** Role-separated credit list rendered under the prose. */
	creditList: CreditLine[];
	/** Note about preview chapters not yet reviewed. */
	note: string;
	/** Compact, method-accurate one-liner for tight render sites (book-home, print). */
	summary: string;
}

/**
 * Rich credit blocks, keyed by book slug. Present only for books with a genuine
 * role-separated breakdown. Absence is normal — callers fall back to compactCredit().
 */
export const BOOK_CREDITS: Record<string, BookCreditDetail> = {
	'efnafraedi-2e': {
		prefaceParagraphs: [
			'Þetta er íslensk þýðing á Chemistry 2e frá OpenStax (Rice University), sem gefin er út undir Creative Commons Attribution 4.0 (CC BY 4.0). Þýðingin er sjálfstætt afleitt verk á ábyrgð Námsbókasafns og er hvorki gefin út né samþykkt af OpenStax.',
			// The last sentence carries [USER]'s wording, "vélþýðing yfirfarin af gervigreind"
			// (2026-12-08), in place of the teachers' review, which has not happened. Checked by
			// [USER] on 2026-12-13 (chemistry sync decision 22).
			'Frumþýðing var unnin með vélþýðingarvélinni Erlendi frá Miðeind. Faghugtök byggja á Íðorðabankanum (Stofnun Árna Magnússonar í íslenskum fræðum) og orðasafni Efnafræðifélags Íslands. Textinn sem hér birtist er vélþýðing yfirfarin af gervigreind.'
		],
		creditList: [
			{ label: 'Frumtexti', value: 'OpenStax, Rice University (CC BY 4.0)' },
			{ label: 'Vélþýðing', value: 'Erlendur (Miðeind)' },
			{ label: 'Íðorð', value: 'Íðorðabankinn (Árnastofnun), Efnafræðifélag Íslands' }
		],
		// In place of the line about „forskoðun“: the appendices, answer keys and glossary carry
		// no 'Vélþýtt efni' notice, so this page says it for them, with the notice's warning to
		// check facts. [USER]'s words (2026-12-13, chemistry sync decision 19).
		note: 'Kaflahlutar merktir „Vélþýtt efni“ hafa ekki enn farið í gegnum yfirlestur og það sama á við um viðauka, svarlykla og orðasafn. Textinn kann að innihalda þýðingarvillur og staðreyndavillur. Sannreyndu mikilvægar upplýsingar, til dæmis með samanburði við ensku útgáfuna, áður en þú treystir á þær.',
		// The book home's, the print routes' and the PDFs' one line: [USER]'s wording
		// (2026-12-08), then the engine; no ritstjórn line until review happens. Checked by
		// [USER] on 2026-12-13 (chemistry sync decision 22).
		summary: 'Vélþýðing yfirfarin af gervigreind. Frumþýðing: Erlendur (Miðeind).'
	}
};

/** Rich credit block for a book, or undefined when only a compact credit applies. */
export function getBookCredit(slug: string): BookCreditDetail | undefined {
	return BOOK_CREDITS[slug];
}

/**
 * Method-accurate label/value credit for books WITHOUT a rich block.
 *
 * - Preview books are raw machine translation → credit the machine, no reviewer.
 * - Everything else is human-translated content → credit the human translator.
 *
 * Branches on `status` (data), never on book identity.
 */
export function compactCreditPair(status: string, translators: string): CreditLine {
	return status === 'preview'
		? { label: 'Þýðing', value: MACHINE_TRANSLATION_CREDIT }
		: { label: 'Þýðandi', value: translators };
}

/** Single-string form of compactCreditPair for label-less render sites. */
export function compactCredit(status: string, translators: string): string {
	const { label, value } = compactCreditPair(status, translators);
	// The preview value already reads as a full statement — avoid "Þýðing: Íslensk vélþýðing…".
	return status === 'preview' ? value : `${label}: ${value}`;
}

/** The single credit line to show in tight spots: rich summary if present, else compact. */
export function creditLine(slug: string, status: string, translators: string): string {
	return getBookCredit(slug)?.summary ?? compactCredit(status, translators);
}
