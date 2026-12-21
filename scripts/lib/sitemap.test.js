import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { sitemapUrls } from './sitemap.js';

const BASE = 'https://namsbokasafn.is';

// The registry as loadBookConfig() returns it, cut to what the sitemap reads
const REGISTRY = [
	{ slug: 'efnafraedi-2e', features: { flashcards: true, exercises: true, periodicTable: true } },
	{ slug: 'liffraedi-2e', features: { flashcards: true, exercises: true } }
];

function writeToc(root, slug) {
	mkdirSync(join(root, slug), { recursive: true });
	const toc = {
		chapters: [{ number: 3, sections: [{ file: '3-1-inngangur.html' }] }]
	};
	writeFileSync(join(root, slug, 'toc.json'), JSON.stringify(toc));
}

describe('sitemapUrls', () => {
	let root;

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), 'vefur-sitemap-'));
		for (const slug of ['efnafraedi-2e', 'lifraen-efnafraedi', 'liffraedi-2e']) writeToc(root, slug);
	});

	afterEach(() => {
		rmSync(root, { recursive: true, force: true });
	});

	// The generator reads the CONTENT DIRECTORY, not the book registry, and a
	// dev machine's static/content still holds the retired book. Taking it out
	// of book.ts alone would leave every one of its URLs in the sitemap.
	it('leaves out a retired book that is still in the content directory', () => {
		expect(sitemapUrls(root, REGISTRY).filter((url) => url.includes('lifraen-efnafraedi'))).toEqual([]);
	});

	it('lists a published book', () => {
		expect(sitemapUrls(root, REGISTRY)).toContain(`${BASE}/efnafraedi-2e/kafli/03/3-1-inngangur/`);
	});

	// The three books paused on 2026-08-22 are out of scope for the 2026-09-23
	// ruling: they stay live, and a build from a checkout that has them lists them.
	it('still lists a paused book', () => {
		expect(sitemapUrls(root, REGISTRY)).toContain(`${BASE}/liffraedi-2e/kafli/03/3-1-inngangur/`);
	});

	// trailingSlash is 'always': a URL without the slash answers 301 on the live
	// site, so listing it sends crawlers through a redirect for every page
	it('lists every URL with its trailing slash', () => {
		const urls = sitemapUrls(root, REGISTRY);
		expect(urls.length).toBeGreaterThan(10);
		expect(urls.filter((url) => !url.endsWith('/'))).toEqual([]);
	});

	it('lists the static pages, the privacy page among them', () => {
		const urls = sitemapUrls(root, REGISTRY);
		for (const page of ['/', '/feedback/', '/for-teachers/', '/personuvernd/']) expect(urls).toContain(`${BASE}${page}`);
	});

	// Every book's /lotukerfi/ renders one table and names chemistry's as canonical
	// (periodicTableHead.ts), so only a book that declares the table lists it
	it('lists the periodic table for a book that declares it', () => {
		expect(sitemapUrls(root, REGISTRY)).toContain(`${BASE}/efnafraedi-2e/lotukerfi/`);
	});

	it('leaves the periodic table out for a book that does not declare it', () => {
		expect(sitemapUrls(root, REGISTRY)).not.toContain(`${BASE}/liffraedi-2e/lotukerfi/`);
	});

	it('refuses to run without the book registry', () => {
		expect(() => sitemapUrls(root)).toThrow(TypeError);
	});

	it('skips a directory with no toc.json', () => {
		mkdirSync(join(root, 'stjornufraedi'));
		expect(sitemapUrls(root, REGISTRY).filter((url) => url.includes('stjornufraedi'))).toEqual([]);
	});
});
