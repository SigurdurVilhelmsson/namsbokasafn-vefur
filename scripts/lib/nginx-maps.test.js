import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
	CANONICAL_MAP,
	MAX_KEY_LENGTH,
	NGINX_MAP_DIR,
	REDIRECT_MAP,
	canonicalFor,
	contentCanonicalRules,
	formatCanonicalMap,
	formatRedirectMap,
	nginxMapCoverage,
	nginxMapProblems,
	parseMap,
	sectionRedirects
} from './nginx-maps.js';

function write(root, rel, content) {
	const path = join(root, rel);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, content);
}

const s = (number, file, type) => ({ number, file, ...(type ? { type } : {}) });

// Chemistry (legacy slug, a real 6-exercises page, front matter, appendices, an answer key),
// a paused split-slug book, and the retired book.
const TOCS = {
	'efnafraedi-2e': {
		chapters: [
			{
				number: 6,
				sections: [
					s('', '6-0-introduction.html', 'introduction'),
					s('6.4', '6-4-rafeindabygging.html'),
					s('', '6-exercises.html', 'exercises')
				]
			},
			{ number: 12, sections: [s('12.1', '12-1-hvarfhradi.html')] }
		],
		frontMatter: [s('', '0-1-formali.html')],
		appendices: [
			{ letter: 'A', file: 'appendices/appendices-1-lotukerfid.html' },
			{ letter: 'B', file: 'appendices/appendices-2-staerdfraedi.html' },
			{ letter: 'C', file: 'appendices/appendices-3-gagnvirkt.html', isInteractive: true }
		],
		answerKey: [{ chapter: 6, file: '06/6-answer-key.html' }]
	},
	orverufraedi: {
		chapters: [
			{
				number: 1,
				sections: [
					s('1.1', '1-1-forfedur.html'),
					s('', '1-multiple-choice.html', 'exercises'),
					s('', '1-fill-in.html', 'exercises')
				]
			}
		]
	},
	'lifraen-efnafraedi': { chapters: [{ number: 3, sections: [s('3.1', '3-1-virknihopar.html')] }] }
};
const REGISTRY = [{ slug: 'efnafraedi-2e', interactiveAppendices: [{ letter: 'A' }] }, { slug: 'orverufraedi' }];

function makeContent(root, tocs = TOCS) {
	for (const [slug, toc] of Object.entries(tocs)) {
		write(root, `content/${slug}/toc.json`, JSON.stringify(toc));
		for (const chapter of toc.chapters) {
			for (const section of chapter.sections) {
				write(root, `content/${slug}/chapters/${String(chapter.number).padStart(2, '0')}/${section.file}`, '<p>x</p>');
			}
		}
		for (const section of toc.frontMatter || []) write(root, `content/${slug}/chapters/00/${section.file}`, '<p>x</p>');
		for (const entry of toc.answerKey || []) write(root, `content/${slug}/chapters/${entry.file}`, '<p>x</p>');
		for (const appendix of toc.appendices || []) write(root, `content/${slug}/chapters/${appendix.file}`, '<p>x</p>');
	}
	return join(root, 'content');
}

const head = (path) =>
	`<html><head><title>T</title><meta name="description" content="D">` +
	`<link rel="canonical" href="https://namsbokasafn.is${path}"></head><body></body></html>`;

