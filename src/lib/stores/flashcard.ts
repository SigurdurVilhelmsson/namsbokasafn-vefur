/**
 * Flashcard Store - Full SvelteKit implementation with SM-2 SRS
 * Ported from React/Zustand flashcardStore.ts
 */

import { writable, derived, get } from 'svelte/store';
import { browser } from '$app/env';
import { safeSetItem, onStorageChange } from '$lib/utils/localStorage';
import { validateStoreData, isArray, isObject, isNullOrString, isNumber, isBoolean } from '$lib/utils/storeValidation';
import type {
	Flashcard,
	FlashcardDeck,
	FlashcardStudyRecord,
	DifficultyRating
} from '$lib/types/flashcard';
import { DIFFICULTY_TO_QUALITY } from '$lib/types/flashcard';
import {
	processReview,
	isCardDue,
	sortCardsByPriority,
	getDueCards,
	getNewCards,
	calculateDeckStats,
	previewRatingIntervals
} from '$lib/utils/srs';
import { createTabSession } from '$lib/utils/tabSession';
import { getTodayDateString, getYesterdayDateString, getCurrentTimestamp, formatLocalDate } from '$lib/utils/storeHelpers';

const STORAGE_KEY = 'namsbokasafn:flashcards';

/**
 * A study session (decision D04, PED-11):
 * - 'due' ('Æfa'): the cards that are due, plus at most NEW_CARDS_PER_SESSION new ones;
 * - 'extra' ('Aukaæfing'): every card. A card that is not due yet keeps its schedule when
 *   remembered, and a miss reschedules it as usual (see rateCard).
 */
export type SessionMode = 'due' | 'extra';

/** At most this many never-studied cards join a due session (D04: the reviewer suggests 10) */
export const NEW_CARDS_PER_SESSION = 10;

/** The lowest SM-2 quality that counts as remembered: srs.ts's MIN_CORRECT_QUALITY, which it keeps private */
const PASS_QUALITY = 3;

interface DeckStats {
	total: number;
	new: number;
	due: number;
	learning: number;
	review: number;
}

// Review history for analytics
export interface FlashcardReviewEntry {
	cardId: string;
	timestamp: string;
	rating: DifficultyRating;
	wasCorrect: boolean; // quality >= 3 (good or easy)
	/** Pre-reveal self-prediction ("do I know this?"), when the user gave one.
	 *  Compared against wasCorrect for confidence calibration. */
	predictedKnown?: boolean;
	/** Made in 'Aukaæfing' (extra practice), which a calibration view should leave out (PED-11) */
	extra?: boolean;
}

// Daily flashcard stats for tracking
export interface FlashcardDailyStats {
	date: string;
	cardsReviewed: number;
	correctCount: number;
	againCount: number;
	hardCount: number;
	goodCount: number;
	easyCount: number;
}

// Max entries to keep in review history
const MAX_REVIEW_HISTORY = 500;

interface FlashcardState {
	decks: FlashcardDeck[];
	studyRecords: Record<string, FlashcardStudyRecord>;
	currentDeckId: string | null;
	currentCardIndex: number;
	showAnswer: boolean;
	studyQueue: string[];
	sessionMode: SessionMode;
	todayStudied: number;
	studyStreak: number;
	lastStudyDate: string | null;
	reviewHistory: FlashcardReviewEntry[];
	dailyFlashcardStats: Record<string, FlashcardDailyStats>;
}

const defaultState: FlashcardState = {
	decks: [],
	studyRecords: {},
	currentDeckId: null,
	currentCardIndex: 0,
	showAnswer: false,
	studyQueue: [],
	sessionMode: 'due',
	todayStudied: 0,
	studyStreak: 0,
	lastStudyDate: null,
	reviewHistory: [],
	dailyFlashcardStats: {}
};

function calculateStudyStreak(lastStudyDate: string | null, currentStreak: number): number {
	const today = getTodayDateString();

	if (lastStudyDate === today) {
		return currentStreak;
	}

	if (lastStudyDate === getYesterdayDateString()) {
		return currentStreak + 1;
	}

	return 1;
}

function createEmptyFlashcardDailyStats(date: string): FlashcardDailyStats {
	return {
		date,
		cardsReviewed: 0,
		correctCount: 0,
		againCount: 0,
		hardCount: 0,
		goodCount: 0,
		easyCount: 0
	};
}

