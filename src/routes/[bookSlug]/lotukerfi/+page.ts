import { bookEntries } from '$lib/utils/bookHomeRedirect';

// Prerendered so the served HTML carries the title, description and canonical before any
// script runs: until 2026-12 this page was the SPA shell, with no head a crawler could read
// without JavaScript. The table is static data, so it renders on the server as well.
export const prerender = true;
export const entries = bookEntries;