/** A build of the fixture: its content, the pages the maps name, and the generated maps. */
function makeBuild(root) {
	const content = makeContent(join(root, 'build'));
	const redirects = sectionRedirects(content);
	const rules = contentCanonicalRules(content, REGISTRY);
	write(root, `build/${NGINX_MAP_DIR}/${REDIRECT_MAP}`, formatRedirectMap(redirects));
	write(root, `build/${NGINX_MAP_DIR}/${CANONICAL_MAP}`, formatCanonicalMap(rules));
	const pages = [
		'/efnafraedi-2e/kafli/06/',
		'/efnafraedi-2e/kafli/12/',
		'/efnafraedi-2e/kafli/06/6-0-introduction/',
		'/efnafraedi-2e/kafli/06/6-4-rafeindabygging/',
		'/efnafraedi-2e/kafli/06/6-exercises/',
		'/efnafraedi-2e/kafli/12/12-1-hvarfhradi/',
		'/efnafraedi-2e/kafli/00/0-1-formali/',
		'/efnafraedi-2e/svarlykill/6/',
		'/efnafraedi-2e/vidauki/B/',
		'/orverufraedi/kafli/01/',
		'/orverufraedi/kafli/01/1-1-forfedur/',
		'/orverufraedi/kafli/01/1-multiple-choice/',
		'/orverufraedi/kafli/01/1-fill-in/'
	];
	for (const page of pages) write(root, `build${page}index.html`, head(page));
	write(root, 'build/efnafraedi-2e/vidauki/A/index.html', '<meta http-equiv="refresh" content="0;url=/efnafraedi-2e/lotukerfi/">');
	return join(root, 'build');
}

let root;
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'nginx-maps-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('sectionRedirects', () => {
	const rows = () => new Map(sectionRedirects(makeContent(root)));

	it("sends both slash forms of a section's number to its page", () => {
		const map = rows();
		expect([map.get('/efnafraedi-2e/kafli/06/6-4'), map.get('/efnafraedi-2e/kafli/06/6-4/')]).toEqual([
			'/efnafraedi-2e/kafli/06/6-4-rafeindabygging/',
			'/efnafraedi-2e/kafli/06/6-4-rafeindabygging/'
		]);
	});

	it('sends an unpadded chapter, and its sections, to the padded address', () => {
		const map = rows();
		expect([map.get('/efnafraedi-2e/kafli/6/'), map.get('/efnafraedi-2e/kafli/6/6-4')]).toEqual([
			'/efnafraedi-2e/kafli/06/',
			'/efnafraedi-2e/kafli/06/6-4-rafeindabygging/'
		]);
	});

	it('lists a two-digit chapter once', () => {
		const keys = [...rows().keys()].filter((key) => key.startsWith('/efnafraedi-2e/kafli/12'));
		expect(keys).toEqual(['/efnafraedi-2e/kafli/12/12-1', '/efnafraedi-2e/kafli/12/12-1/']);
	});

	// The page itself must never redirect, and nginx's directory redirect already sends the
	// long address without its slash on, in one 301 with the query kept.
	it("never lists a page's own address or its long address", () => {
		const keys = [...rows().keys()];
		expect(keys.filter((key) => /rafeindabygging|hvarfhradi|forfedur|introduction/.test(key))).toEqual([]);
	});

	it("sends a split-slug book's {n}-exercises to the chapter's first exercises page", () => {
		expect(rows().get('/orverufraedi/kafli/01/1-exercises/')).toBe('/orverufraedi/kafli/01/1-multiple-choice/');
	});

	it('leaves {n}-exercises alone where it is a page', () => {
		expect(rows().has('/efnafraedi-2e/kafli/06/6-exercises/')).toBe(false);
	});

	it("sends the old /efnafraedi/ slug's short address in one step", () => {
		expect(rows().get('/efnafraedi/kafli/12/12-1')).toBe('/efnafraedi-2e/kafli/12/12-1-hvarfhradi/');
	});

	it('keeps a paused book, whose pages stay live', () => {
		expect(rows().get('/orverufraedi/kafli/01/1-1/')).toBe('/orverufraedi/kafli/01/1-1-forfedur/');
	});

	// The retired book keeps the 404 nginx's withdrawn-book blocks give it (ruling 2)
	it('leaves out the retired book', () => {
		expect([...rows().keys()].filter((key) => key.includes('lifraen'))).toEqual([]);
	});

	it("refuses a key longer than nginx's default map hash holds", () => {
		const slug = 'b'.repeat(MAX_KEY_LENGTH - '/kafli/01/1-1/'.length);
		makeContent(root, { [slug]: { chapters: [{ number: 1, sections: [s('1.1', '1-1-x.html')] }] } });
		expect(() => sectionRedirects(join(root, 'content'))).toThrow(/more than nginx's default map hash holds/);
	});

	it('control: a key exactly as long as the hash holds is listed', () => {
		const slug = 'b'.repeat(MAX_KEY_LENGTH - 1 - '/kafli/01/1-1/'.length);
		makeContent(root, { [slug]: { chapters: [{ number: 1, sections: [s('1.1', '1-1-x.html')] }] } });
		expect(sectionRedirects(join(root, 'content')).some(([key]) => key.length === MAX_KEY_LENGTH - 1)).toBe(true);
	});

	// An overlay conflict in efni (two pages for one module) must not stop a build
	it('keeps the first page for a number two sections share, as the reader does', () => {
		makeContent(root, { x: { chapters: [{ number: 1, sections: [s('1.1', '1-1-a.html'), s('1.1', '1-1-b.html')] }] } });
		const map = new Map(sectionRedirects(join(root, 'content'), { warn: () => {} }));
		expect(map.get('/x/kafli/01/1-1/')).toBe('/x/kafli/01/1-1-a/');
	});

	it('warns when two sections share a number', () => {
		makeContent(root, { x: { chapters: [{ number: 1, sections: [s('1.1', '1-1-a.html'), s('1.1', '1-1-b.html')] }] } });
		const warnings = [];
		sectionRedirects(join(root, 'content'), { warn: (message) => warnings.push(message) });
		expect(warnings[0]).toMatch(/names both \/x\/kafli\/01\/1-1-a\/ and \/x\/kafli\/01\/1-1-b\/: keeping/);
	});
});

