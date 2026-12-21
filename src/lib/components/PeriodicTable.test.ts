/**
 * PeriodicTable: its numbers as Icelandic writes them (2026-12-21).
 *
 * A decimal comma in the table and the element dialog, and the mass number in brackets for an
 * element with no standard atomic weight ([98] for technetium, not 98.00).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import PeriodicTable from './PeriodicTable.svelte';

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
	it("brackets technetium's mass in its header and its Atómmassi row", () => {
		render();
		open(43);
		expect({ header: headerMass(), mass: row('Atómmassi') }).toEqual({ header: '[98]', mass: '[98] u' });
	});

	it("writes hydrogen's numbers with a decimal comma", () => {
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
			header: '1,0080',
			mass: '1,008 u',
			electronegativity: '2,2',
			meltingPoint: '14,01 K',
			boilingPoint: '20,28 K',
			density: '0,00008988 g/cm³'
		});
	});
});
