/**
 * Two kids on one device, over a stand-in for the server: whatever goes wrong while one kid's work is
 * changed for the other's, neither is ever given the other's.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import { Effect } from "effect"
import type { FamilyClient } from "./Client"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const {
	accountLayer,
	addKid,
	accountNow,
	catchUp,
	checkFamily,
	disconnectAgent,
	openAccount,
	pretendAccount,
	removeKid,
	sendWork,
	showVersion,
	signOut,
	switchKid,
	watchPendingRecords,
	updateKid,
} = await import("./Account")
const { PLACES_KEY, keepDevice, newDevice, readDevice, STORED } = await import("./Device")
const { ASIDE_KEY } = await import("./Aside")
const { addUsed, usedToday } = await import("../engine/screentime")
const { saveAttempts } = await import("../engine/mastery")
const { loadClips, memoryClipStore, recordedIds, setClipStore } = await import("../engine/clips")

const { loadSettings, saveSettings } = await import("../engine/settings")
const kid = (id: string, name: string) => ({
	id,
	name,
	level: "g1" as "g1" | "g4",
	interests: [],
	notes: "",
	changes: 0,
})
const family = {
	person: "ada@example.com",
	kids: [kid("wren", "Wren"), kid("ivy", "Ivy")],
	agents: [],
	pictures: [],
}
const logOf = (id: string) => [
	{ day: "2026-12-24", key: `other:${id}`, minutes: 5, title: id, at: "2026-12-24T15:00:00.000Z" },
]
let puts: Array<{ path: string; body: string }> = []
/** Addresses that don't answer. */
let down: RegExp | null = null
/** The account was deleted on another device. */
let gone = false
/** Everyone was signed out on another device. */
let ended = false
let signedOut = 0

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
	const request = new Request(
		new URL(String(input instanceof Request ? input.url : input), "http://localhost/"),
		input instanceof Request ? input : init,
	)
	const { pathname } = new URL(request.url)
	if (down?.test(pathname)) return new Response("no", { status: 503 })
	if (pathname === "/api/sign-out") {
		signedOut++
		return new Response(null, { status: 204 })
	}
	if (gone && pathname !== "/api/me")
		return Response.json({ _tag: "AccountDeleted", message: "Deleted." }, { status: 410 })
	if (ended && pathname !== "/api/me")
		return Response.json({ _tag: "SignInEnded", message: "Signed out." }, { status: 401 })
	if (request.method === "PATCH" && pathname === "/api/kids/wren") {
		const patch = (await request.json()) as { level?: "g1" | "g4" }
		if (patch.level) family.kids[0]!.level = patch.level
		return Response.json(family)
	}
	if (request.method === "PUT") {
		puts.push({ path: pathname, body: await request.text() })
		return new Response(null, { status: 204 })
	}
	if (pathname === "/api/me") return Response.json({ person: family.person, mcp: "/mcp" })
	if (pathname === "/api/kids" && request.method === "POST")
		return Response.json({ ...family, addedKid: "ivy" })
	if (pathname === "/api/family") return Response.json(family)
	if (request.method === "DELETE" && pathname.startsWith("/api/kids/")) {
		const id = pathname.split("/")[3]
		return Response.json({ ...family, kids: family.kids.filter((k) => k.id !== id) })
	}
	// what a page changes about the family is answered with the family
	if (request.method !== "GET") return Response.json(family)
	const id = pathname.split("/")[3]!
	if (pathname.endsWith("/state")) {
		return Response.json({ log: logOf(id) })
	}
	if (pathname.endsWith("/version"))
		return Response.json({
			mark: id,
			edits: { version: 1, lessons: {}, units: {} },
			pictures: [],
		})
	return new Response("no", { status: 404 })
}) as typeof fetch

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromiseExit(effect)
const inUse = () => {
	const account = accountNow()
	return account._tag === "SignedIn" ? account.device.kid : null
}
/** Whose work is in storage, and whose the device's record says it is. */
const holds = () => ({
	work: localStorage.getItem(STORED.log)?.includes("other:ivy") ? "ivy" : "wren",
	named: readDevice()?.kid,
})

