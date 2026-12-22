/**
 * classifyPrediction (plan step S4.3, CODE-23): the 8 cases of a prediction against a rating,
 * with 'Erfitt' as decision D04 rules, the rule as one constant, and the binary outcome.
 */
import { describe, expect, it } from 'vitest';
import { HARD_COUNTS_AS_REMEMBERED, classifyPrediction, predictionCounts } from './prediction';
import type { DifficultyRating } from '$lib/types/flashcard';

const CASES: [boolean, DifficultyRating, string][] = [
	[true, 'again', 'overconfident'],
	[true, 'hard', 'overconfident'],
	[true, 'good', 'knewIt'],
	[true, 'easy', 'knewIt'],
	[false, 'again', 'knewGap'],
	[false, 'hard', 'knewGap'],
	[false, 'good', 'underconfident'],
	[false, 'easy', 'underconfident']
];

describe('classifyPrediction', () => {
	it.each(CASES)('predictedKnown %s, rating %s: %s', (predictedKnown, rating, expected) => {
		expect(classifyPrediction({ predictedKnown, rating })).toBe(expected);
	});

	it("follows D04: 'Erfitt' does not count as remembered", () => {
		expect(HARD_COUNTS_AS_REMEMBERED).toBe(false);
	});

	it("flipping the rule flips both 'hard' cases, and only those", () => {
		const flipped = CASES.map(([predictedKnown, rating]) => classifyPrediction({ predictedKnown, rating }, true));
		expect(flipped).toEqual([
			'overconfident',
			'knewIt',
			'knewIt',
			'knewIt',
			'knewGap',
			'underconfident',
			'underconfident',
			'underconfident'
		]);
	});

	it.each([
		[true, true, 'knewIt'],
		[true, false, 'overconfident'],
		[false, true, 'underconfident'],
		[false, false, 'knewGap']
	] as const)('a binary outcome (predictedKnown %s, success %s) classifies as %s', (predictedKnown, success, expected) => {
		expect(classifyPrediction({ predictedKnown, success })).toBe(expected);
	});
});

// Plan step S5.4 (PED-17): the outcomes are derived from the stored reviews, never logged again
describe('predictionCounts', () => {
	const NONE = { knewIt: 0, overconfident: 0, underconfident: 0, knewGap: 0 };
	const review = (predictedKnown: boolean, rating: DifficultyRating, more: object = {}) => ({
		cardId: 'c1',
		timestamp: '2026-12-22T10:00:00.000Z',
		rating,
		wasCorrect: rating === 'good' || rating === 'easy',
		predictedKnown,
		...more
	});

	it('is all zeros for an empty history', () => {
		expect(predictionCounts([])).toEqual(NONE);
	});

	it('counts each review once, in its class', () => {
		const history = CASES.map(([predictedKnown, rating]) => review(predictedKnown, rating));
		expect(predictionCounts([...history, review(true, 'good')])).toEqual({
			knewIt: 3,
			overconfident: 2,
			underconfident: 2,
			knewGap: 2
		});
	});

	it('scores the rating, not the stored wasCorrect', () => {
		expect(predictionCounts([review(true, 'hard', { wasCorrect: true })])).toEqual({ ...NONE, overconfident: 1 });
	});

	it("leaves out extra practice ('Aukaæfing')", () => {
		expect(predictionCounts([review(true, 'good', { extra: true })])).toEqual(NONE);
	});

	it('leaves out a review from before predict-first, which has no prediction', () => {
		expect(predictionCounts([{ cardId: 'c1', rating: 'good', wasCorrect: true }])).toEqual(NONE);
	});

	it.each([null, 'texti', 7, { predictedKnown: 'true', rating: 'good' }, { predictedKnown: true, rating: 'best' }, { predictedKnown: true, rating: 'toString' }])(
		'leaves out a damaged entry: %j',
		(entry) => {
			expect(predictionCounts([entry])).toEqual(NONE);
		}
	);
});
