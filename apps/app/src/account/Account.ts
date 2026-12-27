/**
 * The family's account in the app: signed out, or a parent with their kids, one of whom is in use.
 *
 * `openAccount` runs before the app is loaded (main.ts), because the course is laid out once, at
 * start-up, from the kid's version of it. On a device that has met the kid before it answers from
 * storage at once, so lessons open offline; `keepUp` then follows the server while the page is open.
 * A new kid, or a version an agent has changed, starts the page again.
 */
import {
	Refused,
	type Family,
	type KidChange,
	type NewKid,
	type StateKey,
} from "@playhouse/family/api"
import { Effect, Layer, Schedule, type Schema } from "effect"
import { Atom } from "effect/reactivity"
import { UiAtom } from "effect/ui"
import { reserveAside, asideFor, dropAside, hasWorkHere, setAside } from "./Aside"
import { FamilyClient } from "./Client"
import {
	bringTime,
	forgetKid,
	forgetOthers,
	keepDevice,
	newDevice,
	readDevice,
	DEVICE_KEY,
	fingerprint,
	STORED,
	unsent,
	type Device,
} from "./Device"
import { cleared, clearedIsSent } from "../engine/cleared"
import { clearClips } from "../engine/clips"
import { loadSettings } from "../engine/settings"
import { setupOf } from "../state/setup"
import { askVersion, layVersion, nameKid, send, takeUp, uploads, version } from "./Sync"

export type AccountState =
	/** `reachable` is false in a copy with no server behind it, where there is nothing to sign in to. */
	| {
			readonly _tag: "SignedOut"
			readonly reachable: boolean
			readonly was: string | null
			/** The server didn't answer, so whether anyone is signed in isn't known. */
			readonly away?: boolean
			/** The first answer is slow and still awaited: nobody is asked how old their child is until it is here. */
			readonly asking?: boolean
	  }
	| { readonly _tag: "SignedIn"; readonly device: Device }

let state: AccountState = { _tag: "SignedOut", reachable: false, was: null }
const listeners = new Set<() => void>()

