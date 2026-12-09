import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Vitest runs with the repo root as the working directory (see vitest.config.ts).
const CONTENT_CSS = readFileSync(join(process.cwd(), 'static/styles/content.css'), 'utf8');

/**
 * Cross-repo CSS contract (R6-5). The CNXML pipeline (namsbokasafn-efni) emits
 * biology feature boxes as `<aside class="note note-visual-connection">` (single
 * hyphenated class), mirroring the working `note-interactive` form. A stale
 * compound selector (`aside.note.visual-connection`) matches nothing, leaving
 * ~214 boxes unstyled. Guard the corrected selectors against regression.
 */
describe('content.css biology note selectors (R6-5)', () => {
	// The classes efni actually emits (verified against synced liffraedi-2e HTML).
	const EMITTED = ['note-visual-connection', 'note-evolution', 'note-career'];

	for (const cls of EMITTED) {
		it(`styles aside.${cls} (hyphenated, as emitted)`, () => {
			expect(CONTENT_CSS).toContain(`aside.${cls}`);
		});

		it(`does not use the dead compound selector aside.note.${cls.replace('note-', '')}`, () => {
			expect(CONTENT_CSS).not.toContain(`aside.note.${cls.replace('note-', '')}`);
		});
	}
});

/**
 * Alpha list marker contract (R5-1). The CNXML pipeline (efni Task E5) emits enumerated
 * lists with an inline `style="list-style-type: lower-alpha|upper-alpha"`. The decimal
 * default must be scoped so it never overrides that inline marker (a,b,c,d option lists
 * must match their letter answer key).
 */
describe('content.css enumerated-list marker (R5-1)', () => {
	it('scopes the decimal default so an inline list-style-type wins', () => {
		// Quote style is normalised by Prettier — accept either.
		expect(CONTENT_CSS).toMatch(/ol:not\(\[style\*=["']list-style-type["']\]\)/);
	});

	it('does not force decimal unconditionally on every ol', () => {
		// The bare `article.cnx-module ol { … }` block must not set list-style-type.
		const bareOl = CONTENT_CSS.match(/article\.cnx-module ol \{[^}]*\}/);
		expect(bareOl?.[0]).not.toMatch(/list-style-type/);
	});
});

/**
 * Acidic/ionizable-H marker (P0-9, pairs with efni Task E8). `<em class="emphasis-one">`
 * marks the dissociable H in ionization-constant tables; it must render bold and coloured
 * rather than the plain italic of a bare <em>.
 */
describe('content.css emphasis-one marker (P0-9)', () => {
	it('defines a rule for em.emphasis-one', () => {
		expect(CONTENT_CSS).toContain('em.emphasis-one');
	});

	it('defines the emphasis-one colour variable (light + dark)', () => {
		const defs = CONTENT_CSS.match(/--emphasis-one-color:/g) ?? [];
		expect(defs.length).toBeGreaterThanOrEqual(2);
	});
});

/** The text of each block opened by `prelude` (e.g. '@media screen'), braces included. */
function blocksOf(css: string, prelude: string): string[] {
	const blocks: string[] = [];
	for (let at = css.indexOf(prelude); at !== -1; at = css.indexOf(prelude, at + prelude.length)) {
		const open = css.indexOf('{', at);
		let depth = 0;
		for (let i = open; i < css.length; i++) {
			if (css[i] === '{') depth++;
			else if (css[i] === '}' && --depth === 0) {
				blocks.push(css.slice(at, i + 1));
				break;
			}
		}
	}
	return blocks;
}

/**
 * The innermost rules in `css`: each one's selectors, split at top-level commas and with their
 * whitespace collapsed, and its body. The prelude of a block that holds rules is never one.
 */
function rulesOf(css: string): { selectors: string[]; body: string }[] {
	return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, prelude, body]) => {
		const selectors: string[] = [];
		let depth = 0;
		let start = 0;
		for (let i = 0; i < prelude.length; i++) {
			if (prelude[i] === '(') depth++;
			else if (prelude[i] === ')') depth--;
			else if (prelude[i] === ',' && depth === 0) {
				selectors.push(prelude.slice(start, i));
				start = i + 1;
			}
		}
		selectors.push(prelude.slice(start));
		return { selectors: selectors.map((s) => s.replace(/\s+/g, ' ').trim()), body };
	});
}

/** The at-rule a block opens with, e.g. '@media screen and (min-width: 1280px)'. */
const preludeOf = (block: string) => block.slice(0, block.indexOf('{')).trim();
/** What a block holds, without its braces. */
const insideOf = (block: string) => block.slice(block.indexOf('{') + 1, -1);
/** An @media block each of whose queries is a screen query: so not '@media screen, print'. */
const forScreenOnly = (block: string) =>
	preludeOf(block)
		.replace(/^@media\s+/, '')
		.split(',')
		.every((query) => /^(only\s+)?screen(\s+and\s|$)/.test(query.trim()));