function buildStudyQueue(
	cardIds: string[],
	studyRecords: Record<string, FlashcardStudyRecord>,
	mode: SessionMode
): string[] {
	if (mode === 'extra') return sortCardsByPriority(cardIds, studyRecords);
	// getDueCards counts every new card as due, so the new ones are capped apart
	const due = getDueCards(cardIds, studyRecords);
	const reviews = due.filter((id) => studyRecords[id]);
	const fresh = getNewCards(due, studyRecords).slice(0, NEW_CARDS_PER_SESSION);
	return sortCardsByPriority([...reviews, ...fresh], studyRecords);
}

const flashcardValidators = {
	decks: isArray,
	studyRecords: isObject,
	currentDeckId: isNullOrString,
	currentCardIndex: isNumber,
	showAnswer: isBoolean,
	studyQueue: isArray,
	sessionMode: (value: unknown) => value === 'due' || value === 'extra',
	todayStudied: isNumber,
	studyStreak: isNumber,
	lastStudyDate: isNullOrString,
	reviewHistory: isArray,
	dailyFlashcardStats: isObject
};

/** The fields of a running session: each tab has its own (utils/tabSession.ts) */
const SESSION_KEYS = ['currentDeckId', 'currentCardIndex', 'showAnswer', 'studyQueue', 'sessionMode'] as const;

/**
 * Fit the session's queue to the cards and records beside it, which another tab can change while
 * the session runs:
 * - a deleted card goes, since a queue stopped at a missing card leaves /minniskort with
 *   nothing to show;
 * - in a due session, a coming card that another tab has rated goes too, since a second rating
 *   the same day would grow its interval again. The card on screen stays, whoever rated it.
 */
function fitQueueToCards(state: FlashcardState): FlashcardState {
	const deck = state.decks.find((d) => d.id === state.currentDeckId);
	if (!deck) return state;
	const cardIds = new Set(deck.cards.map((c) => c.id));
	const { currentCardIndex, sessionMode, studyRecords } = state;
	const keep = (id: string, index: number) =>
		cardIds.has(id) &&
		(index <= currentCardIndex || sessionMode === 'extra' || isCardDue(studyRecords[id]));
	if (state.studyQueue.every(keep)) return state;
	return {
		...state,
		studyQueue: state.studyQueue.filter(keep),
		currentCardIndex: state.studyQueue.slice(0, currentCardIndex).filter(keep).length
	};
}

function loadState(): FlashcardState {
	if (!browser) return defaultState;

	try {
		const stored = localStorage.getItem(STORAGE_KEY);
		if (stored) {
			return fitQueueToCards(validateStoreData(JSON.parse(stored), defaultState, flashcardValidators));
		}
	} catch (e) {
		console.warn('Failed to load flashcard state:', e);
	}
	return defaultState;
}

