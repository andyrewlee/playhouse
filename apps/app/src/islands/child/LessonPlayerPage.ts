/**
 * The practice game player, in Effect UI: a week's game (`/play/...`, `/child-play/...`), a quick
 * check of one (`/check-play/...`) or a lesson made on the Free play page (`/free-play`). One
 * question at a time: the prompt is said aloud and shown for the grown-up, then big picture choices.
 *
 * Practice keeps the hint ladder (engine/rounds.ts `tapChoice`, docs/socratic-teaching.md section
 * 3): a wrong tap asks again, the next narrows to two choices, the next shows the answer and the
 * child taps it herself. Praise names what she did, never "smart". A quick check is 3 rounds, one
 * try each, no hints, and the same calm "Thank you!" either way; its first-try score is saved to
 * the progress notes for the grown-up. A finished practice game counts as played.
 *
 * Elm style. The Model is where the game is (the seed, the round, the taps, what was said back);
 * the rounds come from the game and the seed (`playerRounds`). Everything that makes a sound is
 * behind the Voice service, which the page's Commands use: SayLine, SayThenNext (says the praise,
 * then moves on once it ends, or after a few seconds if speech never ends), PlayCue, UnlockAudio
 * and StopSpeaking. Focus moves to each new question's prompt (not the first), and to a choice
 * when narrowing takes away the one tapped.
 */
