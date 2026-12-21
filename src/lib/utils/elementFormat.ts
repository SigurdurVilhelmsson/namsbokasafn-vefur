/**
 * Numbers in the periodic table, written as Icelandic writes them: a decimal comma, and the
 * mass number in brackets for an element with no standard atomic weight ([98], as the
 * book's own Appendix A prints it).
 *
 * No Intl or toLocaleString: toFixed and String give the same digits in Node and in every
 * browser, so a page rendered on the server reads the same once it hydrates.
 */
import type { Element } from '$lib/data/elements';

/** `value` with a decimal comma, rounded or padded to `digits` places when they are given */
export function formatDecimal(value: number, digits?: number): string {
	return (digits === undefined ? String(value) : value.toFixed(digits)).replace('.', ',');
}

/** An element's atomic mass for display: `[mass number]` when it has no standard weight */
export function formatAtomicMass(element: Pick<Element, 'atomicMass' | 'noStandardWeight'>, digits?: number): string {
	return element.noStandardWeight ? `[${element.atomicMass}]` : formatDecimal(element.atomicMass, digits);
}
