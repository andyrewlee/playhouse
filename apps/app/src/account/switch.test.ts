/**
 * Two kids on one device, over a stand-in for the server: whatever goes wrong while one kid's work is
 * changed for the other's, neither is ever given the other's.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import { Effect } from "effect"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { accountLayer, accountNow, openAccount, pretendAccount, sendWork, switchKid } =
	await import("./Account")
const { keepDevice, newDevice, readDevice, STORED } = await import("./Device")
const { saveAttempts } = await import("../engine/mastery")

const kid = (id: string, name: string) => ({
	id,
	name,
	level: "g1" as const,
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

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
	const request = new Request(
		new URL(String(input instanceof Request ? input.url : input), "http://localhost/"),
		input instanceof Request ? input : init,
	)
	const { pathname } = new URL(request.url)
	if (down?.test(pathname)) return new Response("no", { status: 503 })
	if (request.method === "PUT") {
		puts.push({ path: pathname, body: await request.text() })
		return new Response(null, { status: 204 })
	}
	if (pathname === "/api/me") return Response.json({ person: family.person, mcp: "/mcp" })
	if (pathname === "/api/family") return Response.json(family)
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

const run = (effect: Effect.Effect<unknown, unknown, never>) => Effect.runPromiseExit(effect)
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
	localStorage.clear()
	pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
	down = null
	await openAccount()
	expect(holds()).toEqual({ work: "wren", named: "wren" })
	puts = []
})

describe("changing which kid is taught", () => {
	test("brings the other kid's work, under their name", async () => {
		await run(switchKid("ivy").pipe(Effect.provide(accountLayer)))
		expect(holds()).toEqual({ work: "ivy", named: "ivy" })
		expect(puts.filter((put) => put.path.includes("/ivy/"))).toEqual([])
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

	test("another person signing in here is shown nothing of the last family's", async () => {
		keepDevice({ ...newDevice("bo@example.com", "/mcp", { ...family, kids: [] }), kid: null })
		localStorage.setItem(STORED.log, JSON.stringify(logOf("ivy")))
		pretendAccount({ _tag: "SignedOut", reachable: true, was: "bo@example.com" })
		await openAccount()
		expect(holds()).toEqual({ work: "wren", named: "wren" })
		expect(puts).toEqual([])
	})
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
