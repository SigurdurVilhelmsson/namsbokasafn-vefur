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
/** app.css, where the focus ring is drawn (*:focus-visible) */
const APP_CSS = readFileSync(join(process.cwd(), 'src/app.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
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

	/*
	 * Room for the focus ring. A box cuts what passes its padding edge, the ring app.css draws
	 * 4px outside a focused link, term or equation included, so each box gets padding at its sides
	 * with an equal negative margin: the edge moves out, the text stays put. A room is a rule on
	 * screen whose inline end margin is negative.
	 */
	const rooms = screen
		.flatMap((block) => rulesOf(insideOf(block)))
		.filter((rule) => inline(rule.body, 'margin')[1] < 0);
	/** The prelude of the @media block a screen rule sits in (the innermost, should one ever be nested). */
	const blockOf = new Map(
		[...screen]
			.sort((a, b) => b.length - a.length)
			.flatMap((block) =>
				rulesOf(insideOf(block)).map((rule): [string, string] => [JSON.stringify(rule), preludeOf(block)])
			)
	);

	it('keeps the boxes and their rooms in one plain @media screen block, which no width narrows', () => {
		// A room in a block scoped to some widths would leave the boxes without it at the others, with
		// their rings cut again there; the boxes themselves exist at every width on screen
		const boxRules = screen
			.flatMap((block) => rulesOf(insideOf(block)))
			.filter((rule) => /overflow-x:\s*auto/.test(rule.body) && rule.selectors.some((s) => BY_MATHS.test(s)));
		expect(boxRules.length).toBeGreaterThan(0);
		expect(rooms.length).toBeGreaterThan(0);
		for (const rule of [...boxRules, ...rooms])
			expect(blockOf.get(JSON.stringify(rule)), rule.selectors[0]).toBe('@media screen');
	});

	it("gives each room at least the reach of app.css's focus ring", () => {
		// app.css's *:focus-visible draws the ring its outline-offset plus its outline outside the
		// element (or a box-shadow's spread, if that reaches further). A room narrower than that still
		// cuts it. A list's start side is the padding that holds its numbers, not a room.
		const ring = rulesOf(APP_CSS).find((r) => r.selectors.includes('*:focus-visible'))?.body ?? '';
		const reach = Math.max(
			px(decl(ring, 'outline-offset')) + px(decl(ring, 'outline').split(/\s+/)[0]),
			px(decl(ring, 'box-shadow').split(/\s+/)[3] ?? '0')
		);
		expect(reach).toBeGreaterThan(0);
		for (const rule of rooms) {
			const [padStart, padEnd] = inline(rule.body, 'padding');
			expect(padEnd, rule.selectors[0]).toBeGreaterThanOrEqual(reach);
			if (!rule.selectors.some((s) => s.includes(':is(ol, ul)')))
				expect(padStart, rule.selectors[0]).toBeGreaterThanOrEqual(reach);
		}
	});

	it('gives each box room for the focus ring at its sides', () => {
		const roomed = (box: string) =>
			rooms.some((rule) => rule.selectors.some((s) => s === box || s.startsWith(`${box}:not(`)));
		expect(boxes.filter((s) => BY_MATHS.test(s) && !roomed(s))).toEqual([]);
	});

	it('pairs each room with an equal negative margin, so the text stays where it was', () => {
		// A key term's definition is indented by its own rule: its room comes out of that indent
		const indent = (selector: string) =>
			selector.includes(' section.glossary dd')
				? sides(decl(ruleFor('article.cnx-module section.glossary dd'), 'margin')).left
				: 0;
		for (const rule of rooms) {
			const [padStart, padEnd] = inline(rule.body, 'padding');
			const [marginStart, marginEnd] = inline(rule.body, 'margin');
			expect(padEnd, rule.selectors[0]).toBeGreaterThan(0);
			expect(padEnd + marginEnd, rule.selectors[0]).toBe(0);
			for (const selector of rule.selectors)
				expect(padStart + marginStart, selector).toBe(indent(selector));
		}
	});

	it('gives a room of their own to the boxes whose own margin the generic room would break', () => {
		// The answer key's margin: 0 outranks the generic room, which would leave its padding without
		// the negative margin; the generic room outranks a key term's 20px indent, which it would
		// take away. Either way the text would move, so each gets a room keyed on its own rule.
		const own = rooms.flatMap((rule) => rule.selectors);
		for (const page of ['article.chapter-resource.answer-key .answer-entry p', 'article.cnx-module section.glossary dd']) {
			expect(decl(ruleFor(page), 'margin'), page).not.toBe('');
			expect(own, page).toContain(`div.reading-content ${page}:has(mjx-container)`);
		}
	});

	it("keeps a list's left padding, which holds its numbers: its room is at the end only", () => {
		const lists = rooms.filter((rule) => rule.selectors.some((s) => s.includes(':is(ol, ul)')));
		expect(lists.length).toBeGreaterThan(0);
		for (const rule of lists) {
			expect(inline(rule.body, 'padding')[0]).toBe(0);
			expect(inline(rule.body, 'margin')[0]).toBe(0);
		}
	});

	it('leaves the paragraphs of notes and examples their own padding, which holds the ring', () => {
		const generic = rooms.find((rule) =>
			rule.selectors.some((s) => s.startsWith('div.reading-content article :is(p, dd, figcaption)'))
		);
		// However prettier wraps the :not( … ), as one selector
		expect(generic?.selectors.map((s) => s.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')'))).toEqual([
			'div.reading-content article :is(p, dd, figcaption):has(mjx-container):not(aside.note p, aside.example p)'
		]);
		// Their own padding, at every width, is at least the room the others get
		const room = inline(generic!.body, 'padding')[1];
		const own = RULES.filter((rule) =>
			rule.selectors.some((s) =>
				['article.cnx-module aside.note p', 'article.cnx-module aside.example p'].includes(s)
			)
		);
		expect(own.length).toBeGreaterThanOrEqual(2);
		for (const rule of own) {
			const { left, right } = sides(decl(rule.body, 'padding'));
			expect(Math.min(left, right), rule.selectors.join(', ')).toBeGreaterThanOrEqual(room);
		}
	});

	it('keeps every room on screen and in the reading area', () => {
		expect(rooms.flatMap((rule) => rule.selectors).filter((s) => !s.startsWith('div.reading-content '))).toEqual(
			[]
		);
		expect(outside).not.toMatch(/margin-inline(-start|-end)?\s*:[^;{}]*-\d/);
	});
});

