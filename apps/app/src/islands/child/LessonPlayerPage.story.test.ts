/**
 * The game player's `update`, message by message with Effect UI's Story: what it says, when it
 * moves on, the hint ladder, the quick check's one calm try, counting, and what it records. Every
 * sound is a Command, so the test sees each line said and each cue played.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { Story } from "effect/ui/testing"
import { findGame, practiceLevels } from "../../data"
import { kindMeta, lessonTitle } from "../../engine/meta"
import { MarkDone, RecordLessonCheck } from "../atoms"
import {
	CHECK_ROUNDS,
	gameKey,
	LessonPlayerEvents,
	LessonPlayerMessage,
	LessonPlayerPageNoDeps,
	type LessonPlayerProps,
	playerRounds,
	PlayCue,
	PRAISE,
	PRAISE_MOST_MS,
	PRAISE_PAUSE_MS,
	SayLine,
	SayThenNext,
	StopSpeaking,
	THANKS_MOST_MS,
	THANKS_PAUSE_MS,
	UnlockAudio,
} from "./LessonPlayerPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

/** The first practice game, in course order, that asks every question with `min` or more choices. */
function firstGame(min: number, pace: LessonPlayerProps["pace"] = "steady") {
	for (const level of practiceLevels())
		for (const unit of level.units)
			for (const week of unit.weeks)
				for (let index = 0; index < week.games.length; index++) {
					const game = {
						_tag: "Practice" as const,
						level: level.id,
						unit: unit.number,
						week: week.inUnit,
						index,
					}
					const rounds = playerRounds({ ...PROPS, pace, game }, 1)
					if (
						week.games[index]!.spec.kind !== "letter-intro" &&
						rounds.length > CHECK_ROUNDS &&
						rounds.every((r) => r.choices.length >= min)
					)
						return game
				}
	throw new Error("No practice game fits")
}

const PROPS: LessonPlayerProps = {
	game: { _tag: "Practice", level: "k1", unit: 1, week: 1, index: 0 },
	mode: "play",
	seed: 1,
	back: "child/k1/1/1",
	name: "Sam",
	rate: 0.9,
	pace: "steady",
	sound: true,
}
const GAME = firstGame(3)
/** At the stretch pace, four choices: a second wrong tap narrows to two before the answer shows. */
const WIDE: LessonPlayerProps = { ...PROPS, pace: "stretch", game: firstGame(4, "stretch") }
const play: LessonPlayerProps = { ...PROPS, game: GAME }
const check: LessonPlayerProps = { ...play, mode: "check", back: "practice" }
const said = (props: LessonPlayerProps, text: string) => SayLine.make({ text, rate: props.rate })
const spoken = (r: { say?: string | undefined; prompt: string }) => r.say ?? r.prompt
const focus = (s: { resolve: (c: typeof HtmlCommand.Focus, v: { found: boolean }) => unknown }) =>
	s.resolve(HtmlCommand.Focus, { found: true })

