/**
 * Every address the sitemap lists must be a page whose served HTML, before any script runs,
 * carries a title, a description and a canonical link naming that same address, and no noindex
 * (SEO task 2, docs/decisions/2026-12-21-seo-one-address-heads-and-sitemap.md).
 *
 * Read against build/ by e2e/seo-head.spec.ts, and against the live site by
 * scripts/check-sitemap-heads.js --live.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const decode = (s) =>
	s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** The attributes of every tag named `tag` in the HTML. */
function tags(html, tag) {
	return [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'gi'))].map(([, attrs]) =>
		Object.fromEntries([...attrs.matchAll(/([a-z:-]+)="([^"]*)"/gi)].map(([, k, v]) => [k.toLowerCase(), decode(v)]))
	);
}

/** The <loc> addresses of a sitemap. */
export function sitemapLocs(xml) {
	return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => decode(loc.trim()));
}

/**
 * What the served HTML of `url` lacks, as short sentences; empty when its head is whole.
 * @param {string} html
 * @param {string} url the address the sitemap lists
 * @returns {string[]}
 */
export function headProblems(html, url) {
	if (/<meta http-equiv="refresh"/i.test(html)) return ['a redirect stub'];
	const problems = [];
	const title = html.match(/<title>([^<]*)<\/title>/i);
	if (!title || !decode(title[1]).trim()) problems.push('no title');
	const metas = tags(html, 'meta');
	if (!metas.some((m) => m.name === 'description' && m.content?.trim())) problems.push('no description');
	const canonicals = tags(html, 'link').filter((l) => l.rel === 'canonical');
	if (canonicals.length === 0) problems.push('no canonical');
	else if (canonicals.length > 1) problems.push(`${canonicals.length} canonicals`);
	else if (canonicals[0].href !== url) problems.push(`canonical is ${canonicals[0].href}`);
	if (metas.some((m) => m.name === 'robots' && /noindex/i.test(m.content ?? ''))) problems.push('noindex');
	return problems;
}

/**
 * Checks every address in build/sitemap.xml against the built page at that address.
 * @param {string} buildDir
 * @returns {{ urls: number, problems: { url: string, problems: string[] }[] }}
 */
export function checkSitemapBuild(buildDir) {
	const sitemap = join(buildDir, 'sitemap.xml');
	if (!existsSync(sitemap)) throw new Error(`${sitemap} is missing: run the build first`);
	const locs = sitemapLocs(readFileSync(sitemap, 'utf8'));
	const problems = [];
	for (const url of locs) {
		const path = new URL(url).pathname;
		const file = join(buildDir, path, 'index.html');
		if (!existsSync(file)) {
			problems.push({ url, problems: ['no page in the build'] });
			continue;
		}
		const found = headProblems(readFileSync(file, 'utf8'), url);
		if (found.length) problems.push({ url, problems: found });
	}
	return { urls: locs.length, problems };
}
