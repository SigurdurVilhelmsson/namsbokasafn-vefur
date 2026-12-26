/**
 * Answer Links Action
 *
 * Links end-of-chapter exercises and their answers both ways, by data efni's renderer writes.
 *
 * On a chapter's exercise page (`.eoc-exercise`), an exercise whose `data-has-answer` is
 * 'true' gets its number (`data-exercise-number`) turned into a link to
 * /<book>/svarlykill/<chapter>#<id>, the id being `data-problem-id`, `id` or
 * `data-exercise-id`. Pages rendered before efni wrote `data-has-answer` fall back to odd
 * numbers.
 *
 * On the answer key (`.answer-entry`), each answer's number links back to its exercise on
 * the chapter's exercise page (by `data-exercise-id` or `id`); an answer with no number
 * gets an 'Æfing' button instead.
 *
 * On every page it is mounted on (section, appendix, answer key), arriving with a hash
 * scrolls smoothly to the element with that id 100 ms after mount and highlights it for
 * 2 s, whatever the element is: to the centre if it fits the window, else to its top. It
 * scrolls once more if the book's fonts come in afterwards and move the element. In a section
 * the pager has, it only highlights: the pager opens the element's page and scrolls.
 */

import { browser } from '$app/env';
import { goto } from '$app/navigation';
import { scrollBehavior } from '$lib/utils/transitions';
import { pagePath } from '$lib/utils/pagePath';

export interface AnswerLinksOptions {
	bookSlug: string;
	chapterSlug: string;
	sectionSlug: string;
	sectionType?: string;  // 'exercises' or 'answer-key'
	chapterNumber?: number;  // Chapter number for answer key URLs
	/** On an answer key: the slug of the chapter's (first) exercises page, from the table of contents */
	exercisesSlug?: string;
}

/**
 * Where in the window to put an element a hash names: in the middle if it fits between the
 * header and the bottom corner controls (html's scroll-padding), else at the top. Centred, an
 * element that does not fit loses its first lines: a worked example its title, a sub-section
 * its heading and half its text.
 */
function blockForTarget(target: HTMLElement): 'center' | 'start' {
	const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(document.documentElement);
	const room = window.innerHeight - (parseFloat(scrollPaddingTop) || 0) - (parseFloat(scrollPaddingBottom) || 0);
	return target.getBoundingClientRect().height > room ? 'start' : 'center';
}

/** What a reader who scrolls for themselves does first */
const READER_MOVES = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;

/** Aborted by the reader's first move, or by its owner once the reader's moves no longer matter */
function untilReaderMoves(): AbortController {
	const reader = new AbortController();
	for (const type of READER_MOVES) {
		window.addEventListener(type, () => reader.abort(), { passive: true, signal: reader.signal });
	}
	return reader;
}

/** The section page's mark on the content wrapper while the pager has the section (CLAUDE.md) */
const PAGED_MARK = 'data-paged-section';
const pagedWrapper = (target: HTMLElement) => target.closest(`[${PAGED_MARK}]`);

/**
 * Scroll to the element a hash names, and again once the fonts are in if they moved it: text
 * set in the fallback font wraps differently (§6.2's Dæmi 6.4 stands 715 px lower on a phone
 * in Literata), and a scroll under way keeps the place it set out for. A reader who has
 * scrolled meanwhile is left where they are.
 */
function scrollToTarget(target: HTMLElement) {
	const place = () => target.getBoundingClientRect().top + window.scrollY;
	const scroll = () => target.scrollIntoView({ behavior: scrollBehavior(), block: blockForTarget(target) });

	const aimedAt = place();
	scroll();

	const reader = untilReaderMoves();
	document.fonts?.ready.then(() => {
		const ours = !reader.signal.aborted && target.isConnected && !pagedWrapper(target);
		if (ours && Math.abs(place() - aimedAt) >= 1) scroll();
		reader.abort(); // the listeners go
	});
}

/**
 * Bring the element a hash names into view, unless the pager has the section: it opens the
 * element's page and scrolls by itself, and a smooth scroll still moving when it jumps there
 * carries the page past the place, by hundreds of pixels. Whatever the mark's value: from 'pending' on
 * the pager is about to scroll. One that fails before it shows a page gives the section back to
 * scrolling, and the element with it.
 */