import * as stylex from "@stylexjs/stylex"
import { LEVEL_IDS, LessonSpecSchema, type LevelId } from "@playhouse/curriculum"
import { Context, Effect, Layer, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { findGame } from "../../data"
import type { GameSpec } from "../../engine/gradegames"
import { kindMeta, lessonTitle } from "../../engine/meta"
import {
	FRESH_TAP,
	generateRounds,
	tapChoice,
	visibleChoices,
	type TapState,
} from "../../engine/rounds"
import { playPop, playYay, unlockAudio } from "../../engine/sound"
import { speak, stopSpeaking } from "../../engine/speech"
import type { Round } from "../../engine/types"
import { MarkDone, RecordLessonCheck } from "../atoms"
import { NotFoundView } from "../course/NotFoundPage"
import { Art, countInGroup } from "../shared/Art"
import { backLabel } from "../shared/backLabel"
import { HoldButton } from "../shared/HoldButton"
import { sx } from "../sx"
import { kidFocus } from "./Kid"

/** Praise names what she did (looking, listening, thinking), never "smart". */
export const PRAISE = [
	"You looked carefully!",
	"You listened closely!",
	"You thought it through!",
	"You kept trying and found it!",
	"You checked each one!",
	"You took your time!",
]

const NUMBER_WORDS = [
	"zero",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
	"eleven",
	"twelve",
	"thirteen",
	"fourteen",
	"fifteen",
	"sixteen",
	"seventeen",
	"eighteen",
	"nineteen",
	"twenty",
	"twenty-one",
	"twenty-two",
]

/** Quick checks use this many rounds, one try each, no hints. */
export const CHECK_ROUNDS = 3

/** After the praise ends, the pause before the next question; and the most to wait for the praise. */
export const PRAISE_PAUSE_MS = 500
export const PRAISE_MOST_MS = 4500
/** The same for a quick check's "Thank you!". */
export const THANKS_PAUSE_MS = 400
export const THANKS_MOST_MS = 3000

// ---------------------------------------------------------------- props, Model, messages

/** Which game: a practice week's game, by its place, or a lesson made on the Free play page. */
export const GameRef = Schema.Union([
	Schema.TaggedStruct("Practice", {
		level: Schema.Literals(LEVEL_IDS),
		unit: Schema.Finite,
		week: Schema.Finite,
		index: Schema.Finite,
	}),
	Schema.TaggedStruct("Free", { spec: LessonSpecSchema }),
])
export type GameRef = typeof GameRef.Type

export const LessonPlayerProps = Schema.Struct({
	game: GameRef,
	/** "check": 3 rounds, one try each, no hints; the first-try score is saved. */
	mode: Schema.Literals(["play", "check"]),
	/** Picks the rounds; Play again adds one. */
	seed: Schema.Finite,
	/** The page the back button and "All done" open. */
	back: Schema.String,
	/** From the settings: the child's name, the voice's speed, the pace and the sounds. */
	name: Schema.String,
	rate: Schema.Finite,
	pace: Schema.Literals(["gentle", "steady", "stretch"]),
	sound: Schema.Boolean,
})
export type LessonPlayerProps = typeof LessonPlayerProps.Type

const TapStateSchema = Schema.Struct({
	misses: Schema.Finite,
	wrong: Schema.Array(Schema.String),
	solved: Schema.Boolean,
	shown: Schema.Boolean,
	narrowed: Schema.Boolean,
	keep: Schema.Array(Schema.String),
})

export const LessonPlayerModel = Schema.Struct({
	seed: Schema.Finite,
	/** The round on screen. */
	index: Schema.Finite,
	tap: TapStateSchema,
	/** Right on the first try, in a quick check. */
	correct: Schema.Finite,
	done: Schema.Boolean,
	/** What was said back (counts, "try again", praise), also shown for screen readers and grown-ups. */
	caption: Schema.String,
	/** The pictures counted in this round's stimulus, in order (shared/Art.ts `groupItem`). */
	counted: Schema.Array(Schema.String),
})
export type LessonPlayerModel = typeof LessonPlayerModel.Type

export const LessonPlayerMessage = UiSchema.TaggedEnum({
	ClickedChoice: { id: Schema.String, label: Schema.String },
	ClickedSayAgain: {},
	CountedItem: { item: Schema.String },
	/** The praise (or thanks) for round `index` of game `seed` is said: on to the next. */
	ReachedNext: { seed: Schema.Finite, index: Schema.Finite },
	HeldBack: {},
	ClickedPlayAgain: {},
	ClickedAllDone: {},
	ClickedToday: {},
})
type LessonPlayerMessage = typeof LessonPlayerMessage.Type
type H = Html.H<LessonPlayerMessage>

/** Events for the host: open another page of the app. */
export const LessonPlayerEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

export const PromptRef = Html.ref("LessonPlayer.prompt", "p")
export const ChoiceRef = Html.ref("LessonPlayer.choice", "button")

// ---------------------------------------------------------------- the game

/** The game's spec, or nothing when the week has no such game. */
export function gameSpec(game: GameRef): GameSpec | undefined {
	return game._tag === "Free"
		? (game.spec as GameSpec)
		: findGame(game.level, game.unit, game.week, game.index)?.spec
}

/** "k1/1/2/0": a practice game's key, as the played list and the progress notes name it. */
export const gameKey = (g: Extract<GameRef, { _tag: "Practice" }>) =>
	`${g.level}/${g.unit}/${g.week}/${g.index}`

const roundsCache = new Map<string, ReadonlyArray<Round>>()

/** The rounds of a game: the same game, pace and seed always give the same rounds. */
export function playerRounds(props: LessonPlayerProps, seed: number): ReadonlyArray<Round> {
	const check = props.mode === "check"
	const pace = check ? "steady" : props.pace
	const id = props.game._tag === "Free" ? JSON.stringify(props.game.spec) : gameKey(props.game)
	const key = `${id}|${pace}|${seed}|${props.mode}`
	const hit = roundsCache.get(key)
	if (hit) return hit
	const spec = gameSpec(props.game)
	const all = spec ? generateRounds(spec, { pace, seed }) : []
	const rounds = check ? all.slice(0, CHECK_ROUNDS) : all
	if (roundsCache.size > 16) roundsCache.clear()
	roundsCache.set(key, rounds)
	return rounds
}

/** What a round says aloud: its spoken words, else its prompt. */
const spokenPrompt = (round: Round) => round.say ?? round.prompt

// ---------------------------------------------------------------- the voice and the sounds

export interface VoiceShape {
	/** Says a line, and ends when it has been said (or was cut off by the next line). */
	readonly say: (text: string, rate: number) => Effect.Effect<void>
	readonly stop: Effect.Effect<void>
	/** A soft pop, a step higher for each count. */
	readonly pop: (step: number) => Effect.Effect<void>
	readonly yay: Effect.Effect<void>
	/** Lets sounds play after a tap (some browsers keep audio locked until then). */
	readonly unlock: Effect.Effect<void>
}

/** The device's speech (engine/speech.ts, recorded letter sounds included) and sound effects. */
export class Voice extends Context.Service<Voice, VoiceShape>()("child/Voice") {
	static readonly layer = Layer.succeed(Voice, {
		say: (text, rate) =>
			Effect.callback<void>((resume) => {
				speak(text, { rate, onEnd: () => resume(Effect.void) })
			}),
		stop: Effect.sync(() => stopSpeaking()),
		pop: (step) => Effect.sync(() => playPop(step)),
		yay: Effect.sync(() => playYay()),
		unlock: Effect.sync(() => unlockAudio()),
	})
}

/** Says a line, and moves on. */
export class SayLine extends Command.Service<SayLine>()("child/SayLine", {
	args: { text: Schema.String, rate: Schema.Finite },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const voice = yield* Voice
			return ({ text, rate }) => Effect.forkDetach(voice.say(text, rate)).pipe(Effect.asVoid)
		}),
	)
}

