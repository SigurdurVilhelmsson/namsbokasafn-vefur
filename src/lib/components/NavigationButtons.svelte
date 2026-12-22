<!--
  NavigationButtons - Previous/Next section navigation with breadcrumb dropdown
-->
<script lang="ts">
	import type { NavigationContext } from '$lib/types/content';
	import Icon from '$lib/components/Icon.svelte';
	import { getChapterPath, getSectionPath } from '$lib/utils/contentLoader';

	import { pagePath } from '$lib/utils/pagePath';
	interface Props {
		navigation: NavigationContext;
		bookSlug: string;
		/** Outlined 'Næsti kafli' at every width: under a working pager 'Næsta' is the main action (SF.2, UI-17). */
		quiet?: boolean;
	}

	let { navigation, bookSlug, quiet = false }: Props = $props();

	let previous = $derived(navigation.previous);
	let next = $derived(navigation.next);
	let current = $derived(navigation.current);
	let currentChapterPath = $derived(getChapterPath(current.chapter));
	let currentSectionPath = $derived(getSectionPath(current.section));

	let dropdownOpen = $state(false);
	let dropdownRef: HTMLDivElement;
	let buttonRef: HTMLButtonElement;

	function toggleDropdown() {
		dropdownOpen = !dropdownOpen;
	}

	function closeDropdown() {
		dropdownOpen = false;
	}

	// A disclosure of links: Escape closes it from the button or from any link in the list,
	// and focus goes back to the button rather than to <body> when the list leaves
	function handleKeydown(e: KeyboardEvent) {
		if (e.key !== 'Escape' || !dropdownOpen) return;
		e.stopPropagation();
		closeDropdown();
		buttonRef?.focus();
	}

	function handleClickOutside(e: MouseEvent) {
		if (dropdownRef && !dropdownRef.contains(e.target as Node)) {
			closeDropdown();
		}
	}
</script>

<svelte:window onclick={handleClickOutside} />