/** content.css without its @media blocks: what every surface gets, the reader, Ctrl+P and /print. */
const EVERYWHERE = rulesOf(
	blocksOf(CSS_WITHOUT_COMMENTS, '@media').reduce((css, block) => css.replace(block, ''), CSS_WITHOUT_COMMENTS)
);

/**
 * MathJax's own rule for its drawings. The maths is pre-rendered, so MathJax never runs here to add
 * its stylesheet, and without the rule a browser clips each drawing to its box: four × signs, in
 * pieces 0.036ex wide, were drawn nowhere. e2e/formula-ink.spec.ts checks the pixels.
 */
describe('content.css formula drawings', () => {
	const drawing = 'mjx-container[jax="SVG"] > svg';

	it("shows the ink outside a drawing's box on every surface, print too", () => {
		const rule = EVERYWHERE.find((r) => r.selectors.includes(drawing));
		expect(decl(rule?.body ?? '', 'overflow')).toBe('visible');
	});

	// The print styles give drawings height: auto, so a piece 0.036ex wide widened to 1px grows 63px tall
	it("leaves out the min-width and min-height of MathJax's rule", () => {
		const sized = RULES.filter((r) => r.selectors.includes(drawing) && /min-(width|height|inline-size|block-size)/.test(r.body));
		expect(sized).toEqual([]);
	});

	it('leaves the pieces MathJax nests in a drawing their own clip, which cuts them to length', () => {
		const visible = RULES.filter((r) => decl(r.body, 'overflow') === 'visible').flatMap((r) => r.selectors);
		expect(visible.filter((s) => /\bsvg\b/.test(s))).toEqual([drawing]);
	});
});

/**
 * An example box has no side padding of its own: its paragraphs bring theirs, and so must the lists
 * beside them, or their text runs to the box's border. e2e/example-lists.spec.ts checks the edges.
 */
describe('content.css lists in examples', () => {
	const paragraph = 'article.cnx-module aside.example p';
	const list = 'article.cnx-module aside.example > :is(ol, ul)';
	const phone = blocksOf(CSS_WITHOUT_COMMENTS, '@media')
		.filter((block) => preludeOf(block) === '@media (max-width: 768px)')
		.flatMap((block) => rulesOf(insideOf(block)));

	for (const [where, rules] of [
		['at every width', EVERYWHERE],
		['up to 768px, where the paragraphs have less', phone]
	] as const) {
		it(`end where the paragraphs do, ${where}`, () => {
			const body = (selector: string) => rules.find((r) => r.selectors.includes(selector))?.body ?? '';
			const { right } = sides(decl(body(paragraph), 'padding'));
			expect(right).toBeGreaterThan(0);
			expect(inline(body(list), 'padding')[1]).toBe(right);
		});
	}
});

/** A rule body's declarations in source order, as [property, value]. */
const declarations = (body: string): [string, string][] =>
	body
		.split(';')
		.map((d) => d.match(/^\s*([-\w]+)\s*:\s*([\s\S]*?)\s*$/))
		.filter((m): m is RegExpMatchArray => m !== null)
		.map((m) => [m[1], m[2]]);

