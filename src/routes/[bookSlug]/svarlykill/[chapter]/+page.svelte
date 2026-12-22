<!--
  Answer Key Page - Shows answers for a chapter's exercises
  OpenStax style: separate page with answers linking back to exercises
-->
<script lang="ts">
	import type { PageData } from './$types';
	import Icon from '$lib/components/Icon.svelte';
	import ContentRenderer from '$lib/components/ContentRenderer.svelte';

	import { pagePath } from '$lib/utils/pagePath';
	let { data }: { data: PageData } = $props();

	// Get chapter slug for exercise linking (zero-padded)
	let chapterSlug = $derived(data.chapterNumber.toString().padStart(2, '0'));
</script>

<svelte:head>
	<title>Svarlykill - {data.chapterTitle} | Námsbókasafn</title>
	<meta name="description" content="Svarlykill fyrir kafla {data.chapterNumber}: {data.chapterTitle}" />
	<meta name="robots" content="index, follow" />
	<link rel="canonical" href="https://namsbokasafn.is/{data.bookSlug}/svarlykill/{data.chapterNumber}/" />
	<meta property="og:title" content="Svarlykill - {data.chapterTitle} | Námsbókasafn" />
	<meta property="og:description" content="Svarlykill fyrir kafla {data.chapterNumber}: {data.chapterTitle}" />
	<meta property="og:type" content="article" />
	<meta property="og:url" content="https://namsbokasafn.is/{data.bookSlug}/svarlykill/{data.chapterNumber}/" />
</svelte:head>

<article class="max-w-4xl mx-auto px-1 sm:px-0">
	<!-- Header -->
	<header class="mb-8">
		<nav class="text-sm text-gray-500 dark:text-gray-400 mb-2">
			<a href={pagePath(data.bookSlug)} class="hover:text-gray-700 dark:hover:text-gray-200">
				{data.book?.title ?? 'Bók'}
			</a>
			<span class="mx-2">/</span>
			<a href={pagePath(data.bookSlug, 'kafli', chapterSlug)} class="hover:text-gray-700 dark:hover:text-gray-200">
				Kafli {data.chapterNumber}
			</a>
			<span class="mx-2">/</span>
			<span>Svarlykill</span>
		</nav>

		<h1 class="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">
			Svarlykill: Kafli {data.chapterNumber}
		</h1>
		<p class="text-gray-600 dark:text-gray-400 mt-2">
			{data.chapterTitle}
		</p>

		<!-- Link back to exercises -->
		<div class="mt-4">
			<a
				href={pagePath(data.bookSlug, 'kafli', chapterSlug, data.exercisesSlug)}
				class="inline-flex items-center gap-2 text-sm text-[var(--accent-strong)] hover:underline"
			>
				<Icon name="arrow-left" size="sm" />
				Til baka í æfingar
			</a>
		</div>
	</header>

	<!-- Answer key content. ContentRenderer is the reading area (div.reading-content), as on every
	     other page: a second one around it doubled its padding, and the column was 32px narrower on
	     a phone than any other page's -->
	<ContentRenderer
		content={data.section.content}
		bookSlug={data.bookSlug}
		chapterSlug={chapterSlug}
		sectionSlug="{data.chapterNumber}-answer-key"
		chapterNumber={data.chapterNumber}
		sectionType="answer-key"
		exercisesSlug={data.exercisesSlug}
	/>

	<!-- Navigation between answer key pages -->
	{#if data.navigation.previous || data.navigation.next}
		<nav class="mt-12 pt-6 border-t border-gray-200 dark:border-gray-700 flex justify-between items-center">
			{#if data.navigation.previous}
				<a
					href={pagePath(data.bookSlug, 'svarlykill', data.navigation.previous.chapter)}
					class="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
				>
					<Icon name="chevron-left" />
					<span class="hidden sm:inline">{data.navigation.previous.title}</span>
					<span class="sm:hidden">Kafli {data.navigation.previous.chapter}</span>
				</a>
			{:else}
				<div></div>
			{/if}

			{#if data.navigation.next}
				<a
					href={pagePath(data.bookSlug, 'svarlykill', data.navigation.next.chapter)}
					class="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
				>
					<span class="hidden sm:inline">{data.navigation.next.title}</span>
					<span class="sm:hidden">Kafli {data.navigation.next.chapter}</span>
					<Icon name="chevron-right" />
				</a>
			{:else}
				<div></div>
			{/if}
		</nav>
	{/if}
</article>