/**
 * Says the praise for a round, then, once it has been said (or after `most` milliseconds, in case
 * speech is unavailable or never ends) and a short `pause`, sends ReachedNext.
 */
export class SayThenNext extends Command.Service<SayThenNext>()("child/SayThenNext", {
	args: {
		text: Schema.String,
		rate: Schema.Finite,
		pause: Schema.Finite,
		most: Schema.Finite,
		seed: Schema.Finite,
		index: Schema.Finite,
	},
	success: LessonPlayerMessage,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const voice = yield* Voice
			return ({ text, rate, pause, most, seed, index }) =>
				voice
					.say(text, rate)
					.pipe(
						Effect.timeoutOrElse({ duration: most, orElse: () => Effect.void }),
						Effect.andThen(Effect.sleep(pause)),
						Effect.as(LessonPlayerMessage.ReachedNext({ seed, index })),
					)
		}),
	)
}

/** A sound effect: a pop for a count or a quick check's tap, a cheer for a right answer. */
export class PlayCue extends Command.Service<PlayCue>()("child/PlayCue", {
	args: { cue: Schema.Literals(["pop", "yay"]), step: Schema.Finite },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const voice = yield* Voice
			return ({ cue, step }) => (cue === "pop" ? voice.pop(step) : voice.yay)
		}),
	)
}

export class UnlockAudio extends Command.Service<UnlockAudio>()("child/UnlockAudio") {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const voice = yield* Voice
			return () => voice.unlock
		}),
	)
}

export class StopSpeaking extends Command.Service<StopSpeaking>()("child/StopSpeaking") {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const voice = yield* Voice
			return () => voice.stop
		}),
	)
}

/** Stops speech when the player closes (the page changed under it). */
export const hushOnClose = Stream.unwrap(
	Effect.gen(function* () {
		const voice = yield* Voice
		return Stream.never.pipe(Stream.ensuring(voice.stop))
	}),
)

const silent = () => Component.noop
const focusPrompt = HtmlCommand.focus(PromptRef, silent)
const focusChoice = (id: string) => HtmlCommand.focus(ChoiceRef.at(id), silent)

/** "Hi Sam! " before the first question. */
const hello = (props: LessonPlayerProps, index: number) =>
	index === 0 && props.name.trim() ? `Hi ${props.name.trim()}! ` : ""

/** A fresh start at round 0 of game `seed`, saying its first question. */
const startAt = (props: LessonPlayerProps, seed: number) => {
	const first = playerRounds(props, seed)[0]
	const model: LessonPlayerModel = {
		seed,
		index: 0,
		tap: FRESH_TAP,
		correct: 0,
		done: false,
		caption: "",
		counted: [],
	}
	return {
		model,
		say: first
			? [SayLine.make({ text: hello(props, 0) + spokenPrompt(first), rate: props.rate })]
			: [],
	}
}

const asTap = (tap: LessonPlayerModel["tap"]): TapState => ({
	...tap,
	wrong: [...tap.wrong],
	keep: [...tap.keep],
})

// ---------------------------------------------------------------- styles

const pulse = stylex.keyframes({
	"0%": { transform: "scale(1)" },
	"50%": { transform: "scale(1.07)" },
	"100%": { transform: "scale(1)" },
})

