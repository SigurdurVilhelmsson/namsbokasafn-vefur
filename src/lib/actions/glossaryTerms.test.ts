/**
 * Tests for glossaryTerms Svelte action
 *
 * Covers three-tier term matching, toggle reactivity, and cleanup.
 */

import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import { writable } from 'svelte/store';
import type { GlossaryTerm } from '$lib/types/content';

// --- Mocks ---

// Mock glossaryHighlighting as a writable so tests can toggle it
const mockGlossaryHighlighting = writable(true);

const mockShowTermEnglish = writable(true);

// ⚠️ Full module replacement: the action imports showTermEnglish too, and an
// unmocked third export breaks every test in this file, not just the new ones.
vi.mock('$lib/stores/settings', () => ({
	settings: writable({
		glossaryHighlighting: true,
		showTermEnglish: true
	}),
	glossaryHighlighting: mockGlossaryHighlighting,
	showTermEnglish: mockShowTermEnglish
}));

// Mock glossary terms for testing
const mockTerms: GlossaryTerm[] = [
	{ term: 'tilgáta', definition: 'Ágiskun sem hægt er að prófa', english: 'hypothesis', chapter: 1 },
	{ term: 'efni', definition: 'Allt sem hefur massa og tekur pláss', english: 'matter', chapter: 1 },
	{ term: 'sameind', definition: 'Tveir eða fleiri atóm tengd saman', english: 'molecule', chapter: 1 },
	{ term: 'lögmál', definition: 'Almenn regla sem lýsir fyrirbæri', english: 'laws', chapter: 1 },
	{ term: 'gas', definition: 'Efnishamur sem fyllir ílát sitt', chapter: 1 },
	{
		term: 'vísindaleg aðferð',
		definition: 'Kerfisbundin nálgun',
		english: 'scientific method',
		chapter: 1,
		relatedTerms: ['tilgáta', 'lögmál']
	}
];

// Track mock load calls
let mockLoadFn: Mock;

vi.mock('$lib/stores/glossary', async () => {
	const { writable: w } = await import('svelte/store');

	const store = w({
		bookSlug: null as string | null,
		terms: [] as GlossaryTerm[],
		loading: false,
		error: null
	});

	mockLoadFn = vi.fn(async (bookSlug: string) => {
		store.set({
			bookSlug,
			terms: mockTerms,
			loading: false,
			error: null
		});
	});

	return {
		glossaryStore: {
			...store,
			load: mockLoadFn,
			clear: () =>
				store.set({
					bookSlug: null,
					terms: [],
					loading: false,
					error: null
				})
		}
	};
});

vi.mock('$lib/utils/html', () => ({
	escapeHtml: (s: string) => s
}));

// --- Helpers ---

/**
 * Create a container with dfn.term elements. `after` is text placed right after the
 * <dfn> in its paragraph; `afterWrapped` is the same, inside a <span>, as bionic
 * reading or a highlight wraps text.
 */
function createContentNode(
	dfnSpecs: Array<{
		text: string;
		dataTerm?: string;
		dataEn?: string;
		after?: string;
		afterWrapped?: string;
	}>
): HTMLDivElement {
	const container = document.createElement('div');
	for (const spec of dfnSpecs) {
		const dfn = document.createElement('dfn');
		dfn.className = 'term';
		dfn.textContent = spec.text;
		if (spec.dataTerm) {
			dfn.setAttribute('data-term', spec.dataTerm);
		}
		if (spec.dataEn) {
			dfn.setAttribute('data-en', spec.dataEn);
		}
		const p = container.appendChild(document.createElement('p'));
		p.appendChild(dfn);
		if (spec.after !== undefined) p.appendChild(document.createTextNode(spec.after));
		if (spec.afterWrapped !== undefined) {
			p.appendChild(document.createElement('span')).textContent = spec.afterWrapped;
		}
	}
	return container;
}

/**
 * Create a key-terms rollup: a <dl> of <dt data-en> / <dd> pairs, the shape
 * efni's renderer emits in `*-key-terms.html`.
 */
