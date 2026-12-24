/**
 * The lesson page run for real on Effect UI's TestHost (a plain-object host, no DOM), with its
 * Command's Layer and a real AtomRegistry over the app's atoms: a mark lands in the attempt log the
 * review schedule reads, as it does in the browser.
 */
import { describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { attemptsAtom } from "../../state/atoms"
import { LessonPage } from "./LessonPage"

describe("Lesson page on TestHost (HtmlPlay)", () => {
	test("a mark writes a parent attempt to the shared log", async () => {
		const registry = AtomRegistry.make()
		const before = registry.get(attemptsAtom).length
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(LessonPage, { id: "k1-u01-l1", today: "2026-12-16" })
				yield* play.click(HtmlLocator.role("button", { name: "Not yet" }))
				yield* play.expect(Locator.text('Saved "Not yet".')).toExist()
			}).pipe(
				Effect.provide(
					Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
						Layer.provideMerge(TestHost.layer()),
					),
				),
				Effect.scoped,
			),
		)
		const rows = registry.get(attemptsAtom)
		expect(rows.length).toBe(before + 1)
		expect(rows.at(-1)).toMatchObject({
			skill_id: "k1-u01-l1",
			scored_by: "parent",
			result: "incorrect",
		})
	})
})
