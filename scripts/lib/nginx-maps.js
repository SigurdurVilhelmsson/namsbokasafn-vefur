/**
 * The two nginx maps that give each page one address on the server (SEO PR 5;
 * docs/decisions/2026-12-21-seo-one-address-heads-and-sitemap.md). Both are generated from the
 * tables of contents, the sitemap's source, by scripts/generate-nginx-maps.js, ship in the build
 * as build/_nginx/*.map, and are read by nginx from the deployed build when it loads its
 * configuration (nginx-config-example.conf). So a deploy that changes them needs an nginx
 * reload, which deploy.js says.
 *
 * - section-redirects.map (`map $uri $nb_section_redirect`): each short address of a section,
 *   its number ("6-4") with or without the slash, under the padded or the unpadded chapter, a
 *   split-slug book's "{n}-exercises", and chemistry's old book slug, and each unpadded chapter
 *   address, to the one address the sitemap lists. nginx answers each with one 301 that keeps
 *   the query string. The long address without its slash is not listed: nginx's own directory
 *   redirect already answers it with one 301, query kept (measured on the live site,
 *   2026-12-21). Every key is an exact string, which nginx keeps in a hash: one longer than
 *   MAX_KEY_LENGTH would need a bigger map_hash_bucket_size, a setting every site on the server
 *   shares, so the generator refuses one instead.
 * - content-canonical.map (`map $uri $nb_content_canonical`): the `Link: <…>; rel="canonical"`
 *   header on a /content/ HTML file the reader fetches, naming the reader page that shows it
 *   (ruling 1: a header, not a 301, since the app fetches these files). Regex rules, tried in
 *   order: a book's answer keys, then each appendix that has a page of its own, then its sections.
 *
 * A retired book is in neither: its addresses keep the 404 nginx gives them (ruling 2). The
 * paused books are in both, since their pages stay live.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BASE_URL } from './sitemap.js';
import { headProblems } from './sitemap-heads.js';
import { isRetired, PUBLISHED_BOOKS } from './published-books.js';

export const NGINX_MAP_DIR = '_nginx';
export const REDIRECT_MAP = 'section-redirects.map';
export const CANONICAL_MAP = 'content-canonical.map';

/**
 * The longest exact key nginx's default map_hash_bucket_size (64 bytes on x86-64) holds:
 * measured with nginx 1.28, 46 passes and 47 fails "could not build map_hash".
 */
export const MAX_KEY_LENGTH = 46;

/** Old book slugs nginx still redirects (the "Book slug redirects" block in nginx-config-example.conf). */
export const LEGACY_BOOK_SLUGS = { 'efnafraedi-2e': ['efnafraedi'] };

const pad = (n) => String(n).padStart(2, '0');
const basename = (file) => file.replace(/\.html$/, '');

/** The books the maps cover: every book in the content directory with a table of contents, except a retired one. */
export function mapBooks(contentDir) {
	return readdirSync(contentDir, { withFileTypes: true })
		.filter((d) => d.isDirectory() && !isRetired(d.name) && existsSync(join(contentDir, d.name, 'toc.json')))
		.map((d) => d.name)
		.sort();
}

function readToc(contentDir, slug) {
	return JSON.parse(readFileSync(join(contentDir, slug, 'toc.json'), 'utf-8'));
}

/**
 * Every short address and the address it is answered with, sorted by key.
 * Two sections of one chapter with the same number (an overlay conflict in efni: two pages
 * for one module, which the sync keeps and warns about) give one short address two pages. The
 * first one wins, as in the reader's findSectionBySlug, so nginx and the app agree, and the
 * generator warns: an efni content defect must not stop a build.
 * @param {string} contentDir the synced content directory (static/content, or build/content)
 * @param {{ warn?: (message: string) => void }} [options]
 * @returns {Array<[string, string]>}
 * @throws when a key is too long for nginx's default hash (a book slug chosen here, not content)
 */
