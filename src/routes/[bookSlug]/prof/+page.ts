import type { PageLoad } from './$types';
import { browser } from '$app/env';
import { loadTableOfContents } from '$lib/utils/contentLoader';
import { bookEntries } from '$lib/utils/bookHomeRedirect';

// Prerendered so the head is in the served HTML (SEO, 2026-12-21)
export const prerender = true;
export const entries = bookEntries;

/**
 * AdaptiveQuiz snapshots its practice problems when it mounts. Loading the
 * table of contents here runs the section-rename migration first: on a hard
 * load it otherwise lands later (from the header), and the quiz answers with
 * the old ids. The store finds those records too (storedProblemId), so a
 * failed request here loses no answer.
 *
 * Browser only: while prerendering, a fetch here would inline the whole table of contents into
 * the page. SvelteKit runs this load again in the browser before it hydrates the page, so the
 * migration still runs before the quiz mounts.
 */
export const load: PageLoad = async ({ params, fetch }) => {
	if (!browser) return {};
	try {
		await loadTableOfContents(params.bookSlug, fetch);
	} catch {
		// The quiz works without it; the header retries the table of contents
	}
	return {};
};
