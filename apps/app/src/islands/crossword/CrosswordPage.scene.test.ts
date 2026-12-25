import { describe, expect, test } from "bun:test"
import { unitCrossword } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { RadioGroup, RadioGroupEvents } from "effect/ui/kit"
import { Locator } from "effect/ui/testing"
import { courseUnit } from "../../course/data"
import { PrintSheet } from "../fresh/FreshPage"
import { CrosswordPageNoDeps } from "./CrosswordPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string) => HtmlLocator.role("button", { name })

describe("A unit's crossword", () => {
	test("has every clue, a word box that can be put away, a new puzzle and a print button", () =>
		run(
			Effect.gen(function* () {
				const unit = courseUnit("g8-s03")!
				const puzzle = unitCrossword(unit, 7)!
				const s = yield* HtmlScene.make(CrosswordPageNoDeps, { id: unit.id, seed: 7 })
				s.expect(
					HtmlLocator.role("img", { name: `An empty crossword of ${puzzle.words.length} words` }),
				)
					.toExist()
					.expect(HtmlLocator.role("list", { name: "Words to choose from" }))
					.toExist()
				for (const w of puzzle.words) expect(Locator.textOf(s.root)).toContain(`${w.number}.`)
				s.childEmit(RadioGroup, "bank", RadioGroupEvents.Picked({ value: "no" }))
					.expect(HtmlLocator.role("list", { name: "Words to choose from" }))
					.toBeAbsent()
				const before = Locator.textOf(s.root)
				s.click(button("New puzzle"))
				expect(Locator.textOf(s.root)).not.toBe(before)
				s.click(button("Print")).resolve(PrintSheet, Component.noop)
				// the answers are a print of their own, never on the back of the puzzle
				const answers = HtmlLocator.role("heading", { name: `Answers: ${unit.title}` })
				s.click(button("Print the answers"))
					.resolve(PrintSheet, Component.noop)
					.expect(answers)
					.toExist()
			}),
		))

	test("a unit with too few words, or in Pre-K, has no page", () =>
		run(
			Effect.gen(function* () {
				for (const id of ["k1-u01", "no-such-unit"]) {
					const s = yield* HtmlScene.make(CrosswordPageNoDeps, { id, seed: 7 })
					expect(Locator.textOf(s.root)).toContain("Page not found")
				}
			}),
		))
})