export function sectionRedirects(contentDir, { warn = console.warn } = {}) {
	const rows = new Map();
	const add = (key, target) => {
		if (key === target) return;
		const known = rows.get(key);
		if (known && known !== target) {
			warn(`${key} names both ${known} and ${target}: keeping ${known}, the first, as the reader does`);
			return;
		}
		if (key.length > MAX_KEY_LENGTH) {
			throw new Error(
				`${key} is ${key.length} characters, more than nginx's default map hash holds (${MAX_KEY_LENGTH})`
			);
		}
		rows.set(key, target);
	};

	for (const slug of mapBooks(contentDir)) {
		const toc = readToc(contentDir, slug);
		const prefixes = [slug, ...(LEGACY_BOOK_SLUGS[slug] ?? [])];
		for (const chapter of toc.chapters || []) {
			const padded = pad(chapter.number);
			const chapterForms = [...new Set([padded, String(chapter.number)])];
			const chapterPage = `/${slug}/kafli/${padded}/`;
			const longs = new Set((chapter.sections || []).filter((s) => s.file).map((s) => basename(s.file)));
			for (const prefix of prefixes) {
				for (const form of chapterForms) {
					// /<book>/kafli/06/ is the page and /<book>/kafli/06 nginx's directory redirect
					if (prefix === slug && form === padded) continue;
					add(`/${prefix}/kafli/${form}`, chapterPage);
					add(`/${prefix}/kafli/${form}/`, chapterPage);
				}
			}

			const aliases = [];
			for (const section of chapter.sections || []) {
				if (!section.file || !section.number) continue;
				aliases.push([section.number.replaceAll('.', '-'), section]);
			}
			// A split-slug book has no {n}-exercises page; the reader sends that address to the
			// chapter's first exercises page (findSectionBySlug), and so does this.
			const exercises = `${chapter.number}-exercises`;
			const firstExercises = (chapter.sections || []).find((s) => s.type === 'exercises' && s.file);
			if (!longs.has(exercises) && firstExercises) aliases.push([exercises, firstExercises]);

			for (const [alias, section] of aliases) {
				if (longs.has(alias)) continue; // the alias is itself a page
				const target = `/${slug}/kafli/${padded}/${basename(section.file)}/`;
				for (const prefix of prefixes) {
					for (const form of chapterForms) {
						add(`/${prefix}/kafli/${form}/${alias}`, target);
						add(`/${prefix}/kafli/${form}/${alias}/`, target);
					}
				}
			}
		}
	}
	return [...rows].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const linkValue = (path) => `<${BASE_URL}${path}>; rel="canonical"`;

/**
 * The Link-header rules, in the order nginx tries them. Each pattern is an nginx (PCRE) regex
 * that JavaScript reads the same way; $1 and $2 in a value are its captures.
 * @param {string} contentDir the synced content directory
 * @param {Array<{ slug: string, interactiveAppendices?: Array<{ letter: string }> }>} registry
 *   the book registry, as loadBookConfig() returns it
 * @returns {Array<{ pattern: string, value: string }>}
 */
export function contentCanonicalRules(contentDir, registry) {
	if (!Array.isArray(registry)) throw new TypeError('contentCanonicalRules needs the book registry');
	const rules = [];
	for (const slug of mapBooks(contentDir)) {
		const toc = readToc(contentDir, slug);
		const book = registry.find((b) => b.slug === slug);
		const content = `^/content/${escapeRegex(slug)}/chapters/`;
		// Before the sections' rule, which would also match these files
		rules.push({
			pattern: `${content}[0-9]{2}/([0-9]+)-answer-key\\.html$`,
			value: linkValue(`/${slug}/svarlykill/$1/`)
		});
		for (const appendix of toc.appendices || []) {
			const redirects =
				appendix.isInteractive === true ||
				(book?.interactiveAppendices ?? []).some((a) => a.letter === appendix.letter);
			// An appendix that is a redirect has no page showing its file: no header
			if (redirects || !appendix.file) continue;
			rules.push({
				pattern: `${content}${escapeRegex(appendix.file)}$`,
				value: linkValue(`/${slug}/vidauki/${appendix.letter}/`)
			});
		}
		rules.push({
			pattern: `${content}([0-9]{2})/([a-z0-9-]+)\\.html$`,
			value: linkValue(`/${slug}/kafli/$1/$2/`)
		});
	}
	return rules;
}

const HEADER = (what, variable) =>
	[
		`# ${what}`,
		`# Generated by scripts/generate-nginx-maps.js from the tables of contents; do not edit.`,
		`# nginx reads it (map $uri ${variable}) only when it loads its configuration: reload`,
		`# nginx after a deploy that changes it.`,
		''
	].join('\n');

/** The text of section-redirects.map. */
export function formatRedirectMap(rows) {
	return (
		HEADER('Short section addresses and the address each is answered with (one 301).', '$nb_section_redirect') +
		rows.map(([key, target]) => `${key} ${target};`).join('\n') +
		'\n'
	);
}

/** The text of content-canonical.map. */
export function formatCanonicalMap(rules) {
	return (
		HEADER('The Link: rel="canonical" header of a /content/ HTML file, tried in order.', '$nb_content_canonical') +
		rules.map(({ pattern, value }) => `"~${pattern}" '${value}';`).join('\n') +
		'\n'
	);
}

const REDIRECT_ROW = /^(\/[a-z0-9][a-z0-9/-]*) (\/[a-z0-9][a-z0-9/-]*\/);$/;
const CANONICAL_ROW =
	/^"~(\^\/content\/[a-z0-9-]+\/chapters\/[A-Za-z0-9/()[\]{}+.\\-]+\$)" '<https:\/\/namsbokasafn\.is\/((?:[A-Za-z0-9/-]|\$[12])+\/)>; rel="canonical"';$/;

/**
 * Read a map file strictly: only the rows the generator writes, so a file nginx would reject
 * (at a reload, or at the next boot, for every site on the server) is refused before a deploy.
 * @param {string} text
 * @param {'redirect' | 'canonical'} kind
 * @returns {{ rows: Array<[string, string]>, problems: string[] }}
 */
export function parseMap(text, kind) {
	const rows = [];
	const problems = [];
	const keys = new Map();
	text.split('\n').forEach((line, i) => {
		if (line === '' || line.startsWith('#')) return;
		const where = `line ${i + 1}`;
		const match = (kind === 'redirect' ? REDIRECT_ROW : CANONICAL_ROW).exec(line);
		if (!match) {
			problems.push(`${where}: not a row this map takes: ${line.slice(0, 120)}`);
			return;
		}
		const [, key, value] = match;
		if (keys.has(key)) problems.push(`${where}: ${key} is also on line ${keys.get(key)}`);
		keys.set(key, i + 1);
		if (kind === 'redirect' && key.length > MAX_KEY_LENGTH) {
			problems.push(`${where}: ${key} is longer than nginx's default map hash holds (${MAX_KEY_LENGTH})`);
		}
		if (kind === 'canonical') {
			try {
				new RegExp(key);
			} catch {
				problems.push(`${where}: ${key} is not a regular expression`);
			}
		}
		rows.push([key, value]);
	});
	if (kind === 'redirect') {
		for (const [key, value] of rows) {
			if (keys.has(value)) problems.push(`${key} redirects to ${value}, which redirects again`);
		}
	}
	return { rows, problems };
}

const isPage = (buildDir, path) => {
	const file = join(buildDir, path, 'index.html');
	return existsSync(file) && !/<meta http-equiv="refresh"/i.test(readFileSync(file, 'utf-8'));
};

/**
 * The reader page whose address the canonical rules give `uri`, as a path; null when no rule
 * matches. Tries the rules in order, as nginx does.
 * @param {Array<[string, string]>} rules parsed canonical rows: [regex, path with $1 and $2]
 */
export function canonicalFor(rules, uri) {
	for (const [pattern, path] of rules) {
		const match = new RegExp(pattern).exec(uri);
		if (match) return `/${path.replace(/\$(\d)/g, (_, n) => match[Number(n)] ?? '')}`;
	}
	return null;
}

function htmlFiles(dir, prefix = '') {
	if (!existsSync(dir)) return [];
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return htmlFiles(path, `${prefix}${name}/`);
		return name.endsWith('.html') ? [`${prefix}${name}`] : [];
	});
}