export const accountNow = (): AccountState => state
const become = (next: AccountState): void => {
	state = next
	for (const listener of listeners) listener()
}
/** Keeps the device record and shows it. A kid who is no longer in the family leaves nothing here. */
const settle = (device: Device): void => {
	keepDevice(device)
	forgetOthers(device.family.kids.map((k) => k.id))
	become({ _tag: "SignedIn", device })
}
/** Sets the account by hand, for tests. */
export const pretendAccount = (next: AccountState): void => {
	coverWith(null)
	moving = false
	if (next._tag === "SignedIn") keepDevice(next.device)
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

/**
 * Another tab or window of this browser has taken up another kid, or signed out. Storage is one for
 * all of them, so what is in it is no longer the work of the kid this page knows: it must send none of
 * it, write nothing down, and start again.
 */
export const elsewhere = (): boolean => {
	const device = deviceNow()
	if (device === null) return false
	const kept = readDevice()
	return kept === null || kept.person !== device.person || kept.kid !== device.kid
}

/**
 * One kid's work is being changed for another's: until that is done, nothing is sent and nothing is
 * brought.
 */
let moving = false

/** This device still holds the work of the kid it did when `device` was read. */
const isHere = (device: Device): boolean => {
	const now = deviceNow()
	return !moving && !elsewhere() && now?.person === device.person && now.kid === device.kid
}
/** Keeps what a slow answer brought, unless this device has moved on to another kid since. */
const settleHere = (device: Device): void => {
	if (isHere(device)) settle(device)
}
/** An unsent choice of grade must reach the profile before a switch or sign-out clears settings. */
const newLevel = (device: Device) => {
	const kid = device.family.kids.find((k) => k.id === device.kid)
	const raw = localStorage.getItem(STORED.settings)
	if (!kid || raw === null || device.sent.settings === fingerprint(raw)) return
	const settings = loadSettings()
	if (setupOf(settings).done && settings.current.level !== kid.level) return settings.current.level
}

const sendHere = (device: Device) =>
	Effect.gen(function* () {
		if (!isHere(device)) return device
		const level = newLevel(device)
		if (level && device.kid !== null) {
			const client = yield* FamilyClient
			const family = yield* client.updateKid({ params: { kid: device.kid }, payload: { level } })
			if (!isHere(device)) return device
			settle({ ...(deviceNow() ?? device), family })
		}
		return yield* send(deviceNow() ?? device, settleHere, () => isHere(device))
	})

/**
 * Makes a kid the one in use, with their work and their version of the course on this device. `clean`
 * takes the last kid's off first. Everything is asked for before anything here is touched, so when the
 * connection drops halfway the last kid's work is still whole and still theirs.
 */
const activate = (device: Device, kid: string | null, clean: boolean) =>
	Effect.gen(function* () {
		moving = true
		const chosen: Device = { ...device, kid, mark: "", pictures: [], sent: {} }
		const latest = kid === null ? null : yield* askVersion(kid)
		const makeRoom = (): boolean => {
			if (clean) forgetKid(device.family.kids.map((k) => k.id))
			// named first: if the rest fails, what is here is already under the right kid
			keepDevice(chosen)
			if (clean) bringTime(kid)
			// what was cleared here before this kid was in use says nothing about their work
			for (const key of cleared()) clearedIsSent(key)
			return true
		}
		if (kid === null) makeRoom()
		const { device: taken } = yield* takeUp(chosen, makeRoom)
		settle(latest === null ? taken : layVersion(taken, latest).device)
		mayBeOld = true
	}).pipe(
		Effect.ensuring(
			Effect.sync(() => {
				moving = false
			}),
		),
	)

const workListeners = new Set<(changed: readonly StateKey[]) => void>()
/** Calls `listener` with the parts of the kid's work another device changed, once they are here. */
export const onWork = (listener: (changed: readonly StateKey[]) => void): (() => void) => {
	workListeners.add(listener)
	return () => void workListeners.delete(listener)
}

/** The app is on the page, and has read what was on this device. */
let opened = false

export const pageIsOpen = (): void => {
	opened = true
}

/** What this page was opened with has changed since. */
let behind = false

const pickKid = (family: Family, before: string | null): string | null =>
	family.kids.find((k) => k.id === before)?.id ?? family.kids[0]?.id ?? null

/** Takes the family's work off this device, with everything that says whose it was. */
const clearDevice = Effect.sync(() => {
	forgetKid()
	dropAside()
	localStorage.removeItem(DEVICE_KEY)
})

/** The same, for an account that is no more. */
const wipeDevice = Effect.gen(function* () {
	yield* clearDevice
	// the grown-up's own voice too; a browser that won't answer must not hold up the rest
	yield* Effect.promise(clearClips).pipe(Effect.timeout("3 seconds"), Effect.ignore)
})

/**
 * The account was deleted, or everyone signed out, on another device. What this one still has of the
 * family goes too, by `clear`: nothing is sent, and nothing is left on the page with no account behind it.
 */
const signedOutElsewhere = (person: string, clear: Effect.Effect<void>) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const mine = readDevice()?.person === person
		// A child may be in the middle of a lesson: ask again when they are done.
		if (mine && busy()) return
		yield* Effect.ignore(client.signOut)
		// what was done here before anyone signed in was never part of the account
		if (mine) yield* clear
		become({ _tag: "SignedOut", reachable: true, was: null })
		if (mine && opened) yield* reload
	})

