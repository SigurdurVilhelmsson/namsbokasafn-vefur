<!--
  Flashcard Study Page
-->
<script lang="ts">
	import type { PageData } from './$types';
	import { countNoun } from '$lib/utils/plural';
	import Icon from '$lib/components/Icon.svelte';
	import DeckCardList from '$lib/components/DeckCardList.svelte';
	import {
		flashcardStore,
		currentDeck,
		currentCard,
		studyProgress,
		studyStats
	} from '$lib/stores';
	import type { DifficultyRating } from '$lib/types/flashcard';
	import type { SessionMode } from '$lib/stores/flashcard';
	import PredictThenRate from '$lib/components/study/PredictThenRate.svelte';
	import { announce } from '$lib/stores/announcer';
	import { tick } from 'svelte';

	import { pagePath } from '$lib/utils/pagePath';
	let { data }: { data: PageData } = $props();

	// All user decks from the store
	let allDecks = $derived($flashcardStore.decks);

	// Where focus goes when the control that had it disappears (plan step S4.2, UI-01)
	let round: ReturnType<typeof PredictThenRate> | undefined = $state();
	let doneHeadingEl: HTMLElement | undefined = $state();

	async function rate(rating: DifficultyRating, predictedKnown: boolean) {
		if (!$currentCard) return;
		flashcardStore.rateCard($currentCard.id, rating, predictedKnown, {
			extra: $studyProgress.mode === 'extra'
		});
		await tick();
		if ($studyProgress.isComplete) {
			doneHeadingEl?.focus();
		} else {
			round?.focus();
			announce(`Spjald ${$studyProgress.current + 1} af ${$studyProgress.total}`);
		}
	}

	/** 'Æfa' starts a due session, 'Aukaæfing' an extra one (decision D04, PED-11) */
	async function startStudy(deckId: string, mode: SessionMode = 'due') {
		flashcardStore.startStudySession(deckId, mode);
		// The button that started it is gone: focus the first card, or the empty state
		await tick();
		if ($studyProgress.isComplete) doneHeadingEl?.focus();
		else round?.focus();
	}

	// A due session with nothing in it gets its own screen, not 'Vel gert!'
	let nothingDue = $derived($studyProgress.mode === 'due' && $studyProgress.total === 0);

	let activeDeckStats = $derived($currentDeck
		? flashcardStore.getDeckStats($currentDeck.id)
		: null);
	let previewIntervals = $derived($currentCard ? flashcardStore.getPreviewIntervals($currentCard.id) : null);
</script>

<svelte:head>
	<title>Minnisspjöld | {data.book?.title ?? 'Bók'}</title>
	<meta property="og:title" content="Minnisspjöld | {data.book?.title ?? 'Bók'}" />
	<meta name="description" content="Minnisspjöld og endurtekningarkerfi fyrir {data.book?.title ?? 'kennslubók'}" />
	<meta property="og:description" content="Minnisspjöld og endurtekningarkerfi fyrir {data.book?.title ?? 'kennslubók'}" />
	<meta property="og:type" content="website" />
	<link rel="canonical" href="https://namsbokasafn.is/{data.bookSlug}/minniskort/" />
	<meta property="og:url" content="https://namsbokasafn.is/{data.bookSlug}/minniskort/" />
</svelte:head>

