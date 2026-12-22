/**
 * Focus-ring geometry for the reading area (e2e/reading-area.spec.ts). Pass findRingCuts to
 * page.evaluate; it runs in the page and must stay self-contained (no imports, no outer
 * variables).
 */

export interface RingCut {
	/** The focused element: its tag, id and first classes */
	what: string;
	side: 'left' | 'right';
	/** The element whose clipping cuts the ring */
	by: string;
	px: number;
}

/**
 * Focuses each element that can take focus inside one of the boxes the reading-area rules make
 * (a paragraph, definition, caption or list that holds maths, content.css) and reports where a
 * clipping ancestor cuts its ring at the left or the right. The ring's reach is read from the
 * focused element's own style (outline offset plus width, or a box-shadow's spread, whichever
 * reaches further), so the check follows app.css's :focus-visible rule. Each is focused in page
 * order from unscrolled boxes, so a box scrolls as it does for a reader who tabs through it. Not
 * checked: above and below, where the boxes give no room (a known cost), and what sits in an
 * equation's own scroller (app.css's .equation-content), which is not one of these boxes.
 * `drawn` counts the focused elements that drew a ring at all: a check that saw no ring could not
 * have seen it cut. `inBox` counts the checked ones by the tag of their box, so a test can tell
 * that a kind of box (a list, say) was checked at all.
 */
export function findRingCuts(): {
	cuts: RingCut[];
	checked: number;
	drawn: number;
	inBox: Record<string, number>;
} {
	const TOLERANCE = 0.5;
	const article = document.querySelector('div.reading-content article');
	if (!article) throw new Error('no reading-area article on the page');
	const FOCUSABLE =
		'a[href], [tabindex]:not([tabindex="-1"]), button, summary, input, select, textarea';
	const scrolls = (el: Element) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowX);
	const px = (value: string) => parseFloat(value) || 0;
	const label = (el: Element) =>
		el.tagName.toLowerCase() +
		(el.id ? `#${el.id}` : '') +
		[...el.classList]
			.slice(0, 2)
			.map((c) => `.${c}`)
			.join('');

	// Every box starts unscrolled, as on a fresh page; focusing then scrolls each as tabbing would
	for (const el of article.querySelectorAll('*')) if (scrolls(el)) el.scrollLeft = 0;
	const worst = new Map<string, RingCut>();
	let checked = 0;
	let drawn = 0;
	const inBox: Record<string, number> = {};
	const focusables = [...article.querySelectorAll<HTMLElement>(FOCUSABLE)];
	focusables.forEach((el, index) => {
		let box: Element | null = null;
		for (let a = el.parentElement; a && a !== article; a = a.parentElement)
			if (scrolls(a)) {
				box = a;
				break;
			}
		if (!box?.matches('p, dd, figcaption, ol, ul') || el.closest('[hidden]')) return;
		if (!el.checkVisibility()) return;
		el.focus();
		if (document.activeElement !== el) return;
		checked++;
		const tag = box.tagName.toLowerCase();
		inBox[tag] = (inBox[tag] ?? 0) + 1;
		const cs = getComputedStyle(el);
		const spread = Math.max(
			0,
			...[...cs.boxShadow.matchAll(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/g)].map(
				(m) => px(m[4])
			)
		);
		const reach = Math.max(
			cs.outlineStyle === 'none' ? 0 : px(cs.outlineOffset) + px(cs.outlineWidth),
			spread
		);
		if (reach > 0 && el.matches(':focus-visible')) drawn++;
		for (const rect of el.getClientRects()) {
			if (rect.width < 1 || rect.height < 1) continue;
			for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
				if (getComputedStyle(a).overflowX === 'visible') continue;
				const left = a.getBoundingClientRect().left + a.clientLeft;
				const over = {
					left: left - (rect.left - reach),
					right: rect.right + reach - (left + a.clientWidth)
				};
				for (const side of ['left', 'right'] as const) {
					if (over[side] <= TOLERANCE) continue;
					const key = `${index}|${side}`;
					const cut = Math.round(over[side] * 10) / 10;
					if (cut > (worst.get(key)?.px ?? 0))
						worst.set(key, { what: label(el), side, by: label(a), px: cut });
				}
			}
		}
		el.blur();
	});
	return { cuts: [...worst.values()], checked, drawn, inBox };
}
