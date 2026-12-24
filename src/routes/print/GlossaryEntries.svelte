<!--
  A PDF glossary's entries: the whole book's (ordabok), or those a chapter links to
  (kafli/<NN>/ordabok). An entry's id is its place in the book's glossary, whichever
  page shows it, so a chapter's `<dfn class="term">` links open it in either PDF.
-->
<script lang="ts">
	import type { GlossaryTerm } from '$lib/utils/printGlossary';

	let { entries }: { entries: (GlossaryTerm & { n: number })[] } = $props();
</script>

<!-- mt-content: the definitions are aggregated from machine-translated content,
     so the glossary carries the same "Vélþýtt efni" watermark as MT sections.
     (Unconditional for now — all books are MT; gate on review status once a book
     is fully proofread.) -->
<div class="print-glossary mt-content">
	<dl>
		{#each entries as t (t.n)}
			<div class="gloss-entry">
				<dt id="gloss-{t.n}">
					{t.term}{#if t.english}<span class="gloss-en"> · {t.english}</span>{/if}
				</dt>
				<dd>{t.definition}</dd>
			</div>
		{/each}
	</dl>
</div>

<!-- Invisible self-target links: Chromium only creates a named destination for
     an element that is the target of an in-document link. These give every
     gloss-N entry a destination, which generate-pdfs.js points the chapters'
     term links at. -->
<div class="toc-anchor-targets" aria-hidden="true">
	{#each entries as t (t.n)}
		<a href="#gloss-{t.n}">·</a>
	{/each}
</div>
