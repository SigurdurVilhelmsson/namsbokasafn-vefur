import { bookEntries } from '$lib/utils/bookHomeRedirect';

// Prerendered so the head is in the served HTML (SEO, 2026-12-21). What the page lists is read in
// the browser.
export const prerender = true;
export const entries = bookEntries;
