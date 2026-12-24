<!--
  Print layout — strips all interactive chrome and applies print.css for
  PDF rendering. The /print/* routes exist solely so Playwright can print
  them to file via page.pdf(); they are excluded from sitemap and robots.
  They run no script (+layout.ts), so nothing can apply a reader's dark theme:
  app.html's pre-paint script skips /print/, and print.css enforces white.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<svelte:head>
	<link rel="stylesheet" href="/styles/print.css" />
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="print-document">
	{@render children()}
</div>

<style>
	/* Strip the contributions of any ancestor layouts visually — print
	   routes are content-only. */
	:global(.print-document) {
		min-height: 100vh;
		background: #ffffff;
		color: #1a1a1a;
		padding: 0;
		margin: 0;
	}
</style>
