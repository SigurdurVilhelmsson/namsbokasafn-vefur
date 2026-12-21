<!--
  Interactive Periodic Table - SvelteKit version
  Migrated from React PeriodicTable.tsx
-->
<script lang="ts">
	import { fade, scale } from '$lib/utils/transitions';
	import Icon from '$lib/components/Icon.svelte';
	import { formatAtomicMass, formatAtomicMassWithUnit, formatDecimal } from '$lib/utils/elementFormat';
	import {
		ELEMENTS,
		CATEGORY_LABELS,
		CATEGORY_COLORS,
		getElementPhase,
		type Element,
		type ElementCategory
	} from '$lib/data/elements';

	import { pagePath } from '$lib/utils/pagePath';
	// Props
	interface Props {
		highlightElements?: number[];
		bookSlug?: string;
		onselect?: (element: Element) => void;
	}
	let { highlightElements = [], bookSlug = '', onselect }: Props = $props();

	// State
	let selectedElement: Element | null = $state(null);
	let filterCategory: ElementCategory | null = $state(null);
	let searchQuery = $state('');

	// Grid positions for standard periodic table layout
	const ELEMENT_POSITIONS: Record<number, { row: number; col: number }> = {
		// Period 1
		1: { row: 0, col: 0 }, 2: { row: 0, col: 17 },
		// Period 2
		3: { row: 1, col: 0 }, 4: { row: 1, col: 1 },
		5: { row: 1, col: 12 }, 6: { row: 1, col: 13 }, 7: { row: 1, col: 14 },
		8: { row: 1, col: 15 }, 9: { row: 1, col: 16 }, 10: { row: 1, col: 17 },
		// Period 3
		11: { row: 2, col: 0 }, 12: { row: 2, col: 1 },
		13: { row: 2, col: 12 }, 14: { row: 2, col: 13 }, 15: { row: 2, col: 14 },
		16: { row: 2, col: 15 }, 17: { row: 2, col: 16 }, 18: { row: 2, col: 17 },
		// Period 4
		19: { row: 3, col: 0 }, 20: { row: 3, col: 1 }, 21: { row: 3, col: 2 },
		22: { row: 3, col: 3 }, 23: { row: 3, col: 4 }, 24: { row: 3, col: 5 },
		25: { row: 3, col: 6 }, 26: { row: 3, col: 7 }, 27: { row: 3, col: 8 },
		28: { row: 3, col: 9 }, 29: { row: 3, col: 10 }, 30: { row: 3, col: 11 },
		31: { row: 3, col: 12 }, 32: { row: 3, col: 13 }, 33: { row: 3, col: 14 },
		34: { row: 3, col: 15 }, 35: { row: 3, col: 16 }, 36: { row: 3, col: 17 },
		// Period 5
		37: { row: 4, col: 0 }, 38: { row: 4, col: 1 }, 39: { row: 4, col: 2 },
		40: { row: 4, col: 3 }, 41: { row: 4, col: 4 }, 42: { row: 4, col: 5 },
		43: { row: 4, col: 6 }, 44: { row: 4, col: 7 }, 45: { row: 4, col: 8 },
		46: { row: 4, col: 9 }, 47: { row: 4, col: 10 }, 48: { row: 4, col: 11 },
		49: { row: 4, col: 12 }, 50: { row: 4, col: 13 }, 51: { row: 4, col: 14 },
		52: { row: 4, col: 15 }, 53: { row: 4, col: 16 }, 54: { row: 4, col: 17 },
		// Period 6
		55: { row: 5, col: 0 }, 56: { row: 5, col: 1 },
		72: { row: 5, col: 3 }, 73: { row: 5, col: 4 }, 74: { row: 5, col: 5 },
		75: { row: 5, col: 6 }, 76: { row: 5, col: 7 }, 77: { row: 5, col: 8 },
		78: { row: 5, col: 9 }, 79: { row: 5, col: 10 }, 80: { row: 5, col: 11 },
		81: { row: 5, col: 12 }, 82: { row: 5, col: 13 }, 83: { row: 5, col: 14 },
		84: { row: 5, col: 15 }, 85: { row: 5, col: 16 }, 86: { row: 5, col: 17 },
		// Period 7
		87: { row: 6, col: 0 }, 88: { row: 6, col: 1 },
		104: { row: 6, col: 3 }, 105: { row: 6, col: 4 }, 106: { row: 6, col: 5 },
		107: { row: 6, col: 6 }, 108: { row: 6, col: 7 }, 109: { row: 6, col: 8 },
		110: { row: 6, col: 9 }, 111: { row: 6, col: 10 }, 112: { row: 6, col: 11 },
		113: { row: 6, col: 12 }, 114: { row: 6, col: 13 }, 115: { row: 6, col: 14 },
		116: { row: 6, col: 15 }, 117: { row: 6, col: 16 }, 118: { row: 6, col: 17 },
		// Lanthanides (row 8)
		57: { row: 8, col: 3 }, 58: { row: 8, col: 4 }, 59: { row: 8, col: 5 },
		60: { row: 8, col: 6 }, 61: { row: 8, col: 7 }, 62: { row: 8, col: 8 },
		63: { row: 8, col: 9 }, 64: { row: 8, col: 10 }, 65: { row: 8, col: 11 },
		66: { row: 8, col: 12 }, 67: { row: 8, col: 13 }, 68: { row: 8, col: 14 },
		69: { row: 8, col: 15 }, 70: { row: 8, col: 16 }, 71: { row: 8, col: 17 },
		// Actinides (row 9)
		89: { row: 9, col: 3 }, 90: { row: 9, col: 4 }, 91: { row: 9, col: 5 },
		92: { row: 9, col: 6 }, 93: { row: 9, col: 7 }, 94: { row: 9, col: 8 },
		95: { row: 9, col: 9 }, 96: { row: 9, col: 10 }, 97: { row: 9, col: 11 },
		98: { row: 9, col: 12 }, 99: { row: 9, col: 13 }, 100: { row: 9, col: 14 },
		101: { row: 9, col: 15 }, 102: { row: 9, col: 16 }, 103: { row: 9, col: 17 }
	};

	// Reactive: filtered elements based on search
	let filteredElements = $derived(ELEMENTS.filter((el) => {
		if (!searchQuery) return true;
		const q = searchQuery.toLowerCase();
		return (
			el.name.toLowerCase().includes(q) ||
			el.nameIs.toLowerCase().includes(q) ||
			(el.formerNamesIs ?? []).some((n) => n.toLowerCase().includes(q)) ||
			el.symbol.toLowerCase().includes(q) ||
			el.atomicNumber.toString() === searchQuery
		);
	}));

	let searchMatchIds = $derived(new Set(filteredElements.map((el) => el.atomicNumber)));

	// Categories for legend
	const categories = Object.entries(CATEGORY_LABELS) as [ElementCategory, string][];

	function handleElementClick(element: Element) {
		selectedElement = element;
		onselect?.(element);
	}

	function closeModal() {
		selectedElement = null;
	}

	function navigateElement(direction: 'prev' | 'next') {
		if (!selectedElement) return;
		const currentIndex = ELEMENTS.findIndex((el) => el.atomicNumber === selectedElement!.atomicNumber);
		const newIndex = direction === 'prev' ? currentIndex - 1 : currentIndex + 1;
		if (newIndex >= 0 && newIndex < ELEMENTS.length) {
			selectedElement = ELEMENTS[newIndex];
		}
	}

	function handleKeyDown(e: KeyboardEvent, element: Element) {
		const pos = ELEMENT_POSITIONS[element.atomicNumber];
		if (!pos) return;

		let targetRow = pos.row;
		let targetCol = pos.col;

		switch (e.key) {
			case 'ArrowUp': targetRow = pos.row - 1; break;
			case 'ArrowDown': targetRow = pos.row + 1; break;
			case 'ArrowLeft': targetCol = pos.col - 1; break;
			case 'ArrowRight': targetCol = pos.col + 1; break;
			case 'Enter':
			case ' ':
				e.preventDefault();
				handleElementClick(element);
				return;
			default:
				return;
		}

		e.preventDefault();
		const targetElement = ELEMENTS.find((el) => {
			const elPos = ELEMENT_POSITIONS[el.atomicNumber];
			return elPos && elPos.row === targetRow && elPos.col === targetCol;
		});

		if (targetElement) {
			const button = document.querySelector(`[data-atomic-number="${targetElement.atomicNumber}"]`) as HTMLButtonElement;
			button?.focus();
		}
	}

	function handleModalKeyDown(e: KeyboardEvent) {
		if (e.key === 'Escape') closeModal();
		else if (e.key === 'ArrowLeft' && selectedElement && selectedElement.atomicNumber > 1) navigateElement('prev');
		else if (e.key === 'ArrowRight' && selectedElement && selectedElement.atomicNumber < 118) navigateElement('next');
	}

	// While the dialog is open the window handles keys pressed outside it (focus can stay on
	// the table cell behind it); the dialog's own handler takes the keys pressed inside it, so
	// the window skips those, or one arrow press would move two elements (code review M14).
	let dialogEl: HTMLElement | undefined = $state();
	function handleWindowKeyDown(e: KeyboardEvent) {
		if (dialogEl?.contains(e.target as Node)) return;
		handleModalKeyDown(e);
	}

	function getPhaseLabel(element: Element): string {
		const phase = getElementPhase(element);
		if (phase === 'solid') return 'Fast';
		if (phase === 'liquid') return 'Fljótandi';
		return 'Gas';
	}
