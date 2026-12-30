/**
 * The school log on this device (`@playhouse/curriculum` log.ts says what it is). One kid's log at a time
 * is here; signed in, it goes to the family's account and is merged with what other devices and the
 * family's agent marked. What was taken off is kept in storage, so it isn't brought back, and never shown.
 */
import { jsonText, storedText } from "@playhouse/family/storage"
import { cleanLog, mergeLogs, ticked, toggled, type LogEntry } from "@playhouse/curriculum"

export const LOG_KEY = "playhouse-log-v1"

const whole = (): LogEntry[] =>
	cleanLog(JSON.parse(jsonText(localStorage.getItem(LOG_KEY) ?? "[]")))

/** What is ticked. A failed read must not lead to overwriting the log on the next tick. */
export function loadLog(pending?: LogEntry[] | null): LogEntry[] {
	try {
		return ticked(pending ? mergeLogs(whole(), pending) : whole())
	} catch {
		return pending ? ticked(pending) : []
	}
}

/** The visible log, plus any unsaved copy (including removals) to retry with this tab's next write. */
export function writeLog(
	pending: LogEntry[] | null,
	visible: LogEntry[],
	entry?: LogEntry,
	at = new Date().toISOString(),
) {
	let before: LogEntry[]
	let readable = true
	try {
		before = pending ? mergeLogs(whole(), pending) : whole()
	} catch {
		before = pending ?? visible
		readable = false
	}
	// Toggle what the parent saw. Another tab may already have made the same change
	// (or replaced the entry) before this tab receives the storage event.
	if (entry) {
		const { day, key } = entry
		const matches = (e: LogEntry) => e.day === day && e.key === key && !e.off
		const seen = visible.find(matches)
		const saved = before.find(matches)
		if (!!seen !== !!saved || seen?.at !== saved?.at) {
			if (!pending && readable) return { visible: ticked(before), pending: null }
			entry = undefined
		}
	}
	const next = entry ? toggled(before, entry, at) : before
	if (readable) {
		try {
			localStorage.setItem(LOG_KEY, storedText(JSON.stringify(next)))
			return { visible: ticked(next), pending: null }
		} catch {
			// Keep the whole log for a retry, including any ticks just taken off.
		}
	}
	return { visible: ticked(next), pending: next }
}

export const toggleLog = (entry: LogEntry, at?: string) =>
	writeLog(null, loadLog(), entry, at).visible