/** Asks the server who is here, and brings their family. */
const refresh = Effect.gen(function* () {
	const client = yield* FamilyClient
	const me = yield* client.me
	if (me.person === null) {
		if (!moving) become({ _tag: "SignedOut", reachable: true, was: readDevice()?.person ?? null })
		return
	}
	const { person } = me
	const family = yield* client.family().pipe(
		Effect.catchTags({
			AccountDeleted: () => Effect.as(signedOutElsewhere(person, wipeDevice), null),
			SignInEnded: () => Effect.as(signedOutElsewhere(person, clearDevice), null),
		}),
	)
	if (family === null) return
	// The answers took a while: another kid may be on the way here, or here already.
	if (moving || elsewhere()) return
	const kept = readDevice()
	const mine = kept !== null && kept.person === me.person
	const device: Device = mine
		? { ...kept, mcp: me.mcp, family }
		: newDevice(me.person, me.mcp, family)
	if (kept !== null && !mine) {
		// Someone else signed in here: the last family's work is not theirs to see.
		forgetKid()
		dropAside()
		keepDevice(device)
		// An open page still has that work in mind, and must not write it down as this family's.
		if (opened) return yield* reload
	}
	const kid = pickKid(family, device.kid)
	if (device.kid === null && kid !== null && hasWorkHere()) {
		// A child may be in the middle of it: ask again when they are done.
		if (busy()) return
		setAside(me.person)
		// An open page still has that work in mind, and must not write it down as this kid's.
		if (opened) return yield* reload
	}
	if (kid !== device.kid) {
		// The kid in use was removed on another device, or the first answer was slow. What a child is
		// playing now is still theirs.
		if (busy()) return
		if (!opened) return yield* activate(device, kid, device.kid !== null)
		// An open page was laid out without this kid. Nothing pressed on it may be written down as theirs,
		// so it is covered from before their work is here until a new page has read it.
		coverWith("Getting your day ready...")
		yield* activate(device, kid, device.kid !== null).pipe(
			Effect.onError(() => Effect.sync(() => coverWith(null))),
		)
		return yield* reload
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
		let device: Device = kept
		// Settings that are missing here come from the server, or at least with the kid's name and level.
		if (!setupOf(loadSettings()).done)
			await live(activate(kept, kept.kid, false).pipe(Effect.timeout(patience))).catch(() => {
				nameKid(kept)
				// Only a stand-in until the server answers: sent, it would be written over the kid's own.
				const settings = fingerprint(localStorage.getItem(STORED.settings) ?? "")
				device = { ...kept, sent: { ...kept.sent, settings } }
				keepDevice(device)
			})
		if (state._tag === "SignedOut") become({ _tag: "SignedIn", device })
		return
	}
	const slow = await live(
		refresh.pipe(
			Effect.timeout(patience),
			Effect.as(false),
			Effect.catchTag("TimeoutError", () => Effect.succeed(true)),
		),
	).catch(() => false)
	// Out of reach: the library and lessons work signed out, and keepUp asks again.
	if (state._tag === "SignedOut" && !state.reachable)
		become({
			_tag: "SignedOut",
			reachable: false,
			was: kept?.person ?? null,
			...(slow ? { asking: true } : { away: true }),
		})
}

/** How long the first page waits for the server, in milliseconds. */
let patience = 4000
/** Sets it by hand, for tests. */
export const waitFor = (ms: number): void => {
	patience = ms
}

// ---------------------------------------------------------------- while the page is open

const reload = Effect.sync(() => location.reload())

/** Something a new page would cut off: a lesson being played, or words being typed. */
export const busy = (): boolean =>
	document.querySelector(".app-child, dialog[open]") !== null ||
	/^(?:input|textarea|select)$/iu.test(document.activeElement?.tagName ?? "")

/** Sends what the kid in use did here that the server doesn't have. */
export const sendWork = Effect.gen(function* () {
	const device = deviceNow()
	if (!device || device.kid === null || !isHere(device)) return
	if (unsent(device).length === 0 && cleared().length === 0) return
	yield* sendHere(device)
})

/** Another device may have added to the kid's work since this page last looked. */
let mayBeOld = true

/** Brings what other devices did, unless a child is in the middle of something. */
const bringWork = Effect.gen(function* () {
	const device = deviceNow()
	if (!mayBeOld || busy() || !device || device.kid === null || !isHere(device)) return
	const still = () => !busy() && isHere(device) && !newLevel(deviceNow() ?? device)
	const taken = yield* takeUp(device, still)
	const now = deviceNow()
	if (!still() || !now) return
	mayBeOld = false
	settle({ ...now, sent: taken.device.sent })
	if (taken.changed.length > 0) for (const listener of workListeners) listener(taken.changed)
})

/** Asks what changed since: on other devices, by an agent, or to the account itself. */
export const catchUp = Effect.gen(function* () {
	const before = deviceNow()?.kid ?? null
	yield* refresh
	const device = deviceNow()
	if (!device) return
	if (device.kid !== before) {
		behind = true
		return
	}
	const latest = yield* version(device, () => isHere(device))
	if (latest.moved) {
		const { mark, pictures } = latest.device
		settleHere({ ...(deviceNow() ?? device), mark, pictures })
		behind = true
	}
	yield* bringWork
})

/**
 * The second try after a slow first one. However it ends, the page stops waiting: it knows who is here,
 * or it works signed out.
 */
export const askAgain = Effect.suspend(() =>
	state._tag === "SignedOut" && state.asking
		? catchUp.pipe(
				Effect.timeout("20 seconds"),
				Effect.ignoreCause,
				Effect.andThen(
					Effect.sync(() => {
						if (state._tag === "SignedOut" && state.asking)
							become({ _tag: "SignedOut", reachable: false, was: state.was, away: true })
					}),
				),
			)
		: Effect.void,
)

// The registry is mounted after the account opens. A forced sign-out still clears this device.
let pendingRecords = () => false
export const watchPendingRecords = (read: () => boolean) => {
	pendingRecords = read
}
const requireSaved = Effect.suspend(() =>
	pendingRecords()
		? Effect.fail(
				new Refused({
					message:
						"Save the school log and check notes in this tab before leaving. Free some storage and try again.",
				}),
			)
		: Effect.void,
)

const showLatest = Effect.suspend(() =>
	!moving && (elsewhere() || (behind && !busy() && !pendingRecords())) ? reload : Effect.void,
)

const whenSeen = <E>(step: Effect.Effect<void, E, FamilyClient>) =>
	Effect.suspend(() => (document.visibilityState === "visible" ? step : Effect.void)).pipe(
		// whatever goes wrong once, such as a full storage, the next round tries again
		Effect.ignoreCause,
	)

/** Follows the server while the page is open: work goes up, the agent's changes come down. */
export const keepUp = (): void => {
	if (!served()) return
	pageIsOpen()
	const everySoOften = Effect.all(
		[
			whenSeen(sendWork).pipe(Effect.repeat(Schedule.spaced("4 seconds"))),
			askAgain.pipe(
				Effect.andThen(whenSeen(catchUp).pipe(Effect.repeat(Schedule.spaced("12 seconds")))),
			),
			showLatest.pipe(Effect.repeat(Schedule.spaced("1 second"))),
		],
		{ concurrency: "unbounded", discard: true },
	)
	void live(everySoOften)
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "visible") mayBeOld = true
		void live(
			(document.visibilityState === "visible" ? catchUp : sendWork).pipe(Effect.ignoreCause),
		)
	})
	// Told at once when another tab takes up another kid, before this one writes anything down.
	window.addEventListener("storage", ({ key }) => {
		if (key === null || key === DEVICE_KEY) void live(showLatest)
	})
}

