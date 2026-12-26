import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { answerLinks } from './answerLinks';

/** An .eoc-exercise element; omit `hasAnswer` to simulate a pre-re-render page. */
function makeExercise(opts: { id: string; number: string; hasAnswer?: 'true' | 'false' }) {
	const div = document.createElement('div');
	div.className = 'eoc-exercise';
	div.dataset.exerciseId = opts.id;
	div.dataset.exerciseNumber = opts.number;
	if (opts.hasAnswer !== undefined) div.dataset.hasAnswer = opts.hasAnswer;
	return div;
}

function runOnExercisesPage(exercises: HTMLElement[]) {
	const node = document.createElement('div');
	exercises.forEach((e) => node.appendChild(e));
	answerLinks(node, {
		bookSlug: 'efnafraedi-2e',
		chapterSlug: '15',
		sectionSlug: '15-exercises',
		sectionType: 'exercises',
		chapterNumber: 15
	});
	return node;
}

const hasSeeAnswerLink = (ex: HTMLElement) => !!ex.querySelector('a.exercise-number-link');

describe('answerLinks — data-has-answer is the ground truth', () => {
	it('links an EVEN-numbered exercise that has an answer (old parity heuristic would wrongly skip it)', () => {
		const ex = makeExercise({ id: 'fs-idm55438304', number: '15.62', hasAnswer: 'true' });
		runOnExercisesPage([ex]);
		expect(hasSeeAnswerLink(ex)).toBe(true);
	});

	it('does NOT link an ODD-numbered exercise with no answer (old parity heuristic would emit a dead link)', () => {
		const ex = makeExercise({ id: 'fs-idm212489824', number: '15.61', hasAnswer: 'false' });
		runOnExercisesPage([ex]);
		expect(hasSeeAnswerLink(ex)).toBe(false);
	});
});

describe('answerLinks — legacy parity fallback when data-has-answer is absent (un-re-rendered pages)', () => {
	it('links odd, skips even', () => {
		const odd = makeExercise({ id: 'fs-id-odd', number: '15.1' });
		const even = makeExercise({ id: 'fs-id-even', number: '15.2' });
		runOnExercisesPage([odd, even]);
		expect(hasSeeAnswerLink(odd)).toBe(true);
		expect(hasSeeAnswerLink(even)).toBe(false);
	});
});

/** An answer key's .answer-entry elements, linked by the action as the answer key page links them */
function runOnAnswerKey(ids: string[], exercisesSlug?: string) {
	const node = document.createElement('div');
	for (const [i, id] of ids.entries()) {
		const div = document.createElement('div');
		div.className = 'answer-entry';
		div.id = id;
		div.dataset.exerciseId = id;
		div.dataset.exerciseNumber = String(i + 1);
		node.appendChild(div);
	}
	answerLinks(node, {
		bookSlug: 'edlisfraedi-2e',
		chapterSlug: '04',
		sectionSlug: '4-answer-key',
		sectionType: 'answer-key',
		chapterNumber: 4,
		exercisesSlug
	});
	return [...node.querySelectorAll<HTMLAnchorElement>('a.exercise-number-link')].map((a) => a.getAttribute('href'));
}

describe('answerLinks — addresses in their final form (SEO PR 3)', () => {
	it("links an exercise's answer at /svarlykill/<chapter>/ with the slash", () => {
		const ex = makeExercise({ id: 'fs-id1', number: '15.1', hasAnswer: 'true' });
		runOnExercisesPage([ex]);
		expect(ex.querySelector('a.exercise-number-link')?.getAttribute('href')).toBe('/efnafraedi-2e/svarlykill/15/#fs-id1');
	});

	it("links each answer back to the exercises page the answer key names, by its own slug", () => {
		expect(runOnAnswerKey(['a', 'b'], '4-conceptual-questions')).toEqual([
			'/edlisfraedi-2e/kafli/04/4-conceptual-questions/#a',
			'/edlisfraedi-2e/kafli/04/4-conceptual-questions/#b'
		]);
	});

	it("falls back to the chapter's {n}-exercises page when the page names none", () => {
		expect(runOnAnswerKey(['a'])).toEqual(['/edlisfraedi-2e/kafli/04/4-exercises/#a']);
	});
});