function goToTarget(target: HTMLElement) {
	const wrapper = pagedWrapper(target);
	if (!wrapper) {
		scrollToTarget(target);
		return;
	}
	if (wrapper.getAttribute(PAGED_MARK) !== 'pending') return;

	const reader = untilReaderMoves();
	const settled = new MutationObserver(() => {
		reader.abort(); // the observer and the listeners go
		if (!wrapper.hasAttribute(PAGED_MARK)) scrollToTarget(target);
	});
	settled.observe(wrapper, { attributeFilter: [PAGED_MARK] });
	reader.signal.addEventListener('abort', () => settled.disconnect(), { once: true });
}

/**
 * Create a link button element
 */
function createLinkButton(text: string, ariaLabel: string, onClick: () => void): HTMLButtonElement {
	const button = document.createElement('button');
	button.className = 'answer-link-btn';
	button.setAttribute('aria-label', ariaLabel);
	button.innerHTML = `
		<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
			<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/>
		</svg>
		<span>${text}</span>
	`;
	button.addEventListener('click', onClick);
	return button;
}

/**
 * Create an exercise number link element (OpenStax style)
 * The number itself becomes a clickable link to the answer
 */
function createNumberLink(number: string, ariaLabel: string, href: string): HTMLAnchorElement {
	const link = document.createElement('a');
	link.className = 'exercise-number-link';
	link.href = href;
	link.setAttribute('aria-label', ariaLabel);
	link.textContent = `${number}.`;
	return link;
}

/**
 * Add CSS styles for answer link buttons
 */
function addStyles() {
	const styleId = 'answer-links-styles';
	if (document.getElementById(styleId)) return;

	const style = document.createElement('style');
	style.id = styleId;
	style.textContent = `
		.answer-link-btn {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
			padding: 0.375rem 0.75rem;
			font-size: 0.75rem;
			font-weight: 500;
			color: var(--accent-strong, #8a5d0e);
			background-color: var(--accent-light, rgba(199, 140, 32, 0.1));
			border: 1px solid var(--accent-subtle, rgba(199, 140, 32, 0.3));
			border-radius: 0.5rem;
			cursor: pointer;
			transition: all 0.15s ease;
			margin-top: 0.5rem;
		}

		/* The text stays --accent-strong; the hover cue is the deeper tint and the border
		   (--accent-hover as text on --accent-light was below 4.5:1). */
		.answer-link-btn:hover {
			background-color: var(--accent-subtle, rgba(199, 140, 32, 0.3));
			border-color: var(--accent-color, #c78c20);
		}

		.dark .answer-link-btn {
			color: var(--accent-strong, #e8a838);
			background-color: rgba(232, 168, 56, 0.1);
			border-color: rgba(232, 168, 56, 0.3);
		}

		.dark .answer-link-btn:hover {
			background-color: rgba(232, 168, 56, 0.2);
			border-color: rgba(232, 168, 56, 0.4);
		}

		.answer-link-btn svg {
			width: 1rem;
			height: 1rem;
		}

		/* Highlight animation for linked items */
		.answer-link-highlight {
			animation: answer-link-highlight 2s ease-out;
		}

		@keyframes answer-link-highlight {
			0% {
				background-color: rgba(199, 140, 32, 0.3);
				box-shadow: 0 0 0 4px rgba(199, 140, 32, 0.2);
			}
			100% {
				background-color: transparent;
				box-shadow: none;
			}
		}

		/* Inline answer link (OpenStax style) */
		.answer-link-inline {
			display: inline-flex;
			padding: 0.125rem 0.5rem;
			font-size: 0.75rem;
			margin-left: 0.5rem;
			margin-top: 0;
		}

		/* Exercise number as link (OpenStax style) */
		.exercise-number-link {
			position: absolute;
			left: 0;
			top: 0;
			font-weight: 700;
			color: var(--accent-strong, #8a5d0e);
			min-width: 2.5rem;
			text-align: right;
			padding-right: 0.5rem;
			text-decoration: none;
			cursor: pointer;
			transition: color 0.15s ease;
		}

		/* The hover cue is the underline alone; the colour stays --accent-strong. */
		.exercise-number-link:hover {
			text-decoration: underline;
		}

		/* Hide the pseudo-element when we have a number link */
		.eoc-exercise.has-answer-link::before {
			display: none;
		}

		/* Answer entry number as link back to exercise */
		.answer-entry.has-exercise-link::before {
			display: none;
		}

		/* Glossary entry styling */
		.glossary-entry {
			padding: 1rem;
			margin: 0.75rem 0;
			border-left: 4px solid #8b5cf6;
			background-color: #f5f3ff;
			border-radius: 0 0.5rem 0.5rem 0;
		}

		.dark .glossary-entry {
			background-color: rgba(139, 92, 246, 0.1);
			border-color: #7c3aed;
		}

		/* Key equation entry styling */
		.key-equation-entry {
			padding: 1rem;
			margin: 0.75rem 0;
			border-left: 4px solid #f59e0b;
			background-color: #fffbeb;
			border-radius: 0 0.5rem 0.5rem 0;
		}

		.dark .key-equation-entry {
			background-color: rgba(245, 158, 11, 0.1);
			border-color: #d97706;
		}
	`;
	document.head.appendChild(style);
}

