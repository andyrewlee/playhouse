/**
 * Today run for real on Effect UI's TestHost (a plain-object host, no DOM): its reads come from a
 * real AtomRegistry over the app's atoms, so a click writes the atom and the page re-renders from
 * it, as it does in the browser. The registry is the one the test reads too.
 */
import { describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { parentAttempt } from "../../engine/mastery"
import { levelTracks } from "../../parent/year"
import { addAttemptsAtom, logAtom, settingsAtom } from "../../state/atoms"
import { withCatchUp, withSetup, withSubject } from "../../state/setup"
import { TodayPage, TodayPageEvents } from "./TodayPage"

describe("Today on TestHost (HtmlPlay)", () => {
	test("the holiday switch writes the shared settings and the card follows them", async () => {
		const registry = AtomRegistry.make()
		registry.set(settingsAtom, withSetup(DEFAULT_SETTINGS, { level: "k1" }))
		const button = (name: string) => HtmlLocator.role("button", { name })
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(TodayPage, {
					now: "2026-12-16T15:00:00.000Z",
					screenMs: 0,
				})
				yield* play.click(Locator.text("Your week, and how far you've got"))
				yield* play.click(button("Mark this week as a holiday"))
				expect(registry.get(settingsAtom).holidayWeeks).toEqual(["2026-12-14"])
				yield* play.expect(button("Count this week again")).toExist()
				yield* play.click(button("Count this week again"))
				expect(registry.get(settingsAtom).holidayWeeks).toEqual([])
				yield* play.click(button("Practice games"))
				expect(play.root.emitted).toEqual([TodayPageEvents.RequestedPage({ path: "practice" })])
			}).pipe(
				Effect.provide(
					Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
						Layer.provideMerge(TestHost.layer()),
					),
				),
				Effect.scoped,
			),
		)
	})

	test("only a family catching up is asked about going past a unit the child may know", async () => {
		const apart = withSubject(withSetup(DEFAULT_SETTINGS, { level: "g6" }), "math", "g4")
		const known = HtmlLocator.role("button", { name: "Go past this unit" })
		for (const catching of [true, false]) {
			const registry = AtomRegistry.make()
			registry.set(settingsAtom, catching ? withCatchUp(apart, { math: true }) : apart)
			await Effect.runPromise(
				Effect.gen(function* () {
					const play = yield* HtmlPlay.make(TodayPage, {
						now: "2026-12-16T15:00:00.000Z",
						screenMs: 0,
					})
					if (!catching) return yield* play.expect(known).toBeAbsent()
					yield* play.click(known)
					expect(registry.get(logAtom)).toMatchObject([
						{ day: "2026-12-16", key: "g4-m01:check", minutes: 0 },
					])
					yield* play.expect(HtmlLocator.role("button", { name: /^Undo going past/ })).toExist()
				}).pipe(
					Effect.provide(
						Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
							Layer.provideMerge(TestHost.layer()),
						),
					),
					Effect.scoped,
				),
			)
		}
	})

	test("a second math lesson says to keep it for another time of day", async () => {
		const apart = withSubject(withSetup(DEFAULT_SETTINGS, { level: "g6" }), "math", "g4")
		for (const extraMath of [true, false]) {
			const registry = AtomRegistry.make()
			registry.set(
				settingsAtom,
				withCatchUp(apart, { math: true, ...(extraMath ? { extraMath } : {}) }),
			)
			// Something done before, so this isn't the first week's shorter list.
			registry.set(logAtom, [{ day: "2027-01-04", key: "g4-m01-l01:1", minutes: 30 }])
			await Effect.runPromise(
				Effect.gen(function* () {
					const play = yield* HtmlPlay.make(TodayPage, {
						now: "2027-01-12T15:00:00.000Z",
						screenMs: 0,
					})
					const later = play.expect(Locator.text("Best at another time of day", { exact: false }))
					yield* extraMath ? later.toExist() : later.toBeAbsent()
					yield* play.expect(Locator.text("Math, Grade 4 · 30 min")).toExist()
				}).pipe(
					Effect.provide(
						Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
							Layer.provideMerge(TestHost.layer()),
						),
					),
					Effect.scoped,
				),
			)
		}
	})

	test("a lesson that went badly yesterday is offered once more, in one line", async () => {
		// the log is read back from this browser's storage, which this host doesn't have
		const kept = new Map<string, string>()
		const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
		Object.defineProperty(globalThis, "localStorage", {
			configurable: true,
			value: {
				getItem: (key: string) => kept.get(key) ?? null,
				setItem: (key: string, value: string) => void kept.set(key, value),
			},
		})
		const registry = AtomRegistry.make()
		registry.set(settingsAtom, withSetup(DEFAULT_SETTINGS, { level: "g2" }))
		const id = levelTracks("g2").find((t) => t.id === "math")!.steps[0]!.lessonId!
		const hard = parentAttempt({
			skill: id,
			standard: null,
			mark: "not-yet",
			everyday: false,
			boxBefore: 0,
		})
		registry.set(addAttemptsAtom, {
			rows: [{ ...hard, timestamp: "2026-12-15T15:00:00.000Z" }],
			skill: id,
			level: "g2",
		})
		const button = (name: string) => HtmlLocator.role("button", { name })
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(TodayPage, {
					now: "2026-12-16T15:00:00.000Z",
					screenMs: 0,
				})
				yield* play.expect(Locator.text("was hard going yesterday")).toExist()
				yield* play.click(button("Do it again"))
				expect(registry.get(logAtom)).toMatchObject([{ day: "2026-12-16", key: `again:${id}` }])
				yield* play.expect(Locator.text(", once more")).toExist()
				yield* play.click(button("Take it off"))
				yield* play.expect(button("Do it again")).toExist()
			}).pipe(
				Effect.provide(
					Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
						Layer.provideMerge(TestHost.layer()),
					),
				),
				Effect.scoped,
			),
		)
		if (had) Object.defineProperty(globalThis, "localStorage", had)
		else Reflect.deleteProperty(globalThis, "localStorage")
	})
})