/** The value of `prop` in a rule body, the last one if it is set twice (as the cascade has it); '' if it is not set. */
function decl(body: string, prop: string): string {
	return declarations(body).filter(([p]) => p === prop).pop()?.[1] ?? '';
}

/** A px length, e.g. '-6px' → -6; 0 for '0', NaN for anything else. */
const px = (value: string) => (value === '0' ? 0 : /^-?\d+(\.\d+)?px$/.test(value) ? parseFloat(value) : NaN);

/**
 * A rule's inline [start, end] margin or padding in px, as the cascade resolves it within the rule:
 * each side takes the last declaration that sets it, in any form (the physical shorthand, the
 * logical shorthand and longhands, the physical sides; the text runs left to right). 0 if none does.
 */
function inline(body: string, box: 'margin' | 'padding'): [number, number] {
	let [start, end] = [0, 0];
	for (const [prop, value] of declarations(body)) {
		const v = value.split(/\s+/).filter(Boolean).map(px);
		if (prop === box) [start, end] = [v[3] ?? v[1] ?? v[0], v[1] ?? v[0]];
		else if (prop === `${box}-inline`) [start, end] = [v[0], v[1] ?? v[0]];
		else if (prop === `${box}-inline-start` || prop === `${box}-left`) start = v[0];
		else if (prop === `${box}-inline-end` || prop === `${box}-right`) end = v[0];
	}
	return [start, end];
}

/** The left and right of a physical margin or padding shorthand ('5px 0 0 20px'), in px. */
function sides(shorthand: string): { left: number; right: number } {
	const v = shorthand.split(/\s+/).filter(Boolean).map(px);
	return { right: v[1] ?? v[0], left: v[3] ?? v[1] ?? v[0] };
}

/**
 * Chapter-end tables (article.chapter-resource) scroll as module tables do. Before, only app.css's
 * phone rule gave them a scroll box, so from 641px a table wider than the column ran past it, and
 * was cut off where it also passed the edge of <main>. On paper a scroll box cuts a table off for
 * good, so the rule stays on screen and in the reading area: in the boxes' own @media screen block,
 * which no width can narrow.
 */