const SHORT_LANDSCAPE = "@media (orientation: landscape) and (max-height: 560px)"

const s = stylex.create({
	player: {
		maxWidth: 1100,
		marginInline: "auto",
		paddingTop: 14,
		paddingInline: 16,
		paddingBottom: 30,
		display: "flex",
		flexDirection: "column",
		minHeight: "100dvh",
	},
	top: { display: "flex", alignItems: "center", gap: 12 },
	progress: {
		flexGrow: 1,
		flexShrink: 1,
		flexBasis: 0,
		display: "flex",
		justifyContent: "center",
		gap: 8,
		flexWrap: "wrap",
	},
	dot: { width: 16, height: 16, borderRadius: "50%", backgroundColor: "var(--border)" },
	dotDone: { backgroundColor: "var(--kid-green)" },
	dotNow: { backgroundColor: "var(--kid-yellow)", transform: "scale(1.3)" },
	badge: {
		fontSize: "0.8rem",
		fontWeight: 700,
		backgroundColor: "#f6f1ff",
		color: "#6b3fa8",
		borderRadius: 999,
		paddingBlock: 4,
		paddingInline: 12,
	},
	voice: {
		width: 60,
		height: 60,
		padding: 0,
		fontSize: "1.6rem",
		fontWeight: 700,
		backgroundColor: "#fff",
		color: "var(--foreground)",
		borderWidth: 2,
		borderStyle: "solid",
		borderColor: "var(--border)",
		borderRadius: 999,
		cursor: "pointer",
		boxShadow: { default: "0 3px 0 rgba(0, 0, 0, 0.15)", ":active": "none" },
		transform: { default: null, ":active": "translateY(2px)" },
	},
	prompt: {
		textAlign: "center",
		fontSize: "clamp(1.05rem, 3vw, 1.4rem)",
		fontWeight: 700,
		lineHeight: 1.45,
		marginTop: { default: 12, [SHORT_LANDSCAPE]: 6 },
		marginInline: "auto",
		marginBottom: { default: 6, [SHORT_LANDSCAPE]: 6 },
		maxWidth: 760,
		color: "var(--foreground)",
		outline: { default: "none", ":focus-visible": "3px dashed var(--ring)" },
		outlineOffset: { default: null, ":focus-visible": 6 },
		borderRadius: { default: null, ":focus-visible": 8 },
	},
	feedback: {
		textAlign: "center",
		minHeight: "1.4em",
		lineHeight: 1.45,
		marginTop: -4,
		marginInline: "auto",
		marginBottom: 0,
		maxWidth: 760,
		fontSize: "calc(var(--child-font, 24px) * 0.75)",
		color: "var(--muted-foreground)",
	},
	stimulus: {
		display: "flex",
		justifyContent: "center",
		alignItems: "center",
		marginBlock: "6px 12px",
		marginInline: 0,
		minHeight: 120,
	},
	choices: {
		display: "grid",
		gap: 16,
		justifyContent: "center",
		marginBlock: "auto",
		gridTemplateColumns: "repeat(auto-fit, minmax(140px, 220px))",
	},
	single: { gridTemplateColumns: "minmax(200px, 300px)" },
	choice: {
		position: "relative",
		minWidth: 120,
		minHeight: { default: 140, [SHORT_LANDSCAPE]: 120 },
		borderRadius: 28,
		borderWidth: 4,
		borderStyle: "solid",
		borderColor: "#fff",
		backgroundColor: "#fff",
		boxShadow: "0 6px 0 rgba(0, 0, 0, 0.12)",
		cursor: "pointer",
		display: "grid",
		placeItems: "center",
		padding: 12,
		transitionProperty: "transform, opacity, border-color",
		transitionDuration: "0.15s, 0.2s, 0.2s",
		transitionTimingFunction: "ease",
		transform: { default: null, ":active": "scale(0.96)" },
	},
	dim: { opacity: 0.4 },
	right: { borderColor: "var(--kid-green)", backgroundColor: "var(--tone-green-bg)" },
	hint: {
		borderColor: "var(--kid-yellow)",
		animationName: pulse,
		animationDuration: "1.1s",
		animationTimingFunction: "ease-in-out",
		animationIterationCount: "infinite",
	},
	/** A shape as well as the colour: a tick on the answer, a finger on the one a hint shows. */
	mark: {
		position: "absolute",
		top: -12,
		right: -12,
		width: 36,
		height: 36,
		borderRadius: "50%",
		display: "grid",
		placeItems: "center",
		fontSize: 22,
		fontWeight: 800,
		lineHeight: 1,
		backgroundColor: "var(--tone-green-ink)",
		color: "#fff",
		boxShadow: "0 2px 0 rgba(0, 0, 0, 0.15)",
		pointerEvents: "none",
	},
	markHint: {
		backgroundColor: "#fff1c7",
		color: "var(--foreground)",
		borderWidth: 2,
		borderStyle: "solid",
		borderColor: "var(--kid-yellow)",
	},
})

