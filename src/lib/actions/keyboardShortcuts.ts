/**
 * Keyboard Shortcuts Svelte Action
 * Handles multi-key sequences (like "g h") and single-key shortcuts
 */

import { goto } from '$app/navigation';
import { settings, DEFAULT_SHORTCUTS, type ShortcutAction } from '$lib/stores/settings';
import { pagePath } from '$lib/utils/pagePath';

// =============================================================================
// TYPES
// =============================================================================

export interface KeyboardShortcut {
	action: ShortcutAction;
	key: string;
	defaultKey: string;
	description: string;
	descriptionIs: string;
	category: 'navigation' | 'reading' | 'study' | 'general';
	isCustomized: boolean;
}

export interface KeyboardShortcutsOptions {
	enabled?: boolean;
	bookSlug?: string;
	onToggleFocusMode?: () => void;
	onOpenSearch?: () => void;
	onOpenShortcuts?: () => void;
	onCloseModal?: () => void;
}

// =============================================================================
// SHORTCUT METADATA
// =============================================================================

const SHORTCUT_METADATA: Record<
	ShortcutAction,
	{
		description: string;
		descriptionIs: string;
		category: 'navigation' | 'reading' | 'study' | 'general';
	}
> = {
	prevSection: {
		description: 'Previous section',
		descriptionIs: 'Fyrri kafli',
		category: 'navigation'
	},
	nextSection: {
		description: 'Next section',
		descriptionIs: 'Næsti kafli',
		category: 'navigation'
	},
	goHome: {
		description: 'Go home (book overview)',
		descriptionIs: 'Fara á forsíðu bókar',
		category: 'navigation'
	},
	goFlashcards: {
		description: 'Go to flashcards',
		descriptionIs: 'Fara í minnisspjöld',
		category: 'navigation'
	},
	goGlossary: {
		description: 'Go to glossary',
		descriptionIs: 'Fara í orðabók',
		category: 'navigation'
	},
	toggleSidebar: {
		description: 'Toggle sidebar',
		descriptionIs: 'Opna/loka hliðarslá',
		category: 'reading'
	},
	toggleFocusMode: {
		description: 'Toggle focus mode',
		descriptionIs: 'Einbeitingarhamur',
		category: 'reading'
	},
	toggleTheme: {
		description: 'Toggle theme (light/dark)',
		descriptionIs: 'Skipta um þema',
		category: 'reading'
	},
	openSearch: {
		description: 'Open search',
		descriptionIs: 'Opna leit',
		category: 'general'
	},
	showShortcuts: {
		description: 'Show keyboard shortcuts',
		descriptionIs: 'Sýna flýtilykla',
		category: 'general'
	},
	closeModal: {
		description: 'Close modal/menu',
		descriptionIs: 'Loka glugga',
		category: 'general'
	}
};

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * One rule for "a key typed here belongs to the field", read by the global shortcuts and
 * by the pager's keyAction (KeyContext.typing; plan step S8.4, register CODE-18).
 *
 * Any <input> counts, a checkbox or radio too: a radio group and a range slider use the
 * arrows, and Space toggles a checkbox, so neither the section shortcuts nor the pager may
 * take those keys from it. Editable content counts by the nearest valid contenteditable
 * value, in any letter case: "", "true" and "plaintext-only" do, so an element inside an
 * editable host does, and a contenteditable="false" island does not. Any other value is
 * invalid and inherits, as the HTML spec says, so the search goes on to the next ancestor
 * with the attribute. That is what isContentEditable computes in a browser; jsdom does not
 * implement isContentEditable, so the rule is written out.
 */
const EDITABLE_VALUES = new Set(['', 'true', 'plaintext-only']);

export function isTyping(el: Element | null = document.activeElement): boolean {
	if (!el) return false;
	if (el.matches('input, textarea, select')) return true;
	for (let host = el.closest('[contenteditable]'); host; host = host.parentElement?.closest('[contenteditable]') ?? null) {
		const value = host.getAttribute('contenteditable')!.toLowerCase();
		if (value === 'false') return false;
		if (EDITABLE_VALUES.has(value)) return true;
	}
	return false;
}

/**
 * True when a key belongs to something on the page rather than to a global
 * shortcut: an open dialog (the figure lightbox included), a text selection
 * being extended with Shift+arrow, or a focused box that scrolls sideways
 * (a wide table, a long equation). Exported for the paged reader, whose page
 * turns use the same keys.
 */
