// @vitest-environment node
/**
 * Every address the app writes into its own source is in its final form, with the trailing slash
 * (SEO plan, PR 3: docs/decisions/2026-12-21-seo-one-address-heads-and-sitemap.md).
 *
 * e2e/internal-links.spec.ts checks the links in the built pages, but a build cannot see the links
 * the app makes in the browser: goto() calls, the glossary tooltip, the answer key's links, search
 * results. So this reads the source. A quoted string or template literal that starts with '/' and
 * a letter, a digit or an interpolation is an address; its path (before any ? or #) must end in
 * '/'. Build one with pagePath() (src/lib/utils/pagePath.ts), which always does.
 *
 * Not addresses, and not read: a path whose last segment names a file (it has a dot), the book
 * text under /content/ and the PDFs under /downloads/ (fetched or downloaded, never visited), the
 * service worker (src/lib/sw/, which runs as source text) and the print views (src/routes/print/,
 * whose links the PDFs rewrite). A string split over lines is not seen, nor is an address built by
 * joining strings with +.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const SRC = join(ROOT, 'src');
const SKIPPED_DIRS = ['src/lib/sw/', 'src/routes/print/'];
const NOT_PAGES = ['/content/', '/downloads/'];

const LITERAL = /(['"`])(\/(?:\$?\{|[a-z0-9_-])[^'"`\n]*)\1/g;

/** The addresses on one line of source that are not in their final form. */
export function addressesWithoutSlash(line: string): string[] {
	const code = line.replace(/\s\/\/\s.*$/, '');
	if (/^\s*(\/\/|\*|<!--)/.test(code)) return [];
	const out: string[] = [];
	for (const match of code.matchAll(LITERAL)) {
		const value = match[2];
		// A regular expression's flags after a quote it matched: .replace(/'/g, '&#39;')
		if (/^\/[dgimsuy]+[,)\s]/.test(value)) continue;
		if (NOT_PAGES.some((prefix) => value.startsWith(prefix))) continue;
		const path = value.split(/[?#]/, 1)[0];
		const last = path.slice(path.lastIndexOf('/') + 1).replace(/\$?\{[^}]*\}/g, 'x');
		if (path.endsWith('/') || last.includes('.')) continue;
		out.push(value);
	}
	return out;
}

function walk(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? walk(path) : [path];
	});
}

describe('addressesWithoutSlash', () => {
	it('finds a Svelte href without the slash', () => {
		expect(addressesWithoutSlash('<a href="/{bookSlug}/ordabok">')).toEqual(['/{bookSlug}/ordabok']);
	});

	it('finds a template literal without the slash', () => {
		expect(addressesWithoutSlash('goto(`/${bookSlug}/kafli/${a}/${b}`);')).toEqual([
			'/${bookSlug}/kafli/${a}/${b}'
		]);
	});

	it('reads the path before a query', () => {
		expect(addressesWithoutSlash('href="/{bookSlug}/ordabok?search={q}"')).toEqual([
			'/{bookSlug}/ordabok?search={q}'
		]);
	});

	it('finds a plain literal without the slash', () => {
		expect(addressesWithoutSlash('<a href="/feedback">')).toEqual(['/feedback']);
	});

	it('passes an address with the slash', () => {
		expect(addressesWithoutSlash('href="/feedback/?bok={a}#x"')).toEqual([]);
	});

	it('passes a file', () => {
		expect(addressesWithoutSlash("fetch(`/${a}/toc.json`)")).toEqual([]);
	});

	it('reads a dot inside an interpolation as no file', () => {
		expect(addressesWithoutSlash('href="/{a}/kafli/{getPath(next.section)}"')).toEqual([
			'/{a}/kafli/{getPath(next.section)}'
		]);
	});

	it('passes the book text and the PDFs', () => {
		expect(addressesWithoutSlash('`/content/${a}/chapters/${b}` `/downloads/${a}/${f}`')).toEqual([]);
	});

	it('passes a regular expression that matches a quote', () => {
		expect(addressesWithoutSlash(".replace(/'/g, '&#39;');")).toEqual([]);
	});

	it('passes pagePath()', () => {
		expect(addressesWithoutSlash("href={pagePath(bookSlug, 'ordabok')}")).toEqual([]);
	});
});

describe('the source', () => {
	const files = walk(SRC)
		.filter((path) => /\.(svelte|ts)$/.test(path) && !/\.(test|spec)\./.test(path))
		.map((path) => relative(ROOT, path).replaceAll('\\', '/'))
		.filter((path) => !SKIPPED_DIRS.some((dir) => path.startsWith(dir)));

	it('is read', () => {
		expect(files.length).toBeGreaterThan(150);
	});

	it('writes every internal address with its trailing slash', () => {
		const found: string[] = [];
		for (const file of files) {
			readFileSync(join(ROOT, file), 'utf8')
				.split('\n')
				.forEach((line, i) => {
					for (const address of addressesWithoutSlash(line)) found.push(`${file}:${i + 1}: ${address}`);
				});
		}
		expect(found).toEqual([]);
	});
});
