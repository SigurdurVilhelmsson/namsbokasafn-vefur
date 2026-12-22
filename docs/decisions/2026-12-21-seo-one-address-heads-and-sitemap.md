# Search: one address per page, a head in the served HTML, and what the sitemap lists

- **Date:** 2026-12-21
- **Status:** Ruled. Seven rulings on the search-engine work below; its five PRs follow.
- **Decided by:** [USER], answering this repo's session's plan on 2026-12-21
- **Names:** the "Withdrawn book" block in `nginx-config-example.conf` (2026-09-23: 404 for the retired organic book, "not 410"), which stays. It changes what CLAUDE.md and `scripts/lib/sitemap.test.js` ("still lists a paused book") say of the paused books in the sitemap: they leave it.
- **Brief:** [USER]'s task list of 2026-12-21, from Search Console's Performance report (7 Mar – 19 Dec 2026: 345 clicks, about 36,200 impressions, 763 URLs for about 407 pages), and the session's measurements below.
- **Gates:** the SEO train, which ships on its own, before the SvelteKit 3 train.

> **Frozen record, dated 2026-12-21.** It records what was decided that day and why. Do not edit it: a later change is a new dated file in `docs/decisions/` that names this one.

## Question

Search Console lists 763 URLs for about 407 pages: sections under the bare number (`/kafli/06/6-4`, `/6-4/`) as well as their long address, addresses with and without the trailing slash, and `/content/…/*.html` files. Some sitemap URLs carry no title, description or canonical until a script runs. Which address does each page keep, what does the server answer for the others, and what does the sitemap list?

## Rulings

1. **A live `/content/…/*.html` file gets a `Link: <reader page>; rel="canonical"` header, not a 301.** These files are the app's own data: `contentLoader.ts` fetches them, as do the offline download and search, so a 301 would hand the reader a whole page where it expects a section's text.
2. **The retired organic book keeps its 404**, `/content/lifraen-efnafraedi/` included. No 410.
3. **The paused books leave the sitemap.** Their pages stay live and frozen; only the advertising stops, which CLAUDE.md already called the intended shape of a pause. While the freeze stands, their tool pages cannot gain a head in the served HTML: the deploy never sends a new file under their folders.
4. **bokamerki, greining, markmid, nam and yfirlit leave the sitemap and carry `noindex`.** They are empty without the student's own data. ordabok, atridiordasskra, minniskort, prof and lotukerfi stay.
5. **The work ships as its own train, before the SvelteKit 3 train.**
6. **`/lotukerfi/`'s title and description are [USER]'s wording**, approved on 2026-12-21: "Lotukerfið á íslensku – gagnvirkt, 118 frumefni | Námsbókasafn" and "Gagnvirkt lotukerfi á íslensku með öllum 118 frumefnunum. Smelltu á frumefni til að sjá eiginleika þess eða síaðu eftir flokkum, t.d. málmleysingjum eða halógenum."
7. **One periodic table.** [USER]'s task set the condition: if the other books' tables are identical to chemistry's, point their canonical at it and take them out of the sitemap. They are the same component on the same element data; only the book's chrome, the page title and the glossary link differ, and only chemistry declares `features.periodicTable` in `book.ts`. So a book that does not declare it names chemistry's page as canonical, and the sitemap lists `/lotukerfi/` only for a book that does.

## Measurements (2026-12-21)

- **The live sitemap**, 367 URLs, each read without running a script (`curl`, the head before `</head>`): 40 had no title, description or canonical. They are the ten tool pages of each of the four books, all `prerender = false`, so nginx sends the SPA shell.
- **The paused books' 64 sections, chapters and homes** carry the 2026-08-19 build's canonical, without the trailing slash.
- **`/efnafraedi-2e/kafli/06/6-4` and `/6-4/`**: 200 with the SPA shell, no title or canonical. `findSectionBySlug` still accepts the bare number, and `findChapterBySlug` reads `6` as `06`; the section page built its canonical from the address. The long address without the slash already answers one 301.
- **Search Console's Pages.csv** (763 rows, as the report showed), by the form of the address: long section with the slash 259, without 79; short section with the slash 142, without 128; chapter with 27, without 6; other pages with 81, without 31; `/content/lifraen-efnafraedi/…` 6; `ritstjorn.namsbokasafn.is` 4 (efni's editor: `/`, `/library`, `/admin`, `/editor`).
- **Internal links in chemistry's deployed pages** (the deploy lane's build of `1797326145572`): about 2,900 links the app writes lack the trailing slash (book home, tool pages, chapters, sections); efni's content adds 270 without the slash and 69 to `/vidauki/X`. The appendix A stub points to `/efnafraedi-2e/lotukerfi`, without the slash.

## What follows

1. `/lotukerfi/` prerendered with ruling 6's head, ruling 7's canonical, and the sitemap filter (`fix/seo-lotukerfi-head`).
2. The section page: an address that is not the canonical one redirects to it in the app, and the canonical tag comes from the table of contents, not the address.
3. Internal links in their final form, with a test over the build that fails on any other.
4. The other tool pages prerendered; rulings 3 and 4 in the sitemap; the appendix pages added to it; a check script over every sitemap URL, run on `build/` before a deploy and on the live site after.
5. nginx: a map generated from the tables of contents (the sitemap's source) that sends each short address in one 301 to its long one; ruling 1's header. [USER] applies it with a staged `apply.sh`.

- **For efni:** its content's internal links, without the trailing slash, belong in its renderer. The four `ritstjorn.namsbokasafn.is` pages in Google's index are efni's server's to address.
