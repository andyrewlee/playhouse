/**
 * Spaced review and mastery, which a family's agent works out as the app does (`@playhouse/curriculum`
 * mastery.ts), and the answers as this device keeps them.
 */
import { storedText } from "@playhouse/family/storage"
import type { Attempt } from "@playhouse/curriculum/mastery"
import { hasFields, keptList } from "./kept"

export * from "@playhouse/curriculum/mastery"

// ---------------------------------------------------------------- storage (this device only)

export const ATTEMPTS_KEY = "playhouse-attempts-v1"
const KEY = ATTEMPTS_KEY

export const loadAttempts = (): Attempt[] =>
	keptList(KEY, (row): row is Attempt =>
		hasFields(row, { attempt_id: "string", skill_id: "string", timestamp: "string" }),
	)

/**
 * Keeps the answers on this device. After some years they no longer fit: then the oldest go from here,
 * never the newest, and a signed-in family's account still has them all.
 */
export function saveAttempts(list: readonly unknown[]): void {
	for (let from = 0; ; from += Math.ceil((list.length - from) / 4)) {
		try {
			localStorage.setItem(KEY, storedText(JSON.stringify(list.slice(from))))
			return
		} catch {
			// Storage blocked: progress stays in memory for this visit.
			if (from >= list.length) return
		}
	}
}