<div class="max-w-2xl mx-auto">
	<h1 class="flashcard-heading">
		Minnisspjöld
	</h1>

	{#if !$currentDeck}
		<!-- Deck selection / empty state -->
		{#if allDecks.length === 0}
			<!-- No decks yet -->
			<div class="text-center py-12">
				<div class="flashcard-icon-circle">
					<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
					</svg>
				</div>

				<h2 class="flashcard-subheading">
					Engin minnisspjöld enn
				</h2>
				<p class="flashcard-description">
					Til að búa til minnisspjald, veldu texta í kafla og smelltu á „Minnisspjald" í valmyndinni sem birtist.
				</p>

				<a
					href={pagePath(data.bookSlug)}
					class="flashcard-start-btn"
				>
					<Icon name="book-open" />
					Fara í efnisyfirlit
				</a>
			</div>
		{:else}
			<!-- Deck list -->
			<div class="deck-list">
				<!-- Study streak -->
				{#if $studyStats.studyStreak > 0}
					<div class="flashcard-streak">
						<div class="flashcard-streak-inner">
							<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
								<path d="M12 2c-4.42 0-8 3.58-8 8 0 4.42 5.33 9.67 7.05 11.13.38.32.91.32 1.29 0 1.72-1.46 7.05-6.71 7.05-11.13 0-4.42-3.58-8-7.39-8z" />
							</svg>
							<span class="font-medium">{$studyStats.studyStreak} daga námsruna!</span>
						</div>
					</div>
				{/if}

				<p class="flashcard-description">Veldu stokkinn sem þú vilt æfa:</p>

				{#each allDecks as deck (deck.id)}
					{@const stats = flashcardStore.getDeckStats(deck.id)}
					<div class="deck-card">
						<div class="deck-card-info">
							<h3 class="deck-card-name">{deck.name}</h3>
							{#if deck.description}
								<p class="deck-card-desc">{deck.description}</p>
							{/if}
							<div class="deck-card-stats">
								<span>{countNoun(stats.total, 'spjald', 'spjöld')}</span>
								{#if stats.due > 0}
									<span class="deck-card-stats-due">{stats.due} til endurtekningar</span>
								{/if}
								{#if stats.new > 0}
									<span>{stats.new} ný</span>
								{/if}
							</div>
						</div>
						<div class="deck-card-actions">
							<button
								onclick={() => startStudy(deck.id)}
								class="deck-card-btn"
								disabled={deck.cards.length === 0}
							>
								Æfa
							</button>
							<!-- 'Aukaæfing', extra practice with every card (D04, PED-11). Checked by [USER] as D20 batch 8 (2026-11-03). -->
							<button
								onclick={() => startStudy(deck.id, 'extra')}
								class="flashcard-secondary-btn"
								disabled={deck.cards.length === 0}
							>
								Aukaæfing
							</button>
						</div>
					</div>
					<!-- Each card with 'Eyða' (S7.2, UI-14) -->
					<DeckCardList deckId={deck.id} />
				{/each}
			</div>
		{/if}
	{:else if $studyProgress.isComplete}
		<!-- Completion screen -->
		<div class="text-center py-12">
			<div class="flashcard-icon-circle flashcard-icon-circle--success">
				<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
				</svg>
			</div>

			<h2 class="flashcard-subheading" tabindex="-1" bind:this={doneHeadingEl}>
				{#if nothingDue}
					<!-- The empty due session, and the line after extra practice (D04, PED-11). Checked by [USER] as D20 batch 8 (2026-11-03). -->
					Ekkert spjald á dagskrá
				{:else}
					Vel gert!
				{/if}
			</h2>
			<p class="flashcard-description">
				{#if nothingDue}
					Engin spjöld eru komin á tíma í dag. Viltu taka aukaæfingu með öllum spjöldunum?
				{:else if $studyProgress.mode === 'extra'}
					Aukaæfingu lokið.
				{:else}
					Þú hefur lokið öllum spjöldum fyrir í dag.
				{/if}
			</p>

			<div class="flex justify-center gap-4">
				<button
					onclick={() => flashcardStore.resetSession()}
					class="flashcard-secondary-btn"
				>
					Til baka
				</button>
				<!-- A second due session the same day would be empty: offer extra practice instead -->
				<button
					onclick={() => { if ($currentDeck) startStudy($currentDeck.id, 'extra'); }}
					class="flashcard-primary-btn"
				>
					Aukaæfing
				</button>
			</div>
		</div>
	{:else if $currentCard}
		<!-- Active study -->
		<div>
			<!-- Progress bar -->
			<div class="mb-6">
				<div class="flashcard-progress-text">
					<span>Spjald {$studyProgress.current + 1} af {$studyProgress.total}</span>
					<span>{$studyProgress.total > 0 ? Math.round(($studyProgress.current / $studyProgress.total) * 100) : 0}%</span>
				</div>
				<div
					class="flashcard-progress-track"
					role="progressbar"
					aria-valuenow={$studyProgress.current}
					aria-valuemin={0}
					aria-valuemax={$studyProgress.total}
					aria-label="Framvinda náms"
				>
					<div
						class="flashcard-progress-fill"
						style="width: {$studyProgress.total > 0 ? ($studyProgress.current / $studyProgress.total) * 100 : 0}%"
					></div>
				</div>
			</div>

			<!-- One predict-first round per card: keyed, so each card starts on its question -->
			{#key $currentCard.id}
				<PredictThenRate
					bind:this={round}
					front={$currentCard.front}
					back={$currentCard.back}
					intervals={previewIntervals}
					onrate={rate}
				/>
			{/key}
		</div>
	{/if}
</div>

<style>
	/* Headings */
	.flashcard-heading {
		font-family: "Bricolage Grotesque", system-ui, sans-serif;
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
		margin-bottom: 1.5rem;
	}
	.flashcard-subheading {
		font-family: "Bricolage Grotesque", system-ui, sans-serif;
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--text-primary);
		margin-bottom: 0.5rem;
	}
	.flashcard-description {
		color: var(--text-secondary);
		margin-bottom: 1.5rem;
	}

	/* Icon circle */
	.flashcard-icon-circle {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 5rem;
		height: 5rem;
		border-radius: 9999px;
		background-color: var(--accent-light);
		color: var(--accent-strong);
		margin-bottom: 1.5rem;
	}
	.flashcard-icon-circle--success {
		background-color: #ecfdf5;
		color: #059669;
	}
	:global(.dark) .flashcard-icon-circle--success {
		background-color: rgba(6, 78, 59, 0.3);
		color: #34d399;
	}

	/* Deck list */
	.deck-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.deck-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1rem 1.25rem;
		border-radius: var(--radius-lg);
		background-color: var(--bg-secondary);
		border: 1px solid var(--border-color);
	}

	.deck-card-info {
		flex: 1;
		min-width: 0;
	}

	.deck-card-name {
		font-weight: 600;
		color: var(--text-primary);
		margin-bottom: 0.125rem;
	}

	.deck-card-desc {
		font-size: 0.875rem;
		color: var(--text-secondary);
		margin-bottom: 0.25rem;
	}

	.deck-card-stats {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		font-size: 0.8125rem;
		color: var(--text-tertiary);
	}

	.deck-card-stats-due {
		color: var(--accent-strong);
		font-weight: 500;
	}

	/* 'Æfa' and 'Aukaæfing': stacked on a phone, side by side from 640 px */
	.deck-card-actions {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		flex-shrink: 0;
	}
	@media (min-width: 640px) {
		.deck-card-actions {
			flex-direction: row;
		}
	}

	.deck-card-btn {
		padding: 0.5rem 1rem;
		border-radius: var(--radius-lg);
		background-color: var(--accent-color);
		color: var(--on-accent);
		font-weight: 500;
		flex-shrink: 0;
		transition: background-color 0.15s, opacity 0.15s;
	}
	.deck-card-btn:hover:not(:disabled) {
		background-color: var(--accent-fill-hover);
	}
	.deck-card-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	/* Buttons */
	.flashcard-start-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem 1.5rem;
		font-size: 1.125rem;
		font-weight: 500;
		border-radius: var(--radius-xl);
		background-color: var(--accent-color);
		color: var(--on-accent);
		text-decoration: none;
		transition: background-color 0.15s;
	}
	.flashcard-start-btn:hover {
		background-color: var(--accent-fill-hover);
	}
	.flashcard-primary-btn {
		padding: 0.5rem 1rem;
		border-radius: var(--radius-lg);
		background-color: var(--accent-color);
		color: var(--on-accent);
		transition: background-color 0.15s;
	}
	.flashcard-primary-btn:hover {
		background-color: var(--accent-fill-hover);
	}
	.flashcard-secondary-btn {
		padding: 0.5rem 1rem;
		border-radius: var(--radius-lg);
		background-color: var(--bg-secondary);
		color: var(--text-secondary);
		border: 1px solid var(--border-color);
		transition: background-color 0.15s;
	}
	.flashcard-secondary-btn:hover:not(:disabled) {
		background-color: var(--bg-tertiary);
	}
	.flashcard-secondary-btn:disabled {
		color: var(--text-disabled);
		cursor: not-allowed;
	}

	/* Study streak */
	.flashcard-streak {
		margin-bottom: 1.5rem;
		padding: 1rem;
		border-radius: var(--radius-lg);
		background-color: var(--accent-light);
		border: 1px solid var(--border-color);
	}
	.flashcard-streak-inner {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		color: var(--accent-strong);
	}

	/* Progress bar */
	.flashcard-progress-text {
		display: flex;
		justify-content: space-between;
		font-size: 0.875rem;
		color: var(--text-tertiary);
		margin-bottom: 0.5rem;
	}
	.flashcard-progress-track {
		height: 0.5rem;
		border-radius: 9999px;
		background-color: var(--bg-tertiary);
	}
	.flashcard-progress-fill {
		height: 100%;
		border-radius: 9999px;
		background-color: var(--accent-color);
		transition: width 0.3s;
	}

	/* Card */



</style>
