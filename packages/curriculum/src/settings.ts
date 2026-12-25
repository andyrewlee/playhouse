/**
 * A child's settings are changed on every device they use and by the family's agent, each from its own
 * copy. One rule keeps all of it: whoever changes a setting notes when (`stampSettings`), and two copies
 * are joined setting by setting, the later change winning (`mergeSettings`). Days off and the subjects'
 * grades are each a setting of their own, so one trip or one subject never carries the others along.
 */

type Rec = Readonly<Record<string, unknown>>
const isRec = (x: unknown): x is Rec => typeof x === "object" && x !== null && !Array.isArray(x)

/** When each setting was last changed, in milliseconds, by its path: `rate`, `daysOff.2026-12-15`. */
export type ChangedAt = Readonly<Record<string, number>>

/** The maps kept entry by entry; every other field is one setting. */
const DAYS = "daysOff"
const SUBJECTS = "setup.subjects"
const TIMES = "changedAt"
/** Where the days' times were kept before every setting had one. */
const OLD_TIMES = "daysOffAt"

/** Each setting by its path. */
const split = (settings: Rec): Map<string, unknown> => {
	const out = new Map<string, unknown>()
	const each = (path: string, map: Rec) => {
		for (const [key, value] of Object.entries(map))
			if (value !== undefined) out.set(`${path}.${key}`, value)
	}
	for (const [key, value] of Object.entries(settings)) {
		if (value === undefined || key === TIMES || key === OLD_TIMES) continue
		if (key === DAYS && isRec(value)) each(DAYS, value)
		else if (key === "setup" && isRec(value) && isRec(value.subjects)) {
			const { subjects, ...rest } = value
			if (Object.keys(rest).length > 0) out.set("setup", rest)
			each(SUBJECTS, subjects as Rec)
		} else out.set(key, value)
	}
	return out
}

/** The settings again from their paths. `like` says which of the maps to keep when they are empty. */
const join = (parts: ReadonlyMap<string, unknown>, like: Rec): Record<string, unknown> => {
	const days: Record<string, unknown> = {}
	const subjects: Record<string, unknown> = {}
	const out: Record<string, unknown> = isRec(like[DAYS]) ? { [DAYS]: days } : {}
	for (const [path, value] of parts) {
		if (path.startsWith(`${DAYS}.`)) days[path.slice(DAYS.length + 1)] = value
		else if (path.startsWith(`${SUBJECTS}.`)) subjects[path.slice(SUBJECTS.length + 1)] = value
		else out[path] = value
	}
	if (Object.keys(days).length > 0)
		out[DAYS] = Object.fromEntries(Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1)))
	if (Object.keys(subjects).length > 0)
		out["setup"] = { ...(isRec(out["setup"]) ? out["setup"] : {}), subjects }
	return out
}

const timesOf = (settings: Rec): Record<string, number> => {
	const read = (kept: unknown, path: (key: string) => string) =>
		isRec(kept)
			? Object.entries(kept).flatMap(([key, at]) =>
					typeof at === "number" && Number.isFinite(at) ? [[path(key), at] as const] : [],
				)
			: []
	return Object.fromEntries([
		...read(settings[OLD_TIMES], (day) => `${DAYS}.${day}`),
		...read(settings[TIMES], (path) => path),
	])
}

/** The same whatever order the fields are in. */
const written = (value: unknown): string | undefined =>
	JSON.stringify(value, (_, x: unknown) =>
		isRec(x)
			? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
			: x,
	)

/** `after`, with the time noted for every setting that isn't as it was `before`. */
export function stampSettings<A extends object>(
	before: unknown,
	after: A,
	now: number,
): A & { changedAt?: ChangedAt } {
	const was = isRec(before) ? before : {}
	const [old, next] = [split(was), split(after as Rec)]
	const at = timesOf(was)
	for (const path of new Set([...old.keys(), ...next.keys()]))
		if (written(old.get(path)) !== written(next.get(path)))
			// always after what this copy knew, even if the other clock was ahead
			at[path] = Math.max(now, (at[path] ?? 0) + 1)
	const { [TIMES]: _, [OLD_TIMES]: __, ...kept } = after as Rec
	return { ...kept, ...(Object.keys(at).length > 0 ? { [TIMES]: at } : {}) } as A & {
		changedAt?: ChangedAt
	}
}

/**
 * Two copies of a child's settings as one, each setting as it was last changed. Where neither says when,
 * it is as `here` has it, and what only one copy has is kept. Joining twice changes nothing.
 */
export function mergeSettings(there: unknown, here: unknown): unknown {
	if (!isRec(there) || !isRec(here)) return here
	const [a, b] = [split(there), split(here)]
	const [aAt, bAt] = [timesOf(there), timesOf(here)]
	const at = { ...bAt }
	let same = true
	for (const path of new Set([...a.keys(), ...Object.keys(aAt)])) {
		const [before, after] = [aAt[path] ?? 0, bAt[path] ?? 0]
		if (before <= after && (after > 0 || b.has(path))) continue
		same = false
		if (before > 0) at[path] = before
		if (a.has(path)) b.set(path, a.get(path))
		else b.delete(path)
	}
	if (same) return here
	return { ...join(b, here), ...(Object.keys(at).length > 0 ? { [TIMES]: at } : {}) }
}
