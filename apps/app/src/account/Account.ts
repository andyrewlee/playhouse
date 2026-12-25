/**
 * The family's account in the app: signed out, or a parent with their kids, one of whom is in use.
 *
 * `openAccount` runs before the app is loaded (main.ts), because the course is laid out once, at
 * start-up, from the kid's version of it. On a device that has met the kid before it answers from
 * storage at once, so lessons open offline; `keepUp` then follows the server while the page is open.
 * A new kid, or a version an agent has changed, starts the page again.
 */
import type { Family, KidChange, NewKid, StateKey } from "@playhouse/family/api"
import { Effect, Layer, Schedule, type Schema } from "effect"
import { Atom } from "effect/reactivity"
import { UiAtom } from "effect/ui"
import { asideFor, dropAside, hasWorkHere, setAside } from "./Aside"
import { FamilyClient } from "./Client"
import {
	forgetKid,
	keepDevice,
	newDevice,
	readDevice,
	DEVICE_KEY,
	unsent,
	type Device,
} from "./Device"
import { cleared, clearedIsSent } from "../engine/cleared"
import { loadSettings } from "../engine/settings"
import { nameKid, send, takeUp, version } from "./Sync"

export type AccountState =
	/** `reachable` is false in a copy with no server behind it, where there is nothing to sign in to. */
	| {
			readonly _tag: "SignedOut"
			readonly reachable: boolean
			readonly was: string | null
			/** The server didn't answer, so whether anyone is signed in isn't known. */
			readonly away?: boolean
	  }
	| { readonly _tag: "SignedIn"; readonly device: Device }

let state: AccountState = { _tag: "SignedOut", reachable: false, was: null }
const listeners = new Set<() => void>()

export const accountNow = (): AccountState => state
const become = (next: AccountState): void => {
	state = next
	for (const listener of listeners) listener()
}
/** Keeps the device record and shows it. */
const settle = (device: Device): void => {
	keepDevice(device)
	become({ _tag: "SignedIn", device })
}
/** Sets the account by hand, for tests. */
export const pretendAccount = (next: AccountState): void => {
	coverWith(null)
	become(next)
}

/** The account as the pages read it. */
export const Account = UiAtom.share(
	Atom.keepAlive(
		Atom.make((get): AccountState => {
			const listener = () => get.setSelf(state)
			listeners.add(listener)
			get.addFinalizer(() => listeners.delete(listener))
			return state
		}),
	),
	{ name: "Account" },
)

let cover: string | null = null
const coverListeners = new Set<() => void>()
const coverWith = (words: string | null): void => {
	cover = words
	for (const listener of coverListeners) listener()
}
/**
 * What the page waits for while another kid's day is brought here, or null. Until then the page still
 * shows the last kid's day, and nothing ticked on it could be kept for the right one.
 */
export const Cover = UiAtom.share(
	Atom.keepAlive(
		Atom.make((get): string | null => {
			const listener = () => get.setSelf(cover)
			coverListeners.add(listener)
			get.addFinalizer(() => coverListeners.delete(listener))
			return cover
		}),
	),
	{ name: "Cover" },
)

const live = <A, E>(effect: Effect.Effect<A, E, FamilyClient>) =>
	Effect.runPromise(Effect.provide(effect, FamilyClient.layer))

const deviceNow = (): Device | null => (state._tag === "SignedIn" ? state.device : null)

/** Makes a kid the one in use, with their work and their version of the course on this device. */
const activate = (device: Device, kid: string | null) =>
	Effect.gen(function* () {
		moving = true
		// what was cleared here before this kid was in use says nothing about their work
		for (const key of cleared()) clearedIsSent(key)
		const chosen: Device = { ...device, kid, mark: "", pictures: [], sent: {} }
		const { device: taken } = yield* takeUp(chosen)
		const { device: ready } = yield* version(taken)
		settle(ready)
	}).pipe(
		Effect.ensuring(
			Effect.sync(() => {
				moving = false
			}),
		),
	)

/**
 * One kid's work is being put away and another's taken up: until that is done, what is on this device
 * isn't the work of the kid the device's record names, so nothing is sent and nothing is brought.
 */
let moving = false
const putAway = (): void => {
	moving = true
	mayBeOld = true
	forgetKid()
}

const workListeners = new Set<(changed: readonly StateKey[]) => void>()
/** Calls `listener` with the parts of the kid's work another device changed, once they are here. */
export const onWork = (listener: (changed: readonly StateKey[]) => void): (() => void) => {
	workListeners.add(listener)
	return () => void workListeners.delete(listener)
}

/** The app is on the page, and has read what was on this device. */
let opened = false

/** What this page was opened with has changed since. */
let behind = false

const pickKid = (family: Family, before: string | null): string | null =>
	family.kids.find((k) => k.id === before)?.id ?? family.kids[0]?.id ?? null

