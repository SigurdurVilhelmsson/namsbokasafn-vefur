<!--
  ReadingPhase - Section recommendation cards with navigation links
-->
<script lang="ts">
	import type { UnreadSection } from '$lib/utils/studySession';
	import Icon from '$lib/components/Icon.svelte';
	import { reader } from '$lib/stores/reader';

	import { pagePath } from '$lib/utils/pagePath';
	interface Props {
		sections: UnreadSection[];
		bookSlug: string;
		oncomplete?: (count: number) => void;
	}

	let { sections, bookSlug, oncomplete }: Props = $props();

	let completedCount = $state(0);
	let markedDone: Set<number> = $state(new Set());

	function markDone(index: number) {
		if (markedDone.has(index)) return;

		const section = sections[index];
		reader.markAsRead(bookSlug, section.chapterSlug, section.sectionSlug);
		markedDone = new Set([...markedDone, index]);
		completedCount++;

		// Auto-complete when all sections are done
		if (markedDone.size === sections.length) {
			oncomplete?.(completedCount);
		}
	}

	function finish() {
		oncomplete?.(completedCount);
	}
</script>

<div>
	<h2 class="rdp-heading">
		Lestur
	</h2>
	<p class="rdp-description">
		Lestu eftirfarandi kafla. Smelltu á „Lesið" þegar þú hefur lokið.
	</p>

	<div class="space-y-3">
		{#each sections as section, i (i)}
			{@const isDone = markedDone.has(i)}
			<div class="rdp-section-card" class:rdp-section-card--done={isDone}>
				<div class="flex items-start justify-between gap-3">
					<div class="flex-1 min-w-0">
						<div class="flex items-center gap-2 mb-1">
							<span class="rdp-badge" class:rdp-badge--done={isDone}>
								{#if isDone}
									<Icon name="check" size="sm" />
								{:else}
									{section.sectionNumber || (i + 1)}
								{/if}
							</span>
							<h3 class="rdp-section-title" class:rdp-section-title--done={isDone}>
								{section.sectionTitle}
							</h3>
						</div>
						<div class="rdp-meta">
							<span>Kafli {section.chapterNumber}: {section.chapterTitle}</span>
							<span>~{section.readingTime} mín</span>
						</div>
					</div>

					<div class="flex items-center gap-2 shrink-0">
						{#if !isDone}
							<a
								href={pagePath(bookSlug, 'kafli', section.chapterSlug, section.sectionSlug)}
								class="rdp-read-link"
								target="_blank"
								rel="noopener"
							>
								Lesa
								<Icon name="external-link" size="sm" />
							</a>
							<button
								onclick={() => markDone(i)}
								class="rdp-done-btn"
							>
								Lesið
							</button>
						{/if}
					</div>
				</div>
			</div>
		{/each}
	</div>

	<!-- Finish button -->
	<div class="mt-6 flex justify-end">
		<button onclick={finish} class="rdp-finish-btn">
			{markedDone.size === sections.length ? 'Áfram' : 'Halda áfram'}
			<Icon name="chevron-right" size="sm" />
		</button>
	</div>
</div>

<style>
	.rdp-heading {
		font-family: "Bricolage Grotesque", system-ui, sans-serif;
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--text-primary);
		margin-bottom: 0.25rem;
	}
	.rdp-description {
		font-size: 0.875rem;
		color: var(--text-secondary);
		margin-bottom: 1rem;
	}
	.rdp-section-card {
		border-radius: var(--radius-xl);
		border: 1px solid var(--border-color);
		background-color: var(--bg-secondary);
		padding: 1rem;
		transition: all 0.15s;
	}
	.rdp-section-card--done {
		border-color: #86efac;
		background-color: #ecfdf5;
	}
	:global(.dark) .rdp-section-card--done {
		border-color: rgba(6,78,59,0.5);
		background-color: rgba(6,78,59,0.2);
	}
	.rdp-badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 9999px;
		font-size: 0.75rem;
		font-weight: 500;
		background-color: var(--accent-light);
		color: var(--accent-strong);
	}
	.rdp-badge--done {
		background-color: #059669;
		color: white;
	}
	:global(.dark) .rdp-badge--done {
		background-color: #34d399;
		color: #022c22;
	}
	.rdp-section-title {
		font-weight: 500;
		color: var(--text-primary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rdp-section-title--done {
		text-decoration: line-through;
		opacity: 0.6;
	}
	.rdp-meta {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		font-size: 0.75rem;
		color: var(--text-tertiary);
	}
	.rdp-read-link {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.375rem 0.75rem;
		border-radius: var(--radius-lg);
		font-size: 0.875rem;
		color: var(--accent-strong);
		background-color: var(--accent-light);
		transition: background-color 0.15s;
	}
	/* Deepen the tint, never fade: an opacity fade drops bronze text below 4.5:1.
	   --accent-strong on --accent-subtle is 4.55:1 light, 6.64:1 dark. */
	.rdp-read-link:hover { background-color: var(--accent-subtle); }
	.rdp-done-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.375rem 0.75rem;
		border-radius: var(--radius-lg);
		font-size: 0.875rem;
		color: #059669;
		background-color: #ecfdf5;
		transition: opacity 0.15s;
	}
	:global(.dark) .rdp-done-btn {
		color: #34d399;
		background-color: rgba(6,78,59,0.2);
	}
	.rdp-done-btn:hover { opacity: 0.85; }
	.rdp-finish-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 1rem;
		border-radius: var(--radius-lg);
		background-color: var(--accent-color);
		color: var(--on-accent);
		font-size: 0.875rem;
		font-weight: 500;
		transition: background-color 0.15s;
	}
	.rdp-finish-btn:hover { background-color: var(--accent-fill-hover); }
</style>