// ---------------------------------------------------------------- what the pages ask for

const signedIn = Effect.suspend(() => {
	const device = deviceNow()
	return device ? Effect.succeed(device) : Effect.die(new Error("Nobody is signed in."))
})
/**
 * Goes on only while this tab's kid is still the one in this browser's storage. Asked before what a page
 * asks for is begun, and again once the server has answered: kept after another tab took up another kid,
 * the answer would put this kid's name on the other's work. This page starts again instead.
 */
const stillOurs = Effect.suspend(() =>
	elsewhere() ? Effect.andThen(reload, Effect.never) : Effect.void,
)

/** Asks the server about the family now, as the Connect page does for agents just connected. */
export const checkFamily = Effect.gen(function* () {
	if (deviceNow() === null) return
	const client = yield* FamilyClient
	const family = yield* client.family()
	yield* stillOurs
	settle({ ...(yield* signedIn), family })
})

/** The first kid takes over what was done here before signing in; a later one starts their own. */
export const addKid = (kid: typeof NewKid.Type) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const device = yield* signedIn
		// Another device may have added a sibling since this roster was loaded.
		const { addedKid, ...family } = yield* client.addKid({ payload: kid })
		yield* stillOurs
		if (device.kid !== null) return settle({ ...device, family })
		yield* activate({ ...device, family }, addedKid, false)
		// The first child is added to start teaching them: their day comes next.
		yield* Effect.sync(() => {
			location.hash = "#/"
		})
		yield* reload
	})

