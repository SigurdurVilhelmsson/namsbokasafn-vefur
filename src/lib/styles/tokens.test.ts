// @vitest-environment node
/**
 * Colour-token contrast ratchet (reader-review plan step S1.1; register UI-24, UI-02).
 *
 * Reads the light (`:root`) and dark (`.dark`) colour tokens from `src/app.css` and checks
 * every pair below against WCAG 2.1: 4.5:1 for text (1.4.3), 3:1 for the focus ring (1.4.11).
 *
 * Today's failures are listed in KNOWN_FAILURES with the ratio measured on 2026-10-23.
 * The test fails when:
 *   - a pair that is not listed drops below its minimum (a new failure);
 *   - a listed pair gets worse than its recorded ratio;
 *   - a listed pair now passes: delete its entry as the fix lands (plan M2, UI-02).
 *
 * --text-disabled has no pair on purpose: WCAG 1.4.3 exempts the text of a disabled control,
 * and the token keeps the old, fainter tertiary values for that text only.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const APP_CSS = fileURLToPath(new URL('../../app.css', import.meta.url));

type Tokens = Record<string, string>;

/** The custom properties declared in the first block whose selector is exactly `selector`. */
function tokenBlock(css: string, selector: string): Tokens {
	const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const match = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`));
	if (!match) throw new Error(`No "${selector} {" block in src/app.css`);
	const body = match[1].replace(/\/\*[\s\S]*?\*\//g, '');
	return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

function rgb(hex: string): [number, number, number] {
	let h = hex.trim().replace(/^#/, '');
	if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h)) throw new Error(`Not a hex colour: "${hex}"`);
	if (h.length === 3) h = [...h].map((c) => c + c).join('');
	return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** WCAG 2.x relative luminance. */
function luminance(hex: string): number {
	const [r, g, b] = rgb(hex).map((c) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, from 1 to 21. */
function contrastRatio(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ['--bg-primary', '--bg-secondary', '--bg-tertiary', '--accent-light', '--accent-subtle'];

interface Pair {
	fg: string;
	bg: string;
	min: number;
	use: string;
	/** Only in these themes (default: both). */
	themes?: string[];
}

const PAIRS: Pair[] = [
	...['--text-primary', '--text-secondary', '--text-tertiary'].flatMap((fg) =>
		SURFACES.map((bg) => ({ fg, bg, min: 4.5, use: 'text on a surface' }))
	),
	// Amber used as text or as an icon on a surface: links, 'Vistað', objective numbers, the
	// sidebar's current section (D01, UI-02). The accent itself is for fills and borders.
	...SURFACES.map((bg) => ({ fg: '--accent-strong', bg, min: 4.5, use: 'amber text' })),
	// Text and icons on the accent fill and its hover: .btn-accent, selected segments (see
	// accentText.test.ts). D01: ink, so the hover turns lighter in light mode.
	{ fg: '--on-accent', bg: '--accent-color', min: 4.5, use: 'ink on the accent fill' },
	{ fg: '--on-accent', bg: '--accent-fill-hover', min: 4.5, use: 'ink on the accent hover' },
	// A switch's knob (ui/Switch.svelte, SF.2) is --focus-gap on both tracks: --focus-ring when
	// on (the ring pairs below hold it) and --border-input when off (this pair).
	{ fg: '--focus-gap', bg: '--border-input', min: 3, use: 'switch knob on the off track' },
	// Text fields and switch tracks: a boundary needs 3:1 (WCAG 1.4.11).
	...['--bg-primary', '--bg-secondary', '--accent-light'].map((bg) => ({
		fg: '--border-input',
		bg,
		min: 3,
		use: 'input border'
	})),
	// The one *:focus-visible rule (plan step S2.2, D01, UI-07): a --focus-ring outline over a
	// solid --focus-gap, so the ring needs 3:1 against the gap inside it and against every
	// surface outside it. Native radios use --focus-ring as their accent colour too.
	...['--focus-gap', ...SURFACES].map((bg) => ({ fg: '--focus-ring', bg, min: 3, use: 'focus ring and radios' })),
	// A light-theme radio has a white face (dark mode paints it dark).
	{ fg: '--focus-ring', bg: '#ffffff', min: 3, use: 'radio on its white face', themes: ['light'] },
	// The flashcard rating buttons (S4.2, UI-16): each rating's label on its tint, and the
	// interval preview, in --text-secondary, on the same tint.
	...['again', 'hard', 'good', 'easy'].flatMap((r) => [
		{ fg: `--rating-${r}`, bg: `--rating-${r}-bg`, min: 4.5, use: `'${r}' rating label` },
		{ fg: '--text-secondary', bg: `--rating-${r}-bg`, min: 4.5, use: `'${r}' interval preview` }
	]),
	// Status colours (plan step SF.1, UI-16), none of them the accent: a strong tone for text
	// and icons on every surface and on its own soft fill, and an ink on the strong fill (a
	// completed objective's check). A bar or a boundary in a strong tone needs only 3:1.
	...['success', 'warning', 'danger', 'info'].flatMap((status) => [
		...SURFACES.map((bg) => ({ fg: `--${status}-strong`, bg, min: 4.5, use: `${status} text and icons` })),
		{ fg: `--${status}-strong`, bg: `--${status}-soft`, min: 4.5, use: `${status} text on its soft fill` }
	]),
	{ fg: '--on-success', bg: '--success-strong', min: 4.5, use: 'ink on the success fill' }
];

const key = (theme: string, p: Pair) => `${theme}: ${p.fg} on ${p.bg} (min ${p.min})`;

/**
 * Empty since plan step S2.2. On main 62ea95e (2026-10-23) the light ring, then
 * --accent-color, was 2.66:1 on --bg-primary and 2.92:1 on --bg-secondary; plan step S2.1
 * (D01) fixed every text pair. A new entry needs a reason in its PR.
 */
const KNOWN_FAILURES: Record<string, number> = {};

const css = readFileSync(APP_CSS, 'utf8');
const light = tokenBlock(css, ':root');
const THEMES: Record<string, Tokens> = { light, dark: { ...light, ...tokenBlock(css, '.dark') } };

function resolve(tokens: Tokens, name: string): string {
	if (name.startsWith('#')) return name;
	const value = tokens[name];
	if (!value) throw new Error(`Token ${name} is not defined`);
	return value;
}

describe('contrastRatio', () => {
	it('gives 21:1 for black on white', () => {
		expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
	});

	it('gives 1:1 for a colour on itself', () => {
		expect(contrastRatio('#c78c20', '#c78c20')).toBeCloseTo(1, 5);
	});
});

const pairsFor = (theme: string) => PAIRS.filter((p) => !p.themes || p.themes.includes(theme));

describe.each(Object.keys(THEMES))('%s theme tokens', (theme) => {
	it.each(pairsFor(theme).map((p) => [key(theme, p), p] as const))('%s', (name, pair) => {
		const tokens = THEMES[theme];
		const ratio = contrastRatio(resolve(tokens, pair.fg), resolve(tokens, pair.bg));
		const known = KNOWN_FAILURES[name];
		if (ratio >= pair.min) {
			expect(known, `${name} passes now (${ratio.toFixed(2)}:1): delete it from KNOWN_FAILURES`).toBeUndefined();
			return;
		}
		expect(known, `${name} is ${ratio.toFixed(2)}:1, below ${pair.min}:1 (${pair.use})`).toBeDefined();
		expect(ratio, `${name} got worse than its recorded ${known}:1`).toBeGreaterThanOrEqual((known as number) - 0.005);
	});
});

describe('KNOWN_FAILURES', () => {
	it('lists only pairs this test checks', () => {
		const checked = new Set(Object.keys(THEMES).flatMap((t) => pairsFor(t).map((p) => key(t, p))));
		expect(Object.keys(KNOWN_FAILURES).filter((k) => !checked.has(k))).toEqual([]);
	});
});