describe('contentCanonicalRules', () => {
	const rules = () => {
		const content = makeContent(root);
		return parseMap(formatCanonicalMap(contentCanonicalRules(content, REGISTRY)), 'canonical').rows;
	};

	it("names a section's page for its file", () => {
		expect(canonicalFor(rules(), '/content/efnafraedi-2e/chapters/06/6-4-rafeindabygging.html')).toBe(
			'/efnafraedi-2e/kafli/06/6-4-rafeindabygging/'
		);
	});

	it('names the front matter page for its file', () => {
		expect(canonicalFor(rules(), '/content/efnafraedi-2e/chapters/00/0-1-formali.html')).toBe('/efnafraedi-2e/kafli/00/0-1-formali/');
	});

	// The sections' rule matches an answer key's file too: the answer-key rule must come first
	it("names the answer key's page for its file", () => {
		expect(canonicalFor(rules(), '/content/efnafraedi-2e/chapters/06/6-answer-key.html')).toBe('/efnafraedi-2e/svarlykill/6/');
	});

	it("names an appendix's page for its file", () => {
		expect(canonicalFor(rules(), '/content/efnafraedi-2e/chapters/appendices/appendices-2-staerdfraedi.html')).toBe(
			'/efnafraedi-2e/vidauki/B/'
		);
	});

	it("names no page for an appendix the registry makes a redirect", () => {
		expect(canonicalFor(rules(), '/content/efnafraedi-2e/chapters/appendices/appendices-1-lotukerfid.html')).toBe(null);
	});

	it('names no page for an appendix the table of contents marks interactive', () => {
		expect(canonicalFor(rules(), '/content/efnafraedi-2e/chapters/appendices/appendices-3-gagnvirkt.html')).toBe(null);
	});

	it('has no rule for the retired book', () => {
		expect(canonicalFor(rules(), '/content/lifraen-efnafraedi/chapters/03/3-1-virknihopar.html')).toBe(null);
	});

	it('names no page for a JSON file', () => {
		expect(canonicalFor(rules(), '/content/efnafraedi-2e/chapters/06/6-4-rafeindabygging.json')).toBe(null);
	});
});

