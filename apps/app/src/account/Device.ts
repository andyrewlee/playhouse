/**
 * What this device keeps of the family's account: who is signed in, which kid's work is in this
 * browser's storage now, and what the server already has of it. The kid's own work stays under the
 * keys the engine has always used (engine/*.ts), one kid at a time, so lessons work offline and the
 * pure code that reads them knows nothing of accounts.
 */
import {
	Family,
	Picture,
	STATE_KEYS,
	type StateKey,
	type Family as FamilyValue,
} from "@playhouse/family/api"
import { Option, Schema } from "effect"
import { CLEARED_KEY } from "../engine/cleared"
import { hasFields, keptRecord } from "../engine/kept"

export const DEVICE_KEY = "playhouse-account-v1"

/** Where the engine keeps each part of a kid's work. */
export const STORED: Readonly<Record<StateKey, string>> = {
	settings: "playhouse-settings-v1",
	attempts: "playhouse-attempts-v1",
	played: "playhouse-course-played-v1",
	done: "playhouse-done-v1",
	progress: "playhouse-progress-v1",
	warmup: "playhouse-warmup-v1",
	selfcheck: "playhouse-selfcheck-v1",
	fluency: "playhouse-fluency-v1",
	log: "playhouse-log-v1",
	compare: "playhouse-compare-v1",
	facts: "playhouse-facts-v1",
}
/**
 * The kid's version of the course. The key is here, not in course/family.ts, which reads it as it
 * loads: nothing the account needs may load that before the version has been fetched (main.ts).
 */
export const FAMILY_STORE_KEY = "playhouse-family-v1"
/** Where a child is in today's lessons (islands/player/place.ts). */
export const PLACES_KEY = "playhouse-places-v1"
/** Today's screen time of the kid in use (engine/screentime.ts). */
const TIME_KEY = "playhouse-screen-time-v1"
/** The screen time of the family's other kids, by kid, until it is their turn again. */
const TIMES_KEY = "playhouse-screen-times-v1"
/** Kept on the device only, but still one kid's: today's screen time, and what was cleared here. */
const LOCAL_ONLY = [TIME_KEY, CLEARED_KEY]

export const Device = Schema.Struct({
	person: Schema.String,
	mcp: Schema.String,
	family: Family,
	/** The kid whose work is in this browser's storage. */
	kid: Schema.NullOr(Schema.String),
	/** The version of the course that is laid over it (`Version.mark`). */
	mark: Schema.String,
	pictures: Schema.Array(Picture),
	/** A fingerprint of each part as the server last had it. */
	sent: Schema.Record(Schema.String, Schema.String),
})
export type Device = typeof Device.Type

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Device))
/**
 * What must be read whichever version of the app wrote it: whose work is here and what of it was sent.
 * The rest comes from the server again.
 */
const decodeOwner = Schema.decodeUnknownOption(
	Schema.fromJsonString(
		Schema.Struct({
			person: Schema.String,
			mcp: Schema.String,
			kid: Schema.NullOr(Schema.String),
			sent: Schema.Record(Schema.String, Schema.String),
		}),
	),
)

export const readDevice = (): Device | null => {
	try {
		const raw = localStorage.getItem(DEVICE_KEY)
		return Option.getOrElse(decode(raw), () =>
			Option.match(decodeOwner(raw), {
				onNone: () => null,
				onSome: ({ person, mcp, kid, sent }) => ({
					...newDevice(person, mcp, { person, kids: [], agents: [], pictures: [] }),
					kid,
					sent,
				}),
			}),
		)
	} catch {
		return null
	}
}

export const keepDevice = (device: Device): void =>
	localStorage.setItem(DEVICE_KEY, JSON.stringify(device))

export const newDevice = (person: string, mcp: string, family: FamilyValue): Device => ({
	person,
	mcp,
	family,
	kid: null,
	mark: "",
	pictures: [],
	sent: {},
})

const keepAll = (key: string, all: ReadonlyArray<readonly [string, unknown]>): void => {
	if (all.length === 0) localStorage.removeItem(key)
	else localStorage.setItem(key, JSON.stringify(Object.fromEntries(all)))
}
const isText = (entry: unknown): entry is string => typeof entry === "string"

/** Forgets the places in lessons and the screen time of every kid who isn't `staying`. */
export const forgetOthers = (staying: ReadonlyArray<string>): void => {
	const places = keptRecord(PLACES_KEY, (e): e is { kid: string } =>
		hasFields(e, { kid: "string" }),
	)
	keepAll(
		PLACES_KEY,
		Object.entries(places).filter(([, { kid }]) => staying.includes(kid)),
	)
	const times = Object.entries(keptRecord(TIMES_KEY, isText))
	keepAll(
		TIMES_KEY,
		times.filter(([kid]) => staying.includes(kid)),
	)
}

/**
 * Takes one kid's work and version of the course off this device. A family takes turns on one tablet,
 * so for the kids who are `staying`, their places in lessons and today's screen time wait here.
 */
export const forgetKid = (staying: ReadonlyArray<string> = []): void => {
	const kid = readDevice()?.kid ?? null
	const time = localStorage.getItem(TIME_KEY)
	if (kid !== null && time !== null)
		keepAll(TIMES_KEY, Object.entries({ ...keptRecord(TIMES_KEY, isText), [kid]: time }))
	forgetOthers(staying)
	for (const key of [...Object.values(STORED), ...LOCAL_ONLY, FAMILY_STORE_KEY])
		localStorage.removeItem(key)
}

/** Gives the kid now in use the screen time that waited for them, so their day's limit goes on. */
export const bringTime = (kid: string | null): void => {
	const times = keptRecord(TIMES_KEY, isText)
	const time = kid === null ? undefined : times[kid]
	if (time === undefined) return
	localStorage.setItem(TIME_KEY, time)
	keepAll(
		TIMES_KEY,
		Object.entries(times).filter(([other]) => other !== kid),
	)
}

/** A short fingerprint of a stored value: only ever compared with another made here. */
export const fingerprint = (value: string): string => {
	let a = 0xdeadbeef
	let b = 0x41c6ce57
	for (let i = 0; i < value.length; i++) {
		const c = value.charCodeAt(i)
		a = Math.imul(a ^ c, 2654435761)
		b = Math.imul(b ^ c, 1597334677)
	}
	return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}.${value.length.toString(36)}`
}

/** The parts of the kid's work the server doesn't have yet, as this device keeps them. */
export const unsent = (device: Device): ReadonlyArray<readonly [StateKey, string]> =>
	STATE_KEYS.flatMap((key) => {
		const raw = localStorage.getItem(STORED[key])
		return raw === null || device.sent[key] === fingerprint(raw) ? [] : [[key, raw] as const]
	})
