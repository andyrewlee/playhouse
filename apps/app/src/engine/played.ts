/** Course lessons whose screen part was played to the end, with the day, kept on this device only. */
import { hasFields, keptRecord } from "./kept"

const KEY = "playhouse-course-played-v1"

interface Times {
	times: number
	last: string
}
export type Played = Record<string, Times>

export const loadPlayed = (): Played =>
	keptRecord(KEY, (e): e is Times => hasFields(e, { times: "number", last: "string" }))

export function markPlayed(id: string, day: string): Played {
	const p = loadPlayed()
	p[id] = { times: (p[id]?.times ?? 0) + 1, last: day }
	try {
		localStorage.setItem(KEY, JSON.stringify(p))
	} catch {
		// ignore
	}
	return p
}