describe('parseMap', () => {
	const ROW = '/b/kafli/01/1-1 /b/kafli/01/1-1-x/;';

	it('reads back the rows the generator writes', () => {
		const rows = sectionRedirects(makeContent(root));
		expect(parseMap(formatRedirectMap(rows), 'redirect')).toEqual({ rows, problems: [] });
	});

	it('reads back the rules the generator writes', () => {
		const text = formatCanonicalMap(contentCanonicalRules(makeContent(root), REGISTRY));
		expect(parseMap(text, 'canonical').problems).toEqual([]);
	});

	it('refuses a variable in a redirect row', () => {
		expect(parseMap('/b/kafli/01/1-1 $uri;', 'redirect').problems).toHaveLength(1);
	});

	it('refuses a row without its semicolon', () => {
		expect(parseMap('/b/kafli/01/1-1 /b/kafli/01/1-1-x/', 'redirect').problems).toHaveLength(1);
	});

	it('refuses a stray quote in a Link value', () => {
		const row = `"~^/content/b/chapters/([0-9]{2})/([a-z0-9-]+)\\.html$" '<https://namsbokasafn.is/b/kafli/$1/$2/>; rel="canonical"'';`;
		expect(parseMap(row, 'canonical').problems).toHaveLength(1);
	});

	it('control: the same rule without the stray quote is read', () => {
		const row = `"~^/content/b/chapters/([0-9]{2})/([a-z0-9-]+)\\.html$" '<https://namsbokasafn.is/b/kafli/$1/$2/>; rel="canonical"';`;
		expect(parseMap(row, 'canonical').problems).toEqual([]);
	});

	it('refuses a key listed twice', () => {
		expect(parseMap(`${ROW}\n${ROW}`, 'redirect').problems).toEqual(['line 2: /b/kafli/01/1-1 is also on line 1']);
	});

	it('refuses a redirect whose target redirects again', () => {
		expect(parseMap('/b/kafli/01/1-1 /b/kafli/01/1-1/;\n/b/kafli/01/1-1/ /b/kafli/01/1-1-x/;', 'redirect').problems).toEqual([
			'/b/kafli/01/1-1 redirects to /b/kafli/01/1-1/, which redirects again'
		]);
	});

	it("refuses a key longer than nginx's default map hash holds", () => {
		const key = `/${'b'.repeat(MAX_KEY_LENGTH)}`;
		expect(parseMap(`${key} /b/;`, 'redirect').problems).toHaveLength(1);
	});
});

describe('nginxMapProblems', () => {
	it('finds nothing wrong with the generated maps of a whole build', () => {
		expect(nginxMapProblems(makeBuild(root), { published: ['efnafraedi-2e'] })).toEqual([]);
	});

	it('names a missing map', () => {
		const build = makeBuild(root);
		rmSync(join(build, NGINX_MAP_DIR, CANONICAL_MAP));
		expect(nginxMapProblems(build, { published: ['efnafraedi-2e'] })).toEqual([
			'_nginx/content-canonical.map is missing: run npm run build, which generates it'
		]);
	});

	it('names a redirect to a redirect stub', () => {
		const build = makeBuild(root);
		write(root, 'build/efnafraedi-2e/kafli/06/6-4-old/index.html', '<meta http-equiv="refresh" content="0;url=/efnafraedi-2e/kafli/06/6-4-rafeindabygging/">');
		write(root, `build/${NGINX_MAP_DIR}/${REDIRECT_MAP}`, '/efnafraedi-2e/kafli/6/6-4/ /efnafraedi-2e/kafli/06/6-4-old/;\n');
		expect(nginxMapProblems(build, { published: ['efnafraedi-2e'] })).toEqual([
			'/efnafraedi-2e/kafli/6/6-4/ redirects to /efnafraedi-2e/kafli/06/6-4-old/, which is not a page of the build'
		]);
	});

	it('names a key that is a page of the build', () => {
		const build = makeBuild(root);
		write(root, `build/${NGINX_MAP_DIR}/${REDIRECT_MAP}`, '/efnafraedi-2e/kafli/12/ /efnafraedi-2e/kafli/06/;\n');
		expect(nginxMapProblems(build, { published: ['efnafraedi-2e'] })).toEqual([
			'/efnafraedi-2e/kafli/12/ is a page of the build, and would redirect'
		]);
	});

	it('names a published book the maps leave out', () => {
		expect(nginxMapProblems(makeBuild(root), { published: ['efnafraedi-2e', 'edlisfraedi-2e'] })).toEqual([
			'_nginx/section-redirects.map has no row for edlisfraedi-2e, a published book',
			'_nginx/content-canonical.map has no rule for edlisfraedi-2e, a published book'
		]);
	});

	it("names a content file whose Link would name no page", () => {
		const build = makeBuild(root);
		write(root, 'build/content/orverufraedi/chapters/01/1-9-gone.html', 'x');
		expect(nginxMapProblems(build, { published: ['efnafraedi-2e'] })).toEqual([
			'/content/orverufraedi/chapters/01/1-9-gone.html would name /orverufraedi/kafli/01/1-9-gone/ as canonical, which is not a page of the build'
		]);
	});
});

