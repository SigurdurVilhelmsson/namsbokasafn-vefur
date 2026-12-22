/**
 * A session that belongs to one tab, inside a store whose other data all tabs share
 * (June 2026 code review, M5).
 *
 * Every tab saves the whole store under one localStorage key. The session is saved with it,
 * so that a reload or the next visit resumes it, but another open tab must neither move this
 * tab's session nor lose the saved one:
 * - when another tab saves, this tab takes the shared data and keeps its own session;
 * - when this tab saves, it writes its session only if it changed it. Any other save passes
 *   on the session already in storage, which may be another tab's.
 */
export interface TabSession<T> {
	/** The state to save for this tab's state. Call it once for every state this tab saves. */
	toStore: (state: T) => T;
	/** This tab's next state, given what another tab saved. */
	fromOtherTab: (own: T, incoming: T) => T;
	/** Another tab erased the data: this tab's session goes too. Returns `defaults`. */
	erased: (defaults: T) => T;
}

/**
 * @param initial - The state this tab loaded
 * @param keys - The fields that make up the session
 * @param reconcile - Fits a session to the shared data beside it (a deleted card, say)
 */
export function createTabSession<T extends object, K extends keyof T>(
	initial: T,
	keys: readonly K[],
	reconcile: (state: T) => T = (state) => state
): TabSession<T> {
	const pick = (state: T) => Object.fromEntries(keys.map((key) => [key, state[key]])) as Pick<T, K>;

	/** This tab's session as last seen, to tell a change made here */
	let own = pick(initial);
	/** The session in localStorage, whichever tab wrote it */
	let stored = own;

	return {
		toStore: (state) => {
			if (keys.some((key) => state[key] !== own[key])) stored = own = pick(state);
			return { ...state, ...stored };
		},
		fromOtherTab: (current, incoming) => {
			stored = pick(reconcile(incoming));
			const next = reconcile({ ...incoming, ...pick(current) });
			own = pick(next);
			return next;
		},
		erased: (defaults) => {
			stored = own = pick(defaults);
			return defaults;
		}
	};
}