const CSS_WITHOUT_COMMENTS = CONTENT_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
const RULES = rulesOf(CSS_WITHOUT_COMMENTS);
/** The body of the rule whose selectors include `selector` exactly ('' if there is none). */
const ruleFor = (selector: string) => RULES.find((r) => r.selectors.includes(selector))?.body ?? '';

/**
 * Reading-area scroll boxes (fix/reading-area-overflow-and-settings, 2026-12-09). On paper a
 * scroll box cuts its overflow off for good, so the rules that give maths paragraphs and lists
 * one stay inside @media screen (Ctrl+P prints with print media) and inside the reading area
 * (the PDFs are made from the /print pages under screen media, and those have none).
 */
describe('content.css reading-area scroll boxes', () => {
	const screen = blocksOf(CSS_WITHOUT_COMMENTS, '@media').filter(forScreenOnly);
	const outside = screen.reduce((css, block) => css.replace(block, ''), CSS_WITHOUT_COMMENTS);
	const boxes = screen
		.flatMap((block) => rulesOf(insideOf(block)))
		.filter((rule) => /overflow-x:\s*auto/.test(rule.body))
		.flatMap((rule) => rule.selectors);
	/** A selector that picks a box by the maths it holds, as both scroll-box rules do. */
	const BY_MATHS = /:has\([^)]*mjx-container/;

	it('gives paragraphs, definitions and captions that hold maths a scroll box, on screen', () => {
		expect(boxes.some((s) => /:is\(p, dd, figcaption\):has\(mjx-container\)$/.test(s))).toBe(true);
	});

	it('gives lists whose items hold maths a scroll box, on screen', () => {
		expect(boxes.some((s) => /:is\(ol, ul\):has\([^)]*mjx-container[^)]*\)$/.test(s))).toBe(true);
	});

	it('has no rule that picks a box by its maths outside @media screen', () => {
		expect(outside).not.toMatch(BY_MATHS);
	});

	it('keeps every such box inside the reading area', () => {
		expect(boxes.filter((s) => !s.startsWith('div.reading-content '))).toEqual([]);
	});

	it('keeps a display equation in such a box within the column from 1280px', () => {
		// From 1280px app.css centres a display equation on the column (width: fit-content, then
		// left: 50% and back by half its width); in a box, a wide one would hang past the box's
		// left edge, where no scroll reaches. One rule takes all of that back, for exactly the
		// boxes: a box added or widened without it, or a part of it dropped, is the same loss.
		const resets = screen
			.filter((block) => preludeOf(block) === '@media screen and (min-width: 1280px)')
			.flatMap((block) => rulesOf(insideOf(block)))
			.filter((rule) => rule.selectors.some((s) => s.endsWith(' .equation-wrapper')));
		expect(resets).toHaveLength(1);
		expect([...resets[0].selectors].sort()).toEqual(
			boxes
				.filter((s) => BY_MATHS.test(s))
				.map((s) => `${s} .equation-wrapper`)
				.sort()
		);
		for (const undo of [
			/(^|[\s;])width:\s*auto\s*(;|$)/,
			/(^|[\s;])max-width:\s*none\s*(;|$)/,
			/(^|[\s;])left:\s*auto\s*(;|$)/,
			/(^|[\s;])transform:\s*none\s*(;|$)/
		])
			expect(resets[0].body).toMatch(undo);
	});
});

/**
 * Chapter-end pages take the reader's chosen face (--font-family-base) in the reader. The /print
 * pages set no such variable, so there the rule would put its sans-serif fallback in place of
 * print.css's Literata: it must stay inside the reading area, which /print does not have.
 */
describe('content.css chapter-end face', () => {
	it("sets the reader's face on chapter-end pages in the reading area only", () => {
		const chapterEnd = RULES.filter((rule) => /--font-family-base/.test(rule.body))
			.flatMap((rule) => rule.selectors)
			.filter((s) => s.includes('article.chapter-resource'));
		expect(chapterEnd).toEqual(['div.reading-content article.chapter-resource']);
	});
});

/**
 * Dark answer-key boxes. The answer key emits `.answer-entry`; the old dark rule named
 * `.answer-key-entry` under `.cnx-module`, matched nothing, and left a light box under light
 * text (1.16:1).
 */
describe('content.css dark answer-key boxes', () => {
	it('themes .answer-entry on the answer-key page', () => {
		expect(CSS_WITHOUT_COMMENTS).toMatch(
			/\.dark article\.chapter-resource\.answer-key \.answer-entry\s*\{/
		);
	});

	it('does not use the dead .answer-key-entry selector', () => {
		expect(CSS_WITHOUT_COMMENTS).not.toContain('answer-key-entry');
	});

	it('puts the drawings in an answer on a white card, as figures are', () => {
		// Black line art on a transparent ground: on the dark box it was 1.27:1
		expect(
			ruleFor('.dark article.chapter-resource.answer-key .answer-entry .media-inline img')
		).toMatch(/background-color:\s*#ffffff/);
	});

	it('keeps a scaled-down drawing at 60% on that card', () => {
		expect(
			ruleFor('.dark article.chapter-resource.answer-key .answer-entry .media-inline.scaled-down img')
		).toMatch(/max-width:\s*60%/);
	});
});