function createFlashcardStore() {
	const initial = loadState();
	const { subscribe, set, update } = writable<FlashcardState>(initial);
	const session = createTabSession(initial, SESSION_KEYS, fitQueueToCards);

	// Persist to localStorage
	let _externalUpdate = false;
	if (browser) {
		subscribe((state) => {
			if (!_externalUpdate) {
				safeSetItem(STORAGE_KEY, JSON.stringify(session.toStore(state)));
			}
		});

		// Cross-tab synchronization: the shared data, never the other tab's session
		onStorageChange(STORAGE_KEY, (newValue) => {
			try {
				_externalUpdate = true;
				const parsed = JSON.parse(newValue);
				const incoming = validateStoreData(parsed, defaultState, flashcardValidators);
				update((state) => (parsed === null ? session.erased(incoming) : session.fromOtherTab(state, incoming)));
			} catch { /* ignore */ }
			finally { _externalUpdate = false; }
		});
	}

	const getDeck = (deckId: string): FlashcardDeck | undefined => {
		return get({ subscribe }).decks.find((d) => d.id === deckId);
	};

	return {
		subscribe,

		// Deck management
		addDeck: (deck: FlashcardDeck) => {
			update((state) => ({
				...state,
				decks: [...state.decks, deck]
			}));
		},

		removeDeck: (deckId: string) => {
			update((state) => ({
				...state,
				decks: state.decks.filter((d) => d.id !== deckId),
				currentDeckId: state.currentDeckId === deckId ? null : state.currentDeckId
			}));
		},

		getDeck,

		// Card management
		addCardToDeck: (deckId: string, card: Flashcard) => {
			update((state) => ({
				...state,
				decks: state.decks.map((deck) =>
					deck.id === deckId ? { ...deck, cards: [...deck.cards, card] } : deck
				)
			}));
		},

		// The student's delete on /minniskort (plan step S7.2, UI-14): the card and its study
		// record go; the review history stays, as the record of reviews that happened. It is
		// reached only from the deck list, where this tab runs no session; another tab's session
		// drops the card when it hears of the delete (fitQueueToCards).
		deleteCard: (deckId: string, cardId: string) => {
			update((state) => {
				const deck = state.decks.find((d) => d.id === deckId);
				if (!deck?.cards.some((c) => c.id === cardId)) return state;
				const studyRecords = { ...state.studyRecords };
				delete studyRecords[cardId];
				return {
					...state,
					decks: state.decks.map((d) =>
						d === deck ? { ...d, cards: d.cards.filter((c) => c.id !== cardId) } : d
					),
					studyRecords
				};
			});
		},

		removeCardFromDeck: (deckId: string, cardId: string) => {
			update((state) => ({
				...state,
				decks: state.decks.map((deck) =>
					deck.id === deckId ? { ...deck, cards: deck.cards.filter((c) => c.id !== cardId) } : deck
				)
			}));
		},

		// Study session
		startStudySession: (deckId: string, mode: SessionMode = 'due') => {
			const deck = getDeck(deckId);
			if (!deck) return;

			const state = get({ subscribe });
			const cardIds = deck.cards.map((c) => c.id);
			const queue = buildStudyQueue(cardIds, state.studyRecords, mode);

			update((s) => ({
				...s,
				currentDeckId: deckId,
				currentCardIndex: 0,
				showAnswer: false,
				studyQueue: queue,
				sessionMode: mode
			}));
		},

		nextCard: () => {
			update((state) => {
				const nextIndex = state.currentCardIndex + 1;
				if (nextIndex < state.studyQueue.length) {
					return {
						...state,
						currentCardIndex: nextIndex,
						showAnswer: false
					};
				}
				return state;
			});
		},

		previousCard: () => {
			update((state) => {
				if (state.currentCardIndex > 0) {
					return {
						...state,
						currentCardIndex: state.currentCardIndex - 1,
						showAnswer: false
					};
				}
				return state;
			});
		},

		toggleAnswer: () => {
			update((state) => ({
				...state,
				showAnswer: !state.showAnswer
			}));
		},

		// SRS functions
		/**
		 * Record a rating and, when the session is on this card, move to the next one (/nam rates
		 * cards outside it). `extra` marks a review made in 'Aukaæfing'
		 * (extra practice): a card that is not due yet keeps its schedule when remembered, and a
		 * miss reschedules it as in any session (decision D04, PED-11). /nam's review never
		 * passes it.
		 */
		rateCard: (
			cardId: string,
			rating: DifficultyRating,
			predictedKnown?: boolean,
			{ extra = false }: { extra?: boolean } = {}
		) => {
			const quality = DIFFICULTY_TO_QUALITY[rating];
			const state = get({ subscribe });
			const existingRecord = state.studyRecords[cardId];
			const keepSchedule =
				extra && existingRecord !== undefined && !isCardDue(existingRecord) && quality >= PASS_QUALITY;
			const newRecord = keepSchedule ? existingRecord : processReview(cardId, quality, existingRecord);

			const today = getTodayDateString();
			const isNewDay = state.lastStudyDate !== today;
			const newStreak = isNewDay
				? calculateStudyStreak(state.lastStudyDate, state.studyStreak)
				: state.studyStreak;
			const newTodayStudied = isNewDay ? 1 : state.todayStudied + 1;

			// Create review history entry
			const reviewEntry: FlashcardReviewEntry = {
				cardId,
				timestamp: getCurrentTimestamp(),
				rating,
				wasCorrect: quality >= PASS_QUALITY, // good or easy
				...(predictedKnown !== undefined ? { predictedKnown } : {}),
				...(extra ? { extra: true } : {})
			};

			// Update daily stats
			const todayStats = state.dailyFlashcardStats[today] || createEmptyFlashcardDailyStats(today);
			const updatedTodayStats: FlashcardDailyStats = {
				...todayStats,
				cardsReviewed: todayStats.cardsReviewed + 1,
				correctCount: todayStats.correctCount + (quality >= PASS_QUALITY ? 1 : 0),
				againCount: todayStats.againCount + (rating === 'again' ? 1 : 0),
				hardCount: todayStats.hardCount + (rating === 'hard' ? 1 : 0),
				goodCount: todayStats.goodCount + (rating === 'good' ? 1 : 0),
				easyCount: todayStats.easyCount + (rating === 'easy' ? 1 : 0)
			};

			update((s) => ({
				...s,
				studyRecords: {
					...s.studyRecords,
					[cardId]: newRecord
				},
				lastStudyDate: today,
				studyStreak: newStreak,
				todayStudied: newTodayStudied,
				...(s.studyQueue[s.currentCardIndex] === cardId
					? { currentCardIndex: s.currentCardIndex + 1, showAnswer: false }
					: {}),
				// Keep last MAX_REVIEW_HISTORY entries
				reviewHistory: [...s.reviewHistory, reviewEntry].slice(-MAX_REVIEW_HISTORY),
				dailyFlashcardStats: {
					...s.dailyFlashcardStats,
					[today]: updatedTodayStats
				}
			}));
		},

		getCardRecord: (cardId: string): FlashcardStudyRecord | undefined => {
			return get({ subscribe }).studyRecords[cardId];
		},

		isCardDue: (cardId: string): boolean => {
			const record = get({ subscribe }).studyRecords[cardId];
			return isCardDue(record);
		},

		getDeckStats: (deckId: string): DeckStats => {
			const deck = getDeck(deckId);
			if (!deck) {
				return { total: 0, new: 0, due: 0, learning: 0, review: 0 };
			}

			const cardIds = deck.cards.map((c) => c.id);
			return calculateDeckStats(cardIds, get({ subscribe }).studyRecords);
		},

		getPreviewIntervals: (cardId: string): Record<DifficultyRating, string> => {
			const record = get({ subscribe }).studyRecords[cardId];
			return previewRatingIntervals(record);
		},

		resetSession: () => {
			update((state) => ({
				...state,
				currentDeckId: null,
				currentCardIndex: 0,
				showAnswer: false,
				studyQueue: [],
				sessionMode: 'due'
			}));
		},

		// Get daily stats for a specific date
		getDailyFlashcardStats: (date?: string): FlashcardDailyStats => {
			const targetDate = date || getTodayDateString();
			return get({ subscribe }).dailyFlashcardStats[targetDate] || createEmptyFlashcardDailyStats(targetDate);
		},

		// Get stats for the last N days
		getFlashcardStatsForPeriod: (days: number): FlashcardDailyStats[] => {
			const state = get({ subscribe });
			const stats: FlashcardDailyStats[] = [];
			const today = new Date();

			for (let i = days - 1; i >= 0; i--) {
				const d = new Date(today);
				d.setDate(d.getDate() - i);
				const dateStr = formatLocalDate(d);
				stats.push(state.dailyFlashcardStats[dateStr] || createEmptyFlashcardDailyStats(dateStr));
			}

			return stats;
		},

		// Get recent review history
		getRecentReviews: (limit = 50): FlashcardReviewEntry[] => {
			return get({ subscribe }).reviewHistory.slice(-limit).reverse();
		},

		reset: () => set(defaultState)
	};
}