// ---------------------------------------------------------------- the page

export const LessonPlayerPageNoDeps = Html.component({
	name: "LessonPlayerPage",
	props: LessonPlayerProps,
	model: LessonPlayerModel,
	message: LessonPlayerMessage,
	events: LessonPlayerEvents,
}).make({
	init: ($) => {
		const { model, say } = startAt($.props, $.props.seed)
		return $.set(model).run(...say)
	},
	update: {
		ClickedChoice: ($, { id, label }) => {
			const { props, model } = $
			const check = props.mode === "check"
			const round = playerRounds(props, model.seed)[model.index]
			const unlock = UnlockAudio.make()
			if (!round || model.tap.solved || model.done) return $.run(unlock)
			const at = { seed: model.seed, index: model.index, rate: props.rate }
			if (check) {
				// One try, no hints, and the same calm reply either way, so a check never feels like a test.
				const correct = model.correct + (id === round.answer ? 1 : 0)
				const thanks = "Thank you!"
				const step = $.evolve({
					correct,
					tap: { ...model.tap, solved: true },
					caption: thanks,
				}).run(unlock)
				return (props.sound ? step.run(PlayCue.make({ cue: "pop", step: 1 })) : step).run(
					SayThenNext.make({ ...at, text: thanks, pause: THANKS_PAUSE_MS, most: THANKS_MOST_MS }),
				)
			}
			const r = tapChoice(
				asTap(model.tap),
				round.answer,
				id,
				round.choices.map((c) => c.id),
			)
			if (r.outcome === "ignored") return $.run(unlock)
			if (r.outcome === "right") {
				const praise = r.state.shown
					? "That's it! You kept trying."
					: (PRAISE[(model.index + model.seed) % PRAISE.length] ?? "Great job!")
				const line = `${round.echo ? `${round.echo} ` : ""}${praise}`
				const step = $.evolve({ tap: r.state, caption: line }).run(unlock)
				return (props.sound ? step.run(PlayCue.make({ cue: "yay", step: 0 })) : step).run(
					SayThenNext.make({ ...at, text: line, pause: PRAISE_PAUSE_MS, most: PRAISE_MOST_MS }),
				)
			}
			const line =
				r.outcome === "show"
					? `That's ${label}. Look, here it is! You tap it.`
					: r.outcome === "narrow"
						? `That's ${label}. Let's make it easier. Is it one of these two?`
						: `That's ${label}. Let's try again! ${spokenPrompt(round)}`
			const step = $.evolve({ tap: r.state, caption: line }).run(
				unlock,
				SayLine.make({ text: line, rate: props.rate }),
			)
			// Narrowing takes the tapped choice away: keep keyboard focus on a choice.
			const first = visibleChoices(r.state, round.choices)[0]
			return r.outcome === "narrow" && first ? step.run(focusChoice(first.id)) : step
		},
		ClickedSayAgain: ($) => {
			const round = playerRounds($.props, $.model.seed)[$.model.index]
			return round
				? $.run(SayLine.make({ text: spokenPrompt(round), rate: $.props.rate }))
				: $.model
		},
		CountedItem: ($, { item }) => {
			if ($.model.counted.includes(item)) return $.model
			const count = countInGroup($.model.counted, item)
			const word = NUMBER_WORDS[count] ?? String(count)
			const step = $.evolve({ counted: [...$.model.counted, item], caption: word })
			return ($.props.sound ? step.run(PlayCue.make({ cue: "pop", step: count })) : step).run(
				SayLine.make({ text: word, rate: $.props.rate }),
			)
		},
		ReachedNext: ($, { seed, index }) => {
			const { props, model } = $
			if (model.done || seed !== model.seed || index !== model.index) return $.model
			const rounds = playerRounds(props, model.seed)
			const next = rounds[model.index + 1]
			if (next)
				return $.evolve({ index: model.index + 1, tap: FRESH_TAP, caption: "", counted: [] }).run(
					SayLine.make({ text: spokenPrompt(next), rate: props.rate }),
					focusPrompt,
				)
			const name = props.name.trim()
			const spec = gameSpec(props.game)
			const title = spec ? lessonTitle(spec) : ""
			const done = $.evolve({ done: true })
			if (props.mode === "check") {
				const said = done.run(
					SayLine.make({
						text: `All done${name ? `, ${name}` : ""}! Thank you for showing me what you know.`,
						rate: props.rate,
					}),
				)
				const game = props.game
				if (game._tag !== "Practice" || !spec) return said
				// A K game's codes are its kind's; a grade game's are those of the lessons it comes from.
				const kindCodes = kindMeta(spec.kind).standards
				const standards = kindCodes.length
					? kindCodes
					: (findGame(game.level, game.unit, game.week, game.index)?.standards ?? [])
				return said.run(
					RecordLessonCheck.set({
						place: { level: game.level as LevelId, unit: game.unit, week: game.week },
						lesson: { key: gameKey(game), title, standards: [...standards] },
						correct: model.correct,
						total: rounds.length,
					}),
				)
			}
			const said = done.run(
				SayLine.make({
					text: `All done${name ? `, ${name}` : ""}! You finished ${title}.`,
					rate: props.rate,
				}),
			)
			return props.game._tag === "Practice" ? said.run(MarkDone.set(gameKey(props.game))) : said
		},
		HeldBack: ($) =>
			$.run(StopSpeaking.make()).emit(LessonPlayerEvents.RequestedPage({ path: $.props.back })),
		ClickedPlayAgain: ($) => {
			const { model, say } = startAt($.props, $.model.seed + 1)
			return $.set(model).run(...say)
		},
		ClickedAllDone: ($) =>
			$.run(StopSpeaking.make()).emit(LessonPlayerEvents.RequestedPage({ path: $.props.back })),
		ClickedToday: ($) => $.emit(LessonPlayerEvents.RequestedPage({ path: "" })),
	},
	subscriptions: () => [Subscription.make("hush", hushOnClose)],
	view: (h, model) => {
		const props = h.props
		const name = props.name.trim()
		const rounds = playerRounds(props, model.seed)
		const spec = gameSpec(props.game)
		// The calm end screens share the app's celebrate styles (styles.css) with the review's end.
		if (model.done && props.mode === "check")
			return h.div
				.class("celebrate")
				.attr("role", "status")
				.children(
					h.div.class("calm-mark").attr("aria-hidden", "true").children("🌿"),
					h.h1.children(`All done${name ? `, ${name}` : ""}!`),
					h.p
						.class("parent-note")
						.children(
							`For grown-ups: ${model.correct} of ${rounds.length} right on the first try. Saved to this device's progress notes.`,
						),
					h.div
						.class("celebrate-actions")
						.children(
							h.button
								.class("btn btn-big")
								.attr("type", "button")
								.on("click", LessonPlayerMessage.ClickedAllDone())
								.children("All done"),
						),
				)
		if (model.done)
			return h.div
				.class("celebrate")
				.attr("role", "status")
				.children(
					h.div.class("calm-mark").attr("aria-hidden", "true").children("🌿"),
					h.h1.children(`All done${name ? `, ${name}` : ""}`),
					h.p.class("muted").children(`You finished ${spec ? lessonTitle(spec) : ""}.`),
					h.div
						.class("celebrate-actions")
						.children(
							h.button
								.class("btn btn-big")
								.attr("type", "button")
								.on("click", LessonPlayerMessage.ClickedPlayAgain())
								.children("Play again"),
							h.button
								.class("btn btn-big btn-soft")
								.attr("type", "button")
								.on("click", LessonPlayerMessage.ClickedAllDone())
								.children("All done"),
						),
				)
		const round = rounds[model.index]
		if (!round) return NotFoundView(h, LessonPlayerMessage.ClickedToday())
		return Round(h, props, model, round, rounds.length)
	},
})

