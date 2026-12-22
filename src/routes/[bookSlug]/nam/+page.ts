import { bookEntries } from '$lib/utils/bookHomeRedirect';

// Prerendered so the head, noindex included, is in the served HTML (SEO, 2026-12-21). What the
// page shows is the reader's own data, read in the browser.
export const prerender = true;
export const entries = bookEntries;