export const updateKid = (id: string, change: typeof KidChange.Type) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		if (id === deviceNow()?.kid) yield* requireSaved
		const family = yield* client.updateKid({ params: { kid: id }, payload: change })
		yield* stillOurs
		const device = yield* signedIn
		settle({ ...device, family })
		if (id === device.kid) nameKid({ ...device, family })
		if (id !== device.kid || (change.name === undefined && change.level === undefined)) return
		// The page read the old name and level when it opened.
		yield* sendHere(yield* signedIn)
		yield* activate(yield* signedIn, id, false)
		yield* reload
	})

export const removeKid = (id: string) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const family = yield* client.removeKid({ params: { kid: id } })
		yield* stillOurs
		const device = yield* signedIn
		if (id !== device.kid) return settle({ ...device, family })
		yield* activate({ ...device, family }, pickKid(family, null), true)
		yield* reload
	})

/** Puts what was done here before signing in with the kid the parent says did it. */
export const giveAside = (id: string) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const device = yield* signedIn
		yield* stillOurs
		if (!device.family.kids.some((k) => k.id === id))
			return yield* new Refused({ message: "That child is no longer on this account." })
		const aside = yield* Effect.try({
			try: () => reserveAside(device.person, id),
			catch: () =>
				new Refused({
					message: "This device could not save your choice. Free some storage and try again.",
				}),
		})
		if (aside === null)
			return yield* new Refused({
				message: "The saved work changed in another tab. Reload this page.",
			})
		// The server joins each part with what it has, so trying again after a failure adds nothing twice.
		for (const [key, value] of Object.entries(aside.parts))
			for (const chunk of uploads(key as StateKey, value))
				yield* client.putState({
					params: { kid: id, key: key as StateKey },
					payload: { value: chunk as Schema.Json },
				})
		yield* stillOurs
		if (asideFor(device.person)?.destination === id) dropAside()
		settle(yield* signedIn)
		if (id !== device.kid) return
		const taken = yield* takeUp(yield* signedIn, () => !elsewhere())
		yield* stillOurs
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
		yield* stillOurs
		yield* requireSaved
		yield* sendHere(yield* signedIn)
		yield* stillOurs
		yield* requireSaved
		yield* activate(yield* signedIn, id, true)
		yield* Effect.sync(() => {
			// "Hand to child" may have been pressed meanwhile: a child who has the device gets their own page
			if (location.hash !== "#/child") location.hash = "#/today"
		})
		yield* reload
	}).pipe(
		// When it works the new page takes the cover away; when it doesn't, this page goes on.
		Effect.onError(() => Effect.sync(() => coverWith(null))),
	)

/** The course as it now is for this kid, after a change made on this page. */
export const showVersion = Effect.gen(function* () {
	const latest = yield* version(yield* signedIn, () => !elsewhere())
	yield* stillOurs
	settle(latest.device)
	if (latest.moved) yield* reload
})

/** Everything an undo may have put back: the course, and the kid's level, notes and grades too. */
export const showUndone = Effect.gen(function* () {
	mayBeOld = true
	yield* catchUp
	yield* showLatest
})

export const disconnectAgent = (agent: string) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const family = yield* client.disconnect({ params: { agent } })
		yield* stillOurs
		settle({ ...(yield* signedIn), family })
	})

const startAgain = Effect.sync(() => location.assign("./"))

/** Sends what's unsent, ends the sign-in, then takes the family's work off this device. */
const leave = (which: "signOut" | "signOutEverywhere") =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		yield* stillOurs
		yield* requireSaved
		yield* sendHere(yield* signedIn)
		yield* requireSaved
		yield* client[which]
		yield* Effect.sync(() => forgetKid())
		yield* Effect.sync(() => localStorage.removeItem(DEVICE_KEY))
		yield* startAgain
	})
/** Signs out here. */
export const signOut = leave("signOut")
/** Signs out here and on every other device, which clear themselves when they next ask. */
export const signOutEverywhere = leave("signOutEverywhere")

/**
 * Deletes everything kept for the family, on the server and here, and signs out. `confirm` is the
 * parent's own email, as they typed it.
 */
export const deleteAccount = (confirm: string) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		yield* client.deleteFamily({ payload: { confirm } })
		// it is gone by now, so nothing after this may say it failed
		yield* Effect.ignore(client.signOut)
		yield* wipeDevice
		yield* startAgain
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
