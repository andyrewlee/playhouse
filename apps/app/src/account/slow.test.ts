/**
 * A slow first answer on a device with nothing in it, over a stand-in for the server: Today waits instead
 * of asking a child's age again, and nothing picked meanwhile reaches a child who has a level.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import type { FamilyClient } from "./Client"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const account = await import("./Account")
const { readDevice, STORED } = await import("./Device")
const { loadSettings, saveSettings, DEFAULT_SETTINGS } = await import("../engine/settings")
const { setupOf } = await import("../state/setup")
const { TodayPage } = await import("../islands/today/TodayPage")
const { SettingsPage } = await import("../islands/settings/SettingsPage")
const { settingsAtom } = await import("../state/atoms")

const juno = { id: "juno", name: "Juno", level: "g4", interests: [], notes: "", changes: 0 }
const family = { person: "ada@example.com", kids: [juno], agents: [], pictures: [] }
let writes: string[] = []
let slow = 0
let down = false
let there: Record<string, unknown> = {}
let reloads = 0
Object.defineProperty(location, "reload", { configurable: true, value: () => void reloads++ })

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
	const request = new Request(
		new URL(String(input instanceof Request ? input.url : input), "http://localhost/"),
		input instanceof Request ? input : init,
	)
	const { pathname } = new URL(request.url)
	await new Promise((done) => setTimeout(done, slow))
	if (down) return new Response("no", { status: 503 })
	if (request.method !== "GET") {
		writes.push(`${request.method} ${pathname} ${await request.text()}`)
		return request.method === "PUT" ? new Response(null, { status: 204 }) : Response.json(family)
	}
	if (pathname === "/api/me") return Response.json({ person: family.person, mcp: "/mcp" })
	if (pathname === "/api/family") return Response.json(family)
	if (pathname.endsWith("/state")) return Response.json(there)
	if (pathname.endsWith("/version"))
		return Response.json({ mark: "", edits: { version: 1, lessons: {}, units: {} }, pictures: [] })
	return new Response("no", { status: 404 })
}) as typeof fetch

const run = <A, E>(effect: Effect.Effect<A, E, FamilyClient>) =>
	Effect.runPromise(Effect.provide(effect, account.accountLayer))
const AGE = HtmlLocator.role("button", { name: "4" })
const WAITING = Locator.text("Getting your day ready...")

const page = () => {
	const registry = AtomRegistry.make()
	const layer = Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
		Layer.provideMerge(TestHost.layer()),
	)
	return { registry, layer }
}
const today = { now: "2026-12-16T09:00:00", screenMs: 0 }

beforeEach(() => {
	localStorage.clear()
	account.pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
	account.waitFor(20)
	writes = []
	slow = 0
	down = false
	there = {}
	reloads = 0
})

describe("a slow first answer", () => {
	test("Today waits, then the page opens again on the child's own level, and nothing is written", async () => {
		slow = 60
		await account.openAccount()
		account.pageIsOpen()
		expect(account.accountNow()).toMatchObject({ _tag: "SignedOut", asking: true })
		const { registry, layer } = page()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(TodayPage, today)
				yield* play.expect(WAITING).toExist()
				yield* play.expect(AGE).toBeAbsent()
				yield* Effect.promise(() => run(account.askAgain))
				// the sidebar can name Juno now, and this page still has the settings it opened with
				expect(setupOf(registry.get(settingsAtom)).done).toBe(false)
				yield* play.expect(AGE).toBeAbsent()
			}).pipe(Effect.provide(layer), Effect.scoped),
		)
		expect(readDevice()?.kid).toBe("juno")
		expect(reloads).toBe(1)
		expect(loadSettings()).toMatchObject({ name: "Juno", current: { level: "g4" } })
		await run(account.sendWork)
		expect(writes.filter((w) => w.includes('"level"') && !w.includes('"g4"'))).toEqual([])
		expect(writes.filter((w) => !w.startsWith("PUT "))).toEqual([])
	})

	test("when the server can't be reached after all, a new family can start", async () => {
		slow = 60
		await account.openAccount()
		down = true
		await run(account.askAgain)
		expect(account.accountNow()).toMatchObject({ _tag: "SignedOut", away: true })
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(TodayPage, today)
				yield* play.expect(AGE).toExist()
			}).pipe(Effect.provide(page().layer), Effect.scoped),
		)
	})
})

test("a child in use whose settings are gone from the device gets their own level back", async () => {
	account.waitFor(2000)
	await account.openAccount()
	for (const away of [false, true]) {
		localStorage.removeItem(STORED.settings)
		account.pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
		down = away
		await account.openAccount()
		expect(account.accountNow()._tag).toBe("SignedIn")
		expect(loadSettings()).toMatchObject({ name: "Juno", current: { level: "g4" } })
		expect(setupOf(loadSettings()).done).toBe(true)
	}
})

test("settings gone while the server is away are taken from it later, never written over it", async () => {
	account.waitFor(2000)
	await account.openAccount()
	const own = {
		...DEFAULT_SETTINGS,
		name: "Juno",
		rate: 0.5,
		current: { level: "g4", unit: 3, week: 2 },
		setup: { done: true, starts: { g4: "g4-m03" } },
	}
	there = { settings: own }
	localStorage.removeItem(STORED.settings)
	account.pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
	down = true
	await account.openAccount()
	down = false
	writes = []
	await run(account.sendWork)
	expect(writes).toEqual([])
	await run(account.catchUp)
	expect(loadSettings()).toMatchObject({ rate: 0.5, current: own.current, setup: own.setup })
})

test("Reset settings leaves a signed-in child's name and level alone", async () => {
	account.waitFor(2000)
	await account.openAccount()
	saveSettings({ ...loadSettings(), rate: 0.5 })
	await Effect.runPromise(
		Effect.gen(function* () {
			const play = yield* HtmlPlay.make(SettingsPage, {
				today: "2026-12-16",
				dark: false,
				speech: true,
			})
			yield* play.click(HtmlLocator.role("button", { name: "Reset settings" }))
		}).pipe(Effect.provide(page().layer), Effect.scoped),
	)
	expect(loadSettings()).toMatchObject({
		name: "Juno",
		current: { level: "g4" },
		rate: DEFAULT_SETTINGS.rate,
	})
	expect(setupOf(loadSettings()).done).toBe(true)
	await run(account.sendWork)
	expect(writes.filter((w) => !w.startsWith("PUT "))).toEqual([])
})