beforeEach(async () => {
	family.kids[0]!.level = "g1"
	localStorage.clear()
	pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
	down = null
	gone = false
	ended = false
	signedOut = 0
	await openAccount()
	expect(holds()).toEqual({ work: "wren", named: "wren" })
	puts = []
})

describe("changing which kid is taught", () => {
	test("a failed local save keeps the child's tab open through a switch or sign-out", async () => {
		watchPendingRecords(() => true)
		try {
			expect((await run(switchKid("ivy").pipe(Effect.provide(accountLayer))))._tag).toBe("Failure")
			expect((await run(signOut.pipe(Effect.provide(accountLayer))))._tag).toBe("Failure")
			expect(inUse()).toBe("wren")
			expect(signedOut).toBe(0)
		} finally {
			watchPendingRecords(() => false)
		}
	})

	test("a grade picked just before switching survives a failed save and a round trip", async () => {
		const settings = loadSettings()
		saveSettings({ ...settings, current: { ...settings.current, level: "g4" } })
		const change = (id: string) => run(switchKid(id).pipe(Effect.provide(accountLayer)))
		down = /^\/api\/kids\/wren$/
		expect((await change("ivy"))._tag).toBe("Failure")
		expect(inUse()).toBe("wren")
		expect(loadSettings().current.level).toBe("g4")
		down = null
		expect((await change("ivy"))._tag).toBe("Success")
		expect(loadSettings().current.level).toBe("g1")
		expect((await change("wren"))._tag).toBe("Success")
		expect(loadSettings().current.level).toBe("g4")
	})

	test("two first additions on different devices select the child this device added", async () => {
		localStorage.clear()
		pretendAccount({
			_tag: "SignedIn",
			device: newDevice(family.person, "/mcp", { ...family, kids: [] }),
		})
		const result = await run(
			addKid({ name: "Ivy", level: "g1" }).pipe(Effect.provide(accountLayer)),
		)
		expect(result._tag).toBe("Success")
		expect(holds()).toEqual({ work: "ivy", named: "ivy" })
		expect(inUse()).toBe("ivy")
	})
	test("brings the other kid's work, under their name", async () => {
		await run(switchKid("ivy").pipe(Effect.provide(accountLayer)))
		expect(holds()).toEqual({ work: "ivy", named: "ivy" })
		expect(puts.filter((put) => put.path.includes("/ivy/"))).toEqual([])
	})

	test("and back again finds the first kid's place in a lesson", async () => {
		const places = JSON.stringify({ "wren/g1-m01-l01": { kid: "wren" } })
		localStorage.setItem(PLACES_KEY, places)
		for (const kid of ["ivy", "wren"]) await run(switchKid(kid).pipe(Effect.provide(accountLayer)))
		expect(localStorage.getItem(PLACES_KEY)).toBe(places)
	})

	test("leaves each kid the screen time they have used today", async () => {
		const to = (id: string) => run(switchKid(id).pipe(Effect.provide(accountLayer)))
		addUsed(50 * 60_000)
		await to("ivy")
		expect(usedToday()).toBe(0)
		addUsed(5 * 60_000)
		await to("wren")
		expect(usedToday()).toBe(50 * 60_000)
		addUsed(60_000)
		await to("ivy")
		expect(usedToday()).toBe(5 * 60_000)
		await to("wren")
		expect(usedToday()).toBe(51 * 60_000)
	})

	test("a kid who is removed leaves no place or screen time, in use or not", async () => {
		const left = () => JSON.stringify(Object.entries(localStorage))
		const start = () => {
			addUsed(1234)
			localStorage.setItem(PLACES_KEY, JSON.stringify({ "wren/a": { kid: "wren" } }))
		}
		start()
		await run(removeKid("wren").pipe(Effect.provide(accountLayer)))
		expect(readDevice()?.kid).toBe("ivy")
		expect([usedToday(), left().includes("1234"), localStorage.getItem(PLACES_KEY)]).toEqual([
			0,
			false,
			null,
		])

		localStorage.clear()
		pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
		await openAccount()
		start()
		await run(switchKid("ivy").pipe(Effect.provide(accountLayer)))
		await run(removeKid("wren").pipe(Effect.provide(accountLayer)))
		expect([left().includes("1234"), localStorage.getItem(PLACES_KEY)]).toEqual([false, null])
	})

	test("nor does one who was removed on another device", async () => {
		addUsed(1234)
		await run(switchKid("ivy").pipe(Effect.provide(accountLayer)))
		const all = family.kids
		family.kids = all.filter((k) => k.id !== "wren")
		await run(checkFamily.pipe(Effect.provide(accountLayer)))
		family.kids = all
		expect(JSON.stringify(Object.entries(localStorage))).not.toContain("1234")
	})

	test("signing out leaves nobody's screen time", async () => {
		addUsed(1234)
		await run(switchKid("ivy").pipe(Effect.provide(accountLayer)))
		addUsed(5678)
		await run(signOut.pipe(Effect.provide(accountLayer), Effect.timeout(200)))
		expect(signedOut).toBe(1)
		expect(Object.keys(localStorage).filter((key) => key.includes("screen-time"))).toEqual([])
	})

	test("ends on the new kid's day, or on their own page when the device was handed over meanwhile", async () => {
		const ends = async (from: string, to: string) => {
			location.hash = from
			await run(switchKid(to).pipe(Effect.provide(accountLayer)))
			return location.hash
		}
		expect(await ends("#/progress", "ivy")).toBe("#/today")
		expect(await ends("#/child", "wren")).toBe("#/child")
	})

	test("when the connection drops at any step, the first kid's work is whole and still theirs", async () => {
		for (const path of [/\/state$/u, /\/version$/u]) {
			down = path
			const exit = await run(switchKid("ivy").pipe(Effect.provide(accountLayer)))
			expect(exit._tag).toBe("Failure")
			expect([holds(), inUse()]).toEqual([{ work: "wren", named: "wren" }, "wren"])
		}
	})

	test("a second tab still open on the first kid sends nothing of the other's", async () => {
		// another tab takes up Ivy: this one still thinks it is Wren's
		const now = accountNow()
		if (now._tag !== "SignedIn") throw new Error("signed out")
		keepDevice({ ...now.device, kid: "ivy", sent: {} })
		localStorage.setItem(STORED.log, JSON.stringify(logOf("ivy")))
		expect(inUse()).toBe("wren")
		await run(sendWork.pipe(Effect.provide(accountLayer)))
		expect(puts).toEqual([])
		expect(readDevice()?.kid).toBe("ivy")
	})

	test("an answer that comes after another tab took up the other kid is not written over theirs", async () => {
		const now = accountNow()
		if (now._tag !== "SignedIn") throw new Error("signed out")
		const asked: Record<string, Effect.Effect<unknown, never, FamilyClient>> = {
			checkFamily: Effect.exit(checkFamily),
			showVersion: Effect.exit(showVersion),
			disconnectAgent: Effect.exit(disconnectAgent("one")),
			updateKid: Effect.exit(updateKid("wren", { name: "Wrenna" })),
			switchKid: Effect.exit(switchKid("wren")),
			signOut: Effect.exit(signOut),
		}
		for (const [name, ask] of Object.entries(asked)) {
			pretendAccount(now)
			keepDevice({ ...now.device, kid: "ivy", sent: {} })
			localStorage.setItem(STORED.log, JSON.stringify(logOf("ivy")))
			localStorage.setItem(STORED.settings, "{}")
			// the page starts again instead, so what asked never goes on
			await run(ask.pipe(Effect.provide(accountLayer), Effect.timeout(200), Effect.asVoid))
			expect([name, holds()]).toEqual([name, { work: "ivy", named: "ivy" }])
			expect([name, localStorage.getItem(STORED.settings)]).toEqual([name, "{}"])
			expect([name, signedOut]).toEqual([name, 0])
		}
	})

	test("another person signing in here is shown nothing of the last family's", async () => {
		keepDevice({ ...newDevice("bo@example.com", "/mcp", { ...family, kids: [] }), kid: null })
		localStorage.setItem(STORED.log, JSON.stringify(logOf("ivy")))
		pretendAccount({ _tag: "SignedOut", reachable: true, was: "bo@example.com" })
		await openAccount()
		expect(holds()).toEqual({ work: "wren", named: "wren" })
		expect(puts).toEqual([])
	})
})

