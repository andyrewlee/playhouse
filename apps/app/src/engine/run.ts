/**
 * A child's own run: how many moving-game questions in a row were right with no miss, and the longest
 * there has been. It is only ever set beside the child's own last one, never beside anybody else's.
 *
 * It is kept with the games played (`done`), where two devices' copies are put together by taking the
 * bigger of each number. So what is kept only grows: how many were right in all, how many had been
 * when the last one was missed, and the longest run.
 */
import { DONE_KEY, loadDone } from "./settings"

const RIGHT = "run/right"
const SINCE = "run/since"
const BEST = "run/best"

export interface Run {
	readonly now: number
	readonly best: number
}

export const runOf = (done: Readonly<Record<string, number>>): Run => ({
	now: Math.max(0, (done[RIGHT] ?? 0) - (done[SINCE] ?? 0)),
	best: done[BEST] ?? 0,
})

/** The record with one more right, or with the run over. */
export function ranOn(
	done: Readonly<Record<string, number>>,
	right: boolean,
): Record<string, number> {
	const all = (done[RIGHT] ?? 0) + (right ? 1 : 0)
	const next = { ...done, [RIGHT]: all, ...(right ? {} : { [SINCE]: all }) }
	const { now, best } = runOf(next)
	return { ...next, [BEST]: Math.max(now, best) }
}

export function keepRun(right: boolean): Record<string, number> {
	const done = ranOn(loadDone(), right)
	try {
		localStorage.setItem(DONE_KEY, JSON.stringify(done))
	} catch {
		// a full or a closed store: the run goes on until the page is left
	}
	return done
}

/** The next number worth reaching: a little past the longest so far. */
const GOALS = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100]
export const goalPast = (best: number): number =>
	GOALS.find((goal) => goal > best) ?? (Math.floor(best / 50) + 1) * 50
