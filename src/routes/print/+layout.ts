/**
 * The print pages run no script: they are printed as Node rendered them. With hydration, SvelteKit
 * ran each page's `load` again in the browser, and Chromium cannot do all that Node does. It has no
 * Icelandic collation, so it redrew the glossary in English order, under ids that the chapters'
 * term links (numbered in Node) then missed (`sortGlossaryTerms`, e2e/print-glossary.spec.ts).
 */
export const csr = false;