describe("when the account was deleted on another device", () => {
	const nothingLeft = () => {
		expect(accountNow()).toEqual({ _tag: "SignedOut", reachable: true, was: null })
		expect(readDevice()).toBeNull()
		for (const key of [...Object.values(STORED), ASIDE_KEY, PLACES_KEY])
			expect(localStorage.getItem(key)).toBeNull()
		expect([puts, signedOut]).toEqual([[], 1])
	}

	test("this one sends nothing, and keeps nothing of it", async () => {
		// work done offline since, and work still waiting to be given to a kid
		localStorage.setItem(STORED.log, JSON.stringify([...logOf("wren"), ...logOf("new")]))
		localStorage.setItem(ASIDE_KEY, JSON.stringify({ person: family.person, parts: {} }))
		localStorage.setItem(PLACES_KEY, JSON.stringify({ "wren/a": { kid: "wren" } }))
		gone = true
		const sounds = memoryClipStore({ m: new Blob(["mmm"]), s: new Blob(["sss"]) })
		setClipStore(sounds)
		await loadClips()
		await run(sendWork.pipe(Effect.provide(accountLayer)))
		await run(catchUp.pipe(Effect.provide(accountLayer)))
		nothingLeft()
		// the parent's recorded letter sounds go too
		expect([await sounds.list(), recordedIds().size]).toEqual([[], 0])
		await openAccount()
		expect(puts).toEqual([])
	})

	test("a child in the middle of a lesson is not cut off, and nothing is sent meanwhile", async () => {
		gone = true
		const lesson = document.createElement("div")
		lesson.className = "app-child"
		document.body.append(lesson)
		await run(catchUp.pipe(Effect.provide(accountLayer)))
		expect([inUse(), puts, signedOut]).toEqual(["wren", [], 0])
		lesson.remove()
		await run(catchUp.pipe(Effect.provide(accountLayer)))
		nothingLeft()
	})

	test("work done here before anyone signed in is not the account's, and stays", async () => {
		localStorage.clear()
		localStorage.setItem(STORED.log, JSON.stringify(logOf("mine")))
		pretendAccount({ _tag: "SignedOut", reachable: true, was: null })
		gone = true
		await openAccount()
		expect(localStorage.getItem(STORED.log)).toContain("other:mine")
		expect(accountNow()._tag).toBe("SignedOut")
	})
})