</script>

<svelte:window onkeydown={selectedElement ? handleWindowKeyDown : undefined} />

<div class="space-y-4">
	<!-- Search and filters -->
	<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
		<div class="relative">
			<span class="pte-search-icon"><Icon name="search" size="sm" /></span>
			<input
				type="text"
				bind:value={searchQuery}
				placeholder="Leita að frumefni..."
				class="pte-search-input"
				aria-label="Leita að frumefni"
			/>
		</div>

		<div class="flex items-center gap-2 text-sm" style="color: var(--text-tertiary);">
			<Icon name="flask-conical" size="sm" />
			<span>{searchQuery ? `${filteredElements.length} fundust` : '118 frumefni'}</span>
		</div>
	</div>

	<!-- Legend -->
	<div class="flex flex-wrap justify-center gap-2">
		<button
			onclick={() => (filterCategory = null)}
			class="pte-filter-btn"
			class:pte-filter-btn--active={filterCategory === null}
		>
			Allt
		</button>
		{#each categories as [category, label] (category)}
			{@const colors = CATEGORY_COLORS[category]}
			<button
				onclick={() => (filterCategory = category)}
				class="rounded-full px-3 py-1 text-xs font-medium transition-all {filterCategory === category
					? 'pte-filter-category--active'
					: 'opacity-80 hover:opacity-100'}"
				style="background-color: {colors.bg}; color: {colors.text};"
			>
				{label}
			</button>
		{/each}
	</div>

	<!-- Periodic table grid -->
	<!-- p-1: room for a focused edge cell's ring, which the scroll box would clip -->
	<div class="overflow-x-auto p-1" role="grid" aria-label="Lotukerfið">
		<div
			class="grid min-w-[900px] gap-0.5"
			style="grid-template-columns: repeat(18, minmax(48px, 1fr)); grid-template-rows: repeat(10, minmax(52px, 64px));"
		>
			{#each ELEMENTS as element (element.atomicNumber)}
				{@const pos = ELEMENT_POSITIONS[element.atomicNumber]}
				{@const colors = CATEGORY_COLORS[element.category]}
				{@const isHighlighted = highlightElements.includes(element.atomicNumber)}
				{@const isFiltered = (filterCategory !== null && element.category !== filterCategory) || (searchQuery !== '' && !searchMatchIds.has(element.atomicNumber))}
				{#if pos}
					<div style="grid-row: {pos.row + 1}; grid-column: {pos.col + 1};">
						<button
							onclick={() => handleElementClick(element)}
							onkeydown={(e) => handleKeyDown(e, element)}
							data-atomic-number={element.atomicNumber}
							class="group relative flex h-full w-full flex-col items-center justify-center rounded border p-0.5 text-center transition-all duration-200 focus:outline-none focus-visible:z-10
								{isFiltered ? 'opacity-25' : ''} {isHighlighted ? 'pte-element--highlighted' : ''}"
							style="background-color: {colors.bg}; border-color: {colors.border}; color: {colors.text};"
							aria-label="{element.nameIs} ({element.symbol}), sætistala {element.atomicNumber}"
						>
							<span class="absolute left-0.5 top-0 text-[clamp(0.4rem,0.7vw,0.6rem)] opacity-70">{element.atomicNumber}</span>
							<span class="text-[clamp(0.75rem,1.2vw,1.125rem)] font-bold leading-tight">{element.symbol}</span>
							<span class="hidden text-[clamp(0.4rem,0.65vw,0.75rem)] leading-tight opacity-80 sm:block overflow-hidden text-ellipsis whitespace-nowrap max-w-full px-0.5">{element.nameIs}</span>
							<span class="hidden text-[clamp(0.4rem,0.6vw,0.6rem)] opacity-60 md:block">{formatAtomicMass(element, 2)}</span>
						</button>
					</div>
				{/if}
			{/each}

			<!-- Lanthanide/Actinide labels -->
			<div style="grid-row: 6; grid-column: 3;" class="pte-series-label">57-71</div>
			<div style="grid-row: 7; grid-column: 3;" class="pte-series-label">89-103</div>
		</div>
	</div>
</div>

<!-- Element detail modal -->
{#if selectedElement}
	{@const colors = CATEGORY_COLORS[selectedElement.category]}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
		onclick={closeModal}
		onkeydown={handleModalKeyDown}
		bind:this={dialogEl}
		role="dialog"
		aria-modal="true"
		aria-labelledby="element-modal-title"
		tabindex="-1"
		transition:fade={{ duration: 150 }}
	>
		<!-- Clicks stop here so a click inside does not close the dialog; keys go on to the
		     dialog's handler (stopping them too swallowed Escape and the arrows, M14) -->
		<div
			class="pte-modal"
			onclick={(e) => e.stopPropagation()}
			role="presentation"
			transition:scale={{ duration: 200, start: 0.95 }}
		>
			<!-- Header -->
			<div class="sticky top-0 flex items-center justify-between p-4" style="background-color: {colors.bg};">
				<div class="flex items-center gap-4">
					<div class="flex h-20 w-20 flex-col items-center justify-center rounded-lg border-2 bg-white/20" style="border-color: {colors.border};">
						<span class="text-xs opacity-70">{selectedElement.atomicNumber}</span>
						<span class="text-3xl font-bold" style="color: {colors.text};">{selectedElement.symbol}</span>
						<span class="text-xs opacity-70">{formatAtomicMass(selectedElement)}</span>
					</div>
					<div>
						<h2 id="element-modal-title" class="text-2xl font-bold" style="color: {colors.text}; font-family: 'Bricolage Grotesque', system-ui, sans-serif;">
							{selectedElement.nameIs}
						</h2>
						<p class="text-sm opacity-80" style="color: {colors.text};">{selectedElement.name}</p>
						<span class="mt-1 inline-block rounded-full px-2 py-0.5 text-xs" style="background-color: {colors.border}; color: {colors.text};">
							{CATEGORY_LABELS[selectedElement.category]}
						</span>
					</div>
				</div>

				<div class="flex items-center gap-2">
					<button
						onclick={() => navigateElement('prev')}
						disabled={selectedElement.atomicNumber <= 1}
						class="rounded-full p-2 transition-colors hover:bg-black/10 disabled:opacity-30"
						aria-label="Fyrra frumefni"
					>
						<Icon name="chevron-left" style="color: {colors.text};" />
					</button>
					<button
						onclick={() => navigateElement('next')}
						disabled={selectedElement.atomicNumber >= 118}
						class="rounded-full p-2 transition-colors hover:bg-black/10 disabled:opacity-30"
						aria-label="Næsta frumefni"
					>
						<Icon name="chevron-right" style="color: {colors.text};" />
					</button>
					<button
						onclick={closeModal}
						class="rounded-full p-2 transition-colors hover:bg-black/10"
						aria-label="Loka"
					>
						<Icon name="x" style="color: {colors.text};" />
					</button>
				</div>
			</div>

			<!-- Content -->
			<div class="p-6">
				{#if selectedElement.description}
					<p class="pte-description">{selectedElement.description}</p>
				{/if}

				<div class="grid gap-4 sm:grid-cols-2">
					<!-- Atomic properties -->
					<div class="pte-detail-card">
						<h3 class="pte-detail-title">
							<Icon name="circle-dot" size="sm" style="color: var(--accent-strong);" />
							Eiginleikar
						</h3>
						<dl class="pte-detail-list">
							<div class="pte-detail-row">
								<dt>Sætistala</dt>
								<dd>{selectedElement.atomicNumber}</dd>
							</div>
							<div class="pte-detail-row">
								<dt>Atómmassi</dt>
								<dd>{formatAtomicMassWithUnit(selectedElement)}</dd>
							</div>
							<div class="pte-detail-row">
								<dt>Lota</dt>
								<dd>{selectedElement.period}</dd>
							</div>
							<div class="pte-detail-row">
								<dt>Flokkur</dt>
								<dd>{selectedElement.group ?? '—'}</dd>
							</div>
							<div class="pte-detail-row">
								<dt>Blokk</dt>
								<dd>{selectedElement.block}</dd>
							</div>
						</dl>
					</div>

					<!-- Electronic properties -->
					<div class="pte-detail-card">
						<h3 class="pte-detail-title">
							<Icon name="zap" size="sm" style="color: var(--accent-strong);" />
							Rafeindir
						</h3>
						<dl class="pte-detail-list">
							<div class="pte-detail-row">
								<dt>Rafeindaskipan</dt>
								<dd class="font-mono text-xs">{selectedElement.electronConfiguration}</dd>
							</div>
							<div class="pte-detail-row">
								<dt>Oxunartölur</dt>
								<dd>{selectedElement.oxidationStates.join(', ')}</dd>
							</div>
							{#if selectedElement.electronegativity}
								<div class="pte-detail-row">
									<dt>Rafneikvæðni</dt>
									<dd>{formatDecimal(selectedElement.electronegativity)}</dd>
								</div>
							{/if}
						</dl>
					</div>

					<!-- Physical properties -->
					<div class="pte-detail-card">
						<h3 class="pte-detail-title">
							<Icon name="chart-column" size="sm" style="color: var(--accent-strong);" />
							Eðliseiginleikar
						</h3>
						<dl class="pte-detail-list">
							{#if selectedElement.meltingPoint}
								<div class="pte-detail-row">
									<dt>Bræðslumark</dt>
									<dd>{formatDecimal(selectedElement.meltingPoint)} K</dd>
								</div>
							{/if}
							{#if selectedElement.boilingPoint}
								<div class="pte-detail-row">
									<dt>Suðumark</dt>
									<dd>{formatDecimal(selectedElement.boilingPoint)} K</dd>
								</div>
							{/if}
							{#if selectedElement.density}
								<div class="pte-detail-row">
									<dt>Eðlismassi</dt>
									<dd>{formatDecimal(selectedElement.density)} g/cm³</dd>
								</div>
							{/if}
						</dl>
					</div>

					<!-- Classification -->
					<div class="pte-detail-card">
						<h3 class="pte-detail-title">
							<Icon name="box" size="sm" style="color: var(--accent-strong);" />
							Flokkun
						</h3>
						<dl class="pte-detail-list">
							<div class="pte-detail-row">
								<dt>Tegund</dt>
								<dd>{CATEGORY_LABELS[selectedElement.category]}</dd>
							</div>
							<div class="pte-detail-row">
								<dt>Ástand við 25°C</dt>
								<dd>{getPhaseLabel(selectedElement)}</dd>
							</div>
						</dl>
					</div>
				</div>

				<!-- Link to glossary -->
				<div class="mt-6 flex justify-center">
					<a
						href="{pagePath(bookSlug, 'ordabok')}?search={encodeURIComponent(selectedElement.nameIs)}"
						class="pte-glossary-link"
					>
						<Icon name="external-link" size="sm" />
						Leita í orðabók
					</a>
				</div>
			</div>
		</div>
	</div>
{/if}

<style>
	/* State outlines stand down while the control has focus, so the global ring shows: a
	   scoped class outranks *:focus-visible (focusRing.test.ts). The focused cell is raised
	   (focus-visible:z-10) so later cells do not paint over its ring. */
	.pte-filter-category--active:not(:focus-visible),
	.pte-element--highlighted:not(:focus-visible) {
		outline: 2px solid var(--accent-color);
		outline-offset: 1px;
	}

	/* Search */
	.pte-search-icon {
		position: absolute;
		left: 0.75rem;
		top: 50%;
		transform: translateY(-50%);
		display: inline-flex;
		color: var(--text-tertiary);
	}
	.pte-search-input {
		width: 100%;
		border-radius: var(--radius-lg);
		border: 1px solid var(--border-color);
		background-color: var(--bg-secondary);
		padding: 0.5rem 1rem 0.5rem 2.25rem;
		font-size: 0.875rem;
		color: var(--text-primary);
	}
	.pte-search-input::placeholder {
		color: var(--text-tertiary);
	}
	/* The ring is the global *:focus-visible rule's (app.css). */
	.pte-search-input:focus {
		border-color: var(--accent-color);
	}
	@media (min-width: 640px) {
		.pte-search-input { width: 16rem; }
	}

	/* Filter buttons */
	.pte-filter-btn {
		border-radius: 9999px;
		padding: 0.25rem 0.75rem;
		font-size: 0.75rem;
		font-weight: 500;
		transition: all 0.15s;
		background-color: var(--bg-tertiary);
		color: var(--text-secondary);
	}
	.pte-filter-btn--active {
		background-color: var(--accent-color);
		color: var(--on-accent);
	}

	/* Series labels */
	.pte-series-label {
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 0.75rem;
		color: var(--text-tertiary);
	}

	/* Modal */
	.pte-modal {
		position: relative;
		max-height: 90vh;
		width: 100%;
		max-width: 42rem;
		overflow-y: auto;
		border-radius: var(--radius-xl);
		background-color: var(--bg-secondary);
		box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
	}
	.pte-description {
		margin-bottom: 1.5rem;
		color: var(--text-secondary);
	}

	/* Detail cards */
	.pte-detail-card {
		border-radius: var(--radius-lg);
		border: 1px solid var(--border-color);
		background-color: var(--bg-tertiary);
		padding: 1rem;
	}
	.pte-detail-title {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--text-primary);
		margin-bottom: 0.75rem;
	}
	.pte-detail-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		font-size: 0.875rem;
	}
	.pte-detail-row {
		display: flex;
		justify-content: space-between;
	}
	.pte-detail-row dt {
		color: var(--text-tertiary);
	}
	.pte-detail-row dd {
		font-weight: 500;
		color: var(--text-primary);
	}

	/* Glossary link */
	.pte-glossary-link {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		border-radius: var(--radius-lg);
		border: 1px solid var(--border-color);
		padding: 0.5rem 1rem;
		font-size: 0.875rem;
		color: var(--text-secondary);
		transition: background-color 0.15s;
	}
	.pte-glossary-link:hover {
		background-color: var(--bg-tertiary);
	}
</style>
