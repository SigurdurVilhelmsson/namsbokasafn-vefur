/**
 * Shared glossary helpers for the PRINT pipeline, so the chapter loader and the
 * back-of-book glossary route agree on the `gloss-N` id for a term.
 *
 * The chapter loader wraps each `<dfn class="term">` in `<a href="#gloss-N">`;
 * the glossary route renders `<dt id="gloss-N">` in the same sorted order (and
 * emits hidden target-links so Chromium creates the destinations). After the
 * merge, generate-pdfs.js's harvest/rebase makes the term links resolve. A chapter's
 * own PDF does not hold that glossary: it gets the entries it links to, under the same
 * ids, from /print/<book>/kafli/<NN>/ordabok.
 *
 * Both must sort in Node: Chromium has no Icelandic collation, so an order made
 * there gives other numbers. The print pages run no script for that reason
 * (src/routes/print/+layout.ts).
 */

export interface GlossaryTerm {
	term: string;
	definition: string;
	english?: string;
	chapter?: number;
}

/** Terms in Icelandic collation order — the canonical `gloss-N` ordering. */
export function sortGlossaryTerms(terms: GlossaryTerm[]): GlossaryTerm[] {
	return [...terms].sort((a, b) => a.term.localeCompare(b.term, 'is'));
}

/**
 * The Icelandic term without its " (e. …)" English suffix, lowercased — the key
 * both a `<dfn>`'s text and a glossary headword normalise to for matching.
 * Mirrors the reader's `glossaryTerms.ts` stripEnglishSuffix.
 */
export function normalizeTermKey(text: string): string {
	const i = text.indexOf(' (e. ');
	return (i !== -1 ? text.slice(0, i) : text).trim().toLowerCase();
}

/**
 * The English term from a `<dfn>`'s " (e. …)" suffix, lowercased (empty if none).
 * Mirrors the reader's extractEnglish (strip the trailing `)`), tolerating the
 * nested parens some terms carry, e.g. "(e. formation constant (Kf))".
 */
export function extractEnglishKey(text: string): string {
	const i = text.indexOf(' (e. ');
	if (i === -1) return '';
	return text
		.slice(i + ' (e. '.length)
		.replace(/\)\s*$/, '')
		.trim()
		.toLowerCase();
}

/**
 * The English term from a `<dfn>`'s `data-en` attribute, lowercased (empty if
 * absent). The attribute is the pipeline's structured replacement for the inline
 * "(e. …)" gloss `extractEnglishKey` scrapes; both feed the same English lookup.
 *
 * ⚠️ `data-en` is CASE-PRESERVING while the inline gloss is lowercased by efni's
 * inject-side annotator, so this must lowercase before it can match `byEnglish`
 * (whose keys are lowercased in buildTermIndex). Attribute values are HTML-escaped
 * in the published markup, so entities are decoded here — the glossary JSON this
 * is matched against holds decoded text.
 */
export function extractDataEnKey(attrs: string): string {
	const m = /\bdata-en="([^"]*)"/i.exec(attrs);
	if (!m) return '';
	return m[1]
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, '&')
		.trim()
		.toLowerCase();
}

export interface TermIndex {
	byTerm: Map<string, number>;
	byEnglish: Map<string, number>;
}

/**
 * Icelandic-headword and English lookups → gloss index (first wins on a tie).
 * `<dfn>` matching tries Icelandic exact, then English — the same tiers the
 * reader uses — because dfn text and glossary headword are sometimes translated
 * differently while sharing an English term.
 */
export function buildTermIndex(sorted: GlossaryTerm[]): TermIndex {
	const byTerm = new Map<string, number>();
	const byEnglish = new Map<string, number>();
	sorted.forEach((t, i) => {
		const k = t.term.trim().toLowerCase();
		if (k && !byTerm.has(k)) byTerm.set(k, i);
		if (t.english) {
			const e = t.english.trim().toLowerCase();
			// An empty key would be matched by every lookup miss — both
			// extractEnglishKey and extractDataEnKey return '' when absent — and
			// would link every unmatched dfn to this one entry.
			if (e && !byEnglish.has(e)) byEnglish.set(e, i);
		}
	});
	return { byTerm, byEnglish };
}

/**
 * Wrap the first `<dfn class="term">` of each distinct term in a section's HTML
 * in a link to its glossary entry (`#gloss-N`). Unmatched dfns are left as-is
 * (partial coverage is expected — some terms aren't in the glossary).
 * First-occurrence-per-section is enforced via `seen`.
 *
 * Chromium only emits a Link annotation when the `#gloss-N` target exists in the
 * SAME document, so each link is its own target. (A hidden block of targets after
 * the section could fall on a page of its own, a blank one in the PDF.)
 * generate-pdfs.js re-points every `gloss-N` name to the real glossary entry page
 * after the merge (and exempts `gloss-*` from collision-namespacing so the
 * glossary's dest wins over these placeholders).
 */
export function linkGlossaryTerms(html: string, index: TermIndex): string {
	const seen = new Set<number>();
	return html.replace(
		/<dfn\b([^>]*\bclass="[^"]*\bterm\b[^"]*"[^>]*)>([\s\S]*?)<\/dfn>/gi,
		(match, attrs, inner) => {
			const text = inner.replace(/<[^>]*>/g, '');
			// Icelandic exact, then English — from the inline gloss if the page
			// still carries one, else from data-en. Keeping both is what lets a
			// mixed corpus resolve while efni's re-render rolls out per chapter.
			const n =
				index.byTerm.get(normalizeTermKey(text)) ??
				index.byEnglish.get(extractEnglishKey(text)) ??
				index.byEnglish.get(extractDataEnKey(attrs));
			if (n == null || seen.has(n)) return match;
			seen.add(n);
			return `<a class="glossary-link" id="gloss-${n}" href="#gloss-${n}">${match}</a>`;
		}
	);
}

/** The glossary entries (N of `gloss-N`) that HTML from `linkGlossaryTerms` links to, each once, in order. */
export function linkedTermIndexes(html: string): number[] {
	const linked = new Set([...html.matchAll(/<a class="glossary-link" id="gloss-(\d+)"/g)].map((m) => Number(m[1])));
	return [...linked].sort((a, b) => a - b);
}