export function keyBelongsElsewhere(event: KeyboardEvent): boolean {
	const dialogOpen = Array.from(document.querySelectorAll('[aria-modal="true"]')).some(
		(el) => el.getClientRects().length > 0
	);
	if (dialogOpen) return true;

	const arrow = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
	if (!arrow) return false;
	if (event.shiftKey) return true;
	for (let el = document.activeElement; el && el !== document.body; el = el.parentElement) {
		if (scrollsSideways(el)) return true;
	}
	return false;
}

/**
 * True for a box that scrolls sideways and is wider inside than out: a wide table or a long
 * equation. The paged reader leaves an arrow pressed, or a swipe begun, inside one to the box
 * (S9.1, CODE-09).
 */
export function scrollsSideways(el: Element): boolean {
	const overflowX = getComputedStyle(el).overflowX;
	return (overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth;
}

/** Keys the paged reader turns pages with (PagedReaderControls). */
const PAGE_TURN_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', ' ']);

/**
 * Go to the previous or next section by clicking the section nav link (`data-nav` on
 * NavigationButtons). Returns false, so the key keeps its default, when there is no such
 * link, when it is disabled, or when the section is paged ([data-paged-section]) and
 * `key` is one the pager turns pages with, unless the pager is at its end and the
 * direction is 'next'.
 */
function navigatePrevNext(direction: 'prev' | 'next', key: string): boolean {
	// A paged section turns pages with these keys; leave them to it. Keyed on
	// the section page's mark, present from mount, not on the page controls:
	// those render only once images and fonts are in, and in that gap → skipped
	// a section. A shortcut rebound to another key still works. Once the pager is
	// on its last page and has finished the section (the mark reads 'end', the
	// state that disables 'Næsta'), it has no page left to turn, so → goes on to
	// the next section (CODE-17). ← keeps turning back a page: freeing it would
	// leave the section. This listener must run BEFORE the pager's, and does: the
	// layout adds it once at mount, the pager at the end of its async init, and a
	// target's listeners run in the order they were added. Run after it, it would
	// read the 'end' that Svelte's flush between the two listeners writes, so the
	// press that turned to the last page (or finished the section) would change
	// section too. Moving this listener later or the pager's earlier breaks that.
	const mark = document.querySelector('[data-paged-section]');
	const pagerAtEnd = direction === 'next' && mark?.getAttribute('data-paged-section') === 'end';
	if (mark && PAGE_TURN_KEYS.has(key) && !pagerAtEnd) return false;
	const link = document.querySelector<HTMLElement>(`[data-nav="${direction}"]`);
	if (!link || link.hasAttribute('disabled')) return false;
	link.click();
	return true;
}

/**
 * Format a shortcut key for display
 */
export function formatShortcutKey(key: string): string {
	const keyMap: Record<string, string> = {
		ArrowLeft: '←',
		ArrowRight: '→',
		ArrowUp: '↑',
		ArrowDown: '↓',
		Escape: 'Esc',
		' ': 'Space'
	};

	return key
		.split(' ')
		.map((k) => keyMap[k] || k.toUpperCase())
		.join(' ');
}

/**
 * Group shortcuts by category
 */
export function groupShortcutsByCategory(
	shortcuts: KeyboardShortcut[]
): Map<string, KeyboardShortcut[]> {
	const grouped = new Map<string, KeyboardShortcut[]>();

	shortcuts.forEach((shortcut) => {
		const existing = grouped.get(shortcut.category) || [];
		existing.push(shortcut);
		grouped.set(shortcut.category, existing);
	});

	return grouped;
}

/**
 * Get category display name in Icelandic
 */
export function getCategoryDisplayName(category: string): string {
	const names: Record<string, string> = {
		navigation: 'Leiðsögn',
		reading: 'Lestur',
		study: 'Nám',
		general: 'Almennt'
	};
	return names[category] || category;
}

/**
 * Check if a key string is valid for shortcuts
 */
export function isValidShortcutKey(key: string): boolean {
	const validPatterns = [
		/^[a-zA-Z0-9/?=[\]\\;',./`-]$/,
		/^Arrow(Left|Right|Up|Down)$/,
		/^(Escape|Enter|Tab|Backspace|Delete|Home|End|PageUp|PageDown)$/,
		/^[a-zA-Z] [a-zA-Z]$/
	];

	return validPatterns.some((pattern) => pattern.test(key));
}

/**
 * Get all shortcuts with current bindings
 */
export function getShortcuts(): KeyboardShortcut[] {
	const actions: ShortcutAction[] = [
		'prevSection',
		'nextSection',
		'goHome',
		'goFlashcards',
		'goGlossary',
		'toggleSidebar',
		'toggleFocusMode',
		'toggleTheme',
		'openSearch',
		'showShortcuts',
		'closeModal'
	];

	return actions.map((action) => {
		const currentKey = settings.getShortcut(action);
		const defaultKey = DEFAULT_SHORTCUTS[action];
		const metadata = SHORTCUT_METADATA[action];

		return {
			action,
			key: currentKey,
			defaultKey,
			description: metadata.description,
			descriptionIs: metadata.descriptionIs,
			category: metadata.category,
			isCustomized: currentKey !== defaultKey
		};
	});
}

// =============================================================================
// SVELTE ACTION
// =============================================================================

/**
 * Svelte action for keyboard shortcuts
 * Usage: <div use:keyboardShortcuts={{ bookSlug, onOpenSearch, ... }}>
 */
export function keyboardShortcuts(node: HTMLElement, options: KeyboardShortcutsOptions = {}) {
	let keySequence: string[] = [];
	let sequenceTimeout: ReturnType<typeof setTimeout> | null = null;
	let currentOptions = options;

	/** A handler returns false when it did nothing, so the key keeps its default. */
	function getHandlers(event: KeyboardEvent): Record<ShortcutAction, () => void | boolean> {
		const { bookSlug, onToggleFocusMode, onOpenSearch, onOpenShortcuts, onCloseModal } =
			currentOptions;

		return {
			prevSection: () => !keyBelongsElsewhere(event) && navigatePrevNext('prev', event.key),
			nextSection: () => !keyBelongsElsewhere(event) && navigatePrevNext('next', event.key),
			goHome: () => {
				if (bookSlug) goto(pagePath(bookSlug));
			},
			goFlashcards: () => {
				if (bookSlug) goto(pagePath(bookSlug, 'minniskort'));
			},
			goGlossary: () => {
				if (bookSlug) goto(pagePath(bookSlug, 'ordabok'));
			},
			toggleSidebar: () => settings.toggleSidebar(),
			toggleFocusMode: () => onToggleFocusMode?.(),
			toggleTheme: () => settings.toggleTheme(),
			openSearch: () => onOpenSearch?.(),
			showShortcuts: () => onOpenShortcuts?.(),
			closeModal: () => {
				onCloseModal?.();
				// Also try to close any open modals by clicking overlay
				const overlay = document.querySelector('[data-modal-overlay="true"]');
				if (overlay instanceof HTMLElement) {
					overlay.click();
				}
			}
		};
	}

	function handleKeyDown(event: KeyboardEvent): void {
		// Skip if disabled
		if (currentOptions.enabled === false) return;

		// Don't handle shortcuts when typing
		if (isTyping()) return;

		// Don't handle if modifier keys are pressed (except Shift for ?)
		if (event.ctrlKey || event.altKey || event.metaKey) return;

		const key = event.key;

		// Handle Shift+/ for ?
		const effectiveKey = event.shiftKey && key === '/' ? '?' : key;

		// Get current shortcuts and handlers
		const shortcuts = getShortcuts();
		const handlers = getHandlers(event);

		// Update key sequence
		const newSequence = [...keySequence, effectiveKey];

		// Check for multi-key shortcuts
		const sequenceStr = newSequence.join(' ');
		const matchingShortcut = shortcuts.find((s) => s.key === sequenceStr);

		if (matchingShortcut) {
			if (handlers[matchingShortcut.action]() !== false) event.preventDefault();
			keySequence = [];
			if (sequenceTimeout) clearTimeout(sequenceTimeout);
			return;
		}

		// Check for single-key shortcuts (but not if we're in a sequence)
		const singleKeyShortcut = shortcuts.find((s) => s.key === effectiveKey);
		if (singleKeyShortcut && !newSequence.some((k) => k === 'g')) {
			if (handlers[singleKeyShortcut.action]() !== false) event.preventDefault();
			keySequence = [];
			if (sequenceTimeout) clearTimeout(sequenceTimeout);
			return;
		}

		// If this could be the start of a sequence, track it
		if (effectiveKey === 'g') {
			keySequence = [effectiveKey];
			// Clear after timeout
			if (sequenceTimeout) clearTimeout(sequenceTimeout);
			sequenceTimeout = setTimeout(() => {
				keySequence = [];
			}, 1000);
			return;
		}

		// Clear sequence if no match
		keySequence = [];
	}

	// Add event listener
	window.addEventListener('keydown', handleKeyDown);

	return {
		update(newOptions: KeyboardShortcutsOptions) {
			currentOptions = newOptions;
		},
		destroy() {
			window.removeEventListener('keydown', handleKeyDown);
			if (sequenceTimeout) clearTimeout(sequenceTimeout);
		}
	};
}
