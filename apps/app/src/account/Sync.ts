/**
 * Keeps one kid's work the same on this device and on the server.
 *
 * `takeUp` brings a kid's work here, `send` sends what changed here, `version` brings the course as
 * their agent last left it. Each part is compared with what the server last had, so work done
 * offline is sent whenever the server is next in reach, however long that takes. Both ends join two
 * copies the same way (@playhouse/family work.ts), so devices never write over each other's.
 */
import { jsonText, storedText } from "@playhouse/family/storage"
import type { Refused, StateKey, Version } from "@playhouse/family/api"
import { mergeWork } from "@playhouse/family/work"
import { Effect, Schema } from "effect"
import { cleared, clearedIsSent } from "../engine/cleared"
import { saveAttempts } from "../engine/mastery"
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
		return JSON.parse(jsonText(raw))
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
 * Brings the kid's work to this device. A part that hasn't changed here since it was sent is the
 * server's; one that has is both together, and is sent next. Gives back the parts that are now
 * different here. `still` is asked once the server has answered: false leaves this device alone, and
 * from there to the end nothing waits, so nobody sees one kid's work half laid over another's.
 */
export const takeUp = (device: Device, still: () => boolean = () => true) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const changed: StateKey[] = []
		if (device.kid === null) return { device, changed }
		const there = yield* client.state({ params: { kid: device.kid } })
		if (!still()) return { device, changed }
		const sent: Record<string, string> = { ...device.sent }
		for (const [key, store] of Object.entries(STORED) as Array<[StateKey, string]>) {
			const value = there[key]
			if (value === undefined || (cleared() as readonly string[]).includes(key)) continue
			const raw = localStorage.getItem(store)
			const theirs = JSON.stringify(value)
			const plain = raw === null ? null : jsonText(raw)
			const here = parse(plain)
			const sentBefore = raw !== null && sent[key] === fingerprint(raw)
			// before the first time, the device's settings are only the ones it came with
			const now =
				key === "attempts"
					? JSON.stringify(mergeAttempts(here, value))
					: here === undefined || sentBefore || (key === "settings" && sent[key] === undefined)
						? theirs
						: JSON.stringify(mergeWork(key, value, here))
			if (now !== plain) {
				if (key === "attempts") saveAttempts(mergeAttempts(here, value))
				else
					localStorage.setItem(store, key === "progress" || key === "log" ? storedText(now) : now)
				changed.push(key)
			}
			if (now === (key === "attempts" ? JSON.stringify(mergeAttempts([], value)) : theirs))
				sent[key] = fingerprint(localStorage.getItem(store) ?? now)
		}
		const before = localStorage.getItem(STORED.settings)
		nameKid(device)
		if (localStorage.getItem(STORED.settings) !== before && !changed.includes("settings"))
			changed.push("settings")
		return { device: { ...device, sent }, changed }
	})

/**
 * Sends what changed here. Fails with the parts already sent kept, so nothing is sent twice. A part the
 * server won't take fails it too, but only once the parts after it have been sent.
 */
export const send = (device: Device, keep: (device: Device) => void) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		if (device.kid === null) return device
		const { kid } = device
		let now = device
		const refused: Refused[] = []
		/** Whether the server has the part now. */
		const put = (key: StateKey, raw: string, replace: boolean) =>
			Effect.gen(function* () {
				const value = parse(raw)
				if (value === undefined) return true
				const no = yield* client
					.putState({
						params: { kid, key },
						payload: {
							value: value as Schema.Json,
							...(replace ? { replace: true as const } : {}),
						},
					})
					.pipe(
						Effect.as(undefined),
						Effect.catchTag("Refused", (error) => Effect.succeed(error)),
					)
				if (no !== undefined) {
					refused.push(no)
					return false
				}
				now = { ...now, sent: { ...now.sent, [key]: fingerprint(raw) } }
				keep(now)
				return true
			})
		for (const key of cleared())
			if (yield* put(key, localStorage.getItem(STORED[key]) ?? "{}", true)) clearedIsSent(key)
		// what was cleared here and not taken there yet must not be joined with what is there
		const waiting = cleared() as readonly string[]
		for (const [key, raw] of unsent(now)) if (!waiting.includes(key)) yield* put(key, raw, false)
		if (refused[0] !== undefined) return yield* refused[0]
		return now
	})

/** A kid's version of the course as the server has it now. Nothing here changes until it is laid out. */
export const askVersion = (kid: string) =>
	Effect.flatMap(FamilyClient, (client) => client.version({ params: { kid } }))

/** Lays a version over the course on this device; `moved` when it isn't the one this page is showing. */
export const layVersion = (device: Device, latest: typeof Version.Type) => {
	if (latest.mark === device.mark) return { device, moved: false }
	localStorage.setItem(FAMILY_STORE_KEY, JSON.stringify(latest.edits))
	return { device: { ...device, mark: latest.mark, pictures: latest.pictures }, moved: true }
}

/** Brings the kid's version of the course. `still` is asked as in `takeUp`. */
export const version = (device: Device, still: () => boolean = () => true) =>
	Effect.gen(function* () {
		if (device.kid === null) return { device, moved: false }
		const latest = yield* askVersion(device.kid)
		return still() ? layVersion(device, latest) : { device, moved: false }
	})