/** One question: the top bar, the prompt, what was said back, the picture and the choices. */
function Round(
	h: H,
	props: LessonPlayerProps,
	model: LessonPlayerModel,
	round: Round,
	total: number,
) {
	const check = props.mode === "check"
	const { tap } = model
	const choices = check ? round.choices : visibleChoices(asTap(tap), round.choices)
	const at = `${model.seed}-${model.index}`
	return sx(h.div, "player", s.player).children(
		sx(h.div, undefined, s.top).children(
			// Press and hold, so a child's stray tap doesn't leave the game.
			HoldButton(h, {
				label: backLabel(props.back),
				look: "btn btn-icon player-back kid-hold",
				text: "←",
				onHold: LessonPlayerMessage.HeldBack(),
			}),
			check && sx(h.span, "check-badge", s.badge).children("Quick check"),
			sx(h.div, undefined, s.progress)
				.attrs({
					role: "progressbar",
					"aria-label": "Questions",
					"aria-valuemin": "1",
					"aria-valuemax": String(total),
					"aria-valuenow": String(model.index + 1),
					"aria-valuetext": `Question ${model.index + 1} of ${total}`,
				})
				.children(
					Array.from({ length: total }, (_, i) =>
						sx(
							h.span,
							undefined,
							s.dot,
							i < model.index && s.dotDone,
							i === model.index && s.dotNow,
						).key(String(i)),
					),
				),
			sx(h.button, undefined, s.voice, kidFocus.ring)
				.attrs({ type: "button", "aria-label": "Say it again" })
				.on("click", LessonPlayerMessage.ClickedSayAgain())
				.children("🔊"),
		),
		sx(h.p, "prompt-text", s.prompt).ref(PromptRef).attr("tabindex", "-1").children(round.prompt),
		sx(h.p, undefined, s.feedback).attr("role", "status").children(model.caption),
		round.stimulus &&
			sx(h.div, undefined, s.stimulus)
				.key(`stim-${at}`)
				.children(
					Art(h, round.stimulus, {
						place: "stimulus",
						count: round.countable
							? {
									counted: model.counted,
									onCount: (item) => LessonPlayerMessage.CountedItem({ item }),
								}
							: undefined,
					}),
				),
		sx(h.div, "choices", s.choices, choices.length === 1 && s.single).children(
			choices.map((c) => {
				const isAnswer = c.id === round.answer
				const right = tap.solved && isAnswer && !check
				const hint = !check && !tap.solved && tap.shown && isAnswer
				const dim = tap.wrong.includes(c.id)
				return sx(
					h.button,
					"choice",
					s.choice,
					dim && s.dim,
					right && s.right,
					hint && s.hint,
					kidFocus.ring,
				)
					.class(dim && "dim", right && "right", hint && "hint")
					.key(`${at}-${c.id}`)
					.ref(ChoiceRef.at(c.id))
					.attrs({ type: "button", "aria-label": c.label })
					.on("click", LessonPlayerMessage.ClickedChoice({ id: c.id, label: c.label }))
					.children(
						Art(h, c.visual, { place: "choice" }),
						right && sx(h.span, undefined, s.mark).attr("aria-hidden", "true").children("✓"),
						hint &&
							sx(h.span, undefined, s.mark, s.markHint).attr("aria-hidden", "true").children("👆"),
					)
			}),
		),
	)
}

/** The page's Commands, over a Voice: the device's in the app, a fake one in tests. */
export const VoiceCommands = Layer.mergeAll(
	SayLine.layer,
	SayThenNext.layer,
	PlayCue.layer,
	UnlockAudio.layer,
	StopSpeaking.layer,
)

/** The player with this device's voice and sounds. */
export const LessonPlayerPage = LessonPlayerPageNoDeps.pipe(
	Component.provide(VoiceCommands.pipe(Layer.provideMerge(Voice.layer))),
)
