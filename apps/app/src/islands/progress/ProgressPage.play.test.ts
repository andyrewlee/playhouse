/** Browsing another level leaves the child’s settings alone. */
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
	test("a level click changes the report alone", async () => {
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
				expect(level()).toBe(start)
				yield* play
					.expect(HtmlLocator.role("button", { name: name(other) }))
					.toHaveAttribute("aria-pressed", "true")
				yield* play
					.expect(HtmlLocator.role("button", { name: name(start) }))
					.toHaveAttribute("aria-pressed", "false")
				yield* play.click(HtmlLocator.role("button", { name: "Standards progress" }))
				expect(play.root.emitted).toEqual([
					ProgressPageEvents.RequestedPage({ path: "standards?level=" + other }),
				])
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
