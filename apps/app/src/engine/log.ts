/**
 * The school log on this device (`@playhouse/curriculum` log.ts says what it is). One kid's log at a time
 * is here; signed in, it goes to the family's account and is merged with what other devices and the
 * family's agent marked. What was taken off is kept in storage, so it isn't brought back, and never shown.
 */
import { jsonText, storedText } from "@playhouse/family/storage"
import { cleanLog, ticked, toggled, type LogEntry } from "@playhouse/curriculum"

export const LOG_KEY = "playhouse-log-v1"

function whole(): LogEntry[] {
	try {
		return cleanLog(JSON.parse(jsonText(localStorage.getItem(LOG_KEY) ?? "[]")))
	} catch {
		return []
	}
}

/** What is ticked. */
export const loadLog = (): LogEntry[] => ticked(whole())

/** Ticks a thing on its day, or takes the tick off, and gives back what is ticked now. */
export function toggleLog(entry: LogEntry, at: string = new Date().toISOString()): LogEntry[] {
	const next = toggled(whole(), entry, at)
	try {
		localStorage.setItem(LOG_KEY, storedText(JSON.stringify(next)))
	} catch {
		// ignore
	}
	return ticked(next)
}
