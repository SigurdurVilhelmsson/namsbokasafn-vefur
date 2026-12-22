import { describe, it, expect } from 'vitest';
import type { BookConfig } from '$lib/types/book';
import { appendixHref, pagePath } from './pagePath';

describe('pagePath', () => {
	it('ends a section address with a slash', () => {
		expect(pagePath('efnafraedi-2e', 'kafli', '06', '6-4-rafeindabygging')).toBe(
			'/efnafraedi-2e/kafli/06/6-4-rafeindabygging/'
		);
	});

	it('ends a book home with a slash', () => {
		expect(pagePath('efnafraedi-2e')).toBe('/efnafraedi-2e/');
	});

	it('takes numbers', () => {
		expect(pagePath('efnafraedi-2e', 'svarlykill', 6)).toBe('/efnafraedi-2e/svarlykill/6/');
	});

	it("drops a segment's own slashes", () => {
		expect(pagePath('efnafraedi-2e', '/lotukerfi/')).toBe('/efnafraedi-2e/lotukerfi/');
	});

	it('skips empty segments', () => {
		expect(pagePath('efnafraedi-2e', '', 'ordabok')).toBe('/efnafraedi-2e/ordabok/');
	});

	it('gives the site root for no segments', () => {
		expect(pagePath()).toBe('/');
	});
});

describe('appendixHref', () => {
	const registry = [
		{ slug: 'efni', interactiveAppendices: [{ letter: 'A', componentPath: '/lotukerfi' }] }
	] as BookConfig[];

	it("sends a book's configured interactive appendix to its page", () => {
		expect(appendixHref('efni', { letter: 'A' }, registry)).toBe('/efni/lotukerfi/');
	});

	it("follows the table of contents' componentPath", () => {
		expect(appendixHref('edlis', { letter: 'C', isInteractive: true, componentPath: '/reiknivel' }, registry)).toBe(
			'/edlis/reiknivel/'
		);
	});

	it('links any other appendix under /vidauki/', () => {
		expect(appendixHref('efni', { letter: 'B' }, registry)).toBe('/efni/vidauki/B/');
	});

	// The registry as it stands: chemistry's appendix A is the periodic table
	it("sends chemistry's appendix A to the periodic table in the real registry", () => {
		expect(appendixHref('efnafraedi-2e', { letter: 'A' })).toBe('/efnafraedi-2e/lotukerfi/');
	});
});
