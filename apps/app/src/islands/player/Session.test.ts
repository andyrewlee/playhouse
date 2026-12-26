/** A play that is cut off, by a reload or a phone that closes the tab, keeps what was answered. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, expect, test } from "bun:test"
import { Effect, Exit, Layer, Scope } from "effect"
import { AtomRegistry } from "effect/reactivity"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { Session, sessionLayer } = await import("./Session")
type Record = import("./Session").RecordTo
const { attemptsAtom, playedAtom, warmupsAtom } = await import("../../state/atoms")
const { usedToday } = await import("../../engine/screentime")

const right = {
	promptType: "recognize_choice",
	numChoices: 3,
	result: "correct",
	hint: 0,
	scoredBy: "app_auto",
	note: "screen 1 (choose)",
} as const

let now = 0
const play = async (record: Record) => {
	const scope = Scope.makeUnsafe()
	const registry = AtomRegistry.make()
	const services = await Effect.runPromise(
		Layer.buildWithScope(
			sessionLayer(
				{ skill: "g1-m01-l01", standard: null, level: "g1", record },
				{ clock: () => Date.now() + now },
			).pipe(Layer.provide(Layer.succeed(AtomRegistry.AtomRegistry, registry))),
			scope,
		),
	)
	const run = <A>(use: (s: import("./Session").SessionShape) => Effect.Effect<A>) =>
		Effect.runPromise(Session.use(use).pipe(Effect.provide(services)))
	return { registry, run, close: () => Effect.runPromise(Scope.close(scope, Exit.void)) }
}
const stored = () => JSON.parse(localStorage.getItem("playhouse-attempts-v1") ?? "[]") as unknown[]

beforeEach(() => {
	localStorage.clear()
	now = 0
})

test("answers are kept when the page goes, and each is counted once when play goes on", async () => {
	const { registry, run, close } = await play({ _tag: "Lesson", id: "g1-m01-l01" })
	await run((s) => s.log(right))
	now = 60_000
	window.dispatchEvent(new Event("pagehide"))
	expect(stored()).toHaveLength(1)
	expect(Math.round(usedToday() / 1000)).toBe(60)
	expect(registry.get(playedAtom)).toEqual({})
	await run((s) => s.log(right))
	now = 90_000
	await run((s) => s.finish("done"))
	expect(stored()).toHaveLength(2)
	expect(new Set(registry.get(attemptsAtom).map((a) => a.session_id)).size).toBe(1)
	expect(Math.round(usedToday() / 1000)).toBe(90)
	expect(Object.keys(registry.get(playedAtom))).toEqual(["g1-m01-l01"])
	await close()
	window.dispatchEvent(new Event("pagehide"))
	expect(stored()).toHaveLength(2)
})

test("a hidden tab keeps the child's place without using up the lesson or daily allowance", async () => {
	const { run, close } = await play({ _tag: "Lesson", id: "g1-m01-l01" })
	const original = Object.getOwnPropertyDescriptor(document, "visibilityState")
	const show = (state: "hidden" | "visible") => {
		Object.defineProperty(document, "visibilityState", { value: state, configurable: true })
		document.dispatchEvent(new Event("visibilitychange"))
	}
	try {
		await run((s) => s.log(right))
		now = 15_000
		show("hidden")
		now += 3_600_000
		window.dispatchEvent(new Event("pagehide"))
		expect(Math.round((await run((s) => s.elapsed)) / 1000)).toBe(15)
		expect(stored()).toHaveLength(1)
		show("visible")
		now += 10_000
		show("hidden")
		now += 60_000
		await run((s) => s.finish("left"))
		expect(Math.round(usedToday() / 1000)).toBe(25)
		expect(stored()).toHaveLength(1)
	} finally {
		if (original) Object.defineProperty(document, "visibilityState", original)
		else Reflect.deleteProperty(document, "visibilityState")
		await close()
	}
})

test("a warm-up is still marked whole, and only at its end", async () => {
	const { registry, run, close } = await play({
		_tag: "Warmup",
		unitId: "g1-m01",
		lessons: ["g1-m01-l01", "g1-m01-l02"],
	})
	await run((s) => s.log(right))
	window.dispatchEvent(new Event("pagehide"))
	expect(registry.get(warmupsAtom)).toEqual({})
	await run((s) => s.log({ ...right, note: "screen 2 (choose)" }))
	await run((s) => s.finish("done"))
	expect(registry.get(warmupsAtom)["g1-m01"]?.marks).toEqual({
		"g1-m01-l01": "skim",
		"g1-m01-l02": "skim",
	})
	expect(stored()).toHaveLength(0)
	await close()
})