/** Asks the server who is here, and brings their family. */
const refresh = Effect.gen(function* () {
	const client = yield* FamilyClient
	const me = yield* client.me
	const kept = readDevice()
	if (me.person === null) {
		become({ _tag: "SignedOut", reachable: true, was: kept?.person ?? null })
		return
	}
	// Someone else signed in here: the last family's work is not theirs to see.
	const mine = kept !== null && kept.person === me.person
	if (kept !== null && !mine) {
		forgetKid()
		dropAside()
	}
	const family = yield* client.family()
	const device: Device = mine
		? { ...kept, mcp: me.mcp, family }
		: newDevice(me.person, me.mcp, family)
	const kid = pickKid(family, device.kid)
	if (device.kid === null && kid !== null && hasWorkHere()) {
		// A child may be in the middle of it: ask again when they are done.
		if (busy()) return
		setAside(me.person)
		// An open page still has that work in mind, and must not write it down as this kid's.
		if (opened) return yield* reload
	}
	if (kid !== device.kid) {
		if (device.kid !== null) putAway()
		yield* activate(device, kid)
		return
	}
	const [was, is] = [kept, device].map((d) => d?.family.kids.find((k) => k.id === kid))
	settle(device)
	if (was && is && (was.name !== is.name || was.level !== is.level)) {
		// Changed on another device, or by an agent.
		nameKid(device)
		behind = true
	}
})

/** True where there is a server to ask: not in the single-file copy, nor in a file opened by hand. */
const served = (): boolean =>
	import.meta.env?.MODE !== "single" && /^https?:$/u.test(location.protocol)

/** Before the app loads: whose course is it? */
export const openAccount = async (): Promise<void> => {
	if (!served()) return
	const kept = readDevice()
	if (kept !== null && kept.kid !== null) {
		become({ _tag: "SignedIn", device: kept })
		return
	}
	await live(refresh.pipe(Effect.timeout("4 seconds"))).catch(() => {
		// Out of reach: the library and lessons work signed out, and keepUp asks again.
		if (state._tag === "SignedOut" && !state.reachable)
			become({ _tag: "SignedOut", reachable: false, was: kept?.person ?? null, away: true })
	})
}

// ---------------------------------------------------------------- while the page is open

const reload = Effect.sync(() => location.reload())

/** Something a new page would cut off: a lesson being played, or words being typed. */
const busy = (): boolean =>
	document.querySelector(".app-child, dialog[open]") !== null ||
	/^(?:input|textarea|select)$/iu.test(document.activeElement?.tagName ?? "")

/** The level picked in the app is the kid's level, so their agent works at it too. */
const sendLevel = Effect.gen(function* () {
	const device = deviceNow()
	const kid = device?.family.kids.find((k) => k.id === device.kid)
	const level = loadSettings().current.level
	if (!device || !kid || kid.level === level) return
	const client = yield* FamilyClient
	const family = yield* client.updateKid({ params: { kid: kid.id }, payload: { level } })
	settle({ ...device, family })
})

const sendWork = Effect.gen(function* () {
	const device = deviceNow()
	if (moving || !device || device.kid === null) return
	if (unsent(device).length === 0 && cleared().length === 0) return
	yield* sendLevel
	yield* send(deviceNow() ?? device, settle)
})

/** Another device may have added to the kid's work since this page last looked. */
let mayBeOld = true

/** Brings what other devices did, unless a child is in the middle of something. */
const bringWork = Effect.gen(function* () {
	const device = deviceNow()
	if (!mayBeOld || moving || busy() || !device || device.kid === null) return
	const still = () => !moving && !busy() && deviceNow()?.kid === device.kid
	const taken = yield* takeUp(device, still)
	const now = deviceNow()
	if (!still() || !now) return
	mayBeOld = false
	settle({ ...now, sent: taken.device.sent })
	if (taken.changed.length > 0) for (const listener of workListeners) listener(taken.changed)
})

const catchUp = Effect.gen(function* () {
	const before = deviceNow()?.kid ?? null
	yield* refresh
	const device = deviceNow()
	if (!device) return
	if (device.kid !== before) {
		behind = true
		return
	}
	const latest = yield* version(device)
	if (latest.moved) {
		settle(latest.device)
		behind = true
	}
	yield* bringWork
})

const showLatest = Effect.suspend(() => (behind && !busy() ? reload : Effect.void))

const whenSeen = <E>(step: Effect.Effect<void, E, FamilyClient>) =>
	Effect.suspend(() => (document.visibilityState === "visible" ? step : Effect.void)).pipe(
		Effect.ignore,
	)

/** Follows the server while the page is open: work goes up, the agent's changes come down. */
export const keepUp = (): void => {
	if (!served()) return
	opened = true
	const everySoOften = Effect.all(
		[
			whenSeen(sendWork).pipe(Effect.repeat(Schedule.spaced("4 seconds"))),
			whenSeen(catchUp).pipe(Effect.repeat(Schedule.spaced("12 seconds"))),
			showLatest.pipe(Effect.repeat(Schedule.spaced("1 second"))),
		],
		{ concurrency: "unbounded", discard: true },
	)
	void live(everySoOften)
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "visible") mayBeOld = true
		void live((document.visibilityState === "visible" ? catchUp : sendWork).pipe(Effect.ignore))
	})
}

