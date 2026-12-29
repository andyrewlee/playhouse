/**
 * The game player run for real on Effect UI's TestHost (no DOM), with a fake voice that records
 * each line and the TestClock owning time: a quick check plays its 3 rounds, moves on after each
 * "Thank you!", and saves the first-try score to the app's own progress atom; a practice game
 * counts pictures aloud and leaves on a held back button.
 */
import { describe, expect, test } from "bun:test"
import { Effect, Layer, type Scope } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { TestClock } from "effect/testing"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { practiceLevels } from "../../data"
import { emptyProgress } from "../../engine/progress"
import { doneAtom, progressAtom } from "../../state/atoms"
import { HOLD_MS } from "../shared/HoldButton"
import {
	CHECK_ROUNDS,
	gameKey,
	LessonPlayerEvents,
	LessonPlayerPageNoDeps,
	type LessonPlayerProps,
	playerRounds,
	THANKS_PAUSE_MS,
	Voice,
	VoiceCommands,
} from "./LessonPlayerPage"

/** A voice that says each line at once, and remembers it. */
function fakeVoice() {
	const lines: string[] = []
	const cues: string[] = []
	const layer = Layer.succeed(Voice, {
		say: (text) => Effect.sync(() => void lines.push(text)),
		stop: Effect.sync(() => void cues.push("stop")),
		pop: (step) => Effect.sync(() => void cues.push(`pop ${step}`)),
		yay: Effect.sync(() => void cues.push("yay")),
		unlock: Effect.void,
	})
	return { lines, cues, layer }
}

const button = (name: string) => HtmlLocator.role("button", { name })

/** The first practice game, in course order, with these kinds of rounds. */
function findGame(
	has: (props: LessonPlayerProps) => boolean,
	base: Omit<LessonPlayerProps, "game">,
) {
	for (const level of practiceLevels())
		for (const unit of level.units)
			for (const week of unit.weeks)
				for (let index = 0; index < week.games.length; index++) {
					if (week.games[index]!.spec.kind === "letter-intro") continue
					const props: LessonPlayerProps = {
						...base,
						game: {
							_tag: "Practice",
							level: level.id,
							unit: unit.number,
							week: week.inUnit,
							index,
						},
					}
					if (has(props)) return props
				}
	throw new Error("No practice game fits")
}

const BASE = {
	mode: "play" as const,
	seed: 3,
	back: "practice",
	name: "Sam",
	rate: 0.9,
	pace: "steady" as const,
	sound: true,
}

const runOn = <A, E>(
	registry: AtomRegistry.AtomRegistry,
	effect: Effect.Effect<A, E, TestHost.TestHost | AtomRegistry.AtomRegistry | Scope.Scope>,
) =>
	Effect.runPromise(
		effect.pipe(
			Effect.provide(
				Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
					Layer.provideMerge(TestHost.layer()),
					// The TestClock owns time, so the pauses pass at once.
					Layer.provideMerge(TestClock.layer()),
				),
			),
			Effect.scoped,
		) as Effect.Effect<A, E>,
	)

describe("Lesson player on TestHost (HtmlPlay)", () => {
	test("a quick check: 3 rounds, a calm thank-you each, and the score saved", async () => {
		const props = findGame((p) => playerRounds(p, p.seed).length >= CHECK_ROUNDS, {
			...BASE,
			mode: "check",
		})
		const rounds = playerRounds(props, props.seed)
		const voice = fakeVoice()
		const registry = AtomRegistry.make()
		registry.set(progressAtom, emptyProgress())
		const Page = LessonPlayerPageNoDeps.pipe(
			Component.provide(VoiceCommands.pipe(Layer.provideMerge(voice.layer))),
		)
		await runOn(
			registry,
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(Page, props)
				yield* play.expect(Locator.text("Quick check")).toExist()
				yield* play.expect(button("Back to practice games (press and hold)")).toExist()
				yield* play.expect(button("Say it again")).toExist()
				for (let i = 0; i < rounds.length; i++) {
					const r = rounds[i]!
					yield* play
						.expect(HtmlLocator.role("progressbar", { name: "Questions" }))
						.toHaveAttribute("aria-valuetext", `Question ${i + 1} of ${rounds.length}`)
					yield* play.expect(Locator.text(r.prompt)).toExist()
					const pick =
						i === 0
							? r.choices.find((c) => c.id !== r.answer)!
							: r.choices.find((c) => c.id === r.answer)!
					yield* play.click(button(pick.label))
					yield* play.expect(Locator.text("Thank you!")).toExist()
					expect(voice.lines.at(-1)).toBe("Thank you!")
					yield* TestClock.adjust(THANKS_PAUSE_MS)
				}
				yield* play
					.expect(Locator.text("2 of 3 right on the first try", { exact: false }))
					.toExist()
				expect(voice.lines[0]).toBe(`Hi Sam! ${rounds[0]!.say ?? rounds[0]!.prompt}`)
				expect(voice.lines.at(-1)).toBe("All done, Sam! Thank you for showing me what you know.")
				expect(voice.cues.filter((c) => c === "pop 1")).toHaveLength(CHECK_ROUNDS)
				const entries = registry.get(progressAtom).entries
				expect(entries.at(-1)).toMatchObject({
					status: "emerging",
					source: `lesson:${gameKey(props.game as never)}`,
				})
				yield* play.click(button("All done"))
				expect(play.root.emitted).toEqual([LessonPlayerEvents.RequestedPage({ path: "practice" })])
			}),
		)
	})

	test("practice: counting each picture aloud, finishing marks it played, the back button holds", async () => {
		const props = findGame((p) => {
			const r = playerRounds(p, p.seed)[0]
			return r?.countable === true && r.stimulus?.t === "group"
		}, BASE)
		const rounds = playerRounds(props, props.seed)
		const r = rounds[0]!
		const pic = r.stimulus?.t === "group" ? r.stimulus.pic : ""
		const voice = fakeVoice()
		const registry = AtomRegistry.make()
		registry.set(doneAtom, {})
		const Page = LessonPlayerPageNoDeps.pipe(
			Component.provide(VoiceCommands.pipe(Layer.provideMerge(voice.layer))),
		)
		await runOn(
			registry,
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(Page, props)
				yield* play.click(button(`${pic} 2`))
				expect(voice.lines.at(-1)).toBe("one")
				yield* play.click(button(`${pic} 1`))
				expect(voice.lines.at(-1)).toBe("two")
				expect(voice.cues).toEqual(["pop 1", "pop 2"])
				yield* play.expect(button(`${pic} 2`)).toHaveText("1")
				for (const round of rounds) {
					yield* play.click(button(round.choices.find((c) => c.id === round.answer)!.label))
					yield* TestClock.adjust(1000)
				}
				yield* play
					.expect(HtmlLocator.role("heading", { name: "All done, Sam", level: 1 }))
					.toExist()
				expect(registry.get(doneAtom)[gameKey(props.game as never)]).toBe(1)
				yield* play.click(button("Play again"))
				yield* play.expect(Locator.text(playerRounds(props, props.seed + 1)[0]!.prompt)).toExist()
				// Held, the back button stops speech and leaves.
				yield* play.fire(button("Back to practice games (press and hold)"), "pointerdown")
				yield* TestClock.adjust(HOLD_MS)
				expect(voice.cues.at(-1)).toBe("stop")
				expect(play.root.emitted).toEqual([LessonPlayerEvents.RequestedPage({ path: "practice" })])
			}),
		)
	})
})
