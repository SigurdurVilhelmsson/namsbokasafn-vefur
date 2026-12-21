/**
 * figureViewer's public entry point (plan step S9.4, PED-03): in paged mode an in-text 'Mynd'
 * link opens the lightbox over the current page instead of turning to the figure's page.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { figureViewer, openFigure, opensInViewer } from './figureViewer';

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');

function figure(): { root: HTMLElement; img: HTMLImageElement; link: HTMLAnchorElement } {
	const root = document.body.appendChild(document.createElement('div'));
	root.innerHTML =
		'<p><a href="#fig">Mynd 1.2</a></p>' +
		'<figure id="fig"><img src="/x.png" alt="Gullgerðarmenn"><figcaption>Mynd 1.2 Gullgerð.</figcaption></figure>';
	return { root, img: root.querySelector('img')!, link: root.querySelector('a')! };
}

afterEach(() => {
	document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
	document.body.innerHTML = '';
});

describe('openFigure', () => {
	it('opens the lightbox on the image, with its caption', () => {
		const { img } = figure();
		openFigure(img);
		expect(dialog()?.querySelector('img')?.getAttribute('src')).toMatch(/\/x\.png$/);
		expect(dialog()?.textContent).toContain('Mynd 1.2 Gullgerð.');
	});

	it("opened from a link, puts focus on 'Loka', and Escape gives it back to the link", () => {
		const { img, link } = figure();
		link.focus();
		openFigure(img, link);
		expect(document.activeElement?.getAttribute('aria-label')).toBe('Loka');
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		expect(dialog()).toBeNull();
		expect(document.activeElement).toBe(link);
	});

	it("uses the lightbox of the figureViewer around the image, which its destroy closes", () => {
		const { root, img } = figure();
		const action = figureViewer(root);
		openFigure(img);
		expect(dialog()).not.toBeNull();
		action.destroy();
		expect(dialog()).toBeNull();
	});
});

describe('opensInViewer', () => {
	// [drawn width, drawn height, own width]
	it.each([
		['drawn 101 x 36 opens by its drawn size', 101, 36, 101, true],
		['drawn 101 x 35 is too low to open by its drawn size', 101, 35, 101, false],
		['drawn 100 x 200 is too narrow to open by its drawn size', 100, 200, 100, false],
		['own 625, drawn 162 x 11, opens: it is drawn smaller than its own picture', 162, 11, 625, true],
		['own 101, drawn 60 x 20, opens: its own picture is wider than 100 px', 60, 20, 101, true],
		['own 100, drawn 60 x 20, stays closed: its own picture is no wider than 100 px', 60, 20, 100, false],
		['own 156, drawn 154 x 30, opens: 2 px under its own width', 154, 30, 156, true],
		['own 156, drawn 155 x 30, stays closed: within 1 px of its own width', 155, 30, 156, false],
		['not loaded (own 0), drawn 101 x 36, opens by its drawn size', 101, 36, 0, true],
		['not loaded (own 0), drawn 162 x 11, stays closed until it loads', 162, 11, 0, false]
	])('%s', (_name, width, height, naturalWidth, opens) => {
		expect(opensInViewer({ width, height, naturalWidth })).toBe(opens);
	});
});

describe('figureViewer', () => {
	/** jsdom lays nothing out, so an image gets the sizes a browser would report */
	function sized(
		img: HTMLImageElement,
		sizes: { width: number; height: number; naturalWidth: number; complete?: boolean }
	): HTMLImageElement {
		for (const [key, value] of Object.entries({ complete: true, ...sizes })) {
			Object.defineProperty(img, key, { value, configurable: true });
		}
		return img;
	}

	/** Two drawings of the same drawn size, 162 x 11: one smaller than its own picture, one not */
	function drawings(): { root: HTMLElement; opens: HTMLImageElement; stays: HTMLImageElement } {
		const root = document.body.appendChild(document.createElement('div'));
		root.innerHTML = '<p><img src="/opens.svg" alt="A"> <img src="/stays.svg" alt="B"></p>';
		const [opens, stays] = Array.from(root.querySelectorAll('img'));
		sized(opens, { width: 162, height: 11, naturalWidth: 625 });
		sized(stays, { width: 162, height: 11, naturalWidth: 162 });
		return { root, opens, stays };
	}

	// app.css gives every image in the text the zoom cursor, so one that does not open inherits its own
	it('gives the zoom cursor to the drawing that opens, and its parent\'s to the one that does not', () => {
		const { root, opens, stays } = drawings();
		figureViewer(root);
		expect([opens.style.cursor, stays.style.cursor]).toEqual(['zoom-in', 'inherit']);
	});

	it('opens the lightbox on a click on the drawing that opens', () => {
		const { root, opens } = drawings();
		figureViewer(root);
		opens.click();
		expect(dialog()?.querySelector('img')?.getAttribute('src')).toMatch(/\/opens\.svg$/);
	});

	it('leaves a click on the drawing that does not open alone', () => {
		const { root, stays } = drawings();
		figureViewer(root);
		stays.click();
		expect(dialog()).toBeNull();
	});

	it('looks at a drawing again when it loads, and gives it the cursor then', () => {
		const root = document.body.appendChild(document.createElement('div'));
		root.innerHTML = '<p><img src="/late.svg" alt="C"></p>';
		const img = sized(root.querySelector('img')!, { width: 162, height: 11, naturalWidth: 0, complete: false });
		figureViewer(root);
		const before = img.style.cursor;
		sized(img, { width: 162, height: 11, naturalWidth: 625 });
		img.dispatchEvent(new Event('load'));
		expect([before, img.style.cursor]).toEqual(['inherit', 'zoom-in']);
	});

	it('stops looking at drawings that load after its destroy', () => {
		const root = document.body.appendChild(document.createElement('div'));
		root.innerHTML = '<p><img src="/late.svg" alt="C"></p>';
		const img = sized(root.querySelector('img')!, { width: 162, height: 11, naturalWidth: 0, complete: false });
		figureViewer(root).destroy();
		sized(img, { width: 162, height: 11, naturalWidth: 625 });
		img.dispatchEvent(new Event('load'));
		expect(img.style.cursor).toBe('inherit');
	});
});