// ---------------------------------------------------------------- what the pages ask for

const signedIn = Effect.suspend(() => {
	const device = deviceNow()
	return device ? Effect.succeed(device) : Effect.die(new Error("Nobody is signed in."))
})

/** Asks the server about the family now, as the Connect page does for agents just connected. */
export const checkFamily = Effect.gen(function* () {
	if (deviceNow() === null) return
	const client = yield* FamilyClient
	const family = yield* client.family()
	settle({ ...(yield* signedIn), family })
})

/** The first kid takes over what was done here before signing in; a later one starts their own. */
export const addKid = (kid: typeof NewKid.Type) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const device = yield* signedIn
		const known = new Set(device.family.kids.map((k) => k.id))
		const family = yield* client.addKid({ payload: kid })
		const added = family.kids.find((k) => !known.has(k.id))?.id ?? null
		if (device.kid !== null) return settle({ ...device, family })
		yield* activate({ ...device, family }, added)
		yield* reload
	})

export const updateKid = (id: string, change: typeof KidChange.Type) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const family = yield* client.updateKid({ params: { kid: id }, payload: change })
		const device = yield* signedIn
		settle({ ...device, family })
		if (id === device.kid) nameKid({ ...device, family })
		if (id !== device.kid || (change.name === undefined && change.level === undefined)) return
		// The page read the old name and level when it opened.
		yield* send(yield* signedIn, settle)
		yield* activate(yield* signedIn, id)
		yield* reload
	})

export const removeKid = (id: string) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const family = yield* client.removeKid({ params: { kid: id } })
		const device = yield* signedIn
		if (id !== device.kid) return settle({ ...device, family })
		putAway()
		yield* activate({ ...device, family }, pickKid(family, null))
		yield* reload
	})

/** Puts what was done here before signing in with the kid the parent says did it. */
export const giveAside = (id: string) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const device = yield* signedIn
		const aside = asideFor(device.person)
		if (aside === null) return
		// The server joins each part with what it has, so trying again after a failure adds nothing twice.
		for (const [key, value] of Object.entries(aside.parts))
			yield* client.putState({
				params: { kid: id, key: key as StateKey },
				payload: { value: value as Schema.Json },
			})
		dropAside()
		settle(yield* signedIn)
		if (id !== device.kid) return
		const taken = yield* takeUp(yield* signedIn)
		settle(taken.device)
		yield* reload
	})

/** Takes it off this device for good. */
export const leaveAside = Effect.sync(() => {
	dropAside()
	become({ ...state })
})

/** Puts one kid's work away and takes up another's. Needs the server, so nothing unsent is lost. */
export const switchKid = (id: string) =>
	Effect.gen(function* () {
		const name = (yield* signedIn).family.kids.find((k) => k.id === id)?.name
		coverWith(name ? `Getting ${name}'s day ready...` : "Getting ready...")
		yield* send(yield* signedIn, settle)
		const client = yield* FamilyClient
		yield* client.family()
		const device = yield* signedIn
		putAway()
		yield* activate(device, id)
		yield* Effect.sync(() => {
			location.hash = "#/today"
		})
		yield* reload
	}).pipe(
		// When it works the new page takes the cover away; when it doesn't, this page goes on.
		Effect.onError(() => Effect.sync(() => coverWith(null))),
	)

/** The course as it now is for this kid, after a change made on this page. */
export const showVersion = Effect.gen(function* () {
	const latest = yield* version(yield* signedIn)
	settle(latest.device)
	if (latest.moved) yield* reload
})

export const disconnectAgent = (agent: string) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const family = yield* client.disconnect({ params: { agent } })
		settle({ ...(yield* signedIn), family })
	})

/** Signs out here: sends what's unsent, then takes the family's work off this device. */
export const signOut = Effect.gen(function* () {
	const client = yield* FamilyClient
	yield* send(yield* signedIn, settle)
	yield* client.signOut
	yield* Effect.sync(() => {
		forgetKid()
		localStorage.removeItem(DEVICE_KEY)
		location.assign("./")
	})
})

/** The layer the pages' Commands run with. */
export const accountLayer: Layer.Layer<FamilyClient> = FamilyClient.layer

/** The PDF of a lesson's or unit's own pages, drawn for the kid in use when it is opened. */
export const kidPagesHref = (owner: string | undefined): string | null => {
	const account = accountNow()
	return owner === undefined || account._tag === "SignedOut" || account.device.kid === null
		? null
		: `/api/kids/${account.device.kid}/pages/${encodeURIComponent(owner)}.pdf`
}
