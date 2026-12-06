/**
 * Redirects for section slugs that changed when a Pass-1 review corrected a
 * section title (namsbokasafn-efni §C9). The title drives the rendered
 * filename, which drives the URL, so a title correction renames the page and
 * orphans its old URL.
 *
 * Why a checked-in constant rather than reading efni's
 * `static/content/<book>/slug-map.<track>.json`: that directory is gitignored
 * and only appears after a sync, so anything derived from it is absent in a
 * clean checkout and in CI. This list is present everywhere.
 *
 * Keep in step with the commented 301 block in `nginx-config-example.conf`.
 */

import type { TableOfContents } from '$lib/types/content';

export interface SectionRedirect {
	bookSlug: string;
	/** Zero-padded chapter directory, e.g. "10", or the literal "appendices". */
	fromChapter: string;
	/** Old file basename, without ".html". */
	fromSlug: string;
	toChapter: string;
	toSlug: string;
	/** efni module id owning BOTH pages — a rename is always within one module. */
	moduleId: string;
}

export const SECTION_REDIRECTS: SectionRedirect[] = [
	// efni slug-map.mt-preview.json, recorded 2026-08-18. A re-render corrected
	// the title ("fast ástand efnis" -> "fastur efnishamur").
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '10',
		fromSlug: '10-5-fast-astand-efnis',
		toChapter: '10',
		toSlug: '10-5-fastur-efnishamur',
		moduleId: 'm68770'
	},
	// NOT from a slug map. efni's C56 re-extract + re-MT of ch20 (efni c17bb7cf,
	// 2026-08-12) predates §C9 prune-on-rename, so the rename was never recorded
	// and `renamesFromMap` cannot see it — validate-content's detector stayed
	// silent while the old URL was live in the deployed sitemap. Found instead by
	// diffing the DEPLOYED toc.json against a freshly built one; that diff, not
	// the slug map, is the backstop that catches pre-§C9 renames.
	// Title corrected "Aldehýð, ketónar, ..." -> "Aldehýð, ketón, ...".
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '20',
		fromSlug: '20-3-aldehyd-ketonar-karboxylsyrur-og-estrar',
		toChapter: '20',
		toSlug: '20-3-aldehyd-keton-karboxylsyrur-og-estrar',
		moduleId: 'm68848'
	},

	// efni rebuilt chemistry's preview track from its Fable layer (branch
	// content/chem-fable-rebuild-2026-12-06; §C291 D2 takes each slug from the faithful or
	// pure-MT title, never from Fable). scripts/check-content-renames.js, run from the
	// deploy lane's live content to that tree, paired the pages on data-module-id and
	// printed these 20 rows. They land BEFORE the sync that retires the old pages, so
	// they stay inert until their targets are published. Six appendix renames need no
	// row (an appendix keeps its letter address). Re-run the check after efni's §C292
	// title re-request: it may change a label, never a slug.
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '01',
		fromSlug: '1-2-efnishamur-og-flokkun-efnis',
		toChapter: '01',
		toSlug: '1-2-efnishamir-og-flokkun-efnis',
		moduleId: 'm68667'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '01',
		fromSlug: '1-6-staerdfraedileg-medferd-nidurstadna-maelinga',
		toChapter: '01',
		toSlug: '1-6-staerdfraedileg-medferd-a-nidurstodum-maelinga',
		moduleId: 'm68683'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '02',
		fromSlug: '2-3-bygging-atoms-og-taknmal',
		toChapter: '02',
		toSlug: '2-3-atombygging-og-taknmal',
		moduleId: 'm68692'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '02',
		fromSlug: '2-6-jona-og-sameindaefnasambond',
		toChapter: '02',
		toSlug: '2-6-jonaefni-og-sameindaefni',
		moduleId: 'm68696'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '02',
		fromSlug: '2-7-nafnakerfi-efna',
		toChapter: '02',
		toSlug: '2-7-nafnakerfi-efnafraedinnar',
		moduleId: 'm68698'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '05',
		fromSlug: '5-1-grunnatridi-orku',
		toChapter: '05',
		toSlug: '5-1-grundvallaratridi-orku',
		moduleId: 'm68724'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '06',
		fromSlug: '6-2-likan-bors',
		toChapter: '06',
		toSlug: '6-2-likan-bohrs',
		moduleId: 'm68732'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '08',
		fromSlug: '8-2-blendingssvigrum-frumeinda',
		toChapter: '08',
		toSlug: '8-2-blendingssvigrum-atoma',
		moduleId: 'm68745'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '08',
		fromSlug: '8-3-fjolfold-tengi',
		toChapter: '08',
		toSlug: '8-3-margfold-tengi',
		moduleId: 'm68746'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '10',
		fromSlug: '10-1-addrattarkraftar-milli-sameinda',
		toChapter: '10',
		toSlug: '10-1-millisameindakraftar',
		moduleId: 'm68761'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '12',
		fromSlug: '12-3-hradajofnur',
		toChapter: '12',
		toSlug: '12-3-hradalogmal',
		moduleId: 'm68789'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '12',
		fromSlug: '12-6-hvarfgangar-efnahvarfa',
		toChapter: '12',
		toSlug: '12-6-hvarfgangar',
		moduleId: 'm68794'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '16',
		fromSlug: '16-1-sjalfsprotti',
		toChapter: '16',
		toSlug: '16-1-sjalfgengi',
		moduleId: 'm68816'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '17',
		fromSlug: '17-2-rafefnafrumur',
		toChapter: '17',
		toSlug: '17-2-galvaniker',
		moduleId: 'm68822'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '18',
		fromSlug: '18-2-tilvist-og-framleidsla-daemigerdra-malma',
		toChapter: '18',
		toSlug: '18-2-tilvist-og-framleidsla-adalflokkamalma',
		moduleId: 'm68830'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '19',
		fromSlug: '19-3-litrofs-og-segulfraedilegir-eiginleikar-hnitfloka',
		toChapter: '19',
		toSlug: '19-3-litrofs-og-seguleiginleikar-girdisambanda',
		moduleId: 'm68844'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '20',
		fromSlug: '20-1-kolvetni',
		toChapter: '20',
		toSlug: '20-1-vetniskolefni',
		moduleId: 'm68846'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '20',
		fromSlug: '20-2-alkohol-og-etrar',
		toChapter: '20',
		toSlug: '20-2-alkohol-og-eterar',
		moduleId: 'm68847'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '21',
		fromSlug: '21-3-geislavirk-hrornun',
		toChapter: '21',
		toSlug: '21-3-geislasundrun',
		moduleId: 'm68854'
	},
	{
		bookSlug: 'efnafraedi-2e',
		fromChapter: '21',
		fromSlug: '21-4-umskipting-og-kjarnorka',
		toChapter: '21',
		toSlug: '21-4-frumefnabreyting-og-kjarnorka',
		moduleId: 'm68856'
	},

	// edlisfraedi-2e ch04 — FOUR renames, landed here BEFORE the sync that
	// activates them. All four old slugs are live on namsbokasafn.is and in the
	// deployed sitemap today; efni's mt-preview already carries the new names,
	// so the next `sync-content.js edlisfraedi-2e` retires all four at once.
	//
	// These entries are deliberately INERT until then: `load` only redirects
	// when `exactSectionExists` finds the target published, and the new slugs
	// are not in vefur's toc.json yet. So this ships safely ahead of the
	// content — which is the only ordering that gives readers no 404 window.
	//
	// When these were found there was NO slug map for edlisfraedi-2e at all, so
	// `renamesFromMap` had nothing to read and the §C9 detector could not warn.
	// Found instead by diffing vefur's published chapters against efni's
	// mt-preview keyed on `data-module-id`; a sweep of all five books found
	// these four and nothing else. Module id is identical across each pair, so
	// each is one module under two names, not a delete-plus-add.
	//
	// efni has since backfilled the map (2026-08-19), so the detector WILL now
	// cover these four once the book is synced — simulated against the real
	// detector: 0 uncovered, with a fabricated rename as control reporting 1.
	// That does not make these entries redundant: the map only reaches
	// `static/content/` on a sync of that book, and the detector is warn-only.
	{
		bookSlug: 'edlisfraedi-2e',
		fromChapter: '04',
		fromSlug: '4-1-throun-krafthugtaksins',
		toChapter: '04',
		toSlug: '4-1-throun-kraftshugtaksins',
		moduleId: 'm42069'
	},
	{
		bookSlug: 'edlisfraedi-2e',
		fromChapter: '04',
		fromSlug: '4-5-thverkraftur-spenna-og-onnur-daemi-um-krafta',
		toChapter: '04',
		toSlug: '4-5-thverkraftur-togkraftur-og-onnur-daemi-um-krafta',
		moduleId: 'm42075'
	},
	{
		bookSlug: 'edlisfraedi-2e',
		fromChapter: '04',
		fromSlug: '4-6-lausn-vandamala',
		toChapter: '04',
		toSlug: '4-6-lausnaradferdir-vid-urlausn-verkefna',
		moduleId: 'm42076'
	},
	{
		bookSlug: 'edlisfraedi-2e',
		fromChapter: '04',
		fromSlug: '4-8-itarefni-inngangur-ad-grunnkroftunum-fjorum',
		toChapter: '04',
		toSlug: '4-8-itarefni-grunnkraftarnir-fjorir-inngangur',
		moduleId: 'm42137'
	}
];

