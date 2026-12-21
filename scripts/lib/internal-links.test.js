import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { scanInternalLinks } from './internal-links.js';

let dir;
const put = (path, html) => {
	const file = join(dir, path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, html);
};
const links = (...hrefs) => hrefs.map((href) => `<a class="x" href="${href}">x</a>`).join('');
const problemsOf = (page) =>
	scanInternalLinks(dir, { spaRoutes: ['ordabok'] })
		.problems.filter((p) => p.page === page)
		.map((p) => [p.href, p.problem]);

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), 'internal-links-'));
	put('index.html', links('/bok/'));
	put('bok/index.html', links('/bok/kafli/01/1-1-efni/', '/bok/kafli/01/1-1-efni/#a', '/bok/ordabok/?search=x&amp;y=1'));
	put('bok/kafli/01/1-1-efni/index.html', links('/bok/kafli/01/1-1-efni', '/bok/vidauki/A/', '/bok/hvergi/', '/bok/prof/'));
	put('bok/vidauki/A/index.html', '<script>location.href="/bok/lotukerfi/";</script><meta http-equiv="refresh" content="0;url=/bok/lotukerfi/">');
	put('bok/lotukerfi/index.html', links('/fonts/OFL.txt', 'https://example.org/x', '//cdn.example.org/y', '#top', 'mailto:a@b'));
	put('content/bok/chapters/01/1-1-efni.html', links('/bok/kafli/01/1-1'));
	put('print/bok/bok/index.html', links('/bok/kafli/01/1-1'));
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('scanInternalLinks', () => {
	it('passes a link in its final form, with a fragment or a query', () => {
		expect(problemsOf('/bok/')).toEqual([]);
	});

	it('finds a link without the trailing slash', () => {
		expect(problemsOf('/bok/kafli/01/1-1-efni/')).toContainEqual(['/bok/kafli/01/1-1-efni', 'no trailing slash']);
	});

	it('finds a link to a redirect stub, and names its target', () => {
		expect(problemsOf('/bok/kafli/01/1-1-efni/')).toContainEqual(['/bok/vidauki/A/', 'redirect stub to /bok/lotukerfi/']);
	});

	it('finds a link to no page', () => {
		expect(problemsOf('/bok/kafli/01/1-1-efni/')).toContainEqual(['/bok/hvergi/', 'no page at this address']);
	});

	it('passes a page the app renders in the browser, and only that route', () => {
		const problems = problemsOf('/bok/kafli/01/1-1-efni/');
		expect(problems).toContainEqual(['/bok/prof/', 'no page at this address']);
		expect(problemsOf('/bok/')).not.toContainEqual(expect.arrayContaining(['/bok/ordabok/?search=x&y=1']));
	});

	it('leaves files, other sites, fragments and mail alone', () => {
		expect(problemsOf('/bok/lotukerfi/')).toEqual([]);
	});

	it("reads neither the book text, the print views nor a stub's own link", () => {
		const pages = new Set(scanInternalLinks(dir).problems.map((p) => p.page));
		expect([...pages].filter((page) => /content|print|vidauki/.test(page))).toEqual([]);
	});

	it('counts the pages and the links it read', () => {
		const { pages, links: count } = scanInternalLinks(dir, { spaRoutes: ['ordabok'] });
		expect([pages, count]).toEqual([4, 8]);
	});

	it('refuses a folder with no built site', () => {
		expect(() => scanInternalLinks(join(dir, 'fonts'))).toThrow(/no built site/);
	});
});
