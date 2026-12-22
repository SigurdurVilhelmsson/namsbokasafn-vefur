/**
 * Checks the links the app itself writes into the built pages: every root-relative link to a page
 * must be in its final form, the address the page lives at.
 *
 * - It ends in a slash (trailingSlash is 'always'; nginx answers the form without it with a 301).
 * - It names a built page, or a page the app renders in the browser (a route with
 *   `prerender = false`, which nginx serves through /200.html).
 * - That page is not a redirect stub (a prerendered redirect, which sends the reader on with a
 *   meta refresh): link its target instead.
 *
 * Links to files (a last segment with a dot) are not pages and are not checked. The book text under
 * build/content/ is efni's and is not scanned, nor are the print views under build/print/ (their
 * links are rewritten for the PDFs, `printLinks.ts`). A redirect stub is not scanned either: its one
 * link is the redirect.
 *
 * Read by e2e/internal-links.spec.ts against build/.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SKIP_DIRS = new Set(['_app', 'content', 'print', 'downloads', 'provenance', 'fonts', 'styles', 'icons']);
const STUB = /<meta http-equiv="refresh" content="0;url=([^"]*)"/;
const ANCHOR_HREF = /<a\b[^>]*?\shref="([^"]*)"/g;

/** Every .html file under dir, as [address, file], skipping the directories above. */
function pages(buildDir) {
	const out = [];
	const walk = (dir, address) => {
		for (const name of readdirSync(dir)) {
			const file = join(dir, name);
			if (statSync(file).isDirectory()) {
				if (address === '/' && SKIP_DIRS.has(name)) continue;
				walk(file, `${address}${name}/`);
			} else if (name === 'index.html') {
				out.push([address, file]);
			} else if (name.endsWith('.html')) {
				out.push([`${address}${name}`, file]);
			}
		}
	};
	walk(buildDir, '/');
	return out;
}

function decode(href) {
	return href.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
}

/**
 * @param {string} buildDir the adapter's output (build/)
 * @param {{ spaRoutes?: string[] }} [options] the per-book routes with `prerender = false`
 *   ('ordabok' for /<book>/ordabok/): pages that exist only in the browser
 * @returns {{ pages: number, links: number, problems: { page: string, href: string, problem: string }[] }}
 */
export function scanInternalLinks(buildDir, { spaRoutes = [] } = {}) {
	if (!existsSync(join(buildDir, 'index.html'))) {
		throw new Error(`${buildDir} holds no built site (no index.html): run the build first`);
	}
	const all = pages(buildDir);
	const stubs = new Map();
	const html = new Map();
	for (const [address, file] of all) {
		const text = readFileSync(file, 'utf8');
		const stub = text.match(STUB);
		if (stub) stubs.set(address, decode(stub[1]));
		else html.set(address, text);
	}
	const spa = new Set(spaRoutes);
	const problems = [];
	let links = 0;
	for (const [page, text] of html) {
		for (const match of text.matchAll(ANCHOR_HREF)) {
			const href = decode(match[1]);
			if (!href.startsWith('/') || href.startsWith('//')) continue;
			const path = href.split(/[?#]/, 1)[0];
			const last = path.slice(path.lastIndexOf('/') + 1);
			if (last.includes('.')) continue;
			links++;
			if (!path.endsWith('/')) {
				problems.push({ page, href, problem: 'no trailing slash' });
				continue;
			}
			if (stubs.has(path)) {
				problems.push({ page, href, problem: `redirect stub to ${stubs.get(path)}` });
				continue;
			}
			if (html.has(path)) continue;
			const parts = path.split('/').filter(Boolean);
			if (parts.length === 2 && spa.has(parts[1])) continue;
			problems.push({ page, href, problem: 'no page at this address' });
		}
	}
	return { pages: html.size, links, problems };
}
