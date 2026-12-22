/**
 * Svelte action for image lightbox functionality
 * Enhances all images in markdown content with zoom/lightbox capability
 */

import { escapeHtml } from '$lib/utils/html';

interface FigureViewerState {
	lightbox: HTMLDivElement | null;
	currentImage: HTMLImageElement | null;
	zoom: number;
	pan: { x: number; y: number };
	isDragging: boolean;
	dragStart: { x: number; y: number };
	/** Distance between two fingers at pinch start */
	pinchStartDistance: number;
	/** Zoom level when pinch gesture started */
	pinchStartZoom: number;
	/** Timestamp of last tap for double-tap detection */
	lastTapTime: number;
	/** The link that opened the lightbox through openFigure(): focus goes back to it on close */
	opener?: HTMLElement | null;
}

function newState(): FigureViewerState {
	return {
		lightbox: null,
		currentImage: null,
		zoom: 1,
		pan: { x: 0, y: 0 },
		isDragging: false,
		dragStart: { x: 0, y: 0 },
		pinchStartDistance: 0,
		pinchStartZoom: 1,
		lastTapTime: 0
	};
}

/** Each figureViewer's state, by the node it is on, so openFigure() reaches the right one */
const viewers = new WeakMap<HTMLElement, FigureViewerState>();

/**
 * Creates and shows the lightbox for an image
 */