<div class="section-nav-wrapper">
	<div class="section-nav-inner">
		<!-- Breadcrumb with dropdown -->
		<div class="section-nav-breadcrumb" bind:this={dropdownRef}>
			<!-- Named by its visible text, so the name says which section this is and a
			     speech-input user can say what they see (WCAG 2.5.3). What it does is the
			     description: a `hidden` span outside the button. aria-describedby still reads a
			     hidden span, while an sr-only one would also be a stray line in browse mode,
			     and inside the button it would join the name. -->
			<!-- A disclosure (aria-expanded, aria-controls) of a list of links: no listbox, no
			     options and no arrow keys, which a list of links does not need (worklist
			     bl-breadcrumb-keyboard-model) -->
			<button
				bind:this={buttonRef}
				onclick={(e: MouseEvent) => { e.stopPropagation(); toggleDropdown(); }}
				onkeydown={handleKeydown}
				class="breadcrumb-btn"
				aria-expanded={dropdownOpen}
				aria-controls="breadcrumb-sections"
				aria-describedby="breadcrumb-btn-hint"
				data-nav="sections"
			>
				<span class="truncate min-w-0">
					Kafli {current.chapter.number} › {current.section.number}
					{current.section.title}
				</span>
				<span class="breadcrumb-chevron {dropdownOpen ? 'open' : ''}"><Icon name="chevron-down" size="sm" /></span>
			</button>
			<span id="breadcrumb-btn-hint" hidden>Velja undirkafla</span>

			<!-- Dropdown list -->
			{#if dropdownOpen}
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<ul
					id="breadcrumb-sections"
					class="breadcrumb-dropdown"
					aria-label="Undirkaflar"
					onkeydown={handleKeydown}
				>
					{#each current.chapter.sections as section (section.file)}
						{@const sectionPath = getSectionPath(section)}
						{@const isCurrent = sectionPath === currentSectionPath}
						<li>
							<a
								href={pagePath(bookSlug, 'kafli', currentChapterPath, sectionPath)}
								aria-current={isCurrent ? 'page' : undefined}
								onclick={closeDropdown}
								class="breadcrumb-option {isCurrent ? 'current' : ''}"
							>
								{#if isCurrent}
									<Icon name="check" size="sm" class="flex-shrink-0" />
								{:else}
									<span class="w-4"></span>
								{/if}
								<span class="truncate">{section.number} {section.title}</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<!-- Navigation buttons -->
		<div class="nav-buttons">
			<!-- Mobile: next on top (primary), previous below (secondary) -->
			<!-- Desktop: previous left, next right -->
			{#if next}
				<a
					href={pagePath(bookSlug, 'kafli', getChapterPath(next.chapter), getSectionPath(next.section))}
					data-sveltekit-preload-data="hover"
					class="nav-btn nav-btn-next"
					class:nav-btn-quiet={quiet}
					data-nav="next"
				>
					<div class="nav-btn-text">
						<span class="nav-btn-label">Næsti kafli</span>
						<span class="nav-btn-title">
							{next.section.number} {next.section.title}
						</span>
					</div>
					<span class="nav-btn-arrow"><Icon name="chevron-right" /></span>
				</a>
			{/if}

			{#if previous}
				<a
					href={pagePath(bookSlug, 'kafli', getChapterPath(previous.chapter), getSectionPath(previous.section))}
					data-sveltekit-preload-data="hover"
					class="nav-btn nav-btn-prev"
					data-nav="prev"
				>
					<span class="nav-btn-arrow"><Icon name="chevron-left" /></span>
					<div class="nav-btn-text">
						<span class="nav-btn-label">Fyrri kafli</span>
						<span class="nav-btn-title">
							{previous.section.number} {previous.section.title}
						</span>
					</div>
				</a>
			{/if}
		</div>
	</div>
</div>

<style>
	.section-nav-wrapper {
		border-top: 1px solid var(--border-color);
		background: var(--bg-secondary);
		padding: 1rem;
	}

	@media (min-width: 640px) {
		.section-nav-wrapper {
			padding: 1.5rem;
		}
	}

	.section-nav-inner {
		max-width: 48rem;
		margin: 0 auto;
	}

	/* Breadcrumb */
	.section-nav-breadcrumb {
		position: relative;
		margin-bottom: 1rem;
	}

	@media (min-width: 640px) {
		.section-nav-breadcrumb {
			margin-bottom: 1.5rem;
		}
	}

	.breadcrumb-btn {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.875rem;
		color: var(--text-secondary);
		transition: color 0.15s, background-color 0.15s;
		border-radius: var(--radius-md);
		padding: 0.25rem 0.5rem;
		margin-left: -0.5rem;
		/* Never wider than the column (the 0.5rem gives back the negative margin), so
		   a long title ends in the span's ellipsis and the chevron stays on screen.
		   The span needs min-width: 0 too, or as a flex item it refuses to shrink. */
		max-width: calc(100% + 0.5rem);
	}

	.breadcrumb-btn:hover {
		color: var(--text-primary);
		background: var(--bg-tertiary);
	}

	.breadcrumb-chevron {
		display: inline-flex;
		flex-shrink: 0;
		transition: transform 0.2s;
	}

	.breadcrumb-chevron.open {
		transform: rotate(180deg);
	}

	.breadcrumb-dropdown {
		position: absolute;
		left: 0;
		top: 100%;
		z-index: 20;
		margin-top: 0.25rem;
		/* A <ul> now (a list of links): no bullets or indent, as the old <div> had none */
		list-style: none;
		padding: 0;
		width: 100%;
		max-height: 16rem;
		overflow-y: auto;
		border-radius: var(--radius-lg);
		border: 1px solid var(--border-color);
		background: var(--bg-primary);
		box-shadow: var(--shadow-lg);
	}

	.breadcrumb-option {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.625rem 0.75rem;
		font-size: 0.875rem;
		transition: background-color 0.15s;
		color: var(--text-primary);
	}

	.breadcrumb-option:hover {
		background: var(--bg-secondary);
	}

	.breadcrumb-option.current {
		background: color-mix(in srgb, var(--accent-color) 10%, transparent);
		color: var(--accent-strong);
		font-weight: 500;
	}

	/* Navigation buttons */
	.nav-buttons {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	@media (min-width: 640px) {
		.nav-buttons {
			flex-direction: row-reverse;
			align-items: center;
			justify-content: space-between;
			gap: 1rem;
		}
	}

	.nav-btn {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		border-radius: var(--radius-lg);
		padding: 0.75rem 1rem;
		transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
	}

	@media (min-width: 640px) {
		.nav-btn {
			max-width: 48%;
		}

		.nav-btn:hover {
			transform: translateY(-1px);
			box-shadow: var(--shadow-md);
		}
	}

	/* Next button: primary on mobile, outlined on desktop, and outlined everywhere when quiet
	   (under a working pager, whose 'Næsta' is then the largest filled control). */
	.nav-btn-next {
		background: var(--accent-color);
		color: var(--on-accent);
		height: 56px;
		justify-content: space-between;
	}

	.nav-btn-next .nav-btn-label {
		color: var(--on-accent);
	}

	.nav-btn-next .nav-btn-arrow {
		color: var(--on-accent);
	}

	.nav-btn-next.nav-btn-quiet {
		background: transparent;
		color: var(--text-primary);
		border: 1px solid var(--border-color);
	}

	.nav-btn-next.nav-btn-quiet .nav-btn-label,
	.nav-btn-next.nav-btn-quiet .nav-btn-arrow {
		color: var(--text-secondary);
	}

	@media (min-width: 640px) {
		.nav-btn-next {
			background: transparent;
			color: var(--text-primary);
			border: 1px solid var(--border-color);
			height: auto;
			margin-left: auto;
		}

		.nav-btn-next .nav-btn-label {
			color: var(--text-secondary);
		}

		.nav-btn-next .nav-btn-arrow {
			color: var(--text-secondary);
		}

		.nav-btn-next:hover {
			border-color: var(--accent-color);
			background: color-mix(in srgb, var(--accent-color) 5%, transparent);
		}

		.nav-btn-next:hover .nav-btn-arrow {
			color: var(--accent-strong);
		}

		.nav-btn-next .nav-btn-text {
			text-align: right;
		}
	}

	/* Previous button: secondary on mobile, outlined on desktop */
	.nav-btn-prev {
		background: var(--bg-secondary);
		border: 1px solid var(--border-color);
		color: var(--text-primary);
		height: 56px;
	}

	.nav-btn-prev .nav-btn-label {
		color: var(--text-secondary);
	}

	.nav-btn-prev .nav-btn-arrow {
		color: var(--text-secondary);
	}

	@media (min-width: 640px) {
		.nav-btn-prev {
			height: auto;
		}

		.nav-btn-prev:hover {
			border-color: var(--accent-color);
			background: color-mix(in srgb, var(--accent-color) 5%, transparent);
		}

		.nav-btn-prev:hover .nav-btn-arrow {
			color: var(--accent-strong);
		}
	}

	/* Shared button internals */
	.nav-btn-text {
		min-width: 0;
		flex: 1;
		text-align: left;
	}

	.nav-btn-label {
		display: block;
		font-size: 0.75rem;
	}

	.nav-btn-title {
		display: block;
		font-family: sans-serif;
		font-size: 0.875rem;
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.nav-btn-arrow {
		display: inline-flex;
		flex-shrink: 0;
		transition: color 0.15s;
	}
</style>
