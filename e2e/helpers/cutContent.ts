/**
 * The clipped-content detector for the reading area (e2e/reading-area.spec.ts): what a reader
 * cannot see because a clipping edge cuts it off. Pass findCutContent to page.evaluate; it runs
 * in the page and must stay self-contained (no imports, no outer variables).
 */

export interface Cut {
	/** 'text', 'maths', or the tag of another box (img, table …) */
	what: string;
	/** Its first characters, its LaTeX, or its src */
	sample: string;
	side: 'left' | 'right' | 'top' | 'bottom';
	/** The element whose clipping cuts it, or 'viewport' */
	by: string;
	px: number;
}

/**
 * Everything visible in the reading area that a clipping edge cuts: each text run and each box
 * (maths, images, tables), checked against every ancestor whose overflow clips, axis by axis. On
 * the axis it scrolls, a scroll box hides nothing past its end (the reader can scroll to it), so
 * from there up only the scroll box's own extent counts; but what lies before its scroll origin
 * (left of it, or above it) no scroll reaches, and that is cut. On an axis it hides (overflow-y:
 * hidden beside overflow-x: auto), it cuts like any other clip. The viewport is the last edge. A
 * text run is checked top and bottom by its letters, not by its font's taller box (see inkInset).
 */
export function findCutContent(): { cuts: Cut[]; checked: number } {
	const TOLERANCE = 1.5;
	const root = document.querySelector('.reading-content');
	if (!root) throw new Error('no .reading-content on the page');
	const viewportWidth = document.documentElement.clientWidth;
	const label = (el: Element) =>
		el.tagName.toLowerCase() +
		(el.id ? `#${el.id}` : '') +
		[...el.classList]
			.slice(0, 2)
			.map((c) => `.${c}`)
			.join('');

	interface Clip {
		x: string;
		y: string;
		left: number;
		right: number;
		top: number;
		bottom: number;
		/** Where its scrolled content starts: its padding edge, moved back by what it has scrolled */
		originLeft: number;
		originTop: number;
	}
	// Every element that clips or scrolls on some axis: the reading area and its ancestors
	const clips = new Map<Element, Clip>();
	const consider = (el: Element) => {
		const cs = getComputedStyle(el);
		if (cs.overflowX === 'visible' && cs.overflowY === 'visible') return;
		const box = el.getBoundingClientRect();
		const left = box.left + el.clientLeft;
		const top = box.top + el.clientTop;
		clips.set(el, {
			x: cs.overflowX,
			y: cs.overflowY,
			left,
			right: left + el.clientWidth,
			top,
			bottom: top + el.clientHeight,
			originLeft: left - el.scrollLeft,
			originTop: top - el.scrollTop
		});
	};
	root.querySelectorAll('*').forEach(consider);
	for (let a = root.parentElement; a && a !== document.documentElement; a = a.parentElement)
		consider(a);

	const NO_INSET = { top: 0, bottom: 0 };
	const cutOf = (
		rect: DOMRect,
		from: Element,
		inset = NO_INSET
	): Omit<Cut, 'what' | 'sample'> | null => {
		const r = {
			left: rect.left,
			right: rect.right,
			top: rect.top + inset.top,
			bottom: rect.bottom - inset.bottom
		};
		for (let a: Element | null = from; a && a !== document.documentElement; a = a.parentElement) {
			const c = clips.get(a);
			if (!c) continue;
			const by = label(a);
			if (c.x === 'hidden' || c.x === 'clip') {
				if (r.right > c.right + TOLERANCE)
					return { side: 'right', by, px: Math.round(r.right - c.right) };
				if (r.left < c.left - TOLERANCE)
					return { side: 'left', by, px: Math.round(c.left - r.left) };
			}
			if (c.y === 'hidden' || c.y === 'clip') {
				if (r.bottom > c.bottom + TOLERANCE)
					return { side: 'bottom', by, px: Math.round(r.bottom - c.bottom) };
				if (r.top < c.top - TOLERANCE) return { side: 'top', by, px: Math.round(c.top - r.top) };
			}
			// A box scrolls only forward from its origin (left to right, as every box in these books
			// is laid out), so what hangs past its left or top edge at scroll 0 is out of reach. A
			// box already scrolled moves its origin back, so content it has scrolled away still counts
			// as reachable. This also takes every element inside a box to be laid out in it and drawn
			// at its size: an absolutely placed child whose containing block lies outside the box, a
			// right-to-left box, or a scaled one can be misread, as cut or as in reach. None occurs
			// in these books.
			if (c.x === 'auto' || c.x === 'scroll') {
				if (r.left < c.originLeft - TOLERANCE)
					return { side: 'left', by, px: Math.round(c.originLeft - r.left) };
				r.left = Math.max(r.left, c.left);
				r.right = Math.min(r.right, c.right);
			}
			if (c.y === 'auto' || c.y === 'scroll') {
				if (r.top < c.originTop - TOLERANCE)
					return { side: 'top', by, px: Math.round(c.originTop - r.top) };
				r.top = Math.max(r.top, c.top);
				r.bottom = Math.min(r.bottom, c.bottom);
			}
		}
		if (r.right > viewportWidth + TOLERANCE)
			return {
				side: 'right',
				by: 'viewport',
				px: Math.round(r.right - viewportWidth)
			};
		if (r.left < -TOLERANCE) return { side: 'left', by: 'viewport', px: Math.round(-r.left) };
		return null;
	};

	// Laid out at full size but clipped to nothing on purpose: the screen-reader copies of the maths
	const screenReaderOnly = (el: Element) =>
		!!el.closest('mjx-assistive-mml, .assistive-mathml, .sr-only');
	// display: none, or a block the pager hides. hidden="until-found" is content-visibility: hidden:
	// the block's own box is drawn (empty) and only its contents are skipped, so checkVisibility()
	// is still true for the block itself, and its text would be read at its unrendered position.
	// Opacity 0 is not drawn either: an equation's copy and zoom buttons wait at opacity 0 until
	// the reader hovers over the equation or tabs to them. The page is checked as it stands, so
	// whether a control is cut once it shows is a question for a test that shows it.
	const shown = (el: Element) =>
		!el.closest('[hidden]') &&
		el.checkVisibility({ visibilityProperty: true, opacityProperty: true });

	const cuts: Cut[] = [];
	let checked = 0;
	const seen = new Set<string>();
	const add = (cut: Cut) => {
		const key = `${cut.what}|${cut.by}|${cut.sample}`;
		if (!seen.has(key)) {
			seen.add(key);
			cuts.push(cut);
		}
	};

	// A formula is measured by its drawing, the <svg>, not by its <mjx-container>. A display
	// formula's container is a line box, taller than the drawing by the strut below the
	// baseline, and on main it already reaches 2-3 px past the equation wrapper's edge there,
	// where nothing is drawn.
	for (const el of root.querySelectorAll('svg, img, iframe, video, canvas, table, pre')) {
		if (el.tagName.toLowerCase() === 'svg' && el.parentElement?.closest('svg')) continue;
		if (!el.parentElement || screenReaderOnly(el) || !shown(el)) continue;
		const rect = el.getBoundingClientRect();
		if (rect.width < 1 || rect.height < 1) continue;
		checked++;
		const cut = cutOf(rect, el.parentElement);
		if (!cut) continue;
		const latex = el.closest('[data-latex]')?.getAttribute('data-latex');
		const sample = (latex ?? el.getAttribute('src') ?? el.textContent ?? '').trim().slice(0, 60);
		add({
			what: el.closest('mjx-container') ? 'maths' : el.tagName.toLowerCase(),
			sample,
			...cut
		});
	}

	// A text run's client rect is its font's whole box, ascent to descent (Chromium: exactly
	// canvas's fontBoundingBox, measured equal on every run of a chapter in three fonts), and the
	// letters sit well inside it: Literata leaves 6 px of a 24 px box empty above "Að hugsa".
	// A superscript, or a line-height below the font box, pushes that empty band past a clip edge
	// with no letter touched. So vertically a run is checked by its ink, the box inset by the
	// canvas's measure of the run's own text in its own font; sideways, by its rect as it is.
	// Measured on the whole run, which is never less ink than any one of its lines has. If the
	// canvas cannot measure, the inset is 0: strict, never blind.
	const pen = document.createElement('canvas').getContext('2d');
	const inkInset = (text: string, el: Element) => {
		if (!pen) return NO_INSET;
		const cs = getComputedStyle(el);
		const sentinel = '1px serif';
		pen.font = sentinel;
		pen.font = `${cs.fontStyle.startsWith('normal') ? 'normal' : 'italic'} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
		if (pen.font === sentinel) return NO_INSET;
		const m = pen.measureText(cs.textTransform === 'none' ? text : text.toUpperCase());
		const top = m.fontBoundingBoxAscent - m.actualBoundingBoxAscent;
		const bottom = m.fontBoundingBoxDescent - m.actualBoundingBoxDescent;
		return Number.isFinite(top) && Number.isFinite(bottom) ? { top, bottom } : NO_INSET;
	};

	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const text = node.textContent ?? '';
		const parent = node.parentElement;
		if (!text.trim() || !parent) continue;
		if (
			parent.closest('mjx-container, script, style') ||
			screenReaderOnly(parent) ||
			!shown(parent)
		)
			continue;
		range.selectNodeContents(node);
		checked++;
		const ink = inkInset(text, parent);
		for (const rect of range.getClientRects()) {
			if (rect.width < 1 || rect.height < 1) continue;
			const cut = cutOf(rect, parent, ink);
			if (cut) {
				add({ what: 'text', sample: text.trim().slice(0, 60), ...cut });
				break;
			}
		}
	}
	return { cuts, checked };
}
