import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkSitemapBuild, headProblems, sitemapLocs } from './sitemap-heads.js';

const URL_ = 'https://namsbokasafn.is/bok/ordabok/';
const head = ({ title = 'Orðasafn | Bók', description = 'Orðasafn bókarinnar', canonical = URL_, robots = '' } = {}) =>
	`<html><head><title>${title}</title>` +
	(description === null ? '' : `<meta name="description" content="${description}">`) +
	(canonical === null ? '' : `<link rel="canonical" href="${canonical}">`) +
	(robots ? `<meta name="robots" content="${robots}">` : '') +
	'</head><body></body></html>';

describe('headProblems', () => {
	it('passes a whole head', () => {
		expect(headProblems(head(), URL_)).toEqual([]);
	});

	it('finds a missing title', () => {
		expect(headProblems(head({ title: ' ' }), URL_)).toEqual(['no title']);
	});

	it('finds a missing description', () => {
		expect(headProblems(head({ description: null }), URL_)).toEqual(['no description']);
	});

	it('finds a missing canonical', () => {
		expect(headProblems(head({ canonical: null }), URL_)).toEqual(['no canonical']);
	});

	it('finds a canonical that names another address', () => {
		expect(headProblems(head({ canonical: 'https://namsbokasafn.is/bok/ordabok' }), URL_)).toEqual([
			'canonical is https://namsbokasafn.is/bok/ordabok'
		]);
	});

	it('finds a noindex', () => {
		expect(headProblems(head({ robots: 'noindex, follow' }), URL_)).toEqual(['noindex']);
	});

	it('passes an index, follow', () => {
		expect(headProblems(head({ robots: 'index, follow' }), URL_)).toEqual([]);
	});

	it('finds a redirect stub', () => {
		expect(headProblems('<meta http-equiv="refresh" content="0;url=/bok/">', URL_)).toEqual(['a redirect stub']);
	});

	it('reads attributes in any order, with entities', () => {
		const html = '<title>A &amp; B</title><meta content="Lýsing" name="description"><link href="https://x.is/a?b=1&amp;c=2" rel="canonical">';
		expect(headProblems(html, 'https://x.is/a?b=1&c=2')).toEqual([]);
	});
});

describe('checkSitemapBuild', () => {
	it('checks each address against its built page', () => {
		const dir = mkdtempSync(join(tmpdir(), 'sitemap-heads-'));
		try {
			const page = (path, html) => {
				mkdirSync(join(dir, path), { recursive: true });
				writeFileSync(join(dir, path, 'index.html'), html);
			};
			page('bok/ordabok', head());
			page('bok/prof', head({ canonical: 'https://namsbokasafn.is/bok/ordabok/' }));
			const locs = ['bok/ordabok/', 'bok/prof/', 'bok/hvergi/'].map((p) => `<url><loc>https://namsbokasafn.is/${p}</loc></url>`);
			writeFileSync(join(dir, 'sitemap.xml'), `<urlset>${locs.join('')}</urlset>`);
			expect(checkSitemapBuild(dir)).toEqual({
				urls: 3,
				problems: [
					{ url: 'https://namsbokasafn.is/bok/prof/', problems: ['canonical is https://namsbokasafn.is/bok/ordabok/'] },
					{ url: 'https://namsbokasafn.is/bok/hvergi/', problems: ['no page in the build'] }
				]
			});
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe('sitemapLocs', () => {
	it('reads every loc', () => {
		expect(sitemapLocs('<url><loc> https://a.is/ </loc></url><url><loc>https://a.is/b/</loc></url>')).toEqual([
			'https://a.is/',
			'https://a.is/b/'
		]);
	});
});
