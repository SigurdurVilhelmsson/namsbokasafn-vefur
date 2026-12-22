/**
 * The element data behind the periodic table (2026-12-21).
 *
 * Which elements have no standard atomic weight is written into the data as a flag, never
 * read off a mass that happens to be whole. Their masses stay numbers, each a mass number CIAAW
 * lists for that element (a dated copy beside this file).
 *
 * A former name, from before the names followed the official list, is kept for the table's
 * search and never shown.
 *
 * A series of the f-block is named for its first element, so its label is spelled from that
 * element's official name, which is checked against the dated list below: lanthanum is Lanþan,
 * so the lanthanides are Lanþaníðar. A later change of that name moves the label with it.
 */
import { describe, expect, it } from 'vitest';
import { CATEGORY_LABELS, ELEMENTS } from './elements';
import officialNames from './element-names.visindavefur-89909.json';
import massNumbers from './mass-numbers.ciaaw-nubase2026.json';

/** No standard atomic weight: technetium, promethium, polonium to actinium, neptunium to oganesson */
const NO_STANDARD_WEIGHT = [
	43, 61, 84, 85, 86, 87, 88, 89, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106,
	107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118
];

const byNumber = (n: number) => ELEMENTS.find((e) => e.atomicNumber === n);

describe('the elements with no standard atomic weight', () => {
	it('are exactly the 34 flagged', () => {
		expect(ELEMENTS.filter((e) => e.noStandardWeight).map((e) => e.atomicNumber)).toEqual(NO_STANDARD_WEIGHT);
	});

	it('do not include bismuth, thorium, protactinium or uranium, which have one', () => {
		expect([83, 90, 91, 92].filter((n) => byNumber(n)?.noStandardWeight)).toEqual([]);
	});

	it('each store a whole mass number', () => {
		expect(ELEMENTS.filter((e) => e.noStandardWeight && !Number.isInteger(e.atomicMass))).toEqual([]);
	});
});

describe("the elements' Icelandic names", () => {
	it('are the 118, numbered 1 to 118', () => {
		expect(ELEMENTS.map((e) => e.atomicNumber)).toEqual(officialNames.elements.map((e) => e.n));
	});

	it('are each a name the Vísindavefur 89909 list gives (updated 2026-11-18)', () => {
		const official = new Map(officialNames.elements.map((e) => [e.n, e.official]));
		const off = ELEMENTS.filter(
			(e) => !official.get(e.atomicNumber)?.includes(e.nameIs.normalize('NFC').toLowerCase())
		).map((e) => `${e.atomicNumber} ${e.nameIs}`);
		expect(off).toEqual([]);
	});
});

/** An element's name without an -íum or -um ending, as a series label begins: Aktíníum, Aktíníðar */
const stem = (n: number) => (byNumber(n)?.nameIs ?? '').normalize('NFC').replace(/(íum|um)$/, '');

describe("the f-block series' labels", () => {
	it('are each spelled from the official name of the element the series is named for', () => {
		const lanthanides = stem(57);
		const actinides = stem(89);
		expect({
			lanthanide: CATEGORY_LABELS.lanthanide.normalize('NFC').slice(0, lanthanides.length),
			actinide: CATEGORY_LABELS.actinide.normalize('NFC').slice(0, actinides.length)
		}).toEqual({ lanthanide: lanthanides, actinide: actinides });
	});
});

describe('the bracketed mass numbers, against CIAAW (2026 NUBASE, fetched 2026-12-21)', () => {
	const listed = new Map(massNumbers.elements.map((e) => [e.n, e.isotopes.map((i) => i.massNumber)]));

	it('are shown for exactly the elements CIAAW lists', () => {
		expect(ELEMENTS.filter((e) => e.noStandardWeight).map((e) => e.atomicNumber)).toEqual([...listed.keys()]);
	});

	it('are each a mass number CIAAW lists for that element', () => {
		const off = ELEMENTS.filter((e) => e.noStandardWeight && !listed.get(e.atomicNumber)?.includes(e.atomicMass)).map(
			(e) => `${e.atomicNumber} ${e.symbol} ${e.atomicMass} (CIAAW: ${listed.get(e.atomicNumber)?.join(', ')})`
		);
		expect(off).toEqual([]);
	});
});

/** The names changed on 2026-12-21 to follow the Vísindavefur 89909 list, as they read before: a dated record */
const RENAMED_2026_12_21 = [
	[3, 'Litíum'],
	[40, 'Sirkón'],
	[44, 'Rúteníum'],
	[51, 'Antímón'],
	[52, 'Tellúríum'],
	[57, 'Lantan'],
	[59, 'Praseódým'],
	[60, 'Neódým'],
	[61, 'Prómetíum'],
	[81, 'Tallíum'],
	[84, 'Pólóníum'],
	[85, 'Astat'],
	[91, 'Prótaktín'],
	[103, 'Lárensíum'],
	[112, 'Kópernísíum'],
	[113, 'Níhóníum'],
	[114, 'Flerovíum'],
	[116, 'Livermóríum'],
	[118, 'Oganessón']
];

describe("the elements' former names", () => {
	it('are each name changed on 2026-12-21, as it read before', () => {
		expect(ELEMENTS.filter((e) => e.formerNamesIs).map((e) => [e.atomicNumber, ...(e.formerNamesIs ?? [])])).toEqual(
			RENAMED_2026_12_21
		);
	});

	it('are none of them a name the official list gives that element', () => {
		const official = new Map(officialNames.elements.map((e) => [e.n, e.official]));
		const clash = ELEMENTS.flatMap((e) =>
			(e.formerNamesIs ?? [])
				.filter((f) => official.get(e.atomicNumber)?.includes(f.normalize('NFC').toLowerCase()))
				.map((f) => `${e.atomicNumber} ${f}`)
		);
		expect(clash).toEqual([]);
	});
});
