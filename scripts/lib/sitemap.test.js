import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { sitemapUrls } from './sitemap.js';

const BASE = 'https://namsbokasafn.is';

// The registry as loadBookConfig() returns it, cut to what the sitemap reads
const REGISTRY = [
	{
		slug: 'efnafraedi-2e',
		features: { flashcards: true, exercises: true, periodicTable: true },
		interactiveAppendices: [{ letter: 'A', componentPath: '/lotukerfi/' }]
	},
	{ slug: 'liffraedi-2e', features: { flashcards: true, exercises: true } }
];

function writeToc(root, slug) {
	mkdirSync(join(root, slug), { recursive: true });
	const toc = {
		chapters: [
			{ number: 3, sections: [{ file: '3-1-inngangur.html' }] },
			{ number: 4, sections: [{ file: '4-1-efni.html' }] }
		],
		answerKey: [{ chapter: 3, title: 'Kafli 3', file: '03/3-answer-key.html' }],
		appendices: [
			{ letter: 'A', title: 'Lotukerfið', file: 'A.html' },
			{ letter: 'B', title: 'Stærðfræði', file: 'B.html' },
			{ letter: 'C', title: 'Reiknivél', isInteractive: true, componentPath: '/reiknivel' }
		]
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

	// The generator reads the CONTENT DIRECTORY, and a dev machine's static/content still holds the
	// retired and the paused books
	it('leaves out a retired book that is still in the content directory', () => {
		expect(sitemapUrls(root, REGISTRY).filter((url) => url.includes('lifraen-efnafraedi'))).toEqual([]);
	});

	it('lists a published book', () => {
		expect(sitemapUrls(root, REGISTRY)).toContain(`${BASE}/efnafraedi-2e/kafli/03/3-1-inngangur/`);
	});

	// [USER], 2026-12-21: a paused book stays live but is no longer listed
	it('leaves out a paused book that is still in the content directory', () => {
		expect(sitemapUrls(root, REGISTRY).filter((url) => url.includes('liffraedi-2e'))).toEqual([]);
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

	it("lists the book's home and the tools that show the book", () => {
		const urls = sitemapUrls(root, REGISTRY);
		for (const page of ['', '/ordabok', '/minniskort', '/prof', '/atridiordasskra']) {
			expect(urls).toContain(`${BASE}/efnafraedi-2e${page}/`);
		}
	});

	// [USER], 2026-12-21: the pages of the reader's own data carry noindex and are not listed
	it("leaves out the pages that show the reader's own data", () => {
		const urls = sitemapUrls(root, REGISTRY);
		for (const page of ['bokamerki', 'greining', 'markmid', 'nam', 'yfirlit']) {
			expect(urls).not.toContain(`${BASE}/efnafraedi-2e/${page}/`);
		}
	});

	// Every book's /lotukerfi/ renders one table and names chemistry's as canonical
	// (periodicTableHead.ts), so only a book that declares the table lists it
	it('lists the periodic table for a book that declares it', () => {
		expect(sitemapUrls(root, REGISTRY)).toContain(`${BASE}/efnafraedi-2e/lotukerfi/`);
	});

	it('leaves the periodic table out for a listed book that does not declare it', () => {
		const urls = sitemapUrls(root, REGISTRY, { published: (slug) => slug !== 'lifraen-efnafraedi' });
		expect(urls).toContain(`${BASE}/liffraedi-2e/ordabok/`);
		expect(urls).not.toContain(`${BASE}/liffraedi-2e/lotukerfi/`);
	});

	it('lists an answer key only for a chapter the table of contents gives one', () => {
		const urls = sitemapUrls(root, REGISTRY);
		expect(urls).toContain(`${BASE}/efnafraedi-2e/svarlykill/3/`);
		expect(urls).not.toContain(`${BASE}/efnafraedi-2e/svarlykill/4/`);
	});

	it('lists an appendix that has a page of its own', () => {
		expect(sitemapUrls(root, REGISTRY)).toContain(`${BASE}/efnafraedi-2e/vidauki/B/`);
	});

	// Chemistry's appendix A is its periodic table: /vidauki/A/ is a redirect stub
	it("leaves out an appendix the book's registry sends to an interactive page", () => {
		expect(sitemapUrls(root, REGISTRY)).not.toContain(`${BASE}/efnafraedi-2e/vidauki/A/`);
	});

	it('leaves out an appendix the table of contents marks interactive', () => {
		expect(sitemapUrls(root, REGISTRY)).not.toContain(`${BASE}/efnafraedi-2e/vidauki/C/`);
	});

	it('refuses to run without the book registry', () => {
		expect(() => sitemapUrls(root)).toThrow(TypeError);
	});

	it('skips a directory with no toc.json', () => {
		mkdirSync(join(root, 'stjornufraedi'));
		const urls = sitemapUrls(root, REGISTRY, { published: () => true });
		expect(urls.filter((url) => url.includes('stjornufraedi'))).toEqual([]);
	});
});
