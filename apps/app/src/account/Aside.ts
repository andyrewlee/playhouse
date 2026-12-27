/**
 * Work done on this device before anyone signed in, when the family already has kids: nobody can say
 * whose it is but the parent, so it is set aside until they do (islands/account/AccountNotice.ts).
 * A family's first kid needs no asking and simply takes it over (`addKid` in Account.ts).
 */
import { jsonText, storedText } from "@playhouse/family/storage"
import { STATE_KEYS, type StateKey } from "@playhouse/family/api"
import { mergeWork } from "@playhouse/family/work"
import { forgetKid, STORED } from "./Device"

export const ASIDE_KEY = "playhouse-aside-v1"

export interface Aside {
	/** Who signed in: nobody else is asked about it. */
	readonly person: string
	/** A request may have reached the server even when its reply did not. */
	readonly destination?: string
	readonly parts: Readonly<Partial<Record<StateKey, unknown>>>
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === "object" && value !== null && !Array.isArray(value)

const parse = (raw: string | null): unknown => {
	try {
		return raw === null ? undefined : JSON.parse(jsonText(raw))
	} catch {
		return undefined
	}
}

/** Whether there is anything in it. Settings are the device's own, never a kid's work. */
const holdsWork = (key: StateKey, value: unknown): boolean => {
	if (key === "settings") return false
	if (key === "progress")
		return isRecord(value) && Array.isArray(value.entries) && value.entries.length > 0
	return Array.isArray(value) ? value.length > 0 : isRecord(value) && Object.keys(value).length > 0
}

const workHere = (): Aside["parts"] =>
	Object.fromEntries(
		STATE_KEYS.map((key) => [key, parse(localStorage.getItem(STORED[key]))] as const).filter(
			([key, value]) => holdsWork(key, value),
		),
	)

export const hasWorkHere = (): boolean => Object.keys(workHere()).length > 0

/** What waits for this parent's answer. */
export const asideFor = (person: string): Aside | null => {
	const kept = parse(localStorage.getItem(ASIDE_KEY))
	return isRecord(kept) && kept.person === person && isRecord(kept.parts)
		? {
				person,
				parts: kept.parts,
				...(typeof kept.destination === "string" ? { destination: kept.destination } : {}),
			}
		: null
}

/** Remember the parent’s choice before uploading any part, including across reloads. */
export const reserveAside = (person: string, destination: string): Aside | null => {
	const aside = asideFor(person)
	if (!aside || aside.destination === destination) return aside
	if (aside.destination !== undefined) return null
	const reserved = { ...aside, destination }
	localStorage.setItem(ASIDE_KEY, storedText(JSON.stringify(reserved)))
	return reserved
}

export const dropAside = (): void => localStorage.removeItem(ASIDE_KEY)

/** Moves what was done here out of the way, beside anything still waiting. */
export const setAside = (person: string): void => {
	const waiting = asideFor(person)?.parts ?? {}
	const here = workHere()
	const parts: Partial<Record<StateKey, unknown>> = { ...waiting }
	for (const key of STATE_KEYS)
		if (here[key] !== undefined)
			parts[key] =
				key === "attempts"
					? [...((waiting.attempts as unknown[] | undefined) ?? []), ...(here[key] as unknown[])]
					: mergeWork(key, waiting[key], here[key])
	localStorage.setItem(ASIDE_KEY, storedText(JSON.stringify({ person, parts } satisfies Aside)))
	forgetKid()
}

/** The lessons and other things it holds, by their keys, oldest first. */
export const thingsIn = (aside: Aside): string[] => {
	const out = new Set<string>()
	const { log, attempts, played } = aside.parts
	if (Array.isArray(log))
		for (const each of log)
			if (isRecord(each) && each.off !== true && typeof each.key === "string")
				out.add(each.key.replace(/^again:/u, "").split(":")[0]!)
	if (Array.isArray(attempts))
		for (const each of attempts)
			if (isRecord(each) && typeof each.skill_id === "string") out.add(each.skill_id)
	if (isRecord(played)) for (const key of Object.keys(played)) out.add(key)
	return [...out]
}