/**
 * Look up a redirect for a section URL. Returns null when the slug is current,
 * unknown, or belongs to another book/chapter.
 */
export function findSectionRedirect(
	bookSlug: string,
	chapterSlug: string,
	sectionSlug: string
): SectionRedirect | null {
	return (
		SECTION_REDIRECTS.find(
			(r) =>
				r.bookSlug === bookSlug && r.fromChapter === chapterSlug && r.fromSlug === sectionSlug
		) ?? null
	);
}

/**
 * Exact-match test for "is this section actually published right now?".
 *
 * Deliberately NOT `findSectionBySlug`: that has `slug`-field, "1-1" -> "1.1"
 * and `\d+-exercises` fallbacks which would report a DIFFERENT section as live
 * and send the reader somewhere wrong. A redirect must only fire when its exact
 * target exists, because our own overlay (`scripts/lib/overlay.js`) can delete
 * a page that efni named as the target.
 */
export function exactSectionExists(
	toc: TableOfContents,
	chapterSlug: string,
	sectionSlug: string
): boolean {
	const matches = (sections: { file?: string }[]) =>
		sections.some((s) => s.file?.replace(/\.html$/, '') === sectionSlug);

	// Front matter (formáli etc.) lives in chapter dir "00", outside toc.chapters.
	if (parseInt(chapterSlug, 10) === 0) {
		return matches(toc.frontMatter ?? []);
	}

	const chapter = toc.chapters.find((c) => String(c.number).padStart(2, '0') === chapterSlug);
	if (!chapter) return false;

	return matches(chapter.sections);
}