function createKeyTermsNode(dtSpecs: Array<{ text: string; dataEn?: string }>): HTMLDivElement {
	const container = document.createElement('div');
	const dl = container.appendChild(document.createElement('dl'));
	for (const spec of dtSpecs) {
		const dt = dl.appendChild(document.createElement('dt'));
		dt.textContent = spec.text;
		if (spec.dataEn) dt.setAttribute('data-en', spec.dataEn);
		dl.appendChild(document.createElement('dd')).textContent = 'Skilgreining.';
	}
	return container;
}

/** Get all dfn elements from container */
function getDfnElements(container: HTMLElement): HTMLElement[] {
	return Array.from(container.querySelectorAll('dfn.term'));
}

/** Wait for async init to complete */
async function flush(): Promise<void> {
	await new Promise((r) => setTimeout(r, 0));
}

// --- Tests ---

describe('glossaryTerms action', () => {
	let glossaryTerms: typeof import('./glossaryTerms').glossaryTerms;

	beforeEach(async () => {
		vi.resetModules();

		// Re-import to get fresh module with mocks applied
		// But we need to re-setup the mocks since resetModules clears them
		// Actually, vi.mock is hoisted, so we just need to re-import
		const module = await import('./glossaryTerms');
		glossaryTerms = module.glossaryTerms;

		// Reset to enabled
		mockGlossaryHighlighting.set(true);
		mockShowTermEnglish.set(true);
		mockLoadFn?.mockClear();
	});

	describe('four-tier term matching', () => {
		it('should match via data-term attribute (tier 1)', async () => {
			const node = createContentNode([
				{ text: 'tilgátuna', dataTerm: 'tilgáta' } // inflected form, but data-term has base
			]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(true);
			expect(dfn.dataset.glossaryMatch).toBe('tilgáta');

			action.destroy();
		});

		it('should match via Icelandic text (tier 2) when no data-term', async () => {
			const node = createContentNode([
				{ text: 'gas' } // exact match, no English suffix, no data-term
			]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(true);
			expect(dfn.dataset.glossaryMatch).toBe('gas');

			action.destroy();
		});

		it('should match via Icelandic text after stripping English suffix (tier 2)', async () => {
			const node = createContentNode([
				{ text: 'efni (e. matter)' } // Icelandic "efni" matches exactly
			]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(true);
			expect(dfn.dataset.glossaryMatch).toBe('efni');

			action.destroy();
		});

		it('should match via English fallback (tier 3) when Icelandic is inflected', async () => {
			const node = createContentNode([
				{ text: 'tilgátu (e. hypothesis)' } // "tilgátu" is inflected, won't match "tilgáta"
			]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(true);
			expect(dfn.dataset.glossaryMatch).toBe('tilgáta');

			action.destroy();
		});

		it('should prefer data-term (tier 1) over text matching', async () => {
			// data-term points to "sameind", but text says "efni (e. matter)"
			const node = createContentNode([
				{ text: 'efni (e. matter)', dataTerm: 'sameind' }
			]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.dataset.glossaryMatch).toBe('sameind');

			action.destroy();
		});

		it('should fall through to tier 2 if data-term does not match glossary', async () => {
			const node = createContentNode([
				{ text: 'efni (e. matter)', dataTerm: 'nonexistent-term' }
			]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			// Falls through tier 1 (nonexistent), matches tier 2 (Icelandic "efni")
			expect(dfn.classList.contains('glossary-term')).toBe(true);
			expect(dfn.dataset.glossaryMatch).toBe('efni');

			action.destroy();
		});

		it('should skip terms that match no tier', async () => {
			const node = createContentNode([
				{ text: 'Dalton' } // a name, not in our mock glossary
			]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(false);

			action.destroy();
		});

		it('should process multiple dfn elements independently', async () => {
			const node = createContentNode([
				{ text: 'gas' },
				{ text: 'tilgátu (e. hypothesis)' }, // English fallback
				{ text: 'Dalton' }, // no match
				{ text: 'efni (e. matter)', dataTerm: 'efni' } // data-term
			]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfns = getDfnElements(node);
			expect(dfns[0].classList.contains('glossary-term')).toBe(true); // gas
			expect(dfns[1].classList.contains('glossary-term')).toBe(true); // tilgáta via English
			expect(dfns[2].classList.contains('glossary-term')).toBe(false); // Dalton
			expect(dfns[3].classList.contains('glossary-term')).toBe(true); // efni via data-term

			action.destroy();
		});

		it('should handle case-insensitive matching', async () => {
			const node = createContentNode([
				{ text: 'Lögmál (e. laws)' } // uppercase L should match "lögmál"
			]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(true);
			expect(dfn.dataset.glossaryMatch).toBe('lögmál');

			action.destroy();
		});
	});

	describe('accessibility attributes', () => {
		it('should set role, tabindex, and aria-label on matched terms', async () => {
			const node = createContentNode([{ text: 'efni (e. matter)' }]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.getAttribute('role')).toBe('button');
			expect(dfn.getAttribute('tabindex')).toBe('0');
			expect(dfn.getAttribute('aria-label')).toBe('Skilgreining: efni (matter)');

			action.destroy();
		});

		it('should omit English from aria-label when term has no english field', async () => {
			const node = createContentNode([{ text: 'gas' }]);

			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.getAttribute('aria-label')).toBe('Skilgreining: gas');

			action.destroy();
		});
	});

	describe('toggle reactivity', () => {
		it('should not process terms when glossaryHighlighting is off at init', async () => {
			mockGlossaryHighlighting.set(false);

			const node = createContentNode([{ text: 'efni (e. matter)' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(false);

			action.destroy();
		});

		it('should process terms when toggled on after being off', async () => {
			mockGlossaryHighlighting.set(false);

			const node = createContentNode([{ text: 'efni (e. matter)' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			// Should not be processed yet
			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(false);

			// Toggle on
			mockGlossaryHighlighting.set(true);
			await flush();

			expect(dfn.classList.contains('glossary-term')).toBe(true);

			action.destroy();
		});

		it('should remove styling when toggled off', async () => {
			const node = createContentNode([{ text: 'efni (e. matter)' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(true);

			// Toggle off
			mockGlossaryHighlighting.set(false);

			expect(dfn.classList.contains('glossary-term')).toBe(false);
			expect(dfn.getAttribute('role')).toBeNull();
			expect(dfn.getAttribute('tabindex')).toBeNull();
			expect(dfn.getAttribute('aria-label')).toBeNull();

			action.destroy();
		});

		it('should re-apply when toggled off then on', async () => {
			const node = createContentNode([
				{ text: 'gas' },
				{ text: 'tilgátu (e. hypothesis)' }
			]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfns = getDfnElements(node);
			expect(dfns[0].classList.contains('glossary-term')).toBe(true);
			expect(dfns[1].classList.contains('glossary-term')).toBe(true);

			// Toggle off
			mockGlossaryHighlighting.set(false);
			expect(dfns[0].classList.contains('glossary-term')).toBe(false);
			expect(dfns[1].classList.contains('glossary-term')).toBe(false);

			// Toggle on
			mockGlossaryHighlighting.set(true);
			await flush();
			expect(dfns[0].classList.contains('glossary-term')).toBe(true);
			expect(dfns[1].classList.contains('glossary-term')).toBe(true);

			action.destroy();
		});
	});

	describe('cleanup on destroy', () => {
		it('should remove glossary-term class on destroy', async () => {
			const node = createContentNode([{ text: 'efni (e. matter)' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(true);

			action.destroy();

			expect(dfn.classList.contains('glossary-term')).toBe(false);
			expect(dfn.getAttribute('role')).toBeNull();
			expect(dfn.getAttribute('tabindex')).toBeNull();
			expect(dfn.getAttribute('aria-label')).toBeNull();
		});

		it('should load glossary for the specified book', async () => {
			const node = createContentNode([{ text: 'gas' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			expect(mockLoadFn).toHaveBeenCalledWith('efnafraedi-2e');

			action.destroy();
		});
	});

	describe('event listeners', () => {
		it('should attach click handler to matched terms', async () => {
			const node = createContentNode([{ text: 'efni (e. matter)' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];

			// Create and dispatch a click event
			const clickEvent = new MouseEvent('click', { bubbles: true });
			const preventDefaultSpy = vi.spyOn(clickEvent, 'preventDefault');
			const stopPropagationSpy = vi.spyOn(clickEvent, 'stopPropagation');
			dfn.dispatchEvent(clickEvent);

			expect(preventDefaultSpy).toHaveBeenCalled();
			expect(stopPropagationSpy).toHaveBeenCalled();

			action.destroy();
		});

		// Code review M20: client-side navigation replaces the content, which detaches the term
		// under an open tooltip. teardown() hid it only when the term was still inside the node,
		// so the tooltip stayed on screen, clickable (pointer-events: auto).
		it('hides an open tooltip when navigation replaces the content under it', async () => {
			const node = document.body.appendChild(createContentNode([{ text: 'efni (e. matter)' }]));
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			getDfnElements(node)[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
			const tooltip = [...document.querySelectorAll<HTMLElement>('.glossary-tooltip')].at(-1)!;
			expect(tooltip.style.visibility).toBe('visible');

			node.replaceChildren(document.createElement('p'));
			await new Promise((r) => setTimeout(r, 80));

			expect(tooltip.style.visibility).toBe('hidden');
			expect(tooltip.style.pointerEvents).toBe('none');
			action.destroy();
			node.remove();
		});

		it('should remove event listeners on destroy', async () => {
			const node = createContentNode([{ text: 'efni (e. matter)' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			const removeEventListenerSpy = vi.spyOn(dfn, 'removeEventListener');

			action.destroy();

			// Should remove: mouseenter, mouseleave, focus, blur, click = 5 listeners
			expect(removeEventListenerSpy).toHaveBeenCalledTimes(5);
		});
	});

	// Tier 3. efni is migrating English from an inline "(e. …)" gloss to a
	// data-en attribute, per chapter. Until vefur reads the attribute, every dfn
	// whose ONLY route to the glossary is that gloss loses its TOOLTIP when efni
	// retires it (spec §4.7) — not merely its gloss text.
	describe('data-en term matching (tier 3)', () => {
		it('matches from data-en with no inline gloss present', async () => {
			const node = createContentNode([{ text: 'efnisins', dataEn: 'matter' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(true);
			expect(dfn.dataset.glossaryMatch).toBe('efni');

			action.destroy();
		});

		// Control: identical element minus the attribute. If this also matched,
		// the assertion above would be proving nothing.
		it('does not match the same element without data-en', async () => {
			const node = createContentNode([{ text: 'efnisins' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfn = getDfnElements(node)[0];
			expect(dfn.classList.contains('glossary-term')).toBe(false);

			action.destroy();
		});

		// data-en is case-preserving; englishMap's keys are lowercased.
		it('matches a capitalised data-en value', async () => {
			const node = createContentNode([{ text: 'efnisins', dataEn: 'Matter' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			expect(getDfnElements(node)[0].dataset.glossaryMatch).toBe('efni');

			action.destroy();
		});

		it('applies the same widening as the inline tier (plural)', async () => {
			const node = createContentNode([{ text: 'sameindirnar', dataEn: 'molecules' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			expect(getDfnElements(node)[0].dataset.glossaryMatch).toBe('sameind');

			action.destroy();
		});

		// Ordering matters: englishMap is not a clean key space, so data-en must
		// never override an Icelandic match that is correct today.
		it('lets the Icelandic tier win when both would resolve', async () => {
			const node = createContentNode([{ text: 'sameind', dataEn: 'matter' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			expect(getDfnElements(node)[0].dataset.glossaryMatch).toBe('sameind');

			action.destroy();
		});

		it('still matches an inline gloss, so a mixed corpus resolves either way', async () => {
			const node = createContentNode([
				{ text: 'efni (e. matter)' },
				{ text: 'sameindin', dataEn: 'molecule' }
			]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const dfns = getDfnElements(node);
			expect(dfns[0].dataset.glossaryMatch).toBe('efni');
			expect(dfns[1].dataset.glossaryMatch).toBe('sameind');

			action.destroy();
		});
	});

	// The visible half of efni's contract: a real <span class="term-en">, not a
	// CSS ::after — generated content is not selectable or copyable, and a
	// student may legitimately want to copy the English term.
	describe('English gloss span', () => {
		const glossOf = (node: HTMLElement) =>
			Array.from(node.querySelectorAll('span.term-en')).map((s) => s.textContent);

		it('renders the gloss from data-en', async () => {
			const node = createContentNode([{ text: 'efni', dataEn: 'matter' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			expect(glossOf(node)).toEqual([' (e. matter)']);
			action.destroy();
		});

		// Plan step SF.5 (PED-05): a screen reader says the English word in English. Only the
		// word: '(e. …)' is the Icelandic shorthand for 'enska' and stays in the page's
		// language. The span's text is unchanged, so every test above still holds.
		it('marks the English word, and only the word, lang="en"', async () => {
			const node = createContentNode([{ text: 'efni', dataEn: 'matter' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const span = node.querySelector('span.term-en')!;
			expect(span.hasAttribute('lang')).toBe(false);
			expect(Array.from(span.querySelectorAll('[lang]')).map((w) => [w.getAttribute('lang'), w.textContent])).toEqual([
				['en', 'matter']
			]);
			action.destroy();
		});

		it('marks every gloss: one lang="en" word per span, equal to its data-en', async () => {
			const node = createContentNode([
				{ text: 'efni', dataEn: 'matter' },
				{ text: 'frumefni', dataEn: 'chemical element' }
			]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			const words = Array.from(node.querySelectorAll('span.term-en')).map((s) =>
				Array.from(s.querySelectorAll('[lang="en"]')).map((w) => w.textContent)
			);
			expect(words).toEqual([['matter'], ['chemical element']]);
			action.destroy();
		});

		// Control: without the attribute there is nothing to render. Guards the
		// assertions above from passing vacuously.
		it('renders nothing without data-en', async () => {
			const node = createContentNode([{ text: 'efni' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			expect(glossOf(node)).toEqual([]);
			action.destroy();
		});

		// 🔴 Dedupe on the MARKER. An equality test against data-en never matches
		// (the inline gloss is lowercased, data-en is case-preserving), so this is
		// the case that renders the gloss twice if the check is written wrong.
		it('adds no gloss when the text already carries an inline one', async () => {
			const node = createContentNode([
				{ text: 'Avogadrosartala (e. avogadro number)', dataEn: 'Avogadro number' }
			]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			expect(glossOf(node)).toEqual([]);
			action.destroy();
		});

		it('skips a term whose English equals its Icelandic', async () => {
			const node = createContentNode([{ text: 'R', dataEn: 'R' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			expect(glossOf(node)).toEqual([]);
			action.destroy();
		});

		// 🔴 init() returns before the dfn loop when the book ships no glossary,
		// and orverufraedi does exactly that (organic did too, until its
		// withdrawal). A gloss appended inside that loop would never render.
		it('renders even when the glossary is empty', async () => {
			const node = createContentNode([{ text: 'alkylhalid', dataEn: 'alkyl halide' }]);
			const action = glossaryTerms(node, { bookSlug: 'orverufraedi' });
			await flush();

			expect(glossOf(node)).toEqual([' (e. alkyl halide)']);
			action.destroy();
		});

		// 🔴 init() is reachable only from the glossaryHighlighting subscription,
		// so a gloss placed inside it would vanish here.
		it('survives glossary highlighting being turned off', async () => {
			const node = createContentNode([{ text: 'efni', dataEn: 'matter' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			mockGlossaryHighlighting.set(false);
			await flush();

			expect(glossOf(node)).toEqual([' (e. matter)']);
			action.destroy();
		});

		it('toggles off and restores the text exactly', async () => {
			const node = createContentNode([{ text: 'efni', dataEn: 'matter' }]);
			const before = node.textContent;
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();
			expect(node.textContent).not.toBe(before);

			mockShowTermEnglish.set(false);
			await flush();

			expect(glossOf(node)).toEqual([]);
			expect(node.textContent).toBe(before);
			action.destroy();
		});

		// teardown() removes classes and attributes, never a child node — the
		// gloss needs its own removal or destroy() leaves it behind.
		it('removes the gloss on destroy', async () => {
			const node = createContentNode([{ text: 'efni', dataEn: 'matter' }]);
			const before = node.textContent;
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			action.destroy();

			expect(glossOf(node)).toEqual([]);
			expect(node.textContent).toBe(before);
		});

		it('is idempotent — a re-render cannot stack spans', async () => {
			const node = createContentNode([{ text: 'efni', dataEn: 'matter' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			mockShowTermEnglish.set(false);
			await flush();
			mockShowTermEnglish.set(true);
			await flush();

			expect(glossOf(node)).toEqual([' (e. matter)']);
			action.destroy();
		});

		// The announced and the visible English must be the same string: the
		// glossary's `english` is systematically lowercased, data-en is not.
		it('announces the data-en casing, not the glossary one', async () => {
			const node = createContentNode([{ text: 'efnisins', dataEn: 'Matter' }]);
			const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
			await flush();

			expect(getDfnElements(node)[0].getAttribute('aria-label')).toBe(
				'Skilgreining: efni (Matter)'
			);
			action.destroy();
		});

		// 🔴 The 12 Dec 2026 display ruling "gloss" (fix): efni's Fable text writes some
		// glosses AFTER the term, outside the <dfn>, so adding ours printed the English
		// twice ("tvíhegða (e. amphiprotic) (e. amphiprotic)"). The three shapes below
		// are copied from efni d2b20edd3's 14.1 and 19.2, the only three of 1,615
		// data-en terms in chemistry whose following text opens "(e. ".
		describe('when the text right after a <dfn> already opens a gloss', () => {
			it('adds no gloss to any of the three published shapes', async () => {
				const node = createContentNode([
					{ text: 'tvíhegða', dataEn: 'amphiprotic', after: ' (e. amphiprotic) eða, almennar, ' },
					{ text: 'tvíhegða', dataEn: 'amphoteric', after: ' (e. amphoteric), en það hugtak' },
					{ text: 'klóefni', dataEn: 'chelate', after: ' (e. chelate, borið fram „KEY-late“), úr' }
				]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				expect(glossOf(node)).toEqual([]);
				action.destroy();
			});

			// Control: 155 chemistry terms are followed by a bracket that is not a gloss
			// („(einni“, „(Mynd“); the rule must key on "(e. ", never on any bracket.
			it('still glosses a term followed by an ordinary bracket', async () => {
				const node = createContentNode([{ text: 'mól', dataEn: 'mole', after: ' (Mynd 3.2) er' }]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				expect(glossOf(node)).toEqual([' (e. mole)']);
				action.destroy();
			});

			it('still glosses a term when "(e. " comes later in the sentence', async () => {
				const node = createContentNode([
					{ text: 'efni', dataEn: 'matter', after: ' er það sem frumefni (e. element) mynda' }
				]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				expect(glossOf(node)).toEqual([' (e. matter)']);
				action.destroy();
			});

			// Bionic reading and highlights wrap the text that follows a term in
			// elements, so the check reads what follows, not one text node.
			it('reads the following text through an element that wraps it', async () => {
				const node = createContentNode([
					{ text: 'tvíhegða', dataEn: 'amphiprotic', afterWrapped: ' (e. amphiprotic) eða' }
				]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				expect(glossOf(node)).toEqual([]);
				action.destroy();
			});

			it('stays the same after the setting is turned off and on', async () => {
				const node = createContentNode([
					{ text: 'klóefni', dataEn: 'chelate', after: ' (e. chelate, borið fram „KEY-late“), úr' },
					{ text: 'efni', dataEn: 'matter', after: ' er' }
				]);
				const before = node.textContent;
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();
				mockShowTermEnglish.set(false);
				await flush();
				expect(node.textContent).toBe(before);
				mockShowTermEnglish.set(true);
				await flush();

				expect(glossOf(node)).toEqual([' (e. matter)']);
				action.destroy();
			});

			// The ruling names the section text's <dfn>; a key-terms <dt> carries its
			// gloss in its own text, and what follows it is the <dd>.
			it('leaves a key-terms <dt> as it was, whatever its <dd> starts with', async () => {
				const node = createKeyTermsNode([{ text: 'afrúning', dataEn: 'rounding' }]);
				node.querySelector('dd')!.textContent = '(e. rounding) Skilgreining.';
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				expect(glossOf(node)).toEqual([' (e. rounding)']);
				action.destroy();
			});
		});

		// Ruling (i), 2026-10-03: the key-terms <dt> carries data-en too, and
		// vefur renders its gloss. Without this, retiring efni's inline gloss
		// strips the English from every key-terms entry.
		describe('on a key-terms <dt>', () => {
			it('renders the gloss from data-en inside the <dt>', async () => {
				const node = createKeyTermsNode([{ text: 'afrúning', dataEn: 'rounding' }]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				expect(glossOf(node)).toEqual([' (e. rounding)']);
				expect(node.querySelector('span.term-en')?.parentElement?.tagName).toBe('DT');
				action.destroy();
			});

			it('marks the <dt> gloss\'s English word lang="en" too (SF.5)', async () => {
				const node = createKeyTermsNode([{ text: 'afrúning', dataEn: 'rounding' }]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				expect(node.querySelector('dt span.term-en [lang="en"]')?.textContent).toBe('rounding');
				action.destroy();
			});

			// efni main emits both today: `<dt data-en="rounding">afrúning (e. rounding)</dt>`.
			it('adds no gloss when the <dt> already carries the inline one', async () => {
				const node = createKeyTermsNode([{ text: 'afrúning (e. rounding)', dataEn: 'rounding' }]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				expect(glossOf(node)).toEqual([]);
				action.destroy();
			});

			// 59 of chemistry's <dt data-en> carry no inline gloss, mostly because the
			// English is the Icelandic ("gas", "plasma", "kelvin (K)").
			it('skips a <dt> whose English equals its Icelandic', async () => {
				const node = createKeyTermsNode([{ text: 'kelvin (K)', dataEn: 'kelvin (K)' }]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				expect(glossOf(node)).toEqual([]);
				action.destroy();
			});

			it('removes the gloss when the setting is turned off', async () => {
				const node = createKeyTermsNode([{ text: 'afrúning', dataEn: 'rounding' }]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();
				mockShowTermEnglish.set(false);
				await flush();

				expect(glossOf(node)).toEqual([]);
				expect(node.querySelector('dt')?.textContent).toBe('afrúning');
				action.destroy();
			});

			// 🔴 Option (i) widens the GLOSS pass only. A <dt> made a tooltip term
			// gets role="button", the amber underline and a tooltip repeating the
			// <dd> printed right beneath it, which is exactly what made (ii) the
			// worse option. 'efni' is in the mock glossary, so the tooltip loop
			// would match it if it ever walked <dt>.
			it('gets the gloss but never becomes a tooltip term', async () => {
				const node = createKeyTermsNode([{ text: 'efni', dataEn: 'matter' }]);
				const action = glossaryTerms(node, { bookSlug: 'efnafraedi-2e' });
				await flush();

				const dt = node.querySelector('dt')!;
				expect(glossOf(node)).toEqual([' (e. matter)']);
				expect(dt.classList.contains('glossary-term')).toBe(false);
				expect(dt.hasAttribute('role')).toBe(false);
				action.destroy();
			});
		});
	});
});