/**
 * Svelte action for answer-exercise bidirectional linking
 */
export function answerLinks(node: HTMLElement, options: AnswerLinksOptions) {
	if (!browser) {
		return { destroy: () => {} };
	}

	const { bookSlug, chapterSlug, sectionSlug, sectionType, chapterNumber, exercisesSlug } = options;
	let buttons: HTMLButtonElement[] = [];
	let links: HTMLAnchorElement[] = [];

	// Add styles
	addStyles();

	// Determine if we're on exercises or answer-key page
	const isExercisePage = sectionType === 'exercises' ||
		sectionSlug.includes('exercises') ||
		sectionSlug.includes('aefingar');

	const isAnswerKeyPage = sectionType === 'answer-key' ||
		sectionSlug.includes('answer-key') ||
		sectionSlug.includes('svarlykill');

	// Determine the exercises section slug for linking back from answer key
	const exercisesSectionSlug = sectionSlug
		.replace('answer-key', 'exercises')
		.replace('svarlykill', 'aefingar');

	/**
	 * The exercise's address: the chapter's exercises page, by the slug the answer key page read
	 * from the table of contents, else the old `{n}-exercises` guess (which the section page sends
	 * on to the first exercises page, without the fragment). A split-slug book spreads a chapter's
	 * exercises over several pages, so there an answer whose exercise is on a later page lands on
	 * the first one: nothing here knows which page holds which exercise.
	 */
	function exerciseHref(exerciseId: string): string {
		const page = exercisesSlug ?? (chapterNumber ? `${chapterNumber}-exercises` : exercisesSectionSlug);
		return `${pagePath(bookSlug, 'kafli', chapterSlug, page)}#${exerciseId}`;
	}

	function cleanup() {
		buttons.forEach((b) => b.remove());
		links.forEach((l) => {
			l.parentElement?.classList.remove('has-answer-link', 'has-exercise-link');
			l.remove();
		});
		buttons = [];
		links = [];
	}

	function initialize() {
		cleanup();

		// Find exercise/answer containers
		if (isExercisePage && chapterNumber) {
			// On an exercise page, link each answered exercise's number to its answer
			// Answer keys are now at /svarlykill/[chapter] route
			const exercises = node.querySelectorAll<HTMLElement>('.eoc-exercise');

			exercises.forEach((exercise) => {
				// Get exercise ID and number
				const exerciseId = exercise.dataset.problemId || exercise.id || exercise.dataset.exerciseId;
				const exerciseNum = exercise.dataset.exerciseNumber;
				if (!exerciseId) return;

				// Emit a "Sjá svar" link iff this exercise actually has an answer.
				// Ground truth comes from efni's renderer (data-has-answer, set from
				// the source <solution> — the same predicate the answer-key generator
				// uses). The old "odd number ⇒ has answer" parity heuristic is wrong
				// where cnxml-render numbers exercises continuously across subsections
				// (efnafraedi-2e ch12–17): answered exercises drift onto even numbers,
				// giving both dead links (odd, no answer) and unreachable answers
				// (even, has answer). See namsbokasafn-efni handoff
				// docs/handoffs/2026-07-01-exercise-answer-has-answer-signal.md.
				const hasAnswer = exercise.dataset.hasAnswer; // 'true' | 'false' | undefined
				if (hasAnswer !== undefined) {
					if (hasAnswer !== 'true') return;
				} else {
					// Fallback for pages rendered before the efni change (no
					// data-has-answer yet): legacy parity heuristic. efnafraedi-2e now
					// carries the attribute on every exercise, but the paused books are
					// not re-synced and two of them still lack it (as of 2026-10-01:
					// edlisfraedi-2e 0 of 141, orverufraedi 0 of 80). Drop only once
					// every live book carries it. Number format is
					// "1.1" / "9.105" (chapter.exerciseNum) — use the part after ".".
					const numStr = exerciseNum || '0';
					const num = numStr.includes('.')
						? parseInt(numStr.split('.')[1], 10)
						: parseInt(numStr, 10);
					if (num > 0 && num % 2 === 0) return;
				}

				// Make the number itself a link (OpenStax style)
				// Link to the new answer key route: /svarlykill/[chapter]#[exerciseId]
				if (exerciseNum) {
					const url = `${pagePath(bookSlug, 'svarlykill', chapterNumber)}#${exerciseId}`;
					const numberLink = createNumberLink(
						exerciseNum,
						`Fara í svar við æfingu ${exerciseNum}`,
						url
					);

					// Add class to hide the ::before pseudo-element
					exercise.classList.add('has-answer-link');

					// Prepend the number link to the exercise
					exercise.insertBefore(numberLink, exercise.firstChild);
					links.push(numberLink);
				}
			});
		}

		if (isAnswerKeyPage && chapterSlug) {
			// On answer-key page - make numbers link back to exercises
			// Link back to /kafli/[chapterSlug]/[exercises-slug]#[exerciseId]
			const answers = node.querySelectorAll<HTMLElement>('.answer-entry');

			answers.forEach((answer) => {
				const exerciseId = answer.dataset.exerciseId || answer.id;
				const exerciseNum = answer.dataset.exerciseNumber;
				if (!exerciseId) return;

				// Make the number itself a link back to the exercise (OpenStax style)
				// Exercises are at /kafli/[chapterSlug]/[chapter]-exercises
				if (exerciseNum) {
					const url = exerciseHref(exerciseId);
					const numberLink = createNumberLink(
						exerciseNum,
						`Fara í æfingu ${exerciseNum}`,
						url
					);

					// Add class to hide the ::before pseudo-element
					answer.classList.add('has-exercise-link');

					// Prepend the number link to the answer
					answer.insertBefore(numberLink, answer.firstChild);
					links.push(numberLink);
				} else {
					// Fallback to button if no number
					const button = createLinkButton(
						'Æfing',
						'Fara í æfinguna sem þetta svar tilheyrir',
						() => {
							goto(exerciseHref(exerciseId));
						}
					);

					button.classList.add('answer-link-inline');
					answer.appendChild(button);
					buttons.push(button);
				}
			});
		}

		// Check if we arrived at this page with a hash - highlight the target
		if (window.location.hash) {
			const targetId = window.location.hash.slice(1);
			const targetElement = document.getElementById(targetId);
			if (targetElement) {
				setTimeout(() => {
					goToTarget(targetElement);
					targetElement.classList.add('answer-link-highlight');
					setTimeout(() => {
						targetElement.classList.remove('answer-link-highlight');
					}, 2000);
				}, 100);
			}
		}
	}

	initialize();

	// Re-initialize when {@html} content changes (client-side navigation).
	// Use finally so the observer always re-attaches even if initialize throws.
	const observer = new MutationObserver(() => {
		observer.disconnect();
		try {
			initialize();
		} catch (e) {
			// warn (not error) — a transient init failure is non-fatal: the
			// observer reattaches in finally and a later mutation will retry.
			console.warn('answerLinks: initialize failed during mutation', e);
		} finally {
			observer.observe(node, { childList: true });
		}
	});
	observer.observe(node, { childList: true });

	return {
		update(_newOptions: AnswerLinksOptions) {
			// No-op: if sectionSlug changes, the component should remount the action
		},
		destroy() {
			observer.disconnect();
			cleanup();
		}
	};
}
