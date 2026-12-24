/**
 * What the grown-up sees and presses in the one-minute read, through the real view with Effect
 * UI's HtmlScene: the steps and the book picker, the timer and the word buttons while the child
 * reads, the last-word step when time is up, and the score with its three choices. Elements are
 * found by role and accessible name.
 */
import { describe, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { bareWord, weekOf } from "../../engine/fluency"
import { Reads } from "../atoms"
import {
	OneMinuteReadEvents,
	OneMinuteReadMessage,
	OneMinuteReadPageNoDeps,
	ReadTime,
	StampRead,
} from "./OneMinuteReadPage"

const LIST = [
	{ lessonId: "k3-book-1", title: "The Cat", words: ["The", "cat", "sat.", "It", "ran."] },
	{ lessonId: "k3-book-2", title: "The Dog", words: ["A", "dog", "can", "dig."] },
]

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const scene = Effect.fnUntraced(function* (suggestedId: string | null = "k3-book-2") {
	const s = yield* HtmlScene.make(OneMinuteReadPageNoDeps, { list: LIST, suggestedId })
	return s.shared(Reads, [])
})

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const focused = { found: true }

describe("One-minute read view (HtmlScene)", () => {
	test("the first step: how it works, the suggested book and Start", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				s.expect(HtmlLocator.role("heading", { name: "One-minute read", level: 1 }))
					.toHaveAttribute("tabindex", "-1")
					.expect(Locator.text("No sound is recorded, only the score.", { exact: false }))
					.toExist()
					.expect(HtmlLocator.role("listitem"))
					.toHaveCount(5)
					.expect(HtmlLocator.role("combobox", { name: "Which book" }))
					.toHaveAttribute("id", "omr-book")
					.expect(HtmlLocator.role("option", { name: "The Dog (4 words), suggested" }))
					.toExist()
					.expect(HtmlLocator.role("option", { name: "The Cat (5 words)" }))
					.toExist()
					.expect(button("Start the minute"))
					.toExist()
				s.change(HtmlLocator.role("combobox", { name: "Which book" }), "k3-book-1")
				s.click(button("Not now")).emitted(OneMinuteReadEvents.RequestedPage({ path: "progress" }))
				s.click(button("Start the minute")).expectExact(ReadTime)
				s.resolve(ReadTime, 0).resolve(HtmlCommand.Focus, focused)
				s.expect(HtmlLocator.role("heading", { name: "The Cat", level: 1 })).toExist()
			}),
		))

	test("reading: the timer counts down and a tapped word is marked wrong", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(null)
				s.click(button("Start the minute")).resolve(ReadTime, 0).resolve(HtmlCommand.Focus, focused)
				s.expect(HtmlLocator.role("timer"))
					.toHaveText("60 seconds left")
					.expect(HtmlLocator.role("group", { name: "Tap a word read wrong" }))
					.toExist()
					.expect(button("cat"))
					.toHaveAttribute("aria-pressed", "false")
				s.subscription("minute:1", OneMinuteReadMessage.Ticked({ at: 15_000 }))
					.expect(HtmlLocator.role("timer"))
					.toHaveText("45 seconds left")
				s.click(button("cat"))
					.expect(button("cat, marked wrong"))
					.toHaveAttribute("aria-pressed", "true")
				s.click(button("cat, marked wrong"))
					.expect(button("cat"))
					.toHaveAttribute("aria-pressed", "false")
				s.click(button("Stop")).resolve(HtmlCommand.Focus, focused)
				s.expect(button("Start the minute")).toExist()
			}),
		))

	test("time's up: tap the last word, see the score, save", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(null)
				s.click(button("Start the minute")).resolve(ReadTime, 0).resolve(HtmlCommand.Focus, focused)
				s.click(button("It"))
				s.subscription("minute:1", OneMinuteReadMessage.Ticked({ at: 60_000 }))
					.resolve(HtmlCommand.Focus, focused)
					.expect(
						HtmlLocator.role("heading", {
							name: "Time's up! Tap the last word your child read.",
							level: 1,
						}),
					)
					.toExist()
					.expect(HtmlLocator.role("group", { name: "Tap the last word read" }))
					.toExist()
					.expect(button("See the score"))
					.toHaveAttribute("disabled")
				s.click(button("It, marked wrong"))
					.expect(button("It, marked wrong"))
					.toHaveAttribute("aria-pressed", "true")
					.expect(button("See the score"))
					.toHaveAttribute("disabled", false)
				s.click(button("See the score")).resolve(HtmlCommand.Focus, focused)
				s.expect(
					HtmlLocator.role("heading", { name: "3 words read right in one minute", level: 1 }),
				)
					.toExist()
					.expect(Locator.text("Your child read 4 words, 3 of them right."))
					.toExist()
					.expect(Locator.text("Words to practice: It"))
					.toExist()
					.expect(button("Try again"))
					.toExist()
					.expect(button("Don't save"))
					.toExist()
				s.click(button("Save this week's read")).expectExact(StampRead)
				const read = {
					id: "read-1",
					day: "2026-12-16",
					week: weekOf("2026-12-16"),
					passageId: "k3-book-1",
					title: "The Cat",
					read: 4,
					errors: 1,
					seconds: 60,
					wcpm: 3,
					missed: [bareWord("It")],
				}
				s.resolve(StampRead, OneMinuteReadMessage.Stamped({ id: "read-1", day: "2026-12-16" }))
					.expectExact(Reads.set([read]))
					.emitted(OneMinuteReadEvents.RequestedPage({ path: "progress" }))
					.resolve(Reads.set([read]), Component.noop)
			}),
		))

	test("they read it all: the score counts every word, in the time it took", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(null)
				s.click(button("Start the minute")).resolve(ReadTime, 0).resolve(HtmlCommand.Focus, focused)
				s.click(button("Read it all before the minute")).resolve(ReadTime, 30_000)
				s.resolve(HtmlCommand.Focus, focused)
					.expect(
						HtmlLocator.role("heading", { name: "10 words read right in one minute", level: 1 }),
					)
					.toExist()
					.expect(Locator.text("Your child read 5 words, 5 of them right, in 30 seconds."))
					.toExist()
			}),
		))
})
