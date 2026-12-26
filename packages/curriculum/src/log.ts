/**
 * What a family marked done, day by day: a lesson's days, unit checks, reading, art and anything they add.
 * The day's list is ticked from it, the year moves on by it, and it is the school record (days, hours and
 * what was taught). Two devices and an agent can all write to it, so a tick that is taken off stays in the
 * log as `off` for a while, and where two copies differ the later one is right.
 */
import type { SubjectId } from "./year"

export interface LogEntry {
	/** YYYY-MM-DD. */
	readonly day: string
	/** A step's key, a daily habit's id, or "other:<anything>" for something the family added. */
	readonly key: string
	readonly minutes: number
	/** What it was, for the record: only for things the family added. */
	readonly title?: string | undefined
	/** The subject it counts toward: only for things the family added. */
	readonly subject?: SubjectId | undefined
	/** When it was ticked or taken off, as an ISO string. */
	readonly at?: string | undefined
	/** The tick was taken off. */
	readonly off?: true | undefined
}

const DAY = /^\d{4}-\d{2}-\d{2}$/u
/** Most minutes one thing can take, and most entries kept: about ten years of full days. */
export const MOST_MINUTES = 960
const MOST_ENTRIES = 20_000

export const isDay = (day: unknown): day is string =>
	typeof day === "string" &&
	DAY.test(day) &&
	Number.isFinite(Date.parse(`${day}T12:00:00Z`)) &&
	new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day

/** The entries that can be read, the latest word on each thing of a day, oldest day first. */
export function cleanLog(raw: unknown): LogEntry[] {
	if (!Array.isArray(raw)) return []
	const out = new Map<string, LogEntry>()
	for (const e of raw as Array<Partial<LogEntry> | null>) {
		if (!e || !isDay(e.day) || typeof e.key !== "string" || !e.key || e.key.length > 200) continue
		const minutes =
			typeof e.minutes === "number" && e.minutes >= 0 ? Math.min(e.minutes, MOST_MINUTES) : 0
		const id = `${e.day} ${e.key}`
		const before = out.get(id)
		if (before && (before.at ?? "") > (e.at ?? "")) continue
		out.set(id, { ...e, day: e.day, key: e.key, minutes })
	}
	return [...out.values()]
		.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
		.slice(-MOST_ENTRIES)
}

/** Copies of a log as one: the latest word on each thing. */
export const mergeLogs = (...logs: readonly unknown[]): LogEntry[] =>
	cleanLog(logs.flatMap((l) => cleanLog(l)))

/** What is ticked now: the log without what was taken off. */
export const ticked = (log: readonly LogEntry[]): LogEntry[] => log.filter((e) => !e.off)

// ---------------------------------------------------------------- a lesson once more

const AGAIN = "again:"
/** The key of a note that a lesson is to be done once more. What was done before stays in the record. */
export const againKey = (lessonId: string): string => `${AGAIN}${lessonId}`
const isAgain = (e: LogEntry): boolean => e.key.startsWith(AGAIN)

/** What was done, for the school record: the log without the notes to do a lesson again. */
export const recorded = (log: readonly LogEntry[]): LogEntry[] => log.filter((e) => !isAgain(e))

/** When a thing was done or noted, to be compared: its day, then its moment. */
export const momentOf = (e: { readonly day: string; readonly at?: string | undefined }): string =>
	`${e.day} ${e.at ?? ""}`

/** The latest note to do each lesson again, by the lesson's id. */
export function againNotes(log: readonly LogEntry[]): Map<string, LogEntry> {
	const out = new Map<string, LogEntry>()
	for (const e of log) {
		if (!isAgain(e)) continue
		const id = e.key.slice(AGAIN.length)
		const before = out.get(id)
		if (!before || momentOf(before) < momentOf(e)) out.set(id, e)
	}
	return out
}

/** What still counts as done: a lesson to do again counts only from when that was noted. */
export function counting(log: readonly LogEntry[]): LogEntry[] {
	const notes = againNotes(log)
	if (notes.size === 0) return [...log]
	return log.filter((e) => {
		const note = notes.get(e.key.split(":")[0]!)
		return !note || momentOf(e) > momentOf(note)
	})
}

/**
 * When to say a thing was ticked, taken off or noted: now, or just after the last word on it when that
 * came from a device whose clock is ahead. Said any earlier, it would lose to what it changes.
 */
export function momentFor(
	log: readonly LogEntry[],
	entry: Pick<LogEntry, "day" | "key">,
	now: string,
): string {
	const lesson = (key: string) =>
		key.startsWith(AGAIN) ? key.slice(AGAIN.length) : key.split(":")[0]!
	const noted = entry.key.startsWith(AGAIN)
	let at = now
	for (const e of log) {
		if (e.day !== entry.day || e.at === undefined || e.at < at) continue
		// a lesson's ticks and its note to do it again are weighed against each other
		if (e.key !== entry.key && (isAgain(e) === noted || lesson(e.key) !== lesson(entry.key)))
			continue
		const last = Date.parse(e.at)
		if (!Number.isNaN(last)) at = new Date(last + 1).toISOString()
	}
	return at
}

/** The whole log with this thing done on its day at the moment `now`, or taken off when it was ticked. */
export function toggled(log: readonly LogEntry[], entry: LogEntry, now: string): LogEntry[] {
	const was = log.find((e) => e.day === entry.day && e.key === entry.key)
	const at = momentFor(log, entry, now)
	return cleanLog([...log, was && !was.off ? { ...was, at, off: true } : { ...entry, at }])
}
