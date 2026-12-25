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
import { settingsAtom } from "../../state/atoms"
import { withSetup } from "../../state/setup"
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
})