export const flashcardStore = createFlashcardStore();

// Derived stores
export const currentDeck = derived(flashcardStore, ($store) =>
	$store.currentDeckId ? $store.decks.find((d) => d.id === $store.currentDeckId) : null
);

export const currentCard = derived([flashcardStore, currentDeck], ([$store, $deck]) => {
	if (!$deck) return null;
	const cardId = $store.studyQueue[$store.currentCardIndex];
	return $deck.cards.find((c) => c.id === cardId) ?? null;
});

export const studyProgress = derived(flashcardStore, ($store) => ({
	current: $store.currentCardIndex,
	total: $store.studyQueue.length,
	isComplete: $store.currentCardIndex >= $store.studyQueue.length,
	mode: $store.sessionMode
}));

export const studyStats = derived(flashcardStore, ($store) => ({
	todayStudied: $store.todayStudied,
	studyStreak: $store.studyStreak,
	lastStudyDate: $store.lastStudyDate
}));

// Derived store for overall success rate from recent history
export const flashcardSuccessRate = derived(flashcardStore, ($store) => {
	const history = $store.reviewHistory;
	if (history.length === 0) {
		return { rate: 0, total: 0, correct: 0 };
	}

	const correct = history.filter((r) => r.wasCorrect).length;
	return {
		rate: Math.round((correct / history.length) * 100),
		total: history.length,
		correct
	};
});

// Derived store for daily flashcard stats (last 7 days)
export const weeklyFlashcardStats = derived(flashcardStore, ($store) => {
	const stats: FlashcardDailyStats[] = [];
	const today = new Date();

	for (let i = 6; i >= 0; i--) {
		const d = new Date(today);
		d.setDate(d.getDate() - i);
		const dateStr = formatLocalDate(d);
		stats.push($store.dailyFlashcardStats[dateStr] || createEmptyFlashcardDailyStats(dateStr));
	}

	return stats;
});
