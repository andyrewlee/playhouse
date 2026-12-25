/**
 * The one-minute read's `update`, driven message by message with Effect UI's Story: the clock is
 * read through the ReadTime Command and its ticks come from the "minute" Subscription (keyed by the attempt), words are
 * marked wrong while reading, the last word is tapped when time is up, and saving stamps the read
 * and writes it to the shared reads atom before going to Progress.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { Story } from "effect/ui/testing"
import { bareWord, weekOf, type FluencyRead } from "../../engine/fluency"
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

const story = Effect.fnUntraced(function* (
	suggestedId: string | null = null,
	reads: ReadonlyArray<FluencyRead> = [],
) {
	const s = yield* Story.make(OneMinuteReadPageNoDeps, {
		level: "k3",
		season: null,
		wordDays: 0,
		list: LIST,
		suggestedId,
	})
	return s.shared(Reads, [...reads])
})

describe("One-minute read update (Story)", () => {
	test("the book: the suggested one, or the first, and the grown-up can pick another", () =>
		run(
			Effect.gen(function* () {
				expect((yield* story()).model.passageId).toBe("k3-book-1")
				const s = yield* story("k3-book-2")
				expect(s.model).toMatchObject({ passageId: "k3-book-2", step: "pick" })
				s.send(OneMinuteReadMessage.PickedPassage({ id: "k3-book-1" }))
				expect(s.model.passageId).toBe("k3-book-1")
			}),
		))

	test("a full minute: mark words, tap the last word, see the score and save it", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(OneMinuteReadMessage.ClickedStart()).expectExact(ReadTime)
				s.resolve(ReadTime, 1000)
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model).toMatchObject({ step: "reading", startedAt: 1000, attempt: 1 })
				s.subscription("minute:1", OneMinuteReadMessage.Ticked({ at: 31_000 }))
				expect(s.model).toMatchObject({ step: "reading", now: 31_000 })
				// A word tapped twice is unmarked.
				s.send(OneMinuteReadMessage.ClickedWord({ index: 1 }))
				s.send(OneMinuteReadMessage.ClickedWord({ index: 1 }))
				s.send(OneMinuteReadMessage.ClickedWord({ index: 3 }))
				expect(s.model.missed).toEqual([3])
				s.subscription("minute:1", OneMinuteReadMessage.Ticked({ at: 61_000 }))
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model).toMatchObject({ step: "end", seconds: 60 })
				// No score until the last word is tapped.
				s.send(OneMinuteReadMessage.ClickedSeeScore()).expectNone()
				expect(s.model.step).toBe("end")
				s.send(OneMinuteReadMessage.ClickedWord({ index: 3 }))
				expect(s.model.end).toBe(3)
				s.send(OneMinuteReadMessage.ClickedSeeScore())
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model.step).toBe("result")
				s.send(OneMinuteReadMessage.ClickedSave()).expectExact(StampRead)
				const read: FluencyRead = {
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

	test("reading it all before the minute scores the time it took", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(OneMinuteReadMessage.ClickedStart()).expectExact(ReadTime)
				s.resolve(ReadTime, 0).resolve(HtmlCommand.Focus, { found: true })
				s.send(OneMinuteReadMessage.ClickedFinishedEarly()).expectExact(ReadTime)
				s.resolve(ReadTime, 20_000).expectExact(HtmlCommand.Focus).resolve(HtmlCommand.Focus, {
					found: true,
				})
				expect(s.model).toMatchObject({ step: "result", end: 4, seconds: 20 })
			}),
		))

	test("Stop goes back to the book; Try again starts a new minute with its own clock", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(OneMinuteReadMessage.ClickedStart())
					.resolve(ReadTime, 0)
					.resolve(HtmlCommand.Focus, {
						found: true,
					})
				s.send(OneMinuteReadMessage.ClickedWord({ index: 0 }))
				s.send(OneMinuteReadMessage.ClickedStop())
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model.step).toBe("pick")
				s.send(OneMinuteReadMessage.ClickedStart())
					.resolve(ReadTime, 5000)
					.resolve(HtmlCommand.Focus, {
						found: true,
					})
				expect(s.model).toMatchObject({ step: "reading", missed: [], attempt: 2, startedAt: 5000 })
			}),
		))

	test("Not now and Don't save go to Progress without saving", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(OneMinuteReadMessage.ClickedLeave())
					.expectNone()
					.emitted(OneMinuteReadEvents.RequestedPage({ path: "progress" }))
			}),
		))
})
