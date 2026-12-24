<!--
  Back-of-book glossary for the full-book PDF. Rendered once by generate-pdfs.js
  and merged after the appendices. Each term carries a stable `gloss-N` id, which
  the chapters' `<dfn class="term">` occurrences link to.
-->
<script lang="ts">
	import type { PageData } from './$types';
	import GlossaryEntries from '../../GlossaryEntries.svelte';
	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>{data.bookTitle} — Orðaskrá</title>
</svelte:head>

<!-- Divider cover, matching the appendix opener. -->
<section class="print-cover print-backmatter-cover">
	<p class="cover-eyebrow">{data.bookTitle}</p>
	<h1 class="cover-title">Orðaskrá</h1>
	<p class="cover-book-title">{data.bookSubtitle}</p>
</section>

<GlossaryEntries entries={data.entries} />