function showLightbox(img: HTMLImageElement, state: FigureViewerState): void {
	// Get image info
	const src = img.src;
	const alt = img.alt || '';
	const figcaption = img.closest('figure')?.querySelector('figcaption')?.textContent || '';

	// Reset state
	state.zoom = 1;
	state.pan = { x: 0, y: 0 };
	state.isDragging = false;
	state.pinchStartDistance = 0;
	state.pinchStartZoom = 1;
	state.lastTapTime = 0;
	state.currentImage = img;

	// Create lightbox
	const lightbox = document.createElement('div');
	lightbox.className = 'figure-lightbox';
	lightbox.setAttribute('role', 'dialog');
	lightbox.setAttribute('aria-modal', 'true');
	lightbox.setAttribute('aria-label', `Mynd: ${escapeHtml(alt)}`);

	const escapedSrc = escapeHtml(src);
	const escapedAlt = escapeHtml(alt);
	const escapedCaption = escapeHtml(figcaption);

	lightbox.innerHTML = `
		<div class="figure-lightbox-toolbar">
			<div class="figure-lightbox-controls">
				<button class="figure-lightbox-btn" data-action="zoom-out" aria-label="Minnka" title="Minnka (-)">
					<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7" />
					</svg>
				</button>
				<span class="figure-lightbox-zoom-level">100%</span>
				<button class="figure-lightbox-btn" data-action="zoom-in" aria-label="Staekka" title="Staekka (+)">
					<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
					</svg>
				</button>
				<button class="figure-lightbox-btn" data-action="reset" aria-label="Endurstilla" title="Endurstilla (0)">
					<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
					</svg>
				</button>
				<span class="figure-lightbox-divider"></span>
				<button class="figure-lightbox-btn" data-action="download" aria-label="Saekja" title="Saekja">
					<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
					</svg>
				</button>
				<span class="figure-lightbox-divider"></span>
				<button class="figure-lightbox-btn" data-action="close" aria-label="Loka" title="Loka (Esc)">
					<svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
					</svg>
				</button>
			</div>
		</div>
		<div class="figure-lightbox-container">
			<img class="figure-lightbox-image" src="${escapedSrc}" alt="${escapedAlt}" draggable="false" />
		</div>
		${escapedCaption || escapedAlt ? `<div class="figure-lightbox-caption">${escapedCaption || escapedAlt}</div>` : ''}
	`;

	// Add to DOM
	document.body.appendChild(lightbox);
	document.body.style.overflow = 'hidden';
	state.lightbox = lightbox;

	// Get elements
	const lightboxImage = lightbox.querySelector('.figure-lightbox-image') as HTMLImageElement;
	const zoomLevel = lightbox.querySelector('.figure-lightbox-zoom-level') as HTMLSpanElement;
	const container = lightbox.querySelector('.figure-lightbox-container') as HTMLDivElement;

	// Update zoom display
	function updateZoomDisplay() {
		zoomLevel.textContent = `${Math.round(state.zoom * 100)}%`;
		lightboxImage.style.transform = `scale(${state.zoom}) translate(${state.pan.x / state.zoom}px, ${state.pan.y / state.zoom}px)`;
		container.style.cursor = state.zoom > 1 ? (state.isDragging ? 'grabbing' : 'grab') : 'default';
	}

	// Zoom handlers
	function zoomIn() {
		state.zoom = Math.min(state.zoom + 0.25, 4);
		updateZoomDisplay();
	}

	function zoomOut() {
		state.zoom = Math.max(state.zoom - 0.25, 0.5);
		if (state.zoom === 1) {
			state.pan = { x: 0, y: 0 };
		}
		updateZoomDisplay();
	}

	function resetZoom() {
		state.zoom = 1;
		state.pan = { x: 0, y: 0 };
		updateZoomDisplay();
	}

	function download() {
		const link = document.createElement('a');
		link.href = src;
		link.download = alt || 'image';
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
	}

	// Event handlers
	function handleClick(e: MouseEvent) {
		const target = e.target as HTMLElement;
		const action = target.closest('[data-action]')?.getAttribute('data-action');

		switch (action) {
			case 'zoom-in':
				zoomIn();
				break;
			case 'zoom-out':
				zoomOut();
				break;
			case 'reset':
				resetZoom();
				break;
			case 'download':
				download();
				break;
			case 'close':
				closeLightbox(state);
				break;
		}

		// Close on backdrop click
		if (target === lightbox || target === container) {
			closeLightbox(state);
		}
	}

	function handleWheel(e: WheelEvent) {
		e.preventDefault();
		const delta = e.deltaY > 0 ? -0.1 : 0.1;
		state.zoom = Math.max(0.5, Math.min(4, state.zoom + delta));
		if (state.zoom === 1) {
			state.pan = { x: 0, y: 0 };
		}
		updateZoomDisplay();
	}

	function handleMouseDown(e: MouseEvent) {
		if (state.zoom > 1 && e.target === lightboxImage) {
			state.isDragging = true;
			state.dragStart = { x: e.clientX - state.pan.x, y: e.clientY - state.pan.y };
			updateZoomDisplay();
		}
	}

	function handleMouseMove(e: MouseEvent) {
		if (state.isDragging) {
			state.pan = {
				x: e.clientX - state.dragStart.x,
				y: e.clientY - state.dragStart.y
			};
			updateZoomDisplay();
		}
	}

	function handleMouseUp() {
		state.isDragging = false;
		updateZoomDisplay();
	}

	// Touch event handlers for mobile
	function getTouchDistance(touches: TouchList): number {
		const dx = touches[0].clientX - touches[1].clientX;
		const dy = touches[0].clientY - touches[1].clientY;
		return Math.sqrt(dx * dx + dy * dy);
	}

	function handleTouchStart(e: TouchEvent) {
		if (e.touches.length === 2) {
			// Pinch-to-zoom start
			e.preventDefault();
			state.isDragging = false;
			state.pinchStartDistance = getTouchDistance(e.touches);
			state.pinchStartZoom = state.zoom;
		} else if (e.touches.length === 1) {
			// Double-tap detection
			const now = Date.now();
			if (now - state.lastTapTime < 300) {
				// Double-tap: toggle between 1x and 2x zoom
				e.preventDefault();
				if (state.zoom > 1) {
					resetZoom();
				} else {
					state.zoom = 2;
					updateZoomDisplay();
				}
				state.lastTapTime = 0;
				return;
			}
			state.lastTapTime = now;

			// Single-finger drag start (only when zoomed in)
			if (state.zoom > 1) {
				state.isDragging = true;
				state.dragStart = {
					x: e.touches[0].clientX - state.pan.x,
					y: e.touches[0].clientY - state.pan.y
				};
				updateZoomDisplay();
			}
		}
	}

	function handleTouchMove(e: TouchEvent) {
		if (e.touches.length === 2 && state.pinchStartDistance > 0) {
			// Pinch-to-zoom
			e.preventDefault();
			const currentDistance = getTouchDistance(e.touches);
			const scale = currentDistance / state.pinchStartDistance;
			state.zoom = Math.max(0.5, Math.min(4, state.pinchStartZoom * scale));
			if (state.zoom <= 1) {
				state.pan = { x: 0, y: 0 };
			}
			updateZoomDisplay();
		} else if (e.touches.length === 1 && state.isDragging) {
			// Single-finger pan
			e.preventDefault();
			state.pan = {
				x: e.touches[0].clientX - state.dragStart.x,
				y: e.touches[0].clientY - state.dragStart.y
			};
			updateZoomDisplay();
		}
	}

	function handleTouchEnd(e: TouchEvent) {
		if (e.touches.length < 2) {
			state.pinchStartDistance = 0;
		}
		if (e.touches.length === 0) {
			state.isDragging = false;
			updateZoomDisplay();
		}
	}

	function handleKeyDown(e: KeyboardEvent) {
		switch (e.key) {
			case 'Escape':
				closeLightbox(state);
				break;
			case '+':
			case '=':
				zoomIn();
				break;
			case '-':
				zoomOut();
				break;
			case '0':
				resetZoom();
				break;
		}
	}

	// Attach event listeners
	lightbox.addEventListener('click', handleClick);
	container.addEventListener('wheel', handleWheel, { passive: false });
	container.addEventListener('mousedown', handleMouseDown);
	container.addEventListener('mousemove', handleMouseMove);
	container.addEventListener('mouseup', handleMouseUp);
	container.addEventListener('mouseleave', handleMouseUp);
	container.addEventListener('touchstart', handleTouchStart, { passive: false });
	container.addEventListener('touchmove', handleTouchMove, { passive: false });
	container.addEventListener('touchend', handleTouchEnd);
	document.addEventListener('keydown', handleKeyDown);

	// Store cleanup function
	(lightbox as HTMLDivElement & { cleanup?: () => void }).cleanup = () => {
		lightbox.removeEventListener('click', handleClick);
		container.removeEventListener('wheel', handleWheel);
		container.removeEventListener('mousedown', handleMouseDown);
		container.removeEventListener('mousemove', handleMouseMove);
		container.removeEventListener('mouseup', handleMouseUp);
		container.removeEventListener('mouseleave', handleMouseUp);
		container.removeEventListener('touchstart', handleTouchStart);
		container.removeEventListener('touchmove', handleTouchMove);
		container.removeEventListener('touchend', handleTouchEnd);
		document.removeEventListener('keydown', handleKeyDown);
	};
}

