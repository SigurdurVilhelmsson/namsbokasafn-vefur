import { describe, it, expect, vi, afterEach } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { load } from './+page';
import type { TableOfContents } from '$lib/types/content';

/**
 * One address per section (SEO PR 2, 2026-12-21). findSectionBySlug still resolves the bare
 * number, an unpadded chapter and a split-slug book's "{n}-exercises"; the load must send each
 * on to the address the sitemap lists, and take the canonical tag from the table of contents.
 */

const TOC: TableOfContents = {
	title: 'Efnafræði 2e',
	frontMatter: [{ number: '', title: 'Formáli', file: '0-1-formali.html' }],
	chapters: [
		{
			number: 4,
			title: 'Kraftar',
			// A split-slug book: no combined 4-exercises.html, per-type pages instead
			sections: [
				{ number: '4.1', title: 'Kraftur', file: '4-1-kraftur.html' },
				{ number: '', title: 'Hugtakaspurningar', file: '4-conceptual-questions.html', type: 'exercises' }
			]
		},
		{
			number: 6,
			title: 'Rafeindabygging',
			sections: [
				{ number: '6.4', title: 'Rafeindabygging atóma', file: '6-4-rafeindabygging-atoma.html' }
			]
		}
	]
} as TableOfContents;

function fetchReturning(toc: TableOfContents) {
	return vi.fn(async (url: string) => {
		if (url.endsWith('toc.json')) {
			return { ok: true, status: 200, json: async () => toc } as unknown as Response;
		}
		return {
			ok: true,
			status: 200,
			text: async () => '<article data-module-id="m1">efni</article>'
		} as unknown as Response;
	});
}

type Params = { bookSlug: string; chapterSlug: string; sectionSlug: string };

/** Invoke the route's universal load with what it reads; `search` is the address's query. */
function callLoad(loadFn: unknown, params: Params, search = '') {
	const url = new URL(
		`https://namsbokasafn.is/${params.bookSlug}/kafli/${params.chapterSlug}/${params.sectionSlug}/${search}`
	);
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return (loadFn as any)({ params, fetch: fetchReturning(TOC), url }).catch((e: unknown) => e);
}

const BOOK = 'efnafraedi-2e';
const LONG = '/efnafraedi-2e/kafli/06/6-4-rafeindabygging-atoma/';

describe('a non-canonical section address redirects to the canonical one', () => {
	it('sends the bare number on to the long address', async () => {
		const err = await callLoad(load, { bookSlug: BOOK, chapterSlug: '06', sectionSlug: '6-4' });
		expect((err as { location: string }).location).toBe(LONG);
	});

	it('answers 301', async () => {
		const err = await callLoad(load, { bookSlug: BOOK, chapterSlug: '06', sectionSlug: '6-4' });
		expect((err as { status: number }).status).toBe(301);
	});

	it('pads an unpadded chapter', async () => {
		const err = await callLoad(load, {
			bookSlug: BOOK,
			chapterSlug: '6',
			sectionSlug: '6-4-rafeindabygging-atoma'
		});
		expect((err as { location: string }).location).toBe(LONG);
	});

	it('mends both at once', async () => {
		const err = await callLoad(load, { bookSlug: BOOK, chapterSlug: '6', sectionSlug: '6-4' });
		expect((err as { location: string }).location).toBe(LONG);
	});

	it('keeps the query string', async () => {
		const err = await callLoad(
			load,
			{ bookSlug: BOOK, chapterSlug: '06', sectionSlug: '6-4' },
			'?lestur=sidur'
		);
		expect((err as { location: string }).location).toBe(`${LONG}?lestur=sidur`);
	});

	it("sends a split-slug book's {n}-exercises to its first exercises page", async () => {
		const err = await callLoad(load, { bookSlug: BOOK, chapterSlug: '04', sectionSlug: '4-exercises' });
		expect((err as { location: string }).location).toBe('/efnafraedi-2e/kafli/04/4-conceptual-questions/');
	});

	it('writes front matter under 00', async () => {
		const err = await callLoad(load, { bookSlug: BOOK, chapterSlug: '0', sectionSlug: '0-1-formali' });
		expect((err as { location: string }).location).toBe('/efnafraedi-2e/kafli/00/0-1-formali/');
	});

	// CONTROL: the canonical address must load, not bounce
	it('does not redirect the canonical address', async () => {
		const result = await callLoad(load, {
			bookSlug: BOOK,
			chapterSlug: '06',
			sectionSlug: '6-4-rafeindabygging-atoma'
		});
		expect(isRedirect(result)).toBe(false);
	});

	it('takes the canonical URL from the table of contents', async () => {
		const result = await callLoad(load, {
			bookSlug: BOOK,
			chapterSlug: '06',
			sectionSlug: '6-4-rafeindabygging-atoma'
		});
		expect((result as { canonicalUrl: string }).canonicalUrl).toBe(`https://namsbokasafn.is${LONG}`);
	});
});

describe('while prerendering', () => {
	afterEach(() => {
		vi.doUnmock('$app/environment');
		vi.resetModules();
	});

	// The prerenderer reaches a short address through a crawled link (the answer key's
	// {n}-exercises), and SvelteKit throws if a prerendered load reads url.search
	it('redirects without reading the query string', async () => {
		vi.doMock('$app/environment', () => ({ browser: false, dev: false, building: true, version: 'test' }));
		vi.resetModules();
		const { load: prerenderLoad } = await import('./+page');
		const params = { bookSlug: BOOK, chapterSlug: '06', sectionSlug: '6-4' };
		const url = new Proxy(new URL(`https://namsbokasafn.is${LONG}`), {
			get(target, prop) {
				if (prop === 'search' || prop === 'searchParams') throw new Error('url.search read while prerendering');
				return Reflect.get(target, prop);
			}
		});
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const err = await (prerenderLoad as any)({ params, fetch: fetchReturning(TOC), url }).catch((e: unknown) => e);
		expect((err as { location: string }).location).toBe(LONG);
	});
});
