/**
 * Tests for flashcard store
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { get } from 'svelte/store';
import type { FlashcardDeck, Flashcard } from '$lib/types/flashcard';

// Need to reset module between tests to get fresh store instances
let flashcardStore: typeof import('./flashcard').flashcardStore;
let currentDeck: typeof import('./flashcard').currentDeck;
let currentCard: typeof import('./flashcard').currentCard;
let studyProgress: typeof import('./flashcard').studyProgress;
let studyStats: typeof import('./flashcard').studyStats;

// Helper to create test decks and cards
function createTestCard(id: string, front: string = 'Front', back: string = 'Back'): Flashcard {
	return {
		id,
		front,
		back,
		created: new Date().toISOString()
	};
}

function createTestDeck(id: string, name: string, cards: Flashcard[] = []): FlashcardDeck {
	return {
		id,
		name,
		cards,
		created: new Date().toISOString()
	};
}

describe('flashcard store', () => {
	beforeEach(async () => {
		localStorage.clear();
		vi.resetModules();
		const module = await import('./flashcard');
		flashcardStore = module.flashcardStore;
		currentDeck = module.currentDeck;
		currentCard = module.currentCard;
		studyProgress = module.studyProgress;
		studyStats = module.studyStats;
	});

	describe('predict-first review recording', () => {
		function rateOnce(rating: 'again' | 'good', predictedKnown?: boolean) {
			flashcardStore.addDeck(createTestDeck('d1', 'Deck', [createTestCard('c1')]));
			flashcardStore.startStudySession('d1');
			flashcardStore.rateCard('c1', rating, predictedKnown);
			return flashcardStore.getRecentReviews(1)[0];
		}

		it('stores "Man það" (true) beside the outcome', () => {
			expect(rateOnce('good', true)).toMatchObject({ predictedKnown: true, wasCorrect: true });
		});

		// 'Man það ekki', then 'Rétt' (then 'Gott'): the learner was wrong to doubt it. Kills the
		// mutant that stores predictedKnown as true whenever one is given.
		it('stores "Man það ekki" (false) even when the card is then rated correct', () => {
			expect(rateOnce('good', false)).toMatchObject({ predictedKnown: false, wasCorrect: true });
		});

		it('leaves the prediction out when none was given', () => {
			expect(rateOnce('again')).not.toHaveProperty('predictedKnown');
		});
	});

	describe('default values', () => {
		it('should have empty decks initially', () => {
			const state = get(flashcardStore);
			expect(state.decks).toEqual([]);
		});

		it('should have no current deck', () => {
			expect(get(currentDeck)).toBeNull();
		});

		it('should have no current card', () => {
			expect(get(currentCard)).toBeNull();
		});

		it('should have zero study stats', () => {
			const stats = get(studyStats);
			expect(stats.todayStudied).toBe(0);
			expect(stats.studyStreak).toBe(0);
			expect(stats.lastStudyDate).toBeNull();
		});
	});

	describe('deck management', () => {
		it('should add a deck', () => {
			const deck = createTestDeck('deck-1', 'Test Deck');
			flashcardStore.addDeck(deck);

			const state = get(flashcardStore);
			expect(state.decks).toHaveLength(1);
			expect(state.decks[0].name).toBe('Test Deck');
		});

		it('should remove a deck', () => {
			const deck = createTestDeck('deck-1', 'Test Deck');
			flashcardStore.addDeck(deck);
			flashcardStore.removeDeck('deck-1');

			const state = get(flashcardStore);
			expect(state.decks).toHaveLength(0);
		});

		it('should get deck by id', () => {
			const deck = createTestDeck('deck-1', 'Test Deck');
			flashcardStore.addDeck(deck);

			const retrieved = flashcardStore.getDeck('deck-1');
			expect(retrieved).toBeDefined();
			expect(retrieved?.name).toBe('Test Deck');
		});

		it('should return undefined for non-existent deck', () => {
			expect(flashcardStore.getDeck('non-existent')).toBeUndefined();
		});

		it('should clear currentDeckId when removing current deck', () => {
			const deck = createTestDeck('deck-1', 'Test Deck', [createTestCard('card-1')]);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');
			flashcardStore.removeDeck('deck-1');

			const state = get(flashcardStore);
			expect(state.currentDeckId).toBeNull();
		});
	});

	describe('card management', () => {
		it('should add card to deck', () => {
			const deck = createTestDeck('deck-1', 'Test Deck');
			flashcardStore.addDeck(deck);

			const card = createTestCard('card-1', 'What is H2O?', 'Water');
			flashcardStore.addCardToDeck('deck-1', card);

			const retrieved = flashcardStore.getDeck('deck-1');
			expect(retrieved?.cards).toHaveLength(1);
			expect(retrieved?.cards[0].front).toBe('What is H2O?');
		});

		it('should remove card from deck', () => {
			const card = createTestCard('card-1');
			const deck = createTestDeck('deck-1', 'Test Deck', [card]);
			flashcardStore.addDeck(deck);
			flashcardStore.removeCardFromDeck('deck-1', 'card-1');

			const retrieved = flashcardStore.getDeck('deck-1');
			expect(retrieved?.cards).toHaveLength(0);
		});

		// deleteCard is the student's delete on /minniskort (plan step S7.2, register UI-14)
		describe('deleteCard', () => {
			beforeEach(() => {
				const cards = [createTestCard('card-1'), createTestCard('card-2')];
				flashcardStore.addDeck(createTestDeck('deck-1', 'Test Deck', cards));
				flashcardStore.rateCard('card-1', 'good');
				flashcardStore.rateCard('card-2', 'hard');
			});

			it('drops the card from its deck', () => {
				flashcardStore.deleteCard('deck-1', 'card-1');
				expect(flashcardStore.getDeck('deck-1')?.cards.map((c) => c.id)).toEqual(['card-2']);
			});

			it("drops the card's study record", () => {
				flashcardStore.deleteCard('deck-1', 'card-1');
				expect(flashcardStore.getCardRecord('card-1')).toBeUndefined();
			});

			it("keeps the other card's study record", () => {
				const before = flashcardStore.getCardRecord('card-2');
				flashcardStore.deleteCard('deck-1', 'card-1');
				expect(flashcardStore.getCardRecord('card-2')).toEqual(before);
			});

			it('keeps the review history, which records reviews that happened', () => {
				flashcardStore.deleteCard('deck-1', 'card-1');
				expect(get(flashcardStore).reviewHistory.map((e) => e.cardId)).toEqual([
					'card-1',
					'card-2'
				]);
			});

			it('saves the delete', () => {
				flashcardStore.deleteCard('deck-1', 'card-1');
				const stored = JSON.parse(localStorage.getItem('namsbokasafn:flashcards')!);
				expect(stored.decks[0].cards.map((c: Flashcard) => c.id)).toEqual(['card-2']);
				expect(Object.keys(stored.studyRecords)).toEqual(['card-2']);
			});

			it("keeps another deck's card and its record when named with the wrong deck", () => {
				flashcardStore.addDeck(createTestDeck('deck-2', 'Other', [createTestCard('card-3')]));
				flashcardStore.rateCard('card-3', 'easy');
				flashcardStore.deleteCard('deck-1', 'card-3');
				expect(flashcardStore.getDeck('deck-2')?.cards).toHaveLength(1);
				expect(flashcardStore.getCardRecord('card-3')).toBeDefined();
			});

			it('leaves the state unchanged for a card the deck does not hold', () => {
				const before = get(flashcardStore);
				flashcardStore.deleteCard('deck-1', 'card-9');
				flashcardStore.deleteCard('deck-9', 'card-2');
				expect(get(flashcardStore)).toEqual(before);
			});
		});
	});

	describe('study session', () => {
		it('should start study session', () => {
			const cards = [createTestCard('card-1'), createTestCard('card-2')];
			const deck = createTestDeck('deck-1', 'Test Deck', cards);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			const state = get(flashcardStore);
			expect(state.currentDeckId).toBe('deck-1');
			expect(state.currentCardIndex).toBe(0);
			expect(state.showAnswer).toBe(false);
			expect(state.studyQueue.length).toBeGreaterThan(0);
		});

		it('should get current deck after starting session', () => {
			const deck = createTestDeck('deck-1', 'Test Deck', [createTestCard('card-1')]);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			const current = get(currentDeck);
			expect(current).not.toBeNull();
			expect(current?.name).toBe('Test Deck');
		});

		it('should get current card after starting session', () => {
			const cards = [createTestCard('card-1', 'Front 1')];
			const deck = createTestDeck('deck-1', 'Test Deck', cards);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			const card = get(currentCard);
			expect(card).not.toBeNull();
			expect(card?.front).toBe('Front 1');
		});

		it('should toggle answer', () => {
			const deck = createTestDeck('deck-1', 'Test Deck', [createTestCard('card-1')]);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			expect(get(flashcardStore).showAnswer).toBe(false);
			flashcardStore.toggleAnswer();
			expect(get(flashcardStore).showAnswer).toBe(true);
			flashcardStore.toggleAnswer();
			expect(get(flashcardStore).showAnswer).toBe(false);
		});

		it('should navigate to next card', () => {
			const cards = [createTestCard('card-1'), createTestCard('card-2')];
			const deck = createTestDeck('deck-1', 'Test Deck', cards);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			expect(get(flashcardStore).currentCardIndex).toBe(0);
			flashcardStore.nextCard();
			expect(get(flashcardStore).currentCardIndex).toBe(1);
		});

		it('should not go past last card', () => {
			const cards = [createTestCard('card-1'), createTestCard('card-2')];
			const deck = createTestDeck('deck-1', 'Test Deck', cards);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			// Start at 0, advance to 1, then 1 should stay at 1 (can't go to index 2 with only 2 cards)
			flashcardStore.nextCard();
			expect(get(flashcardStore).currentCardIndex).toBe(1);
			flashcardStore.nextCard();
			expect(get(flashcardStore).currentCardIndex).toBe(1); // should stay at 1
		});

		it('should navigate to previous card', () => {
			const cards = [createTestCard('card-1'), createTestCard('card-2')];
			const deck = createTestDeck('deck-1', 'Test Deck', cards);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			flashcardStore.nextCard();
			expect(get(flashcardStore).currentCardIndex).toBe(1);
			flashcardStore.previousCard();
			expect(get(flashcardStore).currentCardIndex).toBe(0);
		});

		it('should not go before first card', () => {
			const deck = createTestDeck('deck-1', 'Test Deck', [createTestCard('card-1')]);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			flashcardStore.previousCard();
			expect(get(flashcardStore).currentCardIndex).toBe(0);
		});

		it('should track study progress', () => {
			const cards = [createTestCard('card-1'), createTestCard('card-2'), createTestCard('card-3')];
			const deck = createTestDeck('deck-1', 'Test Deck', cards);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			const progress = get(studyProgress);
			expect(progress.current).toBe(0);
			expect(progress.total).toBe(3);
			expect(progress.isComplete).toBe(false);
		});
	});

	describe('SRS rating', () => {
		it('should rate card and create study record', () => {
			const deck = createTestDeck('deck-1', 'Test Deck', [createTestCard('card-1')]);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			flashcardStore.rateCard('card-1', 'good');

			const record = flashcardStore.getCardRecord('card-1');
			expect(record).toBeDefined();
			expect(record?.cardId).toBe('card-1');
			expect(record?.reviewCount).toBe(1);
		});

		it('should update study stats when rating', () => {
			const deck = createTestDeck('deck-1', 'Test Deck', [createTestCard('card-1')]);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			flashcardStore.rateCard('card-1', 'good');

			const stats = get(studyStats);
			expect(stats.todayStudied).toBe(1);
			expect(stats.lastStudyDate).not.toBeNull();
		});

		it('should advance to next card after rating', () => {
			const cards = [createTestCard('card-1'), createTestCard('card-2')];
			const deck = createTestDeck('deck-1', 'Test Deck', cards);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			expect(get(flashcardStore).currentCardIndex).toBe(0);
			flashcardStore.rateCard('card-1', 'good');
			expect(get(flashcardStore).currentCardIndex).toBe(1);
		});

		it('should get deck stats', () => {
			const cards = [createTestCard('card-1'), createTestCard('card-2')];
			const deck = createTestDeck('deck-1', 'Test Deck', cards);
			flashcardStore.addDeck(deck);

			const stats = flashcardStore.getDeckStats('deck-1');
			expect(stats.total).toBe(2);
			expect(stats.new).toBe(2);
		});

		it('should return empty stats for non-existent deck', () => {
			const stats = flashcardStore.getDeckStats('non-existent');
			expect(stats.total).toBe(0);
		});
	});

	describe('session management', () => {
		it('should reset session', () => {
			const deck = createTestDeck('deck-1', 'Test Deck', [createTestCard('card-1')]);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');

			flashcardStore.resetSession();

			const state = get(flashcardStore);
			expect(state.currentDeckId).toBeNull();
			expect(state.currentCardIndex).toBe(0);
			expect(state.studyQueue).toEqual([]);
		});
	});

	describe('persistence', () => {
		it('should persist to localStorage', () => {
			const deck = createTestDeck('deck-1', 'Test Deck');
			flashcardStore.addDeck(deck);

			expect(localStorage.setItem).toHaveBeenCalled();

			const stored = localStorage.getItem('namsbokasafn:flashcards');
			expect(stored).not.toBeNull();

			const parsed = JSON.parse(stored!);
			expect(parsed.decks).toHaveLength(1);
		});

		it('should load from localStorage', async () => {
			localStorage.setItem(
				'namsbokasafn:flashcards',
				JSON.stringify({
					decks: [
						{
							id: 'deck-1',
							name: 'Saved Deck',
							cards: [],
							created: '2025-01-01'
						}
					],
					studyRecords: {},
					currentDeckId: null,
					currentCardIndex: 0,
					showAnswer: false,
					studyQueue: [],
					todayStudied: 5,
					studyStreak: 3,
					lastStudyDate: '2025-01-01'
				})
			);

			vi.resetModules();
			const module = await import('./flashcard');

			const state = get(module.flashcardStore);
			expect(state.decks).toHaveLength(1);
			expect(state.decks[0].name).toBe('Saved Deck');
			expect(state.todayStudied).toBe(5);
			expect(state.studyStreak).toBe(3);
		});
	});

	describe('reset', () => {
		it('should reset all state', () => {
			const deck = createTestDeck('deck-1', 'Test Deck', [createTestCard('card-1')]);
			flashcardStore.addDeck(deck);
			flashcardStore.startStudySession('deck-1');
			flashcardStore.rateCard('card-1', 'good');

			flashcardStore.reset();

			const state = get(flashcardStore);
			expect(state.decks).toEqual([]);
			expect(state.studyRecords).toEqual({});
			expect(state.currentDeckId).toBeNull();
			expect(state.todayStudied).toBe(0);
		});
	});

	// Plan step S4.4, decision D04 (PED-11): 'Æfa' takes due cards; 'Aukaæfing' grows no
	// interval that is not due yet, but a miss still reschedules.
	describe('due sessions and extra practice (D04)', () => {
		const queue = () => get(flashcardStore).studyQueue;
		const cardsFor = (n: number) => Array.from({ length: n }, (_, i) => createTestCard(`c${i + 1}`));

		it('a due session takes at most NEW_CARDS_PER_SESSION new cards', async () => {
			const { NEW_CARDS_PER_SESSION } = await import('./flashcard');
			flashcardStore.addDeck(createTestDeck('d1', 'Deck', cardsFor(NEW_CARDS_PER_SESSION + 5)));
			flashcardStore.startStudySession('d1');
			expect(queue()).toHaveLength(NEW_CARDS_PER_SESSION);
		});

		it('a card remembered today is not in the next due session', () => {
			flashcardStore.addDeck(createTestDeck('d1', 'Deck', cardsFor(2)));
			flashcardStore.startStudySession('d1');
			flashcardStore.rateCard(queue()[0], 'good');
			const rated = get(flashcardStore).reviewHistory[0].cardId;
			flashcardStore.startStudySession('d1');
			expect(queue()).not.toContain(rated);
		});

		it('extra practice takes every card, due or not', () => {
			flashcardStore.addDeck(createTestDeck('d1', 'Deck', cardsFor(2)));
			flashcardStore.startStudySession('d1');
			flashcardStore.rateCard(queue()[0], 'good');
			flashcardStore.startStudySession('d1', 'extra');
			expect(queue()).toHaveLength(2);
		});

		it('remembering a card that is not due, in extra practice, leaves its schedule alone', () => {
			flashcardStore.addDeck(createTestDeck('d1', 'Deck', [createTestCard('c1')]));
			flashcardStore.startStudySession('d1');
			flashcardStore.rateCard('c1', 'good');
			const before = flashcardStore.getCardRecord('c1');
			flashcardStore.startStudySession('d1', 'extra');
			flashcardStore.rateCard('c1', 'good', true, { extra: true });
			expect(flashcardStore.getCardRecord('c1')).toEqual(before);
		});

		it("marks extra practice reviews 'extra', and no others", () => {
			flashcardStore.addDeck(createTestDeck('d1', 'Deck', [createTestCard('c1')]));
			flashcardStore.startStudySession('d1');
			flashcardStore.rateCard('c1', 'good');
			flashcardStore.startStudySession('d1', 'extra');
			flashcardStore.rateCard('c1', 'good', true, { extra: true });
			expect(get(flashcardStore).reviewHistory.map((r) => r.extra)).toEqual([undefined, true]);
		});

		it.each(['again', 'hard'] as const)("a miss ('%s') in extra practice still reschedules the card", (rating) => {
			flashcardStore.addDeck(createTestDeck('d1', 'Deck', [createTestCard('c1')]));
			flashcardStore.startStudySession('d1');
			flashcardStore.rateCard('c1', 'good');
			flashcardStore.startStudySession('d1', 'extra');
			flashcardStore.rateCard('c1', rating, true, { extra: true });
			expect(flashcardStore.getCardRecord('c1')).toMatchObject({ interval: 1, consecutiveCorrect: 0 });
		});

		// PED-11's acceptance: through the app, four 'Rétt' on one day give 1 day, not 38
		it("four 'Rétt' on one day leave the interval at 1 day", () => {
			flashcardStore.addDeck(createTestDeck('d1', 'Deck', [createTestCard('c1')]));
			flashcardStore.startStudySession('d1');
			flashcardStore.rateCard('c1', 'good');
			flashcardStore.startStudySession('d1');
			expect(queue()).toEqual([]);
			for (let i = 0; i < 3; i++) {
				flashcardStore.startStudySession('d1', 'extra');
				flashcardStore.rateCard('c1', 'good', true, { extra: true });
			}
			expect(flashcardStore.getCardRecord('c1')?.interval).toBe(1);
		});
	});

	// The table in docs/decisions/2026-11-01-reader-d04-interval-table-as-built.md, measured
	// here with a fake clock: each 'Rétt' is given on the day the card falls due.
	describe("the interval table as built (D04's decision file)", () => {
		const DAY = 24 * 60 * 60 * 1000;
		let now: number;
		const advance = (days: number) => {
			now += days * DAY;
			vi.setSystemTime(now);
		};
		const record = () => flashcardStore.getCardRecord('c1')!;

		beforeEach(() => {
			now = new Date('2026-11-02T10:00:00Z').getTime();
			vi.useFakeTimers({ toFake: ['Date'] });
			vi.setSystemTime(now);
			flashcardStore.addDeck(createTestDeck('d1', 'Deck', [createTestCard('c1')]));
		});

		afterEach(() => {
			vi.useRealTimers();
		});

		const rateDue = (rating: 'again' | 'hard' | 'good') => {
			flashcardStore.startStudySession('d1');
			expect(get(flashcardStore).studyQueue).toEqual(['c1']);
			flashcardStore.rateCard('c1', rating);
		};

		it("'Rétt' on each due day: 1, 6, 15 and 38 days, ease 2.50", () => {
			const intervals: number[] = [];
			rateDue('good');
			intervals.push(record().interval);
			for (const wait of [1, 6, 15]) {
				advance(wait);
				rateDue('good');
				intervals.push(record().interval);
			}
			expect([intervals, record().ease]).toEqual([[1, 6, 15, 38], 2.5]);
		});

		it.each([1, 6, 15])("'Að hluta' when the interval is %i days: 1 day, ease 2.18, the streak reset", (interval) => {
			rateDue('good');
			for (const wait of [1, 6].slice(0, [1, 6, 15].indexOf(interval))) {
				advance(wait);
				rateDue('good');
			}
			expect(record().interval).toBe(interval);
			advance(interval);
			rateDue('hard');
			expect(record()).toMatchObject({ interval: 1, consecutiveCorrect: 0 });
			expect(record().ease).toBeCloseTo(2.18, 2);
		});

		it("'Rangt' on a new card: 1 day, ease 1.70", () => {
			rateDue('again');
			expect(record().interval).toBe(1);
			expect(record().ease).toBeCloseTo(1.7, 2);
		});
	});
});

describe('a study session belongs to its tab (June review M5)', () => {
	const KEY = 'namsbokasafn:flashcards';
	const stored = () => JSON.parse(localStorage.getItem(KEY) ?? 'null');
	const NO_SESSION = { currentDeckId: null, currentCardIndex: 0, showAnswer: false, studyQueue: [], sessionMode: 'due' };

	/** Another tab saves: what it writes reaches localStorage, then this tab as a storage event */
	function otherTabWrites(state: Record<string, unknown> | null) {
		const newValue = state === null ? null : JSON.stringify(state);
		if (newValue === null) localStorage.removeItem(KEY);
		else localStorage.setItem(KEY, newValue);
		window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue }));
	}

	async function openTab() {
		vi.resetModules();
		const module = await import('./flashcard');
		flashcardStore = module.flashcardStore;
		currentDeck = module.currentDeck;
		currentCard = module.currentCard;
		studyProgress = module.studyProgress;
	}

	/** A deck of three, its session on the second card */
	function startOnSecondCard() {
		flashcardStore.addDeck(createTestDeck('d1', 'Deck', ['c1', 'c2', 'c3'].map((id) => createTestCard(id))));
		flashcardStore.startStudySession('d1', 'extra');
		flashcardStore.rateCard(get(currentCard)!.id, 'good');
	}

	beforeEach(async () => {
		localStorage.clear();
		await openTab();
	});

	it('keeps its place when another tab ends its own session', () => {
		startOnSecondCard();
		const card = get(currentCard);
		otherTabWrites({ ...stored(), ...NO_SESSION });
		expect(get(currentCard)).toEqual(card);
	});

	it('keeps its queue and mode when another tab starts a session', () => {
		startOnSecondCard();
		const before = get(studyProgress);
		otherTabWrites({ ...stored(), currentCardIndex: 0, studyQueue: ['c3'], sessionMode: 'due' });
		expect(get(studyProgress)).toEqual(before);
	});

	it("still takes the other tab's cards", () => {
		startOnSecondCard();
		const other = stored();
		other.decks[0].cards.push(createTestCard('c4'));
		otherTabWrites({ ...other, ...NO_SESSION });
		expect(get(currentDeck)!.cards).toHaveLength(4);
	});

	it("resumes after a reload when another tab ended its session, and this one then moved on", async () => {
		startOnSecondCard();
		otherTabWrites({ ...stored(), ...NO_SESSION });
		flashcardStore.rateCard(get(currentCard)!.id, 'good');
		await openTab();
		expect(get(studyProgress)).toMatchObject({ current: 2, total: 3 });
	});

	it("leaves another tab's stored session alone when it only saves a card", () => {
		flashcardStore.addDeck(createTestDeck('d1', 'Deck', [createTestCard('c1'), createTestCard('c2')]));
		const session = { currentDeckId: 'd1', currentCardIndex: 1, studyQueue: ['c1', 'c2'], sessionMode: 'extra' };
		otherTabWrites({ ...stored(), ...session });
		flashcardStore.addCardToDeck('d1', createTestCard('c3'));
		expect(stored()).toMatchObject(session);
	});

	it("leaves another tab's stored session alone when it rates a card outside a session (/nam)", () => {
		flashcardStore.addDeck(createTestDeck('d1', 'Deck', [createTestCard('c1'), createTestCard('c2')]));
		const session = { currentDeckId: 'd1', currentCardIndex: 1, studyQueue: ['c1', 'c2'], sessionMode: 'extra' };
		otherTabWrites({ ...stored(), ...session });
		flashcardStore.rateCard('c1', 'good');
		expect(stored()).toMatchObject(session);
	});

	it('does not write back an older place it picked up when it opened', async () => {
		startOnSecondCard();
		await openTab();
		otherTabWrites({ ...stored(), currentCardIndex: 2 });
		flashcardStore.addCardToDeck('d1', createTestCard('c4'));
		expect(stored().currentCardIndex).toBe(2);
	});

	it('stays ended after a reload when this tab ended it', async () => {
		startOnSecondCard();
		flashcardStore.resetSession();
		await openTab();
		expect(get(currentDeck)).toBeNull();
	});

	it('moves to the next card when another tab deletes the one it shows', () => {
		startOnSecondCard();
		const { studyQueue } = get(flashcardStore);
		const other = stored();
		other.decks[0].cards = other.decks[0].cards.filter((c: Flashcard) => c.id !== studyQueue[1]);
		otherTabWrites({ ...other, ...NO_SESSION });
		expect(get(currentCard)?.id).toBe(studyQueue[2]);
	});

	it('stays on its card when another tab deletes one already studied', () => {
		startOnSecondCard();
		const { studyQueue } = get(flashcardStore);
		const other = stored();
		other.decks[0].cards = other.decks[0].cards.filter((c: Flashcard) => c.id !== studyQueue[0]);
		otherTabWrites({ ...other, ...NO_SESSION });
		expect(get(currentCard)?.id).toBe(studyQueue[1]);
	});

	it('resumes a stored session past a card that was deleted meanwhile', async () => {
		startOnSecondCard();
		const { studyQueue } = get(flashcardStore);
		const other = stored();
		other.decks[0].cards = other.decks[0].cards.filter((c: Flashcard) => c.id !== studyQueue[1]);
		localStorage.setItem(KEY, JSON.stringify(other));
		await openTab();
		expect(get(currentCard)?.id).toBe(studyQueue[2]);
	});

	/** Another tab rated a card 'good' today: its record as that tab would save it */
	function otherTabRates(cardId: string) {
		const nextReview = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
		const record = { cardId, lastReviewed: new Date().toISOString(), nextReview, ease: 2.5, interval: 1, reviewCount: 1, consecutiveCorrect: 1 };
		const other = stored();
		otherTabWrites({ ...other, ...NO_SESSION, studyRecords: { ...other.studyRecords, [cardId]: record } });
	}

	function startDueSession() {
		flashcardStore.addDeck(createTestDeck('d1', 'Deck', ['c1', 'c2', 'c3'].map((id) => createTestCard(id))));
		flashcardStore.startStudySession('d1');
		return get(flashcardStore).studyQueue;
	}

	it('skips a coming card that another tab has rated, in a due session', () => {
		const queue = startDueSession();
		otherTabRates(queue[1]);
		flashcardStore.rateCard(queue[0], 'good');
		expect(get(currentCard)?.id).toBe(queue[2]);
	});

	it('keeps the card on screen when another tab rates it', () => {
		const queue = startDueSession();
		otherTabRates(queue[0]);
		expect(get(currentCard)?.id).toBe(queue[0]);
	});

	it('keeps a coming card that another tab has rated, in extra practice', () => {
		startOnSecondCard();
		const { studyQueue } = get(flashcardStore);
		otherTabRates(studyQueue[2]);
		expect(get(studyProgress).total).toBe(3);
	});

	it("ends with another tab's erase", () => {
		startOnSecondCard();
		otherTabWrites(null);
		expect(get(flashcardStore)).toMatchObject({ decks: [], ...NO_SESSION });
	});
});
