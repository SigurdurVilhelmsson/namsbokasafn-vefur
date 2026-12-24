<!--
  The glossary at the end of a chapter's own PDF: the entries its text links to.
  Rendered by generate-pdfs.js and appended to that PDF alone, since the book
  has the whole glossary (/print/<book>/ordabok).
-->
<script lang="ts">
	import type { PageData } from './$types';
	import GlossaryEntries from '../../../../GlossaryEntries.svelte';
	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>{data.bookTitle} — Kafli {data.chapter.number}: {data.chapter.title} — Orðaskrá</title>
</svelte:head>

<section class="print-chapter-glossary">
	<h1>Orðaskrá</h1>
	<GlossaryEntries entries={data.entries} />
</section>