describe("answerLinks — arriving at a page with a '#'", () => {
	const scrollIntoView = vi.fn();

	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('innerHeight', 664);
		// app.css's scroll-padding: the header above, the corner controls below
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({
			scrollPaddingTop: '80px',
			scrollPaddingBottom: '80px'
		} as CSSStyleDeclaration);
		Element.prototype.scrollIntoView = scrollIntoView;
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		scrollIntoView.mockReset();
		document.body.replaceChildren();
		window.location.hash = '';
	});

	/**
	 * Arrives at '#fs-id1', a target of this height, and runs the action up to its scroll; with a
	 * mark, in a section the pager has (data-paged-section on the content wrapper)
	 */
	function arrive(height: number, mark?: string) {
		const target = document.createElement('aside');
		target.id = 'fs-id1';
		const box = { height, top: 5611 };
		target.getBoundingClientRect = () => ({ ...box }) as DOMRect;
		const node = document.createElement('div');
		node.append(target);
		const wrapper = document.createElement('div');
		if (mark) wrapper.setAttribute('data-paged-section', mark);
		wrapper.append(node);
		document.body.append(wrapper);
		window.location.hash = '#fs-id1';
		answerLinks(node, { bookSlug: 'efnafraedi-2e', chapterSlug: '06', sectionSlug: '6-2-likan-bohrs' });
		vi.advanceTimersByTime(100);
		return { target, box, wrapper };
	}

	/** Where the action asks the browser to put a target of this height */
	function blockFor(height: number) {
		arrive(height);
		return scrollIntoView.mock.calls[0]?.[0].block;
	}

	it('centres a target that fits, so what surrounds it shows too', () => {
		expect(blockFor(200)).toBe('center');
	});

	it('shows a target taller than the window from its top', () => {
		expect(blockFor(1062)).toBe('start');
	});

	it('shows a target from its top when only the header and the corner controls leave too little room', () => {
		expect(blockFor(560)).toBe('start');
	});

	describe('while the fonts are still loading', () => {
		let fontsIn: () => Promise<void>;

		beforeEach(() => {
			let resolve = () => {};
			const ready = new Promise<void>((r) => (resolve = r));
			Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } });
			fontsIn = async () => {
				resolve();
				await ready;
			};
		});

		afterEach(() => {
			Reflect.deleteProperty(document, 'fonts');
		});

		it('scrolls at once, without waiting for them', () => {
			arrive(1062);
			expect(scrollIntoView).toHaveBeenCalledTimes(1);
		});

		it('scrolls again when they move the target', async () => {
			const { box } = arrive(1062);
			box.top = 6326;
			await fontsIn();
			expect(scrollIntoView).toHaveBeenCalledTimes(2);
		});

		it('leaves the page alone when they do not', async () => {
			arrive(1062);
			await fontsIn();
			expect(scrollIntoView).toHaveBeenCalledTimes(1);
		});

		it.each(['wheel', 'touchstart', 'keydown', 'pointerdown'])('leaves the page to a reader who has moved it (%s)', async (type) => {
			const { box } = arrive(1062);
			window.dispatchEvent(new Event(type));
			box.top = 6326;
			await fontsIn();
			expect(scrollIntoView).toHaveBeenCalledTimes(1);
		});

		it('leaves the page alone when the target has gone, as after a move to another section', async () => {
			const { target, box } = arrive(1062);
			target.remove();
			box.top = 0;
			await fontsIn();
			expect(scrollIntoView).toHaveBeenCalledTimes(1);
		});

		it('leaves the page alone when the section has begun to page meanwhile', async () => {
			const { box, wrapper } = arrive(1062);
			wrapper.setAttribute('data-paged-section', 'pending');
			box.top = 6326;
			await fontsIn();
			expect(scrollIntoView).toHaveBeenCalledTimes(1);
		});
	});

	// The pager opens the target's page itself. A smooth scroll still moving when it does carries
	// the page past the place it jumps to
	describe('in a section the pager has', () => {
		/** What a MutationObserver saw is delivered in a microtask */
		const seen = () => Promise.resolve();

		it.each(['pending', 'ready', 'end'])('leaves the scrolling to the pager (%s)', (mark) => {
			arrive(1062, mark);
			expect(scrollIntoView).not.toHaveBeenCalled();
		});

		it('still highlights the target', () => {
			const { target } = arrive(1062, 'pending');
			expect(target.classList).toContain('answer-link-highlight');
		});

		it('scrolls to the target when the pager fails on arrival, since the section then scrolls', async () => {
			const { wrapper } = arrive(1062, 'pending');
			wrapper.removeAttribute('data-paged-section');
			await seen();
			expect(scrollIntoView).toHaveBeenCalledTimes(1);
		});

		it('leaves that section to a reader who has moved it', async () => {
			const { wrapper } = arrive(1062, 'pending');
			window.dispatchEvent(new Event('wheel'));
			wrapper.removeAttribute('data-paged-section');
			await seen();
			expect(scrollIntoView).not.toHaveBeenCalled();
		});

		it('leaves the reader where they are when a pager that had shown its page fails later', async () => {
			const { wrapper } = arrive(1062, 'ready');
			wrapper.removeAttribute('data-paged-section');
			await seen();
			expect(scrollIntoView).not.toHaveBeenCalled();
		});

		it('and when it showed its page only after the arrival', async () => {
			const { wrapper } = arrive(1062, 'pending');
			wrapper.setAttribute('data-paged-section', 'ready');
			await seen();
			wrapper.removeAttribute('data-paged-section');
			await seen();
			expect(scrollIntoView).not.toHaveBeenCalled();
		});
	});
});
