import { describe, it, expect } from 'vitest';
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
