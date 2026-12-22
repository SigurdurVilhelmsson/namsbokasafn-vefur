/**
 * Which drawings in the text open in the lightbox (ruling of 2026-12-13, decision 18):
 * figureViewer's opensInViewer() opens a drawing drawn more than 100 px wide and more than 35 px
 * high, or one drawn narrower than its own picture when that picture is more than 100 px wide.
 * Before, a drawing had to be drawn more than 100 px high as well, and many chemical drawings the
 * book draws at OpenStax's size stopped opening on a phone.
 *
 * Four SVG pictures of known size are served inside a section's own content, so figureViewer
 * finds them when it mounts, as it finds the book's drawings: the zoom cursor is set then, and a
 * drawing put in the page afterwards would never get it. A section page is prerendered with its
 * content inlined as JSON and rendered in the browser, so the page is rewritten, and a content
 * fetch too, as pagination.spec.ts does.
 */

import { test, expect, type Page } from '@playwright/test';
import { sectionsContaining } from './helpers/content-fixtures';
import { seedSettings } from './helpers/seedSettings';

// A service worker would answer the page and its content before the routes below see them
test.use({ serviceWorkers: 'block' });

/** Reader URL of a module section, picked from the synced content */
const SECTION = sectionsContaining('<article class="cnx-module"', 1)[0];

interface Probe {
	id: string;
	/** The picture's own size */
	own: [number, number];
	/** The width it is drawn at; its height follows the picture's shape */
	drawn: number;
	opens: boolean;
}

const PROBES: Probe[] = [
	// A drawing 66 px high at its own size: under the old 100 px limit, over the new 35 px one
	{ id: 'probe-a', own: [156, 66], drawn: 156, opens: true },
	// A one-line formula at its own size
	{ id: 'probe-b', own: [156, 30], drawn: 156, opens: false },
	// A wide formula drawn at about a quarter of its own width, 11 px high
	{ id: 'probe-c', own: [625, 42], drawn: 162, opens: true },
	// Drawn smaller than its own picture, but that picture is an icon's size
	{ id: 'probe-d', own: [90, 30], drawn: 60, opens: false }
];

const drawnHeight = (p: Probe) => Math.round((p.drawn * p.own[1]) / p.own[0]);

/** A probe's alt text, which the lightbox names itself by */
const altOf = (p: Probe) => `Prófmynd ${p.id.slice(-1)}`;

/** An SVG picture of the given own size, as a data URI */
const svgOf = ([w, h]: [number, number]) =>
	'data:image/svg+xml,' +
	encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
			`<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" fill="white" stroke="black"/></svg>`
	);

/**
 * The probes, each in a plain div, as efni writes an image: with its drawn width and height. They
 * load eagerly (lazyImages leaves an image that names its loading alone), so none waits for a scroll.
 */
const PROBE_MARKUP =
	'<div class="viewer-probes">' +
	PROBES.map(
		(p) =>
			`<div><img id="${p.id}" src="${svgOf(p.own)}" alt="${altOf(p)}" ` +
			`width="${p.drawn}" height="${drawnHeight(p)}" loading="eager"></div>`
	).join('') +
	'</div>';

/** The opening tag of the section's article: the loader keeps the article alone */
const ARTICLE_OPEN = /<article\b[^>]*>/;

/** The content inlined in a prerendered section page: `<` is escaped inside it, so it holds no `</script>` */
const INLINED_SECTION =
	/(<script type="application\/json" data-sveltekit-fetched data-url="\/content\/[^"]+\/chapters\/[^"]+">)([\s\S]*?)(<\/script>)/g;

/** The section's HTML with the probes at the top of its article (the test counts them in the page) */
const withProbes = (html: string) => html.replace(ARTICLE_OPEN, (open) => open + PROBE_MARKUP);

