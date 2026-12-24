/**
 * The Progress page run for real on Effect UI's TestHost (a plain-object host, no DOM): its reads
 * come from a real AtomRegistry over the app's atoms, so a click writes the atom and the page
 * re-renders from it, as it does in the browser. The registry is the one the test reads too.
 */
import { describe, expect, test } from "bun:test"
import type { LevelId } from "@playhouse/curriculum"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { TestHost } from "effect/ui/testing"
import { courseLevel } from "../../course/data"
import { settingsAtom } from "../../state/atoms"
import { ProgressPage, ProgressPageEvents } from "./ProgressPage"

const name = (id: LevelId) => courseLevel(id)?.name ?? id

describe("Progress page on TestHost (HtmlPlay)", () => {
	test("a level click writes the shared atom and the page follows it", async () => {
		const registry = AtomRegistry.make()
		const level = () => registry.get(settingsAtom).current.level
		const start = level()
		const other = start === "k3" ? "k1" : "k3"
		await Effect.runPromise(
			Effect.gen(function* () {
				// Effect UI's play host types its requirements as any.
				// oxlint-disable-next-line effecttsgo/any-unknown-in-error-context
				const play = yield* HtmlPlay.make(ProgressPage, { today: "2026-12-16" })
				yield* play
					.expect(HtmlLocator.role("button", { name: name(start) }))
					.toHaveAttribute("aria-pressed", "true")
				yield* play.click(HtmlLocator.role("button", { name: name(other) }))
				expect(level()).toBe(other)
				yield* play
					.expect(HtmlLocator.role("button", { name: name(other) }))
					.toHaveAttribute("aria-pressed", "true")
				yield* play
					.expect(HtmlLocator.role("button", { name: name(start) }))
					.toHaveAttribute("aria-pressed", "false")
				yield* play.click(HtmlLocator.role("button", { name: "Standards progress" }))
				expect(play.root.emitted).toEqual([ProgressPageEvents.RequestedPage({ path: "standards" })])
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
