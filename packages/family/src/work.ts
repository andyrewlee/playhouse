/**
 * Puts two copies of a kid's work together, so that two devices which both stay signed in never write
 * over each other. The app does it when it brings the server's copy here, and the server when a
 * device sends its own; doing it twice changes nothing. Whatever can't be read as expected is taken
 * as the later copy has it.
 */
import { mergeLogs, mergeSettings } from "@playhouse/curriculum"
import type { StateKey } from "./api"

type Rec = Readonly<Record<string, unknown>>
const isRec = (value: unknown): value is Rec =>
	typeof value === "object" && value !== null && !Array.isArray(value)
const text = (value: unknown): string => (typeof value === "string" ? value : "")
const num = (value: unknown): number => (typeof value === "number" ? value : 0)

/** Every key of both, `both` deciding where the two copies have one. */
const byKey = (there: unknown, here: unknown, both: (a: unknown, b: unknown) => unknown): unknown =>
	!isRec(there) || !isRec(here)
		? here
		: Object.fromEntries([
				...Object.entries(there).map(([key, a]) => [
					key,
					Object.hasOwn(here, key) ? both(a, here[key]) : a,
				]),
				...Object.entries(here).filter(([key]) => !Object.hasOwn(there, key)),
			])

/** Both lists, each thing once by its name, the later copy's word on it. */
const byName = (there: unknown, here: unknown, name: (row: Rec) => string, order: string) => {
	if (!Array.isArray(there) || !Array.isArray(here)) return here
	const all = new Map<string, Rec>()
	for (const row of [...there, ...here] as unknown[]) if (isRec(row)) all.set(name(row), row)
	return [...all.values()].sort((a, b) => compare(text(a[order]), text(b[order])))
}
const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** The later word on a fact: by day, then by the moment, then the one known better. */
const laterFact = (a: unknown, b: unknown): unknown => {
	if (!isRec(a) || !isRec(b)) return b
	const order =
		compare(text(a.last), text(b.last)) || num(a.at) - num(b.at) || num(a.box) - num(b.box)
	return order > 0 ? a : b
}

/** How often and when last. The same play may be in both copies, so the counts are never added up. */
const playedMore = (a: unknown, b: unknown): unknown =>
	isRec(a) && isRec(b)
		? {
				...b,
				times: Math.max(num(a.times), num(b.times)),
				last: compare(text(a.last), text(b.last)) > 0 ? a.last : b.last,
			}
		: b

const moment = (entry: Rec | undefined) => `${text(entry?.date)} ${text(entry?.at)}`
const isCheck = (entry: Rec) => text(entry.source).startsWith("check:")

type Rating = "got-it" | "emerging" | "not-yet"

/** Use only retained notes. A correction replaces a rating, but a later day cannot erase a success. */
export function milestoneRatings(entries: readonly unknown[]): Record<string, Rating> {
	const ratings = new Map<string, Rating>()
	const when = new Map<string, string>()
	for (const entry of entries) {
		if (!isRec(entry) || !Array.isArray(entry.milestones)) continue
		const { status } = entry
		if (status !== "got-it" && status !== "emerging" && status !== "not-yet") continue
		for (const key of entry.milestones as unknown[]) {
			if (typeof key !== "string" || ratings.get(key) === "got-it") continue
			const time = moment(entry)
			if (status !== "got-it" && time < (when.get(key) ?? "")) continue
			ratings.set(key, status)
			when.set(key, time)
		}
	}
	return Object.fromEntries(ratings)
}

/** Notes of both, each once; for a check, the latest answer. */
const mergeProgress = (there: unknown, here: unknown): unknown => {
	if (!isRec(there) || !isRec(here)) return here
	if (!Array.isArray(there.entries) || !Array.isArray(here.entries)) return here
	const entries = new Map<string, Rec>()
	for (const list of [there.entries, here.entries]) {
		// the same lesson can be noted twice in a day with the same score
		const seen = new Map<string, number>()
		for (const entry of (list as unknown[]).filter(isRec)) {
			const name = isCheck(entry)
				? `${entry.source as string} ${text(entry.date)}`
				: JSON.stringify(entry)
			const nth = isCheck(entry) ? 0 : (seen.get(name) ?? 0)
			seen.set(name, nth + 1)
			const before = entries.get(`${name} ${nth}`)
			if (!before || compare(moment(before), moment(entry)) <= 0)
				entries.set(`${name} ${nth}`, entry)
		}
	}
	const all = [...entries.values()].sort((a, b) => compare(moment(a), moment(b)))
	const latest = new Map(all.filter(isCheck).map((e) => [text(e.source), e.status]))
	const checks = byKey(there.checks ?? {}, here.checks ?? {}, (_, b) => b) as Rec
	const saved = byKey(there.milestones ?? {}, here.milestones ?? {}, (a, b) =>
		a === "got-it" ? a : b,
	)
	const last = (copy: Rec) =>
		(copy.entries as Rec[])
			.filter(isRec)
			.reduce((m, e) => (compare(m, moment(e)) < 0 ? moment(e) : m), "")
	return {
		// where the family is: as the copy with the latest note has it
		...(compare(last(there), last(here)) > 0 ? { ...here, ...there } : { ...there, ...here }),
		entries: all,
		milestones: isRec(saved) ? { ...saved, ...milestoneRatings(all) } : saved,
		checks: Object.fromEntries(
			Object.entries(checks).map(([key, status]) => [key, latest.get(`check:${key}`) ?? status]),
		),
	}
}

/**
 * The server's copy (`there`) and a device's (`here`) as one. Each setting is as it was
 * last changed, on any device or by an agent (@playhouse/curriculum settings.ts).
 * Answers (`attempts`) are kept one by one where they are stored.
 */
export function mergeWork(key: StateKey, there: unknown, here: unknown): unknown {
	if (there === undefined) return here
	switch (key) {
		case "log":
			return mergeLogs(there, here)
		case "facts":
			return byKey(there, here, laterFact)
		case "played":
			return byKey(there, here, playedMore)
		case "done":
			return byKey(there, here, (a, b) => Math.max(num(a), num(b)))
		case "warmup":
			return byKey(there, here, (a, b) =>
				isRec(a) && isRec(b) && compare(text(a.day), text(b.day)) > 0 ? a : b,
			)
		case "compare":
			return byName(there, here, (row) => text(row.at), "at")
		case "fluency":
			return byName(there, here, (row) => text(row.id), "day")
		case "selfcheck":
			return byName(there, here, (row) => `${text(row.day)} ${text(row.lesson)}`, "day")
		case "progress":
			return mergeProgress(there, here)
		case "settings":
			return mergeSettings(there, here)
		default:
			return here
	}
}
