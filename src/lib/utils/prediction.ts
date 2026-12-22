/**
 * What a predict-first answer says about the learner's judgement (plan step S4.3, register
 * CODE-23): one rule, used by every place that compares a prediction with its outcome, so
 * the calibration view (P1.1) never re-derives it from the stored `wasCorrect`.
 */
import { RATINGS, type DifficultyRating } from '$lib/types/flashcard';

/**
 * Whether 'Erfitt' ('hard') counts as remembered. Decision D04 ruled the relabel by
 * correctness: 'Erfitt' becomes 'Að hluta' (partly), and srs.ts keeps scheduling it as a
 * lapse, so it is not a pass. Change it only with a new decision: it moves every 'hard'
 * review from one class to the other.
 */
export const HARD_COUNTS_AS_REMEMBERED = false;

/**
 * - knewIt: said 'Man það' and remembered it
 * - overconfident: said 'Man það' and did not
 * - underconfident: said 'Man það ekki' and remembered it after all
 * - knewGap: said 'Man það ekki' and was right not to
 */
export type PredictionClass = 'knewIt' | 'overconfident' | 'underconfident' | 'knewGap';

/** A flashcard review (a rating) or a binary outcome (inline practice: right or not) */
export type PredictionOutcome =
	| { predictedKnown: boolean; rating: DifficultyRating }
	| { predictedKnown: boolean; success: boolean };

/** Whether a rating counts as remembered under the rule above */
export function ratingRemembered(
	rating: DifficultyRating,
	hardCountsAsRemembered: boolean = HARD_COUNTS_AS_REMEMBERED
): boolean {
	if (rating === 'hard') return hardCountsAsRemembered;
	return rating === 'good' || rating === 'easy';
}

/**
 * Classify a prediction against its outcome. The second argument exists so a test can show
 * that changing the rule changes the 'hard' cases; callers leave it out.
 */
export function classifyPrediction(
	outcome: PredictionOutcome,
	hardCountsAsRemembered: boolean = HARD_COUNTS_AS_REMEMBERED
): PredictionClass {
	const remembered =
		'success' in outcome ? outcome.success : ratingRemembered(outcome.rating, hardCountsAsRemembered);
	if (outcome.predictedKnown) return remembered ? 'knewIt' : 'overconfident';
	return remembered ? 'underconfident' : 'knewGap';
}

/** How many reviews fell in each class */
export type PredictionCounts = Record<PredictionClass, number>;

/** A stored review that can be scored: a prediction, a known rating, and not extra practice */
function isScoredReview(entry: unknown): entry is { predictedKnown: boolean; rating: DifficultyRating } {
	if (typeof entry !== 'object' || entry === null) return false;
	const { predictedKnown, rating, extra } = entry as Record<string, unknown>;
	return typeof predictedKnown === 'boolean' && RATINGS.some((r) => r.value === rating) && extra !== true;
}

/**
 * The outcomes of the predictions in the flashcard store's `reviewHistory` (plan step S5.4,
 * PED-17), derived when asked for and never logged a second time. The history keeps the last
 * 500 reviews of all books together (a review carries no book), so these are recent totals,
 * not all-time ones. Reviews made in 'Aukaæfing' (`extra`) and those from before
 * predict-first are left out. Entries come from localStorage, where the store checks only
 * that the history is an array, so each one is checked here.
 */
export function predictionCounts(history: readonly unknown[]): PredictionCounts {
	const counts: PredictionCounts = { knewIt: 0, overconfident: 0, underconfident: 0, knewGap: 0 };
	for (const entry of history) {
		if (isScoredReview(entry)) counts[classifyPrediction(entry)]++;
	}
	return counts;
}
