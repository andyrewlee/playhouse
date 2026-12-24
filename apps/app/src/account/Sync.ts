/**
 * Keeps one kid's work the same on this device and on the server.
 *
 * `takeUp` brings a kid's work here, `send` sends what changed here, `version` brings the course as
 * their agent last left it. Each part is compared with what the server last had, so work done
 * offline is sent whenever the server is next in reach, however long that takes.
 */
import { cleanLog, mergeLogs } from "@playhouse/curriculum"
import type { StateKey } from "@playhouse/family/api"
import { Effect, Schema } from "effect"
import { mergeRounds } from "../engine/compare"
import { mergeFacts } from "../engine/facts"
import { loadSettings, saveSettings } from "../engine/settings"
import { skipSetup } from "../state/setup"
import { FamilyClient } from "./Client"
import { FAMILY_STORE_KEY, fingerprint, STORED, unsent, type Device } from "./Device"

interface Row {
	readonly attempt_id: string
	readonly timestamp: string
}
const isRow = (row: unknown): row is Row =>
	typeof row === "object" &&
	row !== null &&
	typeof (row as Row).attempt_id === "string" &&
	typeof (row as Row).timestamp === "string"

const parse = (raw: string | null): unknown => {
	if (raw === null) return undefined
	try {
		return JSON.parse(raw)
	} catch {
		return undefined
	}
}

/** Two logs of answers as one, each answer once, oldest first. */
export const mergeAttempts = (here: unknown, there: unknown): ReadonlyArray<Row> => {
	const rows = new Map<string, Row>()
	for (const list of [there, here])
		if (Array.isArray(list)) for (const row of list) if (isRow(row)) rows.set(row.attempt_id, row)
	return [...rows.values()].sort((a, b) =>
		a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0,
	)
}

/** Lays the kid's own name and level over the settings the lessons read. */
export const nameKid = (device: Device): void => {
	const kid = device.family.kids.find((k) => k.id === device.kid)
	if (!kid) return
	const settings = skipSetup(loadSettings())
	if (settings.name === kid.name && settings.current.level === kid.level)
		return saveSettings(settings)
	saveSettings({
		...settings,
		name: kid.name,
		current:
			settings.current.level === kid.level
				? settings.current
				: { level: kid.level, unit: 1, week: 1 },
	})
}

/**
 * Brings the kid's work to this device. Answers from both sides are kept. Any other part changed
 * here since it was last sent stays (and is sent next); otherwise the server's is newer.
 */
export const takeUp = (device: Device) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		if (device.kid === null) return device
		const there = yield* client.state({ params: { kid: device.kid } })
		const sent: Record<string, string> = { ...device.sent }
		for (const [key, store] of Object.entries(STORED) as Array<[StateKey, string]>) {
			const value = there[key]
			if (value === undefined) continue
			const raw = localStorage.getItem(store)
			const theirs = JSON.stringify(value)
			if (key === "attempts") {
				const merged = JSON.stringify(mergeAttempts(parse(raw), value))
				localStorage.setItem(store, merged)
				if (mergeAttempts([], value).length === mergeAttempts(parse(raw), value).length)
					sent[key] = fingerprint(merged)
				continue
			}
			if (key === "compare") {
				const merged = JSON.stringify(mergeRounds(value, parse(raw)))
				localStorage.setItem(store, merged)
				if (merged === JSON.stringify(mergeRounds(value))) sent[key] = fingerprint(merged)
				continue
			}
			if (key === "facts") {
				const merged = JSON.stringify(mergeFacts(value, parse(raw)))
				localStorage.setItem(store, merged)
				if (merged === JSON.stringify(mergeFacts(value))) sent[key] = fingerprint(merged)
				continue
			}
			if (key === "log") {
				// Two grown-ups can teach the same day on two devices, and their agent can too.
				const merged = JSON.stringify(mergeLogs(value, parse(raw)))
				localStorage.setItem(store, merged)
				if (merged === JSON.stringify(cleanLog(value))) sent[key] = fingerprint(merged)
				continue
			}
			const changedHere = raw !== null && sent[key] !== undefined && sent[key] !== fingerprint(raw)
			if (changedHere) continue
			localStorage.setItem(store, theirs)
			sent[key] = fingerprint(theirs)
		}
		nameKid(device)
		return { ...device, sent }
	})

/** Sends what changed here. Fails with the parts already sent kept, so nothing is sent twice. */
export const send = (device: Device, keep: (device: Device) => void) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		if (device.kid === null) return device
		let now = device
		for (const [key, raw] of unsent(device)) {
			const value = parse(raw)
			if (value === undefined) continue
			yield* client.putState({
				params: { kid: device.kid, key },
				payload: { value: value as Schema.Json },
			})
			now = { ...now, sent: { ...now.sent, [key]: fingerprint(raw) } }
			keep(now)
		}
		return now
	})

/** Brings the kid's version of the course; `moved` when it isn't the one this page is showing. */
export const version = (device: Device) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		if (device.kid === null) return { device, moved: false }
		const latest = yield* client.version({ params: { kid: device.kid } })
		if (latest.mark === device.mark) return { device, moved: false }
		localStorage.setItem(FAMILY_STORE_KEY, JSON.stringify(latest.edits))
		return { device: { ...device, mark: latest.mark, pictures: latest.pictures }, moved: true }
	})