describe('nginxMapCoverage', () => {
	it("finds every section's short address and every file's page in the generated maps", () => {
		expect(nginxMapCoverage(makeBuild(root))).toEqual([]);
	});

	it('names a short address the redirect map lacks', () => {
		const build = makeBuild(root);
		const path = join(build, NGINX_MAP_DIR, REDIRECT_MAP);
		write(root, `build/${NGINX_MAP_DIR}/${REDIRECT_MAP}`, readFileSync(path, 'utf-8').replace(/^\/orverufraedi\/kafli\/01\/1-1\/ .*\n/m, ''));
		expect(nginxMapCoverage(build)).toEqual([
			'/orverufraedi/kafli/01/1-1/ redirects to nothing, not /orverufraedi/kafli/01/1-1-forfedur/'
		]);
	});

	it('names a file the Link rules leave without its page', () => {
		const build = makeBuild(root);
		const path = join(build, NGINX_MAP_DIR, CANONICAL_MAP);
		write(root, `build/${NGINX_MAP_DIR}/${CANONICAL_MAP}`, readFileSync(path, 'utf-8').replace(/^.*svarlykill.*\n/gm, ''));
		expect(nginxMapCoverage(build)).toEqual([
			'/content/efnafraedi-2e/chapters/06/6-answer-key.html names /efnafraedi-2e/kafli/06/6-answer-key/, not /efnafraedi-2e/svarlykill/6/'
		]);
	});

	it('names a page whose canonical is another address', () => {
		const build = makeBuild(root);
		write(root, 'build/efnafraedi-2e/kafli/06/6-4-rafeindabygging/index.html', head('/efnafraedi-2e/kafli/06/6-4/'));
		expect(nginxMapCoverage(build)).toEqual([
			'/efnafraedi-2e/kafli/06/6-4-rafeindabygging/: canonical is https://namsbokasafn.is/efnafraedi-2e/kafli/06/6-4/'
		]);
	});
});

// CI has no nginx, so this runs only where NGINX_BIN names one (an unprivileged copy works:
// apt-get download nginx nginx-common, then dpkg -x).
describe.skipIf(!process.env.NGINX_BIN)('a real nginx', () => {
	it('reads the generated maps', () => {
		const build = makeBuild(root);
		const conf = join(root, 'nginx.conf');
		writeFileSync(
			conf,
			[
				`pid ${root}/nginx.pid;`,
				`error_log ${root}/error.log;`,
				'events {}',
				'http {',
				`  access_log ${root}/access.log;`,
				`  map $uri $nb_section_redirect { default ""; include ${build}/_nginx/section-redirects*.map; }`,
				`  map $uri $nb_content_canonical { default ""; include ${build}/_nginx/content-canonical*.map; }`,
				'}'
			].join('\n')
		);
		const result = spawnSync(process.env.NGINX_BIN, ['-t', '-p', root, '-c', conf, '-e', `${root}/error.log`], { encoding: 'utf-8' });
		expect(result.status, result.stderr).toBe(0);
	});
});
