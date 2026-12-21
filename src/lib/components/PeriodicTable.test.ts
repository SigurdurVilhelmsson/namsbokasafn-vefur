/**
 * PeriodicTable: its numbers as Icelandic writes them (2026-12-21).
 *
 * A decimal comma in the table and the element dialog, and the mass number in brackets for an
 * element with no standard atomic weight ([98] for technetium, not 98.00). And the f-block series'
 * label, spelled from the official name of the element it is named for, wherever it shows. And the
 * search, which finds an element by a former name it never shows.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import PeriodicTable from './PeriodicTable.svelte';
import { CATEGORY_LABELS, ELEMENTS } from '$lib/data/elements';

let component: ReturnType<typeof mount> | null = null;

function render() {
	const target = document.body.appendChild(document.createElement('div'));
	component = mount(PeriodicTable, { target, props: { bookSlug: 'efnafraedi-2e' } });
	flushSync();
}

const cell = (n: number) => document.querySelector(`[data-atomic-number="${n}"]`) as HTMLButtonElement;

/** The mass a cell shows: its last line */
const cellMass = (n: number) => cell(n).lastElementChild?.textContent?.trim();

function open(n: number) {
	cell(n).click();
	flushSync();
}

/** The dialog row's value, by its label */
const row = (label: string) =>
	[...document.querySelectorAll('.pte-detail-row')]
		.find((r) => r.querySelector('dt')?.textContent?.trim() === label)
		?.querySelector('dd')
		?.textContent?.trim();

/** The mass under the symbol in the dialog's header */
const headerMass = () => document.querySelector('.pte-modal .text-3xl')?.nextElementSibling?.textContent?.trim();

afterEach(() => {
	if (component) unmount(component);
	component = null;
	document.body.replaceChildren();
});

describe('PeriodicTable, the cells', () => {
	it('show a standard weight with a decimal comma', () => {
		render();
		expect(cellMass(1)).toBe('1,01');
	});

	it('bracket the mass number of an element with no standard weight', () => {
		render();
		expect(cellMass(43)).toBe('[98]');
	});

	it('show no decimal point in any of the 118', () => {
		render();
		const masses = [...document.querySelectorAll('[data-atomic-number]')].map((c) => c.lastElementChild?.textContent ?? '');
		expect(masses.filter((m) => m.includes('.'))).toEqual([]);
	});
});

describe('PeriodicTable, the element dialog', () => {
	it("brackets technetium's mass in its header and its Atómmassi row, with no unit after a mass number", () => {
		render();
		open(43);
		expect({ header: headerMass(), mass: row('Atómmassi') }).toEqual({ header: '[98]', mass: '[98]' });
	});

	it("writes hydrogen's numbers with a decimal comma, its header's mass as stored", () => {
		render();
		open(1);
		expect({
			header: headerMass(),
			mass: row('Atómmassi'),
			electronegativity: row('Rafneikvæðni'),
			meltingPoint: row('Bræðslumark'),
			boilingPoint: row('Suðumark'),
			density: row('Eðlismassi')
		}).toEqual({
			header: '1,008',
			mass: '1,008 u',
			electronegativity: '2,2',
			meltingPoint: '14,01 K',
			boilingPoint: '20,28 K',
			density: '0,00008988 g/cm³'
		});
	});
});

describe("PeriodicTable, the f-block series' labels", () => {
	/** An element's name without an -íum or -um ending, as a series label begins */
	const stem = (n: number) =>
		(ELEMENTS.find((e) => e.atomicNumber === n)?.nameIs ?? '').replace(/(íum|um)$/, '');

	/** The label as the reader sees it: the legend's filter button, the dialog's badge, its Tegund row */
	function shown(n: number, category: 'lanthanide' | 'actinide') {
		render();
		const legend = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Allt')?.parentElement;
		const buttons = [...(legend?.querySelectorAll('button') ?? [])];
		const filter = buttons[1 + Object.keys(CATEGORY_LABELS).indexOf(category)]?.textContent?.trim() ?? '';
		open(n);
		const badge = document.getElementById('element-modal-title')?.parentElement?.querySelector('span')?.textContent?.trim() ?? '';
		const tegund = row('Tegund') ?? '';
		const s = stem(n);
		return { filter: filter.slice(0, s.length), badge: badge.slice(0, s.length), tegund: tegund.slice(0, s.length) };
	}

	it("spell the lanthanides from lanthanum's name", () => {
		const s = stem(57);
		expect(shown(57, 'lanthanide')).toEqual({ filter: s, badge: s, tegund: s });
	});

	it("spell the actinides from actinium's name", () => {
		const s = stem(89);
		expect(shown(89, 'actinide')).toEqual({ filter: s, badge: s, tegund: s });
	});
});

describe('PeriodicTable, the search', () => {
	function search(q: string) {
		const input = document.querySelector('input[aria-label="Leita að frumefni"]') as HTMLInputElement;
		input.value = q;
		input.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
	}

	/** The cells the search leaves unfaded */
	const found = () =>
		[...document.querySelectorAll<HTMLElement>('[data-atomic-number]')]
			.filter((c) => !c.className.includes('opacity-25'))
			.map((c) => Number(c.dataset.atomicNumber));

	it("finds lithium by its name (the control)", () => {
		render();
		search('liþíum');
		expect(found()).toEqual([3]);
	});

	it('finds lithium by its former name', () => {
		render();
		search('litíum');
		expect(found()).toEqual([3]);
	});

	it('never shows a former name, in text or in a label, with the search and the dialog open', () => {
		render();
		search('litíum');
		open(3);
		const formers = ELEMENTS.flatMap((e) => e.formerNamesIs ?? []);
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		const texts: string[] = [];
		for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n.nodeValue ?? '');
		for (const el of document.querySelectorAll('[aria-label], [title], [alt]'))
			texts.push(...['aria-label', 'title', 'alt'].map((a) => el.getAttribute(a) ?? ''));
		/** A whole word only: 'Astat' is inside 'Astatín', which is shown */
		const shownAsWord = (f: string) => texts.some((t) => new RegExp(`(^|[^\\p{L}])${f}([^\\p{L}]|$)`, 'u').test(t));
		/** The control: lithium's own name, which the dialog shows, is found the same way */
		const control = shownAsWord(ELEMENTS.find((e) => e.atomicNumber === 3)?.nameIs ?? '');
		expect({ any: formers.length > 0, control, shown: formers.filter(shownAsWord) }).toEqual({ any: true, control: true, shown: [] });
	});
});