/**
 * Closes the lightbox
 */
function closeLightbox(state: FigureViewerState): void {
	if (state.lightbox) {
		const cleanup = (state.lightbox as HTMLDivElement & { cleanup?: () => void }).cleanup;
		if (cleanup) cleanup();
		state.lightbox.remove();
		state.lightbox = null;
		document.body.style.overflow = '';
		// Back to the link that opened it, without moving the page (S9.4)
		if (state.opener?.isConnected) state.opener.focus({ preventScroll: true });
		state.opener = null;
	}
}

/**
 * Opens the lightbox on a figure's image from outside the action (plan step S9.4, PED-03): in
 * paged mode an in-text 'Mynd' link opens the figure over the current page instead of turning
 * to its page. It uses the figureViewer around the image, so that action's destroy closes it.
 * Given the link, focus moves to 'Loka' and back to the link on close: a keyboard reader who
 * followed the link is now in a dialog.
 */
export function openFigure(img: HTMLImageElement, opener?: HTMLElement): void {
	let state: FigureViewerState | undefined;
	for (let el = img.parentElement; el && !state; el = el.parentElement) state = viewers.get(el);
	state ??= newState();
	closeLightbox(state);
	showLightbox(img, state);
	if (opener) {
		state.opener = opener;
		state.lightbox?.querySelector<HTMLElement>('[data-action="close"]')?.focus();
	}
}

/**
 * Whether a drawing in the text opens in the lightbox: when it is drawn more than 100 px wide
 * and more than 35 px high, or when it is drawn narrower than its own picture (by more than
 * 1 px) and that picture is more than 100 px wide.
 *
 * The drawn-size gate keeps small icons out. The book draws its chemical drawings and formulas
 * at their own size or at OpenStax's smaller size, many of them under 100 px high, so the height
 * limit is 35 px, and a drawing shown smaller than its own picture opens at any height, because
 * the lightbox shows it larger. The 100 px floor on the picture's own width keeps small icons
 * out of that second rule. One-line formulas drawn at their own size stay in the text.
 *
 * It reads what a browser reports: `width` and `height` are the drawn size, `naturalWidth` the
 * picture's own width, which is 0 until the picture has loaded, so until then only the drawn
 * size counts.
 */
export function opensInViewer({
	width,
	height,
	naturalWidth
}: {
	width: number;
	height: number;
	naturalWidth: number;
}): boolean {
	return (width > 100 && height > 35) || (naturalWidth > 100 && width < naturalWidth - 1);
}

/**
 * The zoom cursor on a drawing that opens in the lightbox. app.css gives every image in the text
 * the zoom cursor, so one that does not open takes its parent's cursor instead (a link's, in a link).
 */
function markZoomable(img: HTMLImageElement): void {
	img.style.cursor = opensInViewer(img) ? 'zoom-in' : 'inherit';
}

/**
 * Svelte action for figure viewer
 * Attach to a container element to enable lightbox on all images within
 */
export function figureViewer(node: HTMLElement) {
	const state = newState();
	viewers.set(node, state);

	function handleClick(event: Event) {
		const target = event.target as HTMLElement;

		// Check if clicked on an image
		if (target.tagName === 'IMG') {
			const img = target as HTMLImageElement;
			// Small icons and one-line formulas stay in the text
			if (opensInViewer(img)) {
				event.preventDefault();
				showLightbox(img, state);
			}
		}
	}

	// The zoom cursor on each drawing that opens. A picture that has not loaded yet has no own
	// size (and, without width and height attributes, no drawn size), so it is looked at again
	// when it loads.
	const loads = new AbortController();
	node.querySelectorAll('img').forEach((img) => {
		markZoomable(img);
		if (!img.complete) {
			img.addEventListener('load', () => markZoomable(img), { once: true, signal: loads.signal });
		}
	});

	node.addEventListener('click', handleClick);

	return {
		destroy() {
			node.removeEventListener('click', handleClick);
			loads.abort();
			viewers.delete(node);
			closeLightbox(state);
		}
	};
}
