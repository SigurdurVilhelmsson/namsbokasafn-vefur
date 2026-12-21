<!--
  Chapter View - Shows chapter overview with sections list
-->
<script lang="ts">
	import type { PageData } from './$types';
	import Icon from '$lib/components/Icon.svelte';
	import type { Section } from '$lib/types/content';
	import { reader } from '$lib/stores';
	import { isSectionRead, calcChapterProgress } from '$lib/stores/reader';
	import { getChapterPath, getSectionPath } from '$lib/utils/contentLoader';
	import { textbookPhrase } from '$lib/utils/metaDescription';
	import PdfDownloadButton from '$lib/components/PdfDownloadButton.svelte';
	import BookAttribution from '$lib/components/BookAttribution.svelte';

	import { pagePath } from '$lib/utils/pagePath';
	let { data }: { data: PageData } = $props();

	// Get chapter path for number-based routing
	let chapterPath = $derived(getChapterPath(data.chapter));

	// Subscribe to reader progress for reactivity
	let progress = $derived($reader.progress);
	let chapterProgress = $derived(calcChapterProgress(progress, data.bookSlug, chapterPath, data.chapter.sections.length));

	// Reactive: find first unread section or fall back to first section
	let firstUnread = $derived(data.chapter.sections.find(s => !isSectionRead(progress, data.bookSlug, chapterPath, getSectionPath(s))));
	let targetSection = $derived(firstUnread ?? data.chapter.sections[0]);

	// Check if section is read using reactive progress
	function isRead(section: Section): boolean {
		return isSectionRead(progress, data.bookSlug, chapterPath, getSectionPath(section));
	}

	// Get section type from section (with type assertion)
	function getSectionType(section: Section): string | undefined {
		return (section as Section & { type?: string }).type;
	}

	// Get section type icon
	function getSectionIcon(type?: string): string {
		switch (type) {
			case 'introduction':
				return 'In';
			case 'glossary':
				return 'Aa';
			case 'equations':
				return 'fx';
			case 'summary':
				return 'S';
			case 'exercises':
				return 'D';
			case 'answer-key':
				return 'SV';
			default:
				return '';
		}
	}

	// Get display number for section (empty string for special sections)
	function getDisplayNumber(section: Section): string {
		if (!section.number || section.number === '') {
			return '';
		}
		return section.number;
	}
</script>

<svelte:head>
	<title>Kafli {data.chapter.number}: {data.chapter.title} | {data.book?.title ?? data.bookSlug}</title>
	<!-- The description ends with the book's own subject, from textbookPhrase() (M18; checked by
	     [USER] as D20 batch 10, 2026-11-07) -->
	<meta name="description" content="Kafli {data.chapter.number}: {data.chapter.title}. {textbookPhrase(data.book)}." />
	<meta name="robots" content="index, follow" />
	<link rel="canonical" href="https://namsbokasafn.is/{data.bookSlug}/kafli/{chapterPath}/" />
	<meta property="og:title" content="Kafli {data.chapter.number}: {data.chapter.title} | {data.book?.title ?? data.bookSlug}" />
	<meta property="og:description" content="{data.chapter.title} – kafli {data.chapter.number} í {data.book?.title ?? data.bookSlug}" />
	<meta property="og:type" content="article" />
	<meta property="og:url" content="https://namsbokasafn.is/{data.bookSlug}/kafli/{chapterPath}/" />
</svelte:head>

<div class="chapter-view min-h-[80vh] p-6">
	<div class="mx-auto max-w-3xl">
		<!-- Chapter header -->
		<div class="mb-8">
			<div class="flex items-center gap-4 mb-4">
				<span class="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[var(--accent-light)] text-[var(--accent-strong)] text-2xl font-bold">
					{data.chapter.number}
				</span>
				<div>
					<p class="text-sm font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
						Kafli {data.chapter.number}
					</p>
					<h1 class="text-3xl font-bold text-gray-900 dark:text-gray-100">
						{data.chapter.title}
					</h1>
				</div>
			</div>

			<!-- Progress indicator -->
			{#if chapterProgress > 0}
				<div class="flex items-center gap-3 mt-4">
					<div class="flex-1 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
						<div
							class="h-full rounded-full bg-emerald-500 transition-all duration-300"
							style="width: {chapterProgress}%"
						></div>
					</div>
					<span class="text-sm font-medium text-emerald-600 dark:text-emerald-400">
						{chapterProgress}% lesið
					</span>
				</div>
			{/if}

			<!-- Download chapter as PDF -->
			<div class="mt-4">
				<PdfDownloadButton
					manifest={data.pdfManifest}
					bookSlug={data.bookSlug}
					target="chapter"
					chapterNum={data.chapter.number}
					variant="compact"
				/>
			</div>
		</div>

		<!-- Section list -->
		<div class="mb-8">
			<h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
				Efnisyfirlit
			</h2>

			<div class="space-y-2">
				{#each data.chapter.sections as section (section.file)}
					{@const sectionPath = getSectionPath(section)}
					{@const sectionRead = isRead(section)}
					{@const sectionType = getSectionType(section)}
					{@const typeIcon = getSectionIcon(sectionType)}
					<a
						href={pagePath(data.bookSlug, 'kafli', chapterPath, sectionPath)}
						class="group flex items-center gap-3 rounded-lg border border-gray-200 dark:border-gray-700 p-4 transition-all hover:border-[var(--accent-subtle)] hover:bg-[var(--accent-light)]"
					>
						<!-- Read indicator -->
						<div class="flex-shrink-0 w-6 h-6 flex items-center justify-center">
							{#if sectionRead}
								<Icon name="check" class="text-emerald-500 dark:text-emerald-400" />
							{:else}
								<div class="w-3 h-3 rounded-full border-2 border-gray-300 dark:border-gray-600"></div>
							{/if}
						</div>

						<!-- Section info -->
						<div class="flex-1 min-w-0">
							<h3 class="font-medium text-gray-900 dark:text-gray-100 group-hover:text-[var(--accent-strong)] transition-colors truncate">
								{#if getDisplayNumber(section)}
									{getDisplayNumber(section)} {section.title}
								{:else}
									{section.title}
								{/if}
							</h3>
						</div>

						<!-- Type badge -->
						{#if typeIcon}
							<span class="flex-shrink-0 text-xs font-medium px-2 py-1 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
								{typeIcon}
							</span>
						{/if}

						<!-- Arrow -->
						<Icon name="chevron-right" class="flex-shrink-0 text-gray-400 group-hover:text-[var(--accent-strong)] transition-colors" />
					</a>
				{/each}
			</div>
		</div>

		<!-- Navigation -->
		<div class="flex items-center justify-between pt-6 border-t border-gray-200 dark:border-gray-700">
			<a
				href={pagePath(data.bookSlug)}
				class="inline-flex items-center gap-2 text-[var(--accent-strong)] hover:underline transition-colors"
			>
				<Icon name="chevron-left" size="sm" />
				Til baka á forsíðu
			</a>

			<!-- Start reading button -->
			{#if targetSection}
				<a
					href={pagePath(data.bookSlug, 'kafli', chapterPath, getSectionPath(targetSection))}
					class="btn-accent"
				>
					{firstUnread ? 'Halda áfram' : 'Byrja að lesa'}
					<Icon name="chevron-right" size="sm" />
				</a>
			{/if}
		</div>

		<!-- Per-page attribution: required on every chapter view (CC/OpenStax). -->
		<BookAttribution attribution={data.book?.attribution} bookSlug={data.bookSlug} />
	</div>
</div>
