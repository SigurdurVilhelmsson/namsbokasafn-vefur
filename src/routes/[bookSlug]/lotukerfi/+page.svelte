<!--
  Periodic Table Page - Interactive periodic table for chemistry
-->
<script lang="ts">
	import type { PageData } from './$types';
	import Icon from '$lib/components/Icon.svelte';
	import PeriodicTable from '$lib/components/PeriodicTable.svelte';
	import { periodicTableCanonical } from '$lib/utils/periodicTableHead';

	let { data }: { data: PageData } = $props();

	// One table for every book: a book without the feature points its canonical at chemistry's
	let canonical = $derived(periodicTableCanonical(data.bookSlug));
</script>

<svelte:head>
	<!-- Title and description: [USER]'s own wording, approved 2026-12-21 (D20). The same on
	     every book's page, since all of them name one canonical table -->
	<title>Lotukerfið á íslensku – gagnvirkt, 118 frumefni | Námsbókasafn</title>
	<meta property="og:title" content="Lotukerfið á íslensku – gagnvirkt, 118 frumefni | Námsbókasafn" />
	<meta
		name="description"
		content="Gagnvirkt lotukerfi á íslensku með öllum 118 frumefnunum. Smelltu á frumefni til að sjá eiginleika þess eða síaðu eftir flokkum, t.d. málmleysingjum eða halógenum."
	/>
	<meta
		property="og:description"
		content="Gagnvirkt lotukerfi á íslensku með öllum 118 frumefnunum. Smelltu á frumefni til að sjá eiginleika þess eða síaðu eftir flokkum, t.d. málmleysingjum eða halógenum."
	/>
	<meta property="og:type" content="website" />
	<link rel="canonical" href={canonical} />
	<meta property="og:url" content={canonical} />
</svelte:head>

<div class="max-w-7xl mx-auto">
	<!-- Header -->
	<div class="mb-6">
		<div class="flex items-center gap-3 mb-2">
			<div class="pt-icon-wrap">
				<Icon name="layout-grid" size="lg" />
			</div>
			<h1 class="pt-heading">
				Lotukerfið
			</h1>
		</div>
		<p class="pt-subtext">
			Smelltu á frumefni til að sjá nánari upplýsingar. Notaðu örvatakkana til að flakka á milli frumefna.
		</p>
	</div>

	<!-- Info banner -->
	<div class="pt-info-banner">
		<div class="flex gap-3">
			<Icon name="info" class="flex-shrink-0 mt-0.5" />
			<div class="text-sm">
				<p class="pt-info-title">Leiðbeiningar</p>
				<ul class="pt-info-list">
					<li>Smelltu á frumefni til að sjá eiginleika þess</li>
					<li>Notaðu leitarreitinn til að finna frumefni</li>
					<li>Smelltu á flokka til að sía eftir tegund</li>
					<li>Örvatakkar: flakka á milli frumefna í glugga</li>
				</ul>
			</div>
		</div>
	</div>

	<!-- Periodic Table -->
	<PeriodicTable bookSlug={data.bookSlug} />

	<!-- Footer with category descriptions -->
	<div class="pt-footer">
		<h2 class="pt-footer-heading">
			Flokkar frumefna
		</h2>
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			<div class="text-sm">
				<h3 class="pt-category-name">Alkalímálmar</h3>
				<p class="pt-category-desc">Mjúkir, hvarfgjarnir málmar í 1. flokki</p>
			</div>
			<div class="text-sm">
				<h3 class="pt-category-name">Jarðalkalímálmar</h3>
				<p class="pt-category-desc">Hvarfgjarnir málmar í 2. flokki</p>
			</div>
			<div class="text-sm">
				<h3 class="pt-category-name">Hliðarmálmar</h3>
				<p class="pt-category-desc">Harðir málmar með margar oxunartölur</p>
			</div>
			<div class="text-sm">
				<h3 class="pt-category-name">Hálfmálmar</h3>
				<p class="pt-category-desc">Hafa eiginleika bæði málma og málmleysinga</p>
			</div>
			<div class="text-sm">
				<h3 class="pt-category-name">Halógenar</h3>
				<p class="pt-category-desc">Hvarfgjarnir málmleysingjar í 17. flokki</p>
			</div>
			<div class="text-sm">
				<h3 class="pt-category-name">Eðalgastegundir</h3>
				<p class="pt-category-desc">Óhvarfgjörn gas í 18. flokki</p>
			</div>
		</div>
	</div>
</div>

<style>
	.pt-icon-wrap {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: var(--radius-lg);
		background-color: var(--accent-light);
		color: var(--accent-strong);
	}
	.pt-heading {
		font-family: "Bricolage Grotesque", system-ui, sans-serif;
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
	}
	.pt-subtext {
		color: var(--text-secondary);
	}
	.pt-info-banner {
		margin-bottom: 1.5rem;
		padding: 1rem;
		border-radius: var(--radius-lg);
		background-color: var(--accent-light);
		border: 1px solid var(--border-color);
	}
	.pt-info-title {
		font-weight: 500;
		color: var(--accent-strong);
		margin-bottom: 0.25rem;
	}
	.pt-info-list {
		list-style-type: disc;
		list-style-position: inside;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		color: var(--text-secondary);
	}
	.pt-footer {
		margin-top: 2rem;
		padding-top: 1.5rem;
		border-top: 1px solid var(--border-color);
	}
	.pt-footer-heading {
		font-family: "Bricolage Grotesque", system-ui, sans-serif;
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--text-primary);
		margin-bottom: 1rem;
	}
	.pt-category-name {
		font-weight: 500;
		color: var(--text-primary);
	}
	.pt-category-desc {
		color: var(--text-secondary);
	}
</style>
