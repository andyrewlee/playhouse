import { describe, expect, test } from "bun:test"
import { freshFor, freshSet, type FreshStep } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { courseLesson } from "../../course/data"
import { FreshPageNoDeps, PrintSheet, typingHelp } from "./FreshPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string) => HtmlLocator.role("button", { name })
const box = (n: number) => HtmlLocator.role("textbox", { name: `Answer to problem ${n}` })

const MIXED = "g5-m05-l03"
const setOf = (id: string, step: FreshStep, seed: number) =>
	freshSet(freshFor(courseLesson(id)!)!, step, seed)
/** The first way the key gives, as a child would type it. */
const typed = (answer: string) => answer.replace(/ \(or .*/, "")

describe("More like this", () => {
	test("answers are marked, a changed one loses its mark, and new problems start clean", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(FreshPageNoDeps, { id: MIXED, seed: 7 })
				const set = setOf(MIXED, 2, 7)
				s.type(box(1), typed(set[0]!.answer)).type(box(2), "999").click(button("Check answers"))
				const text = () => Locator.textOf(s.root)
				expect(text()).toContain("1 of 10 right.")
				expect(text()).toContain("✓ Right")
				expect(text()).toContain("Not yet. Try again.")
				s.type(box(2), typed(set[1]!.answer))
				expect(text()).not.toContain("Not yet")
				s.click(button("Check answers"))
				expect(text()).toContain("2 of 10 right.")
				s.click(button("New problems"))
				expect(text()).not.toContain("right.")
				s.click(button("Print")).resolve(PrintSheet, Component.noop)
				s.click(button("Print the answers")).resolve(PrintSheet, Component.noop)
			}),
		))

	test("choices are buttons", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(FreshPageNoDeps, { id: "g4-m07-l03", seed: 7 })
				const first = setOf("g4-m07-l03", 2, 7)[0]!
				s.click(
					Locator.inside(
						HtmlLocator.role("group", { name: "Choices for problem 1" }),
						button(first.answer),
					),
				).click(button("Check answers"))
				expect(Locator.textOf(s.root)).toContain("1 of 10 right.")
			}),
		))

	test("a lesson with no skill of its own has no page", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(FreshPageNoDeps, { id: "g4-m02-l06", seed: 7 })
				expect(Locator.textOf(s.root)).toContain("Page not found")
			}),
		))

	test("typing help is only for what the set needs", () => {
		expect(typingHelp(setOf(MIXED, 2, 7)).join(" ")).toContain("1 3/4")
		expect(typingHelp(setOf("g3-m05-l01", 2, 7))).toEqual([])
	})
})
