/**
 * The Setup page run for real on Effect UI's TestHost (a plain-object host, no DOM), over a real
 * AtomRegistry: the check's time limit runs on the TestClock, and saving writes the app's own
 * settings atom, which the test reads back.
 */
import { describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { firstUnit, checkMinutes } from "../../parent/placement"
import { setupOf } from "../../state/setup"
import { settingsAtom } from "../../state/atoms"
import { SetupPage, SetupPageEvents } from "./SetupPage"

const button = (name: string) => HtmlLocator.role("button", { name })

describe("Setup page on TestHost (HtmlPlay)", () => {
	test("after about 10 minutes the next answer ends the check, and saving writes the settings", async () => {
		const registry = AtomRegistry.make()
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(SetupPage, {
					today: "2026-12-16",
					age: null,
					level: "k1",
					unitId: firstUnit("k1"),
				})
				yield* play.click(button("Try the quick check"))
				yield* play.click(button("Easily"))
				yield* play.expect(Locator.text("2 tried so far", { exact: false })).toExist()
				yield* TestClock.adjust(checkMinutes("k1") * 60_000)
				// The time is up, but the item on screen still gets its answer.
				yield* play.expect(Locator.text("2 tried so far", { exact: false })).toExist()
				yield* play.click(button("Not yet"))
				yield* play
					.expect(
						Locator.text("That's about 10 minutes, a good place to stop. Here's what we saw."),
					)
					.toExist()
				yield* play.click(button("Use this and go to Today"))
				const setup = setupOf(registry.get(settingsAtom))
				expect(setup.done).toBe(true)
				expect(setup.placedOn).toBe("2026-12-16")
				expect(Object.keys(setup.strands ?? {}).length).toBeGreaterThan(0)
				expect(play.root.emitted).toEqual([SetupPageEvents.RequestedPage({ path: "" })])
			}).pipe(
				Effect.provide(
					Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
						Layer.provideMerge(TestHost.layer()),
						// The TestClock owns time, so the 10 minutes pass at once.
						Layer.provideMerge(TestClock.layer()),
					),
				),
				Effect.scoped,
			),
		)
	})
})
