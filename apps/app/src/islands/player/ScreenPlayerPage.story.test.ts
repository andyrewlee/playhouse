/**
 * The lesson player's `update`, message by message with Effect UI's Story: what it says and shows
 * as the caption, the hint ladder, the row each answer logs, the "How do you know?" card, moving on
 * after the screen-time check, the gentle stops, the warm-up's calm thank-you, and the way out.
 * Every sound and every row is a Command, so the test sees each one.
 */
import { describe, expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { Story } from "effect/ui/testing"
import { whyPrompt } from "../../engine/askwhy"
import { dailyCapMs } from "../../engine/screentime"
import { SPOKEN_HINTS, SPOKEN_LATER } from "../../engine/saymark"
import { NARROW_HINTS } from "./rules"
import {
	ScreenPlayerEvents,
	ScreenPlayerMessage as Msg,
	ScreenPlayerNoDeps,
	type ScreenPlayerProps,
} from "./ScreenPlayerPage"
import { CheckTime, FinishPlay, LogPractice, LogRow, RollDice } from "./Session"
import { SayLine, StopSpeaking, UnlockAudio } from "./Sounds"
import { TaskEvents } from "./Task"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const SCREENS: Screen[] = [
	{
		type: "choose",
		say: "Which one is the cat?",
		options: [{ picture: "cat" }, { picture: "dog" }],
		answer: 0,
	},
	{ type: "say-aloud", say: "Say cat." },
	{ type: "trace", say: "Trace the C.", glyph: "C" },
	{ type: "done", say: "All done!", offscreen: "Find a cat in a book." },
]

const PROPS: ScreenPlayerProps = {
	lessonId: "k1-test",
	skill: "k1-test",
	standard: "RF.K.1d",
	level: "k1",
	screens: SCREENS as ScreenPlayerProps["screens"],
	parentIntro: null,
	name: "Sam",
	rate: 0.9,
	sound: false,
	reduceMotion: false,
	askWhy: true,
	voiceMeter: false,
	mode: "lesson",
	stepMs: 450,
	handedToChild: false,
	questions: [],
	reading: null,
	cues: [],
	recorded: [],
	usedAtStart: 0,
	selfCheck: null,
	record: { _tag: "Lesson", id: "k1-test" },
	back: "lesson/k1-test",
}

const said = (text: string, props: ScreenPlayerProps = PROPS) =>
	SayLine.make({ text, rate: props.rate })
const focus = (s: { resolve: (c: typeof HtmlCommand.Focus, v: { found: boolean }) => unknown }) =>
	s.resolve(HtmlCommand.Focus, { found: true })

describe("Lesson player update (Story)", () => {
	test("says hello, climbs the hint ladder, praises, logs the row and may ask how she knows", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(ScreenPlayerNoDeps, PROPS)
				const hello = said("Hi Sam! Which one is the cat?")
				s.expectExact(hello).resolve(hello, Component.noop)
				expect(s.subscriptions).toEqual(["hush", "recorded"])
				expect(s.model).toMatchObject({ index: 0, hint: 0, solved: false, caption: "" })

				// A wrong tap: "That's dog." and the first narrower step, also as the caption.
				const first = `That's dog. ${NARROW_HINTS.choose![0]}`
				s.send(Msg.Task({ event: TaskEvents.Missed({ label: "dog", lead: null }) }))
					.expectExact(said(first))
					.resolve(said(first), Component.noop)
				expect(s.model).toMatchObject({ hint: 1, maxHint: 1, caption: first })

				// Help climbs one more step.
				const second = NARROW_HINTS.choose![1]
				s.send(Msg.ClickedHelp()).expectExact(said(second)).resolve(said(second), Component.noop)
				expect(s.model).toMatchObject({ hint: 2, maxHint: 2 })

				// Found after a hint: praise, a row that counts as correct with hint 2, then a roll.
				s.send(
					Msg.Task({
						event: TaskEvents.Solved({
							numChoices: 2,
							promptType: "recognize_choice",
							note: null,
							after: null,
						}),
					}),
				)
				const row = LogRow.make({
					promptType: "recognize_choice",
					numChoices: 2,
					result: "correct",
					hint: 2,
					scoredBy: "app_auto",
					note: "screen 1 (choose)",
					asked: "Which one is the cat?",
					chose: ["dog"],
				})
				const praise = said("You looked carefully and found it!")
				s.expectExact(praise, row, RollDice.make())
					.resolve(praise, Component.noop)
					.resolve(row, Component.noop)
					.resolve(RollDice, 0)
				expect(s.model.solved).toBe(true)
				// Only an answer found without help brings a card.
				expect(s.model.why).toBeNull()

				// A second Solved for the same screen changes nothing.
				s.send(
					Msg.Task({
						event: TaskEvents.Solved({
							numChoices: 2,
							promptType: "recognize_choice",
							note: null,
							after: null,
						}),
					}),
				)
				expect(s.model.solved).toBe(true)
			}),
		))

	test("a child can pick a favorite book and go to the discussion without skipping a question", () =>
		run(
			Effect.gen(function* () {
				const story = (title: string): Screen => ({
					type: "story",
					say: title,
					pages: [{ say: title }],
				})
				const screens = [story("One"), story("Two"), story("Three"), ...SCREENS.slice(1)]
				const s = yield* Story.make(ScreenPlayerNoDeps, { ...PROPS, name: "", screens })
				s.resolve(said("One"), Component.noop)
				s.send(Msg.PickedBook({ index: 4 }))
				expect(s.model.waiting).toBe(false)
				for (const [index, title] of [
					[2, "Three"],
					[0, "One"],
					[3, "Say cat."],
				] as const) {
					s.send(Msg.PickedBook({ index })).resolve(UnlockAudio.make(), Component.noop)
					expect(s.model.waiting).toBe(true)
					s.resolve(CheckTime, null).resolve(said(title), Component.noop)
					focus(s)
					expect(s.model).toMatchObject({ index, page: 0, waiting: false })
				}
				s.send(Msg.PickedBook({ index: 0 }))
				expect(s.model.index).toBe(3)
			}),
		))

	test("Next waits for the screen-time check, then the next screen opens and has the focus", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(ScreenPlayerNoDeps, { ...PROPS, name: "" })
				s.resolve(said("Which one is the cat?"), Component.noop)
				s.send(
					Msg.Task({
						event: TaskEvents.Solved({
							numChoices: 2,
							promptType: "recognize_choice",
							note: null,
							after: null,
						}),
					}),
				)
				s.resolve(said("You looked carefully and found it!"), Component.noop)
					.resolve(LogRow, Component.noop)
					.resolve(RollDice, 0)
				// Found first time with a low roll: the card for the grown-up.
				expect(s.model.why).toBe(whyPrompt(SCREENS[0]!))
				s.send(Msg.ClickedWhyDone())
				expect(s.model.why).toBeNull()

				s.send(Msg.ClickedNext())
					.expectExact(UnlockAudio.make(), CheckTime.make({ level: "k1", usedAtStart: 0 }))
					.resolve(UnlockAudio.make(), Component.noop)
				expect(s.model).toMatchObject({ completed: 1, waiting: true, index: 0 })
				s.resolve(CheckTime, null)
				const next = said("Say cat.")
				s.expectExact(next, HtmlCommand.Focus).resolve(next, Component.noop)
				focus(s)
				expect(s.model).toMatchObject({ index: 1, solved: false, hint: 0, why: null })

				// The grown-up marks a speaking screen: "Not yet" narrows it twice, then the last step
				// helps, then a last "Not yet" is noted calmly; the child never sees a score.
				const steps = [...SPOKEN_HINTS]
				for (const [i, line] of steps.entries()) {
					s.send(Msg.ClickedMark({ mark: "not-yet" }))
						.expectExact(UnlockAudio.make(), said(line))
						.resolve(UnlockAudio.make(), Component.noop)
						.resolve(said(line), Component.noop)
					expect(s.model.hint).toBe((i + 1) as 1 | 2 | 3)
				}
				const later = LogRow.make({
					promptType: "recall_say",
					numChoices: null,
					result: "incorrect",
					hint: 3,
					scoredBy: "parent",
					note: "screen 2 (say-aloud): grown-up marked",
				})
				s.send(Msg.ClickedMark({ mark: "not-yet" }))
					.expectExact(UnlockAudio.make(), said(SPOKEN_LATER), later)
					.resolve(UnlockAudio.make(), Component.noop)
					.resolve(said(SPOKEN_LATER), Component.noop)
					.resolve(later, Component.noop)
				expect(s.model.solved).toBe(true)
				expect(s.model.caption).toBe(SPOKEN_LATER)
			}),
		))

	test("tracing is logged as practice; past the lesson's limit the player stops gently", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(ScreenPlayerNoDeps, { ...PROPS, name: "" })
				s.resolve(said("Which one is the cat?"), Component.noop)
				// Straight to the trace screen, as if the first two were done.
				s.send(Msg.ClickedNext()).resolve(UnlockAudio.make(), Component.noop)
				s.resolve(CheckTime, null).resolve(SayLine, Component.noop)
				focus(s)
				s.send(Msg.ClickedNext()).resolve(UnlockAudio.make(), Component.noop)
				s.resolve(CheckTime, null).resolve(SayLine, Component.noop)
				focus(s)
				expect(s.model.index).toBe(2)
				s.send(Msg.ClickedNext()).expectExact(
					UnlockAudio.make(),
					LogPractice.make({ note: "screen 3 (trace): practice only" }),
					CheckTime.make({ level: "k1", usedAtStart: 0 }),
				)
				s.resolve(UnlockAudio.make(), Component.noop).resolve(LogPractice, Component.noop)
				// The next screen is the done screen, so even a reached limit lets her finish.
				s.resolve(CheckTime, "lesson")
				const end = said("All done! Now, away from the screen: Find a cat in a book.")
				const done = FinishPlay.make({ how: "done" })
				s.expectExact(end, done, HtmlCommand.Focus)
					.resolve(end, Component.noop)
					.resolve(done, Component.noop)
				focus(s)
				expect(s.model.index).toBe(3)
			}),
		))

	test("a reached limit before the end stops with a calm line, and nothing more happens", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(ScreenPlayerNoDeps, { ...PROPS, name: "" })
				s.resolve(said("Which one is the cat?"), Component.noop)
				s.send(Msg.ClickedNext()).resolve(UnlockAudio.make(), Component.noop)
				// Next again while the check runs is ignored.
				s.keepPending(CheckTime)
				s.send(Msg.ClickedNext()).resolve(UnlockAudio.make(), Component.noop)
				s.resolve(CheckTime, "lesson")
				const stop = said("Time for a break from the screen. You can finish another time.")
				s.expectExact(stop, FinishPlay.make({ how: "stopped" }), HtmlCommand.Focus)
				expect(s.model.stopped).toBe("lesson")
				s.resolve(stop, Component.noop).resolve(FinishPlay, Component.noop)
				focus(s)
				s.send(Msg.ClickedAllDone()).emitted(ScreenPlayerEvents.RequestedPage({ path: PROPS.back }))
			}),
		))

	test("over today's limit before starting: stopped at once", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(ScreenPlayerNoDeps, {
					...PROPS,
					usedAtStart: dailyCapMs("k1"),
				})
				const stop = said("That's all the screen time for today. Let's play away from the screen!")
				s.expectExact(stop, FinishPlay.make({ how: "stopped" }))
					.resolve(stop, Component.noop)
					.resolve(FinishPlay, Component.noop)
				expect(s.model.stopped).toBe("day")
			}),
		))

	test("the warm-up doesn't teach: a wrong answer is thanked, noted as not yet, and done", () =>
		run(
			Effect.gen(function* () {
				const warm = { ...PROPS, name: "", mode: "warmup" as const }
				const s = yield* Story.make(ScreenPlayerNoDeps, warm)
				s.resolve(said("Which one is the cat?"), Component.noop)
				s.send(Msg.Task({ event: TaskEvents.Missed({ label: "dog", lead: null }) }))
				const thanks = said("Thank you! Let's look at the next one.")
				const row = LogRow.make({
					promptType: "recognize_choice",
					numChoices: null,
					result: "incorrect",
					hint: 0,
					scoredBy: "app_auto",
					note: "screen 1 (choose): warm-up",
					asked: "Which one is the cat?",
					chose: ["dog"],
				})
				s.expectExact(thanks, row).resolve(thanks, Component.noop).resolve(row, Component.noop)
				expect(s.model).toMatchObject({ solved: true, hint: 0 })
			}),
		))

	test("holding the way out ends the play as left and asks for the lesson page", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(ScreenPlayerNoDeps, PROPS)
				s.resolve(SayLine, Component.noop)
				s.send(Msg.HeldBack())
					.expectExact(FinishPlay.make({ how: "left" }), StopSpeaking.make())
					.emitted(ScreenPlayerEvents.RequestedPage({ path: PROPS.back }))
					.resolve(FinishPlay, Component.noop)
					.resolve(StopSpeaking, Component.noop)
			}),
		))
})
