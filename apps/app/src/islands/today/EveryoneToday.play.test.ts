/** Today for a family with two kids, run for real over the atoms and a stand-in for the server. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { pretendAccount } = await import("../../account/Account")
const { newDevice } = await import("../../account/Device")
const { DEFAULT_SETTINGS } = await import("../../engine/settings")
const { logAtom, settingsAtom } = await import("../../state/atoms")
const { withSetup } = await import("../../state/setup")
const { EveryoneToday } = await import("./EveryoneToday")

const kid = (id: string, name: string, level: "k1" | "k3" | "g3") => ({
	id,
	name,
	level,
	interests: [],
	notes: "",
	changes: 0,
})
const wren = kid("wren", "Wren", "k3")
const ivy = kid("ivy", "Ivy", "g3")
const TODAY = "2026-09-08"

let puts: { path: string; value: Array<Record<string, unknown>> }[] = []
let down: "all" | "puts" | null = null

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
	const request = new Request(
		new URL(String(input instanceof Request ? input.url : input), "http://localhost/"),
		input instanceof Request ? input : init,
	)
	const { pathname } = new URL(request.url)
	if (down === "all" || (down === "puts" && request.method === "PUT"))
		return new Response("no", { status: 503 })
	if (request.method === "PUT") {
		puts.push({ path: pathname, value: (await request.json()).value })
		return new Response(null, { status: 204 })
	}
	if (pathname === "/api/kids/ivy/state") return Response.json({ log: [] })
	if (pathname === "/api/kids/ivy/version")
		return Response.json({ mark: "", edits: { version: 1, lessons: {}, units: {} }, pictures: [] })
	return new Response("no", { status: 404 })
}) as typeof fetch

const signIn = (kids: ReadonlyArray<typeof wren>) =>
	pretendAccount({
		_tag: "SignedIn",
		device: {
			...newDevice("ada@example.com", "/mcp", {
				person: "ada@example.com",
				kids: [...kids],
				agents: [],
				pictures: [],
			} as never),
			kid: "wren",
		},
	})

beforeEach(() => {
	localStorage.clear()
	puts = []
	down = null
	signIn([wren, ivy])
})

const open = () => {
	const registry = AtomRegistry.make()
	registry.set(settingsAtom, {
		...withSetup(DEFAULT_SETTINGS, { level: "k3" }),
		name: "Wren",
	})
	return {
		registry,
		layer: Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
			Layer.provideMerge(TestHost.layer()),
		),
	}
}
const card = HtmlLocator.role("region", { name: "Everyone's day at once" })
const tick = (name: string) => HtmlLocator.role("checkbox", { name })
const ALOUD = tick("Done, everyone: Read aloud together")
const wait = Effect.promise(() => new Promise((done) => setTimeout(done, 50)))

describe("everyone's day on Today", () => {
	test("a shared tick goes in both children's records, and comes off both", async () => {
		const { registry, layer } = open()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(EveryoneToday, { today: TODAY, firstWeek: false })
				yield* wait
				yield* play.expect(ALOUD).toExist()
				yield* play.click(ALOUD)
				yield* wait
				expect(registry.get(logAtom).map((e) => e.key)).toEqual(["read-aloud"])
				expect(puts).toHaveLength(1)
				expect(puts[0]).toMatchObject({
					path: "/api/kids/ivy/state/log",
					value: [{ day: TODAY, key: "read-aloud", minutes: 20 }],
				})
				yield* play.click(ALOUD)
				yield* wait
				expect(registry.get(logAtom)).toEqual([])
				expect(puts[1]?.value[0]).toMatchObject({ key: "read-aloud", off: true })
			}).pipe(Effect.provide(layer), Effect.scoped),
		)
	})

	test("a day with nothing to teach one child alone doesn't count zero minutes", async () => {
		signIn([kid("wren", "Wren", "k1"), kid("ivy", "Ivy", "k1")])
		const { registry, layer } = open()
		registry.set(settingsAtom, { ...withSetup(DEFAULT_SETTINGS, { level: "k1" }), name: "Wren" })
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(EveryoneToday, { today: TODAY, firstWeek: false })
				yield* wait
				yield* play.expect(ALOUD).toExist()
				yield* play
					.expect(Locator.text("No one to teach alone today. Together:", { exact: false }))
					.toExist()
			}).pipe(Effect.provide(layer), Effect.scoped),
		)
	})

	test("in the first week it says that less is enough, as the list under it does", async () => {
		const { layer } = open()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(EveryoneToday, { today: TODAY, firstWeek: true })
				yield* wait
				yield* play.expect(Locator.text("In your first week", { exact: false })).toExist()
				yield* play.expect(Locator.text("Too much for one day?", { exact: false })).toHaveCount(0)
			}).pipe(Effect.provide(layer), Effect.scoped),
		)
	})

	test("a tick for one child is never put in the other's record", async () => {
		const { registry, layer } = open()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(EveryoneToday, { today: TODAY, firstWeek: false })
				yield* wait
				yield* play.click(tick("Done, Ivy: Quick practice"))
				yield* wait
				expect(registry.get(logAtom)).toEqual([])
				expect(puts.map((p) => p.path)).toEqual(["/api/kids/ivy/state/log"])
				// nothing of Ivy's is kept on this device
				expect(localStorage.getItem("playhouse-log-v1") ?? "").not.toContain('"practice"')
			}).pipe(Effect.provide(layer), Effect.scoped),
		)
	})

	test("the list of the child in use isn't shown a second time", async () => {
		const { layer } = open()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(EveryoneToday, { today: TODAY, firstWeek: false })
				yield* wait
				yield* play.expect(tick("Done, Ivy: Quick practice")).toExist()
				yield* play.expect(tick("Done, Wren: Handwriting")).toBeAbsent()
				yield* play.expect(Locator.text("The list is under this card.", { exact: false })).toExist()
			}).pipe(Effect.provide(layer), Effect.scoped),
		)
	})

	test("a tick the server didn't take goes back, and says so", async () => {
		const { layer } = open()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(EveryoneToday, { today: TODAY, firstWeek: false })
				yield* wait
				down = "puts"
				yield* play.click(tick("Done, Ivy: Quick practice"))
				yield* wait
				yield* play.expect(HtmlLocator.role("alert")).toExist()
				yield* play
					.expect(tick("Done, Ivy: Quick practice"))
					.toHaveAttribute("aria-checked", "false")
			}).pipe(Effect.provide(layer), Effect.scoped),
		)
	})

	test("out of reach, it says so and can be tried again", async () => {
		const { layer } = open()
		down = "all"
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(EveryoneToday, { today: TODAY, firstWeek: false })
				yield* wait
				down = null
				yield* play.click(HtmlLocator.role("button", { name: "Try again" }))
				yield* wait
				yield* play.expect(ALOUD).toExist()
			}).pipe(Effect.provide(layer), Effect.scoped),
		)
	})

	test("with one child it isn't there", async () => {
		signIn([wren])
		const { layer } = open()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(EveryoneToday, { today: TODAY, firstWeek: false })
				yield* play.expect(card).toBeAbsent()
			}).pipe(Effect.provide(layer), Effect.scoped),
		)
	})
})
