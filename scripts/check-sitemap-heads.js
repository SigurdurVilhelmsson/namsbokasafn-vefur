#!/usr/bin/env node
/**
 * Checks that every address in the sitemap is a page whose served HTML carries a title, a
 * description and a canonical naming that address, and no noindex (scripts/lib/sitemap-heads.js).
 *
 *   node scripts/check-sitemap-heads.js                     the build in build/
 *   node scripts/check-sitemap-heads.js --live [origin]     the live site (https://namsbokasafn.is),
 *                                                           read-only GETs, six at a time
 *
 * Live, an address must answer 200 itself: a redirect is a problem, since the sitemap should
 * name the page's own address. Exits 1 on any problem.
 */
import { BASE_URL } from './lib/sitemap.js';
import { checkSitemapBuild, headProblems, sitemapLocs } from './lib/sitemap-heads.js';

async function checkLive(origin) {
	const res = await fetch(`${origin}/sitemap.xml`);
	if (!res.ok) throw new Error(`${origin}/sitemap.xml answered ${res.status}`);
	const locs = sitemapLocs(await res.text());
	const problems = [];
	let next = 0;
	const worker = async () => {
		while (next < locs.length) {
			const url = locs[next++];
			const target = url.replace(BASE_URL, origin);
			try {
				const page = await fetch(target, { redirect: 'manual' });
				if (page.status !== 200) {
					problems.push({ url, problems: [`answered ${page.status} ${page.headers.get('location') ?? ''}`.trim()] });
					continue;
				}
				const found = headProblems(await page.text(), url);
				if (found.length) problems.push({ url, problems: found });
			} catch (e) {
				problems.push({ url, problems: [`fetch failed: ${e.message}`] });
			}
		}
	};
	await Promise.all(Array.from({ length: 6 }, worker));
	return { urls: locs.length, problems };
}

const args = process.argv.slice(2);
const live = args.indexOf('--live');
const result =
	live >= 0 ? await checkLive((args[live + 1] ?? BASE_URL).replace(/\/$/, '')) : checkSitemapBuild(args[0] ?? 'build');

for (const { url, problems } of result.problems) console.log(`${url}: ${problems.join('; ')}`);
console.log(`${result.urls} addresses in the sitemap, ${result.problems.length} with a problem`);
process.exit(result.problems.length ? 1 : 0);