/** Serve the section with the probes in its content, in the page and in a content fetch */
async function serveWithProbes(page: Page): Promise<void> {
	await page.route(/\/content\/[^/]+\/chapters\/.+\.html$/, async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, body: withProbes(await response.text()) });
	});
	await page.route(
		(url) => !/^\/(content|_app)\//.test(url.pathname) && !/\.[a-z0-9]+$/i.test(url.pathname),
		async (route) => {
			if (route.request().resourceType() !== 'document') return route.fallback();
			const response = await route.fetch();
			const body = (await response.text()).replace(
				INLINED_SECTION,
				(_match, start: string, json: string, end: string) => {
					const fetched = JSON.parse(json);
					fetched.body = withProbes(fetched.body);
					return start + JSON.stringify(fetched).replace(/</g, '\\u003C') + end;
				}
			);
			await route.fulfill({ response, body });
		}
	);
}

const lightbox = (page: Page) => page.locator('.figure-lightbox');

test.describe('A drawing in the text', () => {
	test.skip(!SECTION, 'No synced module section');

	for (const viewport of [
		{ width: 1280, height: 800 },
		{ width: 390, height: 844 }
	]) {
		test(`opens in the lightbox by its drawn and its own size, at ${viewport.width} px`, async ({
			page
		}) => {
			await page.setViewportSize(viewport);
			// Scrolled, so no pager hides a probe whatever E2E_READING_MODE seeds
			await seedSettings(page, { readingMode: 'scrolled' });
			await serveWithProbes(page);
			await page.goto(SECTION);
			const probes = page.locator('.reading-content .viewer-probes img');
			await expect(probes).toHaveCount(PROBES.length, { timeout: 15000 });

			// Each probe loaded, and is drawn at the size the case needs: a stylesheet that drew one
			// at another size would test a different rule
			await expect
				.poll(() => probes.evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).complete)))
				.toBe(true);
			for (const p of PROBES) {
				const measured = await page.locator(`#${p.id}`).evaluate((i: HTMLImageElement) => ({
					width: i.width,
					height: i.height,
					naturalWidth: i.naturalWidth
				}));
				expect(measured.naturalWidth, `${p.id}'s own width`).toBe(p.own[0]);
				expect(measured.width, `${p.id}'s drawn width`).toBe(p.drawn);
				expect(Math.abs(measured.height - drawnHeight(p)), `${p.id}'s drawn height`).toBeLessThanOrEqual(1);
			}

			// Soft from here, so a run names every probe that goes wrong, not only the first.
			// The cursor. app.css gives every image in the text the zoom cursor, so a drawing that
			// opens is checked for the cursor figureViewer puts on it, and one that does not for the
			// cursor a reader sees. (c) gets its cursor only once its own size is known.
			for (const p of PROBES.filter((p) => p.opens)) {
				await expect
					.soft(page.locator(`#${p.id}`), `${p.id}'s own cursor`)
					.toHaveAttribute('style', /(^|;)\s*cursor:\s*zoom-in\s*(;|$)/);
			}
			for (const p of PROBES.filter((p) => !p.opens)) {
				await expect.soft(page.locator(`#${p.id}`), `${p.id}'s cursor`).not.toHaveCSS('cursor', 'zoom-in');
			}

			// A click: those that stay closed first, then those that open, so the clicks are seen to
			// reach the viewer. The lightbox is made inside the click handler.
			for (const p of [...PROBES.filter((p) => !p.opens), ...PROBES.filter((p) => p.opens)]) {
				await page.locator(`#${p.id}`).click();
				if (p.opens) {
					await expect.soft(lightbox(page), `${p.id} opens`).toHaveAttribute('aria-label', `Mynd: ${altOf(p)}`);
					// On a white ground: much of the book's line art is transparent, and the backdrop is black
					await expect
						.soft(lightbox(page).locator('.figure-lightbox-image'), `${p.id}'s ground in the lightbox`)
						.toHaveCSS('background-color', 'rgb(255, 255, 255)');
					await page.keyboard.press('Escape');
					await expect(lightbox(page)).toHaveCount(0);
				} else {
					await expect.soft(lightbox(page), `${p.id} stays closed`).toHaveCount(0);
				}
			}
		});
	}
});