/**
 * What would make the build's maps unsafe or wrong on the server, as short sentences; empty
 * when they are sound. deploy.js refuses a build with any.
 * - A missing file: the deploy's --delete would remove the server's copy, and the redirects with it.
 * - A row nginx would not read the way it is meant, or would refuse.
 * - A redirect to an address that is not a page of the build, or from one that is.
 * - A /content/ file of the build whose Link would name an address that is not a page.
 * - A published book with no rows: a generator that read no content.
 * @param {string} buildDir
 * @param {{ published?: string[] }} [options]
 * @returns {string[]}
 */
export function nginxMapProblems(buildDir, { published = PUBLISHED_BOOKS } = {}) {
	const problems = [];
	const read = (name, kind) => {
		const path = join(buildDir, NGINX_MAP_DIR, name);
		if (!existsSync(path)) {
			problems.push(`${NGINX_MAP_DIR}/${name} is missing: run npm run build, which generates it`);
			return [];
		}
		const parsed = parseMap(readFileSync(path, 'utf-8'), kind);
		problems.push(...parsed.problems.map((p) => `${NGINX_MAP_DIR}/${name}: ${p}`));
		return parsed.rows;
	};
	const redirects = read(REDIRECT_MAP, 'redirect');
	const canonicals = read(CANONICAL_MAP, 'canonical');

	for (const [key, target] of redirects) {
		if (!isPage(buildDir, target)) problems.push(`${key} redirects to ${target}, which is not a page of the build`);
		if (key.endsWith('/') && isPage(buildDir, key)) problems.push(`${key} is a page of the build, and would redirect`);
	}
	for (const slug of published) {
		if (redirects.length && !redirects.some(([key]) => key.startsWith(`/${slug}/`))) {
			problems.push(`${NGINX_MAP_DIR}/${REDIRECT_MAP} has no row for ${slug}, a published book`);
		}
		if (canonicals.length && !canonicals.some(([key]) => key.startsWith(`^/content/${slug}/`))) {
			problems.push(`${NGINX_MAP_DIR}/${CANONICAL_MAP} has no rule for ${slug}, a published book`);
		}
	}
	const contentDir = join(buildDir, 'content');
	const books = existsSync(contentDir)
		? readdirSync(contentDir).filter((name) => !isRetired(name) && existsSync(join(contentDir, name, 'chapters')))
		: [];
	for (const slug of books) {
		for (const rel of htmlFiles(join(contentDir, slug, 'chapters'))) {
			const uri = `/content/${slug}/chapters/${rel}`;
			const page = canonicalFor(canonicals, uri);
			if (page && !isPage(buildDir, page)) problems.push(`${uri} would name ${page} as canonical, which is not a page of the build`);
		}
	}
	return problems;
}

