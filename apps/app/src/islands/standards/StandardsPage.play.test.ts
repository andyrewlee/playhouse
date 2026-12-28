/** Browsing another level leaves the child’s settings alone. */
import { describe, expect, test } from "bun:test"
import { isPrekLevel, type LevelId } from "@playhouse/curriculum"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { TestHost } from "effect/ui/testing"
import { courseLevel } from "../../course/data"
import { settingsAtom } from "../../state/atoms"
import { StandardsPage } from "./StandardsPage"

const name = (id: LevelId) => courseLevel(id)?.name ?? id

describe("Standards page on TestHost (HtmlPlay)", () => {
	test("a level press changes the report alone", async () => {
		const registry = AtomRegistry.make()
		const level = () => registry.get(settingsAtom).current.level
		const start = level()
		const other = start === "k3" ? "k1" : "k3"
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(StandardsPage, {})
				yield* play
					.expect(HtmlLocator.role("button", { name: name(start) }))
					.toHaveAttribute("aria-pressed", "true")
				yield* play.click(HtmlLocator.role("button", { name: name(other) }))
				expect(level()).toBe(start)
				yield* play
					.expect(HtmlLocator.role("button", { name: name(other) }))
					.toHaveAttribute("aria-pressed", "true")
				// The page follows the level: the pre-K standards are for K1 and K2 only.
				const prek = play.expect(HtmlLocator.role("region", { name: "New York pre-K standards" }))
				yield* isPrekLevel(other) ? prek.toExist() : prek.toBeAbsent()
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
