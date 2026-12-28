/** A whole round through the real page: twenty questions, then the score beside public school's. */
import { describe, expect, test } from "bun:test"
import questions from "@playhouse/content/national/questions.json"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import type { CompareRound } from "../../engine/compare"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { AddRound, Rounds, Settings } from "../atoms"
import { CompareMessage, ComparePageNoDeps, LoadNational, ReadClock } from "./ComparePage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const at = "2026-10-01T15:00:00.000Z"

const scene = Effect.fnUntraced(function* (level: "k1" | "g4" | "g6", rounds: CompareRound[] = []) {
	const s = yield* HtmlScene.make(ComparePageNoDeps, {})
	return s
		.shared(Settings, {
			...DEFAULT_SETTINGS,
			name: "Maya",
			current: { ...DEFAULT_SETTINGS.current, level },
		})
		.shared(Rounds, rounds)
		.resolve(LoadNational, CompareMessage.Loaded({ questions }))
})

describe("Compare with public school", () => {
	test("a round of twenty is asked one at a time, saved, and shown beside public school's", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("g4")
				s.click(button("Start")).resolve(ReadClock, CompareMessage.Started({ at }))
				const answers = Locator.inside(
					HtmlLocator.role("group", { name: "Answers" }),
					HtmlLocator.role("button"),
				)
				for (let n = 1; n <= 20; n++) {
					s.expect(HtmlLocator.role("group", { name: `Question ${n}` })).toExist()
					expect(s.all(answers).length).toBeGreaterThanOrEqual(4)
					expect(Locator.textOf(s.root)).not.toContain("got this right")
					s.click(button("I don't know"))
					if (n < 20) s.resolve(HtmlCommand.Focus, { found: true })
				}
				const [saving] = s.pending
				const round = (saving!.command.args as { readonly value: CompareRound }).value
				expect(round).toMatchObject({ at, subject: "math", grade: 4 })
				expect(round.picks).toHaveLength(20)
				s.resolve(AddRound.set(round), Component.noop)
			}),
		))

	test("a finished round shows both scores and the answers to talk through", () =>
		run(
			Effect.gen(function* () {
				const mine = questions.filter((q) => q.subject === "math" && q.grade === 4).slice(0, 20)
				const round: CompareRound = {
					at,
					subject: "math",
					grade: 4,
					picks: mine.map((q, i) => ({ id: q.id, pick: i < 15 ? q.answer : null })),
				}
				const s = yield* scene("g4", [round])
				s.click(button(/^Look at the round/))
				const words = Locator.textOf(s.root)
				expect(words).toContain("15 of 20")
				expect(words).toContain("national rank")
				expect(words).not.toContain("luck")
				expect(words).toContain("different example tomorrow")
				expect(words).toContain("A question for tomorrow")
				expect(words).toContain("Give a hint")
				expect(words).toContain("Check the reasoning")
				expect(
					Locator.all(s.root, Locator.tag("details")).filter((d) => d.attrs?.open === ""),
				).toHaveLength(1)
				expect(words).toContain("Public school students, on average")
				expect(words).toContain("National Assessment of Educational Progress")
				expect(words.match(/got this right in/g)).toHaveLength(5)
				expect(words).not.toContain("—")
			}),
		))

	test("Grade 6 families see why Grade 8 questions may cover new material", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("g6")
				expect(Locator.textOf(s.root)).toContain("These questions are for Grade 8")
			}),
		))

	test("a family of a 3-year-old is told it can wait", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1")
				expect(Locator.textOf(s.root)).toContain("This one can wait")
			}),
		))
})
