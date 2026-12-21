import { describe, it, expect } from 'vitest';
import type { BookConfig } from '$lib/types/book';
import { periodicTableCanonical } from './periodicTableHead';

const book = (slug: string, periodicTable?: boolean) =>
	({ slug, features: { flashcards: true, exercises: true, periodicTable } }) as BookConfig;

describe('periodicTableCanonical', () => {
	it('makes a book that declares the table its own canonical', () => {
		const registry = [book('efni', true), book('liffraedi')];
		expect(periodicTableCanonical('efni', registry)).toBe('https://namsbokasafn.is/efni/lotukerfi/');
	});

	it("points a book without the table at the declaring book's page", () => {
		const registry = [book('liffraedi'), book('efni', true)];
		expect(periodicTableCanonical('liffraedi', registry)).toBe('https://namsbokasafn.is/efni/lotukerfi/');
	});

	// Two books that both declare it are both in the sitemap, so neither may point away
	it('keeps a second declaring book its own canonical', () => {
		const registry = [book('efni', true), book('edlis', true)];
		expect(periodicTableCanonical('edlis', registry)).toBe('https://namsbokasafn.is/edlis/lotukerfi/');
	});

	it('falls back to the page itself when no book declares the table', () => {
		const registry = [book('liffraedi'), book('orveru')];
		expect(periodicTableCanonical('orveru', registry)).toBe('https://namsbokasafn.is/orveru/lotukerfi/');
	});

	// The registry as it stands: biology, microbiology and physics render chemistry's table
	it("points biology's page at chemistry's in the real registry", () => {
		expect(periodicTableCanonical('liffraedi-2e')).toBe('https://namsbokasafn.is/efnafraedi-2e/lotukerfi/');
	});
});
