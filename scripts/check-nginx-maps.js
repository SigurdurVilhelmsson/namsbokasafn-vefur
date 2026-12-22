#!/usr/bin/env node

/**
 * Check nginx's two maps (scripts/lib/nginx-maps.js) as the build carries them.
 *
 *   node scripts/check-nginx-maps.js [--build build]
 *     The deploy's own refusals (nginxMapProblems) and the coverage check against the
 *     build's tables of contents and pages (nginxMapCoverage). e2e/nginx-maps.spec.ts
 *     runs both on build/.
 *
 *   node scripts/check-nginx-maps.js --live [origin]
 *     Every page the maps name, fetched from the live site (default https://namsbokasafn.is):
 *     each must answer 200 with a whole head naming itself. Run it on the deploy lane's build
 *     before nginx reads the maps: the paused books' pages on the server are frozen, so only
 *     the live site says whether a map built from their tables of contents still names pages
 *     the server has.
 *
 *   node scripts/check-nginx-maps.js --live [origin] --after-apply
 *     Also every short address: one 301 to its page, a query string kept; and every /content/
 *     HTML file the build holds: the Link header its rule gives. For after the deploy that
 *     carries the maps and the nginx reload that reads them.
 *
 * Exits 1 when anything is wrong.
 */

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { headProblems } from './lib/sitemap-heads.js';
import {
	CANONICAL_MAP,
	NGINX_MAP_DIR,
	REDIRECT_MAP,
	canonicalFor,
	mapBooks,
	nginxMapCoverage,
	nginxMapProblems,
	parseMap
} from './lib/nginx-maps.js';

const args = process.argv.slice(2);
let buildDir = resolve('build');
let origin = null;
let afterApply = false;
for (let i = 0; i < args.length; i++) {
	if (args[i] === '--build') buildDir = resolve(args[++i]);
	else if (args[i] === '--live') origin = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : 'https://namsbokasafn.is';
	else if (args[i] === '--after-apply') afterApply = true;
	else {
		console.error(`Unknown argument: ${args[i]}`);
		process.exit(2);
	}
}

const report = (title, problems) => {
	console.log(`${title}: ${problems.length ? `${problems.length} problems` : 'none'}`);
	for (const problem of problems.slice(0, 50)) console.log(`  ${problem}`);
	if (problems.length > 50) console.log(`  …and ${problems.length - 50} more`);
	return problems.length;
};

let failures = report('Deploy refusals (nginxMapProblems)', nginxMapProblems(buildDir));
failures += report('Coverage against the build (nginxMapCoverage)', nginxMapCoverage(buildDir));

if (origin) {
	const read = (name, kind) => parseMap(readFileSync(join(buildDir, NGINX_MAP_DIR, name), 'utf-8'), kind).rows;
	const redirects = read(REDIRECT_MAP, 'redirect');
	const rules = read(CANONICAL_MAP, 'canonical');
	const { readdirSync, statSync } = await import('node:fs');
	const files = (dir, prefix = '') =>
		readdirSync(dir).flatMap((name) =>
			statSync(join(dir, name)).isDirectory() ? files(join(dir, name), `${prefix}${name}/`) : name.endsWith('.html') ? [`${prefix}${name}`] : []
		);
	const contentDir = join(buildDir, 'content');
	const contentFiles = mapBooks(contentDir).flatMap((slug) =>
		files(join(contentDir, slug, 'chapters')).map((rel) => `/content/${slug}/chapters/${rel}`)
	);
	const links = new Map(contentFiles.map((uri) => [uri, canonicalFor(rules, uri)]));
	const targets = [...new Set([...redirects.map(([, target]) => target), ...[...links.values()].filter(Boolean)])].sort();

	const pool = async (items, work) => {
		const out = [];
		let next = 0;
		await Promise.all(
			Array.from({ length: 6 }, async () => {
				while (next < items.length) {
					const item = items[next++];
					try {
						out.push(await work(item));
					} catch (err) {
						out.push([`${Array.isArray(item) ? item[0] : item}: ${err.cause?.code ?? err.message}`]);
					}
				}
			})
		);
		return out.flat();
	};

	const targetProblems = await pool(targets, async (path) => {
		const response = await fetch(`${origin}${path}`, { redirect: 'manual' });
		if (response.status !== 200) return [`${path}: answers ${response.status}`];
		return headProblems(await response.text(), `https://namsbokasafn.is${path}`).map((p) => `${path}: ${p}`);
	});
	failures += report(`Pages the maps name, on ${origin} (${targets.length})`, targetProblems);

	if (afterApply) {
		const rows = [...redirects, ...redirects.slice(0, 3).map(([key, target]) => [`${key}?x=1&y=2`, `${target}?x=1&y=2`])];
		const redirectProblems = await pool(rows, async ([key, target]) => {
			const response = await fetch(`${origin}${key}`, { redirect: 'manual' });
			const location = response.headers.get('location');
			const want = `${origin}${target}`;
			return response.status === 301 && location === want ? [] : [`${key}: ${response.status} ${location ?? ''}, not 301 ${want}`];
		});
		failures += report(`Short addresses, on ${origin} (${rows.length})`, redirectProblems);

		const linkProblems = await pool(contentFiles, async (uri) => {
			const response = await fetch(`${origin}${uri}`, { method: 'HEAD', redirect: 'manual' });
			const page = links.get(uri);
			const want = page ? `<https://namsbokasafn.is${page}>; rel="canonical"` : null;
			const got = response.headers.get('link');
			return response.status === 200 && got === want ? [] : [`${uri}: ${response.status} Link ${got ?? 'none'}, not ${want ?? 'none'}`];
		});
		failures += report(`Link headers of /content/ files, on ${origin} (${contentFiles.length})`, linkProblems);
	}
}

process.exit(failures > 0 ? 1 : 0);
