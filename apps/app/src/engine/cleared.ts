/**
 * What the parent cleared on this device on purpose and the family's account hasn't heard of yet. The
 * account joins every copy it is sent with its own, so without this a cleared list would come back.
 */
export const CLEARED_KEY = "playhouse-cleared-v1"

export type Clearable = "done" | "progress"

export function cleared(): readonly Clearable[] {
	try {
		const kept = JSON.parse(localStorage.getItem(CLEARED_KEY) ?? "[]") as unknown
		return Array.isArray(kept)
			? (["done", "progress"] as const).filter((k) => kept.includes(k))
			: []
	} catch {
		return []
	}
}

const keep = (keys: readonly Clearable[]): void => {
	try {
		if (keys.length === 0) localStorage.removeItem(CLEARED_KEY)
		else localStorage.setItem(CLEARED_KEY, JSON.stringify(keys))
	} catch {
		// ignore
	}
}

export const noteCleared = (key: Clearable): void =>
	keep([...cleared().filter((k) => k !== key), key])
export const clearedIsSent = (key: string): void => keep(cleared().filter((k) => k !== key))