/**
 * What the build's maps miss against the build's own tables of contents, as short sentences;
 * empty when every numbered section's two short addresses redirect to it, every file the
 * reader fetches names the page that shows it (an appendix that is a redirect names none),
 * and every page the maps name carries a whole head whose canonical is that page. Read by
 * e2e/nginx-maps.spec.ts and scripts/check-nginx-maps.js; deploy.js runs only
 * nginxMapProblems(), which needs no tables of contents.
 * @param {string} buildDir
 * @returns {string[]}
 */
export function nginxMapCoverage(buildDir) {
	const problems = [];
	const read = (name, kind) => {
		const path = join(buildDir, NGINX_MAP_DIR, name);
		return existsSync(path) ? parseMap(readFileSync(path, 'utf-8'), kind).rows : [];
	};
	const redirects = new Map(read(REDIRECT_MAP, 'redirect'));
	const canonicals = read(CANONICAL_MAP, 'canonical');
	const contentDir = join(buildDir, 'content');
	const pages = new Set(redirects.values());
	const expectCanonical = (uri, page) => {
		const got = canonicalFor(canonicals, uri);
		if (got !== page) problems.push(`${uri} names ${got ?? 'no page'}, not ${page ?? 'none'}`);
		if (page) pages.add(page);
	};

	for (const slug of mapBooks(contentDir)) {
		const toc = readToc(contentDir, slug);
		for (const chapter of toc.chapters || []) {
			const folder = pad(chapter.number);
			for (const section of chapter.sections || []) {
				if (!section.file) continue;
				const page = `/${slug}/kafli/${folder}/${basename(section.file)}/`;
				expectCanonical(`/content/${slug}/chapters/${folder}/${section.file}`, page);
				if (!section.number) continue;
				// The first section with a number owns its short address (sectionRedirects)
				const first = chapter.sections.find((other) => other.file && other.number === section.number);
				if (first !== section) continue;
				const short = `/${slug}/kafli/${folder}/${section.number.replaceAll('.', '-')}`;
				for (const key of [short, `${short}/`]) {
					if (redirects.get(key) !== page) problems.push(`${key} redirects to ${redirects.get(key) ?? 'nothing'}, not ${page}`);
				}
			}
		}
		for (const section of toc.frontMatter || []) {
			if (section.file) expectCanonical(`/content/${slug}/chapters/00/${section.file}`, `/${slug}/kafli/00/${basename(section.file)}/`);
		}
		for (const entry of toc.answerKey || []) {
			expectCanonical(`/content/${slug}/chapters/${entry.file}`, `/${slug}/svarlykill/${entry.chapter}/`);
		}
		for (const appendix of toc.appendices || []) {
			const uri = `/content/${slug}/chapters/${appendix.file}`;
			const page = `/${slug}/vidauki/${appendix.letter}/`;
			// An appendix whose address is a redirect stub (chemistry's A, the periodic table) has
			// no page showing its file, so no header
			expectCanonical(uri, isPage(buildDir, page) ? page : null);
		}
	}

	for (const page of pages) {
		const file = join(buildDir, page, 'index.html');
		if (!existsSync(file)) {
			problems.push(`${page} is not a page of the build`);
			continue;
		}
		for (const problem of headProblems(readFileSync(file, 'utf-8'), `${BASE_URL}${page}`)) {
			problems.push(`${page}: ${problem}`);
		}
	}
	return problems;
}
