/**
 * Numbers in the periodic table, written as Icelandic writes them (2026-12-21).
 *
 * Icelandic uses a decimal comma. An element with no standard atomic weight shows the mass
 * number of its most stable known isotope in brackets, as CIAAW lists it: [98], not 98.00, and
 * with no unit after it, since a mass number counts nucleons. The value stays a number in the
 * data; only its display changes.
 */
import { describe, expect, it } from 'vitest';
import { formatAtomicMass, formatAtomicMassWithUnit, formatDecimal } from './elementFormat';
import { ELEMENTS, type Element } from '$lib/data/elements';

describe('formatDecimal', () => {
	it('writes a decimal comma', () => {
		expect(formatDecimal(2.2)).toBe('2,2');
	});

	it('rounds to the digits asked for', () => {
		expect(formatDecimal(1.008, 2)).toBe('1,01');
	});

	it('pads to the digits asked for', () => {
		expect(formatDecimal(1.008, 4)).toBe('1,0080');
	});

	it('leaves a whole number as it is', () => {
		expect(formatDecimal(2430)).toBe('2430');
	});

	it('writes a small density without an exponent', () => {
		expect(formatDecimal(0.00008988)).toBe('0,00008988');
	});
});

describe('formatAtomicMass', () => {
	it('brackets the mass number of an element with no standard weight', () => {
		expect(formatAtomicMass({ atomicMass: 98, noStandardWeight: true })).toBe('[98]');
	});

	it('brackets it whatever digits are asked for', () => {
		expect(formatAtomicMass({ atomicMass: 98, noStandardWeight: true }, 4)).toBe('[98]');
	});

	it('writes a standard weight with a decimal comma', () => {
		expect(formatAtomicMass({ atomicMass: 208.98 })).toBe('208,98');
	});

	it('rounds a standard weight to the digits asked for', () => {
		expect(formatAtomicMass({ atomicMass: 1.008 }, 2)).toBe('1,01');
	});
});

describe('formatAtomicMassWithUnit', () => {
	it('writes no unit after a mass number', () => {
		expect(formatAtomicMassWithUnit({ atomicMass: 98, noStandardWeight: true })).toBe('[98]');
	});

	it('writes a standard weight with its unit', () => {
		expect(formatAtomicMassWithUnit({ atomicMass: 1.008 })).toBe('1,008 u');
	});
});

describe('every number the table and its dialog show, for all 118 elements', () => {
	/** Each form the table shows: the cell (2 digits), the dialog header (as stored), the Atómmassi row, and the dialog's other rows */
	const shown = (e: Element) => [
		formatAtomicMass(e, 2),
		formatAtomicMass(e),
		formatAtomicMassWithUnit(e),
		...[e.electronegativity, e.meltingPoint, e.boilingPoint, e.density]
			.filter((v): v is number => v !== undefined)
			.map((v) => formatDecimal(v))
	];

	it('has no decimal point', () => {
		expect(ELEMENTS.flatMap(shown).filter((s) => s.includes('.'))).toEqual([]);
	});

	it('has no exponent', () => {
		expect(ELEMENTS.flatMap(shown).filter((s) => /e/i.test(s))).toEqual([]);
	});
});
