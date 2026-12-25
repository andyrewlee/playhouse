/** The quick looks on Today, run for real over the app's atoms: marking a look, the note after a low one, skipping. */
import { describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { dayOf } from "../../engine/mastery"
import { emptyProgress } from "../../engine/progress"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { levelTracks } from "../../parent/year"
import { logAtom, progressAtom, settingsAtom } from "../../state/atoms"
import { withSetup } from "../../state/setup"
import { TodayPage } from "./TodayPage"

/** The check notes are dated by the real clock, so the page opens now too. */
const NOW = new Date().toISOString()

const role = (kind: "button" | "link" | "group" | "region", name: string) =>
	HtmlLocator.role(kind, { name })
const TEN = Locator.text("When you have ten minutes: ")
const card = role("region", "For you: is your child keeping up?")
const first = levelTracks("g1").find((t) => t.id === "math")!.steps[0]!

/** Grade 1, the day after the first lesson. */
const family = () => {
	const registry = AtomRegistry.make()
	registry.set(settingsAtom, withSetup(DEFAULT_SETTINGS, { level: "g1" }))
	registry.set(progressAtom, emptyProgress("g1"))
	registry.set(logAtom, [{ day: "2026-01-05", key: first.key, minutes: 30 }])
	return registry
}

const open = (registry: ReturnType<typeof family>) =>
	Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(Layer.provideMerge(TestHost.layer()))

describe("the quick looks on Today", () => {
	test("one low look points to the page for that subject, until the line has moved up", async () => {
		const registry = family()
		const saved = () => registry.get(progressAtom).checks["g1/0/0/g1-look-fall-math"]
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(TodayPage, { now: NOW, screenMs: 0 })
				yield* play.click(TEN)
				yield* play
					.expect(role("link", "Open the fall number lists"))
					.toHaveAttribute("href", "#/level/g1?at=quick-looks")
				const guide = role("link", '"When math is slow to come"')
				yield* play.expect(guide).toBeAbsent()
				yield* play.click(
					Locator.inside(
						role("group", "Fall look: numbers, the lowest line"),
						role("button", "Extra help now"),
					),
				)
				expect(saved()).toBe("not-yet")
				expect(registry.get(progressAtom).entries.at(-1)?.date).toBe(dayOf(NOW))
				yield* play.expect(guide).toHaveAttribute("href", "#/level/g1?at=slow-math")
				yield* play.expect(role("link", '"When reading is slow to come"')).toBeAbsent()
				yield* play.click(role("button", "That line has moved up"))
				expect(saved()).toBe("emerging")
				yield* play.expect(guide).toBeAbsent()
			}).pipe(Effect.provide(open(registry)), Effect.scoped),
		)
	})

	test("a look that is up shows above the list, one subject at a time, until both are marked", async () => {
		const registry = family()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(TodayPage, { now: NOW, screenMs: 0 })
				const reading = role("link", "the fall reading look")
				const math = role("link", "the fall number look")
				yield* play.expect(reading).toHaveAttribute("href", "#/level/g1?at=quick-looks")
				yield* play.expect(math).toBeAbsent()
				yield* play.click(TEN)
				const mark = (what: string) =>
					Locator.inside(
						role("group", `Fall look: ${what}, the lowest line`),
						role("button", "On the way"),
					)
				yield* play.click(mark("reading"))
				yield* play.expect(reading).toBeAbsent()
				yield* play.expect(math).toExist()
				yield* play.click(mark("numbers"))
				yield* play.expect(math).toBeAbsent()
			}).pipe(Effect.provide(open(registry)), Effect.scoped),
		)
	})

	test("skipping it takes the card away and keeps no answer", async () => {
		const registry = family()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(TodayPage, { now: NOW, screenMs: 0 })
				yield* play.click(TEN)
				yield* play.expect(card).toExist()
				yield* play.click(role("button", "Skip it this time"))
				yield* play.expect(card).toBeAbsent()
				expect(registry.get(progressAtom).checks).toEqual({})
			}).pipe(Effect.provide(open(registry)), Effect.scoped),
		)
	})
})