describe('content.css chapter-end tables', () => {
	const screen = blocksOf(CSS_WITHOUT_COMMENTS, '@media').filter(forScreenOnly);
	const outside = screen.reduce((css, block) => css.replace(block, ''), CSS_WITHOUT_COMMENTS);
	const chapterEnd = screen
		.flatMap((block) => rulesOf(insideOf(block)))
		.filter((rule) => rule.selectors.includes('div.reading-content article.chapter-resource table'));

	it('gives them the scroll box module tables have, on screen and in the reading area', () => {
		expect(chapterEnd).toHaveLength(1);
		// In a block scoped to some widths, a table would be cut off again at the others
		const holding = screen.filter((block) =>
			rulesOf(insideOf(block)).some((rule) =>
				rule.selectors.includes('div.reading-content article.chapter-resource table')
			)
		);
		expect(holding.map(preludeOf)).toEqual(['@media screen']);
		const module = ruleFor('article.cnx-module table');
		for (const prop of ['display', 'overflow-x', '-webkit-overflow-scrolling']) {
			expect(decl(module, prop), prop).not.toBe('');
			expect(decl(chapterEnd[0].body, prop), prop).toBe(decl(module, prop));
		}
	});

	it('has no rule outside @media screen that makes them scroll', () => {
		const scrolling = rulesOf(outside).filter(
			(rule) =>
				rule.selectors.some((s) => /article\.chapter-resource\b.*\btable\b/.test(s)) &&
				/overflow(-x)?\s*:/.test(rule.body)
		);
		expect(scrolling).toEqual([]);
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

	it('puts the drawings in an answer, and every other inline drawing, on a white card, as figures are', () => {
		// Black line art on a transparent ground: on the dark answer box it was 1.27:1, and on the
		// dark page, between a section's paragraphs, 1.17:1
		expect(ruleFor('.dark div.reading-content .media-inline img')).toMatch(
			/background-color:\s*#ffffff/
		);
	});

	it('puts inline drawings on white in the light theme too, as figures are', () => {
		// Some are drawn for a white page and use white as if it were the paper, which the warm
		// page and the notes' grounds show as white shapes
		expect(ruleFor('.media-inline img')).toMatch(/background-color:\s*#ffffff/);
	});

	it('keeps a scaled-down drawing at 60% on that card', () => {
		expect(ruleFor('.dark div.reading-content .media-inline.scaled-down img')).toMatch(
			/max-width:\s*60%/
		);
	});
});

/**
 * A drawing that stays inside a paragraph or a table cell gets the white ground an inline drawing
 * between paragraphs gets: many are line art on a transparent background, black on the dark page.
 * efni writes one as `span.scaled-down`, or unclassed, as a bare image in the paragraph or cell.
 */
describe('content.css drawings that stay inside a paragraph or a table cell', () => {
	it('sit on white, whether efni wraps them in span.scaled-down or writes them bare', () => {
		const rule = RULES.find((r) => r.selectors.includes('div.reading-content span.scaled-down img'));
		expect(rule?.body).toMatch(/background-color:\s*#ffffff/);
		expect(rule?.selectors).toEqual(
			expect.arrayContaining(['div.reading-content p > img', 'div.reading-content :is(td, th) > img'])
		);
	});
});

/**
 * efni's B11a ([USER] ruling 2026-12-10): a scaled-down drawing that stays inside a paragraph
 * (`span.scaled-down`) gets the 60% cap a scaled-down drawing between paragraphs gets.
 */
describe('content.css scaled-down drawings inside paragraphs', () => {
	it('caps them at 60%', () => {
		expect(ruleFor('span.scaled-down img')).toMatch(/max-width:\s*60%/);
	});

	it('with the very rule that caps one between paragraphs', () => {
		const rule = RULES.find((r) => r.selectors.includes('span.scaled-down img'));
		expect(rule?.selectors).toContain('.media-inline.scaled-down img');
	});

	// In a table cell the 60% would resolve against the cell, which our table layout makes
	// narrower than OpenStax's (efni's B11a-td): there the drawing keeps Tailwind's 100%
	it('but not in a table cell', () => {
		expect(ruleFor(':is(td, th) span.scaled-down img')).toMatch(/max-width:\s*100%/);
	});
});

/**
 * Step lists. OpenStax labels the items of a `stepwise` list 'Step 1.', and [USER] chose 'Skref 1.'
 * for ours (2026-12-24). e2e/step-lists.spec.ts reads the labels as they are drawn and spoken.
 */
describe('content.css step lists', () => {
	const list = 'article.cnx-module ol.stepwise';
	const everywhere = rulesOf(
		blocksOf(CSS_WITHOUT_COMMENTS, '@media').reduce((css, block) => css.replace(block, ''), CSS_WITHOUT_COMMENTS)
	);
	const phone = blocksOf(CSS_WITHOUT_COMMENTS, '@media')
		.filter((block) => preludeOf(block) === '@media (max-width: 768px)')
		.flatMap((block) => rulesOf(insideOf(block)));
	/** Where the rule of `rules` that has `selector` stands, and its body */
	const find = (rules: typeof RULES, selector: string) => {
		const at = rules.findIndex((r) => r.selectors.includes(selector));
		return { at, body: rules[at]?.body ?? '' };
	};

	it("count 'Skref 1.', 'Skref 2.' and so on", () => {
		const style = find(everywhere, '@counter-style skref').body;
		expect(decl(style, 'system')).toBe('extends decimal');
		expect(decl(style, 'prefix')).toMatch(/^(["'])Skref \1$/);
	});

	it('take that label on every surface, print too, on module and chapter-end pages', () => {
		for (const selector of [list, 'article.chapter-resource ol.stepwise'])
			expect(decl(find(everywhere, selector).body, 'list-style-type'), selector).toBe('skref');
	});

	it('come after the decimal default, which is as specific', () => {
		const decimal = everywhere.findIndex((r) =>
			r.selectors.some((s) => /^article\.cnx-module ol:not\(\[style\*=/.test(s))
		);
		expect(decimal).toBeGreaterThanOrEqual(0);
		expect(find(everywhere, list).at).toBeGreaterThan(decimal);
	});

	// Safari before 17 has no @counter-style and drops the declaration that names one. In the shorthand
	// it would drop the position too, and the '1.' it falls back to would hang in a gutter that a phone
	// no longer has, cut off by the list's scroll box
	it('set the position apart from the type, for browsers without @counter-style', () => {
		const { body } = find(everywhere, list);
		expect(decl(body, 'list-style-position')).toBe('inside');
		expect(decl(body, 'list-style')).toBe('');
	});

	it("start where an example's paragraphs do, at every width", () => {
		const paragraph = 'article.cnx-module aside.example p';
		const inExample = 'article.cnx-module aside.example > ol.stepwise';
		const left = (rules: typeof RULES, selector: string) => inline(find(rules, selector).body, 'padding')[0];
		expect(left(everywhere, 'article.cnx-module ol')).toBe(left(everywhere, paragraph));
		expect(left(phone, paragraph)).toBeGreaterThan(0);
		expect(left(phone, inExample)).toBe(left(phone, paragraph));
	});
});