test("signed out from another device, this one sends nothing and keeps none of the family's work", async () => {
	localStorage.setItem(STORED.log, JSON.stringify([...logOf("wren"), ...logOf("new")]))
	const sounds = memoryClipStore({ m: new Blob(["mmm"]) })
	setClipStore(sounds)
	await loadClips()
	ended = true
	await run(sendWork.pipe(Effect.provide(accountLayer)))
	await run(catchUp.pipe(Effect.provide(accountLayer)))
	expect(accountNow()).toEqual({ _tag: "SignedOut", reachable: true, was: null })
	expect([readDevice(), localStorage.getItem(STORED.log), puts, signedOut]).toEqual([
		null,
		null,
		[],
		1,
	])
	// the letter sounds are this device's, and stay as when signing out here
	expect(await sounds.list()).toEqual(["m"])
})

test("when the answers no longer fit on the device, the oldest go and the newest stay", () => {
	const real = Storage.prototype.setItem
	Storage.prototype.setItem = function (key: string, value: string) {
		if (value.length > 60) throw new Error("full")
		real.call(this, key, value)
	}
	try {
		saveAttempts(Array.from({ length: 100 }, (_, n) => n))
	} finally {
		Storage.prototype.setItem = real
	}
	const kept = JSON.parse(localStorage.getItem(STORED.attempts)!) as number[]
	expect(kept.at(-1)).toBe(99)
	expect(kept.length).toBeGreaterThan(5)
})
