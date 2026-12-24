/** Course lessons whose screen part was played to the end, with the day, kept on this device only. */
const KEY = "playhouse-course-played-v1"

export type Played = Record<string, { times: number; last: string }>

export function loadPlayed(): Played {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Played
	} catch {
		return {}
	}
}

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