describe("Lesson player update (Story)", () => {
	test("practice: says hello and the question, asks again after a wrong tap, praises, moves on", () =>
		run(
			Effect.gen(function* () {
				const rounds = playerRounds(play, play.seed)
				const s = yield* Story.make(LessonPlayerPageNoDeps, play)
				const hello = said(play, `Hi Sam! ${spoken(rounds[0]!)}`)
				s.expectExact(hello).resolve(hello, Component.noop)
				expect(s.subscriptions).toEqual(["hush"])

				// A wrong tap: dimmed, said back, and the question asked again.
				const r = rounds[0]!
				const wrong = r.choices.find((c) => c.id !== r.answer)!
				const againText = `That's ${wrong.label}. Let's try again! ${spoken(r)}`
				const again = said(play, againText)
				s.send(LessonPlayerMessage.ClickedChoice({ id: wrong.id, label: wrong.label }))
					.expectExact(UnlockAudio.make(), again)
					.resolve(UnlockAudio.make(), Component.noop)
					.resolve(again, Component.noop)
				expect(s.model.tap.wrong).toEqual([wrong.id])
				expect(s.model.caption).toBe(againText)

				// Every round answered right: a cheer, praise for what she did, then the next question.
				for (let i = 0; i < rounds.length; i++) {
					const round = rounds[i]!
					const right = round.choices.find((c) => c.id === round.answer)!
					const praise = PRAISE[(i + play.seed) % PRAISE.length]!
					const line = `${round.echo ? `${round.echo} ` : ""}${praise}`
					const next = SayThenNext.make({
						text: line,
						rate: play.rate,
						pause: PRAISE_PAUSE_MS,
						most: PRAISE_MOST_MS,
						seed: play.seed,
						index: i,
					})
					const yay = PlayCue.make({ cue: "yay", step: 0 })
					s.send(LessonPlayerMessage.ClickedChoice({ id: right.id, label: right.label }))
						.expectExact(UnlockAudio.make(), yay, next)
						.resolve(UnlockAudio.make(), Component.noop)
						.resolve(yay, Component.noop)
					expect(s.model.tap.solved).toBe(true)
					// More taps while the praise is said change nothing.
					s.keepPending(next)
					s.send(LessonPlayerMessage.ClickedChoice({ id: right.id, label: right.label }))
						.expectExact(next, UnlockAudio.make())
						.resolve(UnlockAudio.make(), Component.noop)
					s.resolve(next, LessonPlayerMessage.ReachedNext({ seed: play.seed, index: i }))
					const after = rounds[i + 1]
					if (after) {
						const ask = said(play, spoken(after))
						s.expectExact(ask, HtmlCommand.Focus).resolve(ask, Component.noop)
						focus(s)
						expect(s.model).toMatchObject({ index: i + 1, caption: "", counted: [] })
					}
				}
				const spec = findGame(GAME.level, GAME.unit, GAME.week, GAME.index)!.spec
				const end = said(play, `All done, Sam! You finished ${lessonTitle(spec)}.`)
				const done = MarkDone.set(gameKey(GAME))
				s.expectExact(end, done).resolve(end, Component.noop).resolve(done, Component.noop)
				expect(s.model.done).toBe(true)

				// Play again: the next seed's rounds, from the start.
				const first = playerRounds(play, play.seed + 1)[0]!
				const hello2 = said(play, `Hi Sam! ${spoken(first)}`)
				s.send(LessonPlayerMessage.ClickedPlayAgain())
					.expectExact(hello2)
					.resolve(hello2, Component.noop)
				expect(s.model).toMatchObject({ seed: play.seed + 1, index: 0, done: false })
				s.send(LessonPlayerMessage.ClickedAllDone())
					.expectExact(StopSpeaking.make())
					.emitted(LessonPlayerEvents.RequestedPage({ path: play.back }))
					.resolve(StopSpeaking.make(), Component.noop)
			}),
		))

	test("practice: the second wrong tap narrows to two, the third shows the answer", () =>
		run(
			Effect.gen(function* () {
				const r = playerRounds(WIDE, WIDE.seed)[0]!
				const s = yield* Story.make(LessonPlayerPageNoDeps, WIDE)
				s.expectExact(said(WIDE, `Hi Sam! ${spoken(r)}`)).resolve(
					said(WIDE, `Hi Sam! ${spoken(r)}`),
					Component.noop,
				)
				const wrongs = r.choices.filter((c) => c.id !== r.answer)
				const tap = (c: { id: string; label: string }) =>
					s.send(LessonPlayerMessage.ClickedChoice({ id: c.id, label: c.label }))
				tap(wrongs[0]!)
				s.resolve(UnlockAudio.make(), Component.noop).resolve(
					said(WIDE, `That's ${wrongs[0]!.label}. Let's try again! ${spoken(r)}`),
					Component.noop,
				)
				const narrow = said(
					WIDE,
					`That's ${wrongs[1]!.label}. Let's make it easier. Is it one of these two?`,
				)
				tap(wrongs[1]!)
				// The tapped choice goes away, so keyboard focus moves to one that stays.
				s.expectExact(UnlockAudio.make(), narrow, HtmlCommand.Focus)
					.resolve(UnlockAudio.make(), Component.noop)
					.resolve(narrow, Component.noop)
				focus(s)
				expect(s.model.tap.narrowed).toBe(true)
				const kept = r.choices.find((c) => s.model.tap.keep.includes(c.id) && c.id !== r.answer)
				expect(kept).toBeDefined()
				if (kept) {
					const show = said(WIDE, `That's ${kept.label}. Look, here it is! You tap it.`)
					tap(kept)
						.expectExact(UnlockAudio.make(), show)
						.resolve(UnlockAudio.make(), Component.noop)
						.resolve(show, Component.noop)
					expect(s.model.tap.shown).toBe(true)
					const right = r.choices.find((c) => c.id === r.answer)!
					tap(right)
					// Found after a hint: praise for keeping at it.
					const line = `${r.echo ? `${r.echo} ` : ""}That's it! You kept trying.`
					const next = SayThenNext.make({
						text: line,
						rate: WIDE.rate,
						pause: PRAISE_PAUSE_MS,
						most: PRAISE_MOST_MS,
						seed: WIDE.seed,
						index: 0,
					})
					const yay = PlayCue.make({ cue: "yay", step: 0 })
					s.expectExact(UnlockAudio.make(), yay, next)
						.resolve(UnlockAudio.make(), Component.noop)
						.resolve(yay, Component.noop)
						.resolve(next, LessonPlayerMessage.ReachedNext({ seed: WIDE.seed, index: 0 }))
					const ask = said(WIDE, spoken(playerRounds(WIDE, WIDE.seed)[1]!))
					s.expectExact(ask, HtmlCommand.Focus).resolve(ask, Component.noop)
					focus(s)
				}
			}),
		))

	test("a quick check: 3 rounds, one calm try each, and the first-try score is recorded", () =>
		run(
			Effect.gen(function* () {
				const rounds = playerRounds(check, check.seed)
				expect(rounds).toHaveLength(CHECK_ROUNDS)
				const s = yield* Story.make(LessonPlayerPageNoDeps, check)
				const hello = said(check, `Hi Sam! ${spoken(rounds[0]!)}`)
				s.expectExact(hello).resolve(hello, Component.noop)
				for (let i = 0; i < rounds.length; i++) {
					const r = rounds[i]!
					// The first try of the first round is wrong; the reply is the same either way.
					const pick =
						i === 0
							? r.choices.find((c) => c.id !== r.answer)!
							: r.choices.find((c) => c.id === r.answer)!
					const thanks = SayThenNext.make({
						text: "Thank you!",
						rate: check.rate,
						pause: THANKS_PAUSE_MS,
						most: THANKS_MOST_MS,
						seed: check.seed,
						index: i,
					})
					const pop = PlayCue.make({ cue: "pop", step: 1 })
					s.send(LessonPlayerMessage.ClickedChoice({ id: pick.id, label: pick.label }))
						.expectExact(UnlockAudio.make(), pop, thanks)
						.resolve(UnlockAudio.make(), Component.noop)
						.resolve(pop, Component.noop)
					expect(s.model.caption).toBe("Thank you!")
					// A late "move on" from another round or game is ignored.
					s.keepPending(thanks)
					s.send(LessonPlayerMessage.ReachedNext({ seed: check.seed + 1, index: i })).expectExact(
						thanks,
					)
					s.resolve(thanks, LessonPlayerMessage.ReachedNext({ seed: check.seed, index: i }))
					const after = rounds[i + 1]
					if (after) {
						const ask = said(check, spoken(after))
						s.expectExact(ask, HtmlCommand.Focus).resolve(ask, Component.noop)
						focus(s)
					}
				}
				const found = findGame(GAME.level, GAME.unit, GAME.week, GAME.index)!
				const codes = kindMeta(found.spec.kind).standards
				const end = said(check, "All done, Sam! Thank you for showing me what you know.")
				const record = RecordLessonCheck.set({
					place: { level: GAME.level, unit: GAME.unit, week: GAME.week },
					lesson: {
						key: gameKey(GAME),
						title: lessonTitle(found.spec),
						standards: [...(codes.length ? codes : found.standards)],
					},
					correct: CHECK_ROUNDS - 1,
					total: CHECK_ROUNDS,
				})
				s.expectExact(end, record).resolve(end, Component.noop).resolve(record, Component.noop)
				expect(s.model).toMatchObject({ done: true, correct: CHECK_ROUNDS - 1 })
			}),
		))

	test("counting says each number once; the back button stops speech and leaves", () =>
		run(
			Effect.gen(function* () {
				const r = playerRounds(play, play.seed)[0]!
				const s = yield* Story.make(LessonPlayerPageNoDeps, { ...play, sound: false, name: "" })
				// With no name there is no hello.
				s.expectExact(said(play, spoken(r))).resolve(said(play, spoken(r)), Component.noop)
				const one = said(play, "one")
				s.send(LessonPlayerMessage.CountedItem({ item: "0#2" }))
					.expectExact(one)
					.resolve(one, Component.noop)
				const two = said(play, "two")
				s.send(LessonPlayerMessage.CountedItem({ item: "0#0" }))
					.expectExact(two)
					.resolve(two, Component.noop)
				s.send(LessonPlayerMessage.CountedItem({ item: "0#0" })).expectNone()
				expect(s.model.counted).toEqual(["0#2", "0#0"])
				expect(s.model.caption).toBe("two")
				s.send(LessonPlayerMessage.HeldBack())
					.expectExact(StopSpeaking.make())
					.emitted(LessonPlayerEvents.RequestedPage({ path: play.back }))
					.resolve(StopSpeaking.make(), Component.noop)
			}),
		))

	test("with sound on, each count pops a step higher", () =>
		run(
			Effect.gen(function* () {
				const r = playerRounds(play, play.seed)[0]!
				const s = yield* Story.make(LessonPlayerPageNoDeps, play)
				s.resolve(said(play, `Hi Sam! ${spoken(r)}`), Component.noop)
				s.send(LessonPlayerMessage.CountedItem({ item: "0#0" }))
					.expectExact(PlayCue.make({ cue: "pop", step: 1 }), said(play, "one"))
					.resolve(PlayCue.make({ cue: "pop", step: 1 }), Component.noop)
					.resolve(said(play, "one"), Component.noop)
				s.send(LessonPlayerMessage.CountedItem({ item: "0#1" }))
					.expectExact(PlayCue.make({ cue: "pop", step: 2 }), said(play, "two"))
					.resolve(PlayCue.make({ cue: "pop", step: 2 }), Component.noop)
					.resolve(said(play, "two"), Component.noop)
			}),
		))
})
