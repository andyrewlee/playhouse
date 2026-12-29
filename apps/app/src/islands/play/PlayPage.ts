/**
 * A moving game on the whole screen: any `PlaySpec` (curriculum play.ts), whatever its mix of blocks.
 *
 * Three moments: before (what to do, and whether to play by touch or with the camera), the game, and
 * the end. A camera game starts by helping everybody find a good place to play from, out loud; a hand
 * up high starts it, and so does the button. The game itself runs in the Stage mount (src/play/stage.ts), which says what is there now
 * (`Drew`) and what happened (`Happened`); this page draws the one and says the other aloud. It never
 * asks which game it is: a new mix of blocks needs nothing here.
 */
import { kidLabel } from "../../account/kidLabel"
import {
	gradeOfLevel,
	type CourseLesson,
	type Holder,
	type Move,
	type PlayPlace,
	type PlaySpec,
} from "@playhouse/curriculum"
import { Level, type Kid } from "@playhouse/family/api"
import * as stylex from "@stylexjs/stylex"
import { Effect, Layer, Schema } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { Command, Component, Mount, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { Account, accountLayer, type AccountState } from "../../account/Account"
import { courseLesson } from "../../course/data"
import { askFrom } from "../../course/movinggames"
import { ofLesson } from "../../course/practice"
import { practiceAttempt, type Attempt } from "../../engine/mastery"
import type { Visual } from "../../engine/types"
import { goalPast, runOf, type Run } from "../../engine/run"
import { REVIEW_NOTE } from "../../parent/plan"
import type { Fit } from "../../play/bodies"
import type { Missed, PlayEvent } from "../../play/engine"
import {
	cardSize,
	inSentence,
	kept,
	questionsFor,
	wordSize,
	wordsOf,
	type Question,
} from "../../play/questions"
import { Snap, Stage, type StageReport } from "../../play/stage"
import { addAttemptsAtom } from "../../state/atoms"
import { Done, KeepRun, MarkDone, Settings } from "../atoms"
import {
	hushOnClose,
	PlayCue,
	SayLine,
	StopSpeaking,
	UnlockAudio,
	Voice,
	VoiceCommands,
} from "../child/LessonPlayerPage"
import { kidFocus } from "../child/Kid"
import { Art } from "../shared/Art"
import { backLabel } from "../shared/backLabel"
import { HoldButton } from "../shared/HoldButton"
import { PictureArt } from "../shared/Pic"
import { sx } from "../sx"
import { powersAloud } from "../../play/adding"
import { BoardView, ScaleView } from "./BoardView"
import { howToAnswer, howToStart, MOVE_SIGNS, MOVE_WORDS, SEATED_WORDS } from "./how"
import { findPartner, GROWN_UP, keepFor, pairOf, type Pair, type Partner } from "./partner"

export const PlayProps = Schema.Struct({
	spec: Schema.Unknown as unknown as Schema.Codec<PlaySpec>,
	/** The lesson whose questions are asked, when the spec asks a lesson's. */
	lesson: Schema.NullOr(Schema.String),
	seed: Schema.Finite,
	back: Schema.String,
	name: Schema.String,
	rate: Schema.Finite,
	pace: Schema.Literals(["gentle", "steady", "stretch"]),
	sound: Schema.Boolean,
	/** The practice game's key, which counts as played at the end. */
	done: Schema.NullOr(Schema.String),
})
export type PlayProps = typeof PlayProps.Type

export const PlayModel = Schema.Struct({
	at: Schema.Literals(["ready", "playing", "over"]),
	seed: Schema.Finite,
	camera: Schema.Boolean,
	/** The camera stopped in the middle of the game, which goes on by touch. */
	blind: Schema.Boolean,
	paused: Schema.Boolean,
	/** No voice and no sounds, for this game and those after it. */
	quiet: Schema.Boolean,
	/** The sorts of question that have been explained aloud. */
	told: Schema.Array(Schema.String),
	/** With the camera: whether anybody has been seen yet, and is seen now. */
	seen: Schema.NullOr(Schema.Boolean),
	/** With the camera: whether the check before the game is over, and what it says to do. */
	began: Schema.Boolean,
	fit: Schema.NullOr(Schema.String),
	/** The players were checked for the game before this one. */
	checked: Schema.Boolean,
	/** Who takes turns with the first player, if anybody; and the kid whose lesson is being found. */
	partner: Schema.NullOr(Schema.Unknown as unknown as Schema.Codec<Partner>),
	finding: Schema.NullOr(Schema.String),
	snap: Schema.NullOr(Snap),
	/** What was said back, also shown. */
	caption: Schema.String,
	/** Why the camera didn't start. */
	trouble: Schema.String,
	/** Each right answer flies out from where it was. */
	bursts: Schema.Array(
		Schema.Struct({
			n: Schema.Finite,
			x: Schema.Finite,
			y: Schema.Finite,
			label: Schema.String,
		}),
	),
	count: Schema.Finite,
	firsts: Schema.Finite,
	total: Schema.Finite,
	/** Races each side got there first in. */
	races: Schema.NullOr(Schema.Tuple([Schema.Finite, Schema.Finite])),
	/** The longest run there was before this game: to say when it is passed, once. */
	toBeat: Schema.Finite,
})
type PlayModel = typeof PlayModel.Type

export const PlayMessage = UiSchema.TaggedEnum({
	ClickedPlay: { camera: Schema.Boolean },
	Reported: { report: Schema.Unknown as unknown as Schema.Codec<StageReport> },
	ClickedSayAgain: {},
	ClickedPlayAgain: {},
	ToggledSeated: {},
	ClickedPause: {},
	ClickedGoOn: {},
	ToggledQuiet: {},
	/** "" for nobody, "grown-up", or a kid's id. */
	PickedPartner: { who: Schema.String },
	FoundPartner: { partner: Schema.Unknown as unknown as Schema.Codec<Partner> },
	ClickedLeave: {},
})
type PlayMessage = typeof PlayMessage.Type
type H = Html.H<PlayMessage>

export const GoOnRef = Html.ref("PlayPage.goOn", "button")
export const AgainRef = Html.ref("PlayPage.again", "button")
const focusAgain = HtmlCommand.focus(AgainRef, () => Component.noop)
const focusGoOn = HtmlCommand.focus(GoOnRef, () => Component.noop)

export const PlayEvents = UiSchema.TaggedEnum({ RequestedPage: { path: Schema.String } })

const asked = new Map<string, readonly Question[]>()

/** The game's questions: the same game and seed always ask the same. */
export function playQuestions(props: PlayProps, seed: number): readonly Question[] {
	const key = JSON.stringify([props.spec, props.lesson, props.pace, props.name, seed])
	const hit = asked.get(key)
	if (hit) return hit
	const lesson = props.lesson === null ? undefined : courseLesson(props.lesson)
	const spec = lesson ? (ofLesson(props.spec, lesson) as PlaySpec) : props.spec
	const questions = questionsFor(spec, askFrom(seed, props.pace, props.name))
	if (asked.size > 8) asked.clear()
	asked.set(key, questions)
	return questions
}

const pairs = new Map<string, Pair>()

/** Both players' questions, the same for the same game, players and seed. */
export function playPair(props: PlayProps, partner: Partner, seed: number): Pair {
	const key = JSON.stringify([props.spec, props.lesson, props.pace, props.name, seed, partner])
	const hit = pairs.get(key)
	if (hit) return hit
	const lesson = props.lesson === null ? undefined : courseLesson(props.lesson)
	const spec = lesson ? (ofLesson(props.spec, lesson) as PlaySpec) : props.spec
	const pair = pairOf(spec, partner, seed, props.pace, props.name)
	if (pairs.size > 8) pairs.clear()
	pairs.set(key, pair)
	return pair
}

/** The lesson a game's questions are practice for. */
const skillOf = ({ spec, lesson }: PlayProps): string | null =>
	(spec.ask.from === "lesson" || spec.ask.from === "words" ? spec.ask.lesson : undefined) ?? lesson

/**
 * Whether a missed question is kept. By touch or keys, an answer is the child's own. The camera can
 * take a move for one that wasn't meant, so there it has to go wrong again when it is asked again.
 */
export const isKept = (missed: Missed, camera: boolean): boolean => missed.again === camera

/** A missed question as a practice row. */
export const missedRow = (
	lesson: CourseLesson,
	{ game, seed, missed }: { readonly game: string; readonly seed: number; readonly missed: Missed },
): Attempt => ({
	...practiceAttempt({
		...(missed.borrowed ?? { skill: lesson.id, standard: lesson.standards[0] ?? null }),
		session: `game-${seed}`,
		note: `${REVIEW_NOTE}: missed in the game ${game}`,
	}),
	prompt_type: "recognize_choice",
	// they got there, unless the right one had to be lit up
	result: missed.shown ? "no_response" : "correct",
	asked: missed.asked,
	chose: [...missed.chose],
})

/**
 * Keeps a missed question as practice for its lesson: never scored, so no review box or mastery
 * changes, but the lesson's next review comes sooner and starts with this question.
 */
export class KeepMiss extends Command.Service<KeepMiss>()("play/KeepMiss", {
	args: {
		skill: Schema.String,
		game: Schema.String,
		seed: Schema.Finite,
		missed: Schema.Unknown as unknown as Schema.Codec<Missed>,
	},
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const registry = yield* AtomRegistry.AtomRegistry
			return ({ skill, game, seed, missed }) =>
				Effect.sync(() => {
					const lesson = courseLesson(skill)
					if (!lesson) return
					registry.set(addAttemptsAtom, {
						rows: [missedRow(lesson, { game, seed, missed })],
						skill: missed.borrowed?.skill ?? skill,
						level: lesson.level,
					})
				})
		}),
	)
}

/** The same for the other kid, whose work is with the server and not on this device. */
export class KeepTheirMiss extends Command.Service<KeepTheirMiss>()("play/KeepTheirMiss", {
	args: {
		partner: Schema.Unknown as unknown as Schema.Codec<Partner>,
		game: Schema.String,
		seed: Schema.Finite,
		missed: Schema.Unknown as unknown as Schema.Codec<Missed>,
	},
}) {
	static readonly layer = this.toLayer(({ partner, ...missed }) =>
		partner.kid === null || partner.lesson === null
			? Effect.void
			: Effect.suspend(() => keepFor(partner.kid!, missedRow(partner.lesson!, missed))).pipe(
					Effect.provide(accountLayer),
					// out of reach: the game goes on, and this one isn't kept
					Effect.ignore,
				),
	)
}

/** Finds the lesson another kid is on. Out of reach, the two share the first player's questions. */
export class FindPartner extends Command.Service<FindPartner>()("play/FindPartner", {
	args: { id: Schema.String, name: Schema.String, level: Level },
	success: PlayMessage,
}) {
	static readonly layer = this.toLayer((kid) =>
		findPartner(kid).pipe(
			Effect.timeout("8 seconds"),
			Effect.provide(accountLayer),
			// whatever went wrong, the two can still play
			Effect.catchCause(() =>
				Effect.succeed<Partner>({ kid: kid.id, name: kid.name, lesson: null, pace: "steady" }),
			),
			Effect.map((partner) => PlayMessage.FoundPartner({ partner })),
		),
	)
}

/** What the check before a camera game says to do. */
const FIT_WORDS: Readonly<Record<Fit, string>> = {
	nobody: "Come where the camera can see you.",
	another: "One more player! Stand side by side.",
	back: "Move back a little.",
	closer: "Come a little closer.",
	middle: "Move to the middle.",
	hands: "Show your hands.",
	good: "Good spot! Put a hand up high to start.",
}

const TROUBLE = {
	no: "The camera is off for this site. You can turn it on in the browser's settings, or play by touch.",
	none: "There's no camera to use here. You can play by touch.",
	slow: "The camera game couldn't start here. You can play by touch.",
} as const

/** What to call the first player and the second. */
const namesOf = (props: PlayProps, partner: Partner): readonly [string, string] => [
	props.name.trim() || "Player 1",
	partner.kid === null ? "The grown-up" : partner.name,
]
const turnOf = (props: PlayProps, partner: Partner, player: number): string =>
	`${namesOf(props, partner)[player] ?? ""}'s turn.`

/** What the check says; two are told which side is whose. */
const fitWords = (props: PlayProps, partner: Partner | null, fit: Fit): string => {
	if (partner === null || fit !== "good") return FIT_WORDS[fit]
	const [first, name] = namesOf(props, partner)
	const second = partner.kid === null ? "the grown-up" : name
	return `Good spot! ${first} on the left, ${second} on the right. Put a hand up high to start.`
}

const fresh = (seed: number, partner: Partner | null = null): PlayModel => ({
	at: "ready",
	seed,
	camera: false,
	blind: false,
	paused: false,
	quiet: false,
	told: [],
	seen: null,
	began: false,
	fit: null,
	checked: false,
	partner,
	finding: null,
	snap: null,
	caption: "",
	trouble: "",
	bursts: [],
	count: 0,
	firsts: 0,
	total: 0,
	races: null,
	toBeat: 0,
})

/** Whoever plays alone from Grade 2 on has a run of right answers of their own to beat. */
const RUNS_FROM = 2
/** Nothing can go wrong in these, so they say nothing about a run. */
const NO_MISSES: ReadonlySet<PlaySpec["ask"]["from"]> = new Set([
	"race",
	"count",
	"equations",
	"moves",
])
const hasRun = (props: PlayProps, partner: Partner | null): boolean => {
	const id = skillOf(props)
	const lesson = id === null ? undefined : courseLesson(id)
	return (
		partner === null &&
		!NO_MISSES.has(props.spec.ask.from) &&
		lesson !== undefined &&
		(gradeOfLevel(lesson.level) ?? 0) >= RUNS_FROM
	)
}
/** A run shorter than this is no news. */
const A_RUN = 3

/** Somebody has landed on the number. */
const racedWords = (props: PlayProps, partner: Partner | null, by: number | null, at: string) => {
	if (partner === null)
		return by === null
			? `${at}! I got there first. What could you leave me next time?`
			: `${at}! You got there first!`
	if (by === null) return `${at}! I got there first. Plan the next one together!`
	return partner.kid === null
		? `${at}! ${namesOf(props, partner)[by]} got there first!`
		: `${at}! You two got there first!`
}

/** What was got, said back: a word or a number, or a whole sentence with a full stop of its own. */
const heardBack = (label: string) =>
	/[.!?]["”']?$/.test(label) ? `You picked: ${label}` : `That's ${inSentence(label)}.`

/** What an event says aloud and shows, or nothing. */
const wordsFor = (event: PlayEvent): string => {
	switch (event.t) {
		case "asked":
			return [event.say, event.label].filter(Boolean).join(" ")
		case "right":
			return event.say
		case "wrong":
			return `${heardBack(event.label)} ${event.say || "Try again!"}`
		case "over":
		case "nudge":
			return event.say
		case "round":
		case "passed":
		case "theirs":
		case "raced":
		case "done":
			return ""
	}
}

export const PlayPageNoDeps = Html.component({
	name: "PlayPage",
	props: PlayProps,
	model: PlayModel,
	message: PlayMessage,
	events: PlayEvents,
	reads: { settings: Settings, account: Account, done: Done },
}).make({
	init: ($) => fresh($.props.seed),
	update: {
		ClickedPlay: ($, { camera }) =>
			$.evolve({ at: "playing", camera, trouble: "", toBeat: runOf($.reads.done).best }).run(
				UnlockAudio.make(),
			),
		Reported: ($, { report }) => {
			const { props, model } = $
			const say = (text: string) =>
				model.quiet
					? StopSpeaking.make()
					: SayLine.make({ text: powersAloud(text), rate: props.rate })
			const sound = props.sound && !model.quiet
			switch (report._tag) {
				case "Drew":
					return $.evolve({ snap: report.snap })
				case "Saw":
					return $.evolve({ seen: report.anybody })
				case "Fitted":
					return $.evolve({ fit: report.fit }).run(
						say(
							fitWords(props, model.partner, report.fit) +
								// told before, and it hasn't helped: the room may be too small
								(report.fit === model.fit && report.fit !== "good"
									? " If there's no room for that, press Start now."
									: ""),
						),
					)
				case "Began":
					return $.evolve({ began: true })
				case "AskedPause":
					if (!model.paused)
						return $.evolve({ paused: true }).run(StopSpeaking.make()).run(focusGoOn)
					return report.by === "leaving"
						? model
						: $.evolve({ paused: false }).run(say(model.snap?.aloud ?? ""))
				case "Trouble":
					if (report.playing) {
						const words = "The camera stopped. Keep playing by touch!"
						return $.evolve({ blind: true, caption: words }).run(say(words))
					}
					return $.set({
						...fresh(model.seed, model.partner),
						trouble: TROUBLE[report.trouble],
					})
				case "Happened": {
					const { event } = report
					if (event.t === "done") {
						const name = props.name.trim()
						const all = event.races
							? `Good game! ${raceWords(props, { ...model, races: event.races, total: event.total })}`
							: model.partner
								? `You did it together! You got all ${event.total} stars.`
								: `All done${name ? `, ${name}` : ""}! You played ${props.spec.title}.`
						const over = $.evolve({
							at: "over",
							snap: null,
							bursts: [],
							firsts: event.firsts,
							total: event.total,
							races: event.races ?? null,
						})
							.run(say(all))
							.run(focusAgain)
						return props.done === null ? over : over.run(MarkDone.set(props.done))
					}
					if (event.t === "passed") return $.evolve({ caption: "" })
					if (event.t === "raced" || event.t === "theirs") {
						const { partner } = model
						const words =
							event.t === "raced"
								? racedWords(props, partner, event.by, event.at)
								: `${event.say} ${partner === null ? "Your turn!" : turnOf(props, partner, event.player)}`
						return $.evolve({ caption: words }).run(say(words))
					}
					if (event.t === "round") {
						const { missed } = event
						const { partner } = model
						const step = $.evolve({})
						// the camera can't tell which of two people answered, so then nothing is kept
						const camera = model.camera && !model.blind
						const keep = missed !== null && isKept(missed, camera) && (partner === null || !camera)
						const about = { game: props.spec.title, seed: model.seed }
						const skill = skillOf(props)
						const kept = !keep
							? step
							: partner !== null && event.player === 1
								? step.run(KeepTheirMiss.make({ partner, missed, ...about }))
								: skill === null
									? step
									: step.run(KeepMiss.make({ skill, missed, ...about }))
						const cheered = sound ? kept.run(PlayCue.make({ cue: "yay", step: 0 })) : kept
						if (!event.counts && !keep) return cheered
						if (!hasRun(props, partner)) return cheered
						// a miss the camera may only have made up neither ends a run nor makes it longer
						return missed === null
							? cheered.run(KeepRun.set(true))
							: keep
								? cheered.run(KeepRun.set(false))
								: cheered
					}
					const whose =
						model.partner && event.t === "asked" && event.say !== ""
							? `${turnOf(props, model.partner, event.player)} `
							: ""
					const words = whose + wordsFor(event)
					if (event.t === "asked") {
						// the first of its sort: how it is answered comes before it
						const how = model.told.includes(event.asking)
							? ""
							: howToAnswer(props.spec, event.asking, {
									seated: $.reads.settings.seated,
									camera: model.camera && !model.blind,
								})
						return $.evolve({
							caption: how,
							told: how === "" ? model.told : [...model.told, event.asking],
						}).run(say(how === "" ? words : `${how} ${words}`))
					}
					if (event.t !== "right") return $.evolve({ caption: words }).run(say(words))
					const count = model.count + 1
					const drawn = $.evolve({
						caption: words,
						count,
						bursts: [
							...model.bursts.slice(-3),
							{ n: count, x: event.x, y: event.y, label: event.label },
						],
					})
					// in a race the number comes with whose turn is next
					const step = words === "" ? drawn : drawn.run(say(words))
					return sound ? step.run(PlayCue.make({ cue: "pop", step: count % 8 })) : step
				}
			}
		},
		ClickedSayAgain: ($) => {
			const { snap, fit, partner } = $.model
			const text = snap?.aloud ?? (fit === null ? "" : fitWords($.props, partner, fit as Fit))
			return text === ""
				? $.model
				: $.run(SayLine.make({ text: powersAloud(text), rate: $.props.rate }))
		},
		ClickedPlayAgain: ($) =>
			$.set({
				...fresh($.model.seed + 1, $.model.partner),
				at: "playing",
				camera: $.model.camera && !$.model.blind,
				checked: $.model.began,
				told: $.model.told,
				quiet: $.model.quiet,
				toBeat: runOf($.reads.done).best,
			}),
		ClickedPause: ($) => $.evolve({ paused: true }).run(StopSpeaking.make()).run(focusGoOn),
		ClickedGoOn: ($) => {
			const { snap, quiet } = $.model
			const on = $.evolve({ paused: false })
			return quiet || snap === null
				? on
				: on.run(SayLine.make({ text: powersAloud(snap.aloud), rate: $.props.rate }))
		},
		ToggledQuiet: ($) => $.evolve({ quiet: !$.model.quiet }),
		PickedPartner: ($, { who }) => {
			if (who === "") return $.evolve({ partner: null, finding: null })
			if (who === "grown-up") return $.evolve({ partner: GROWN_UP, finding: null })
			const kid = otherKids($.reads.account).find((each) => each.id === who)
			if (kid === undefined) return $.model
			const { id, name, level } = kid
			return $.evolve({ partner: null, finding: id }).run(FindPartner.make({ id, name, level }))
		},
		// another may have been picked meanwhile
		FoundPartner: ($, { partner }) =>
			partner.kid === $.model.finding ? $.evolve({ partner, finding: null }) : $.model,
		ToggledSeated: ($) =>
			$.run(Settings.set({ ...$.reads.settings, seated: !$.reads.settings.seated })),
		ClickedLeave: ($) =>
			$.run(StopSpeaking.make()).emit(PlayEvents.RequestedPage({ path: $.props.back })),
	},
	subscriptions: () => [Subscription.make("hush", hushOnClose)],
	view: (h, model) => {
		const { props } = h
		const questions = playQuestions(props, model.seed)
		if (questions.length === 0) return Nothing(h)
		const { seated, reduceMotion } = h.reads.settings
		const run = hasRun(props, model.partner) ? runOf(h.reads.done) : null
		if (model.at === "ready")
			return Ready(h, props, model, {
				seated,
				run,
				kids: otherKids(h.reads.account).map((kid) => ({
					...kid,
					name: kidLabel(
						kid,
						h.reads.account._tag === "SignedIn" ? h.reads.account.device.family.kids : [],
					),
				})),
			})
		if (model.at === "over") return Over(h, props, model, run)
		const pair =
			model.partner === null
				? { first: questions, second: null }
				: playPair(props, model.partner, model.seed)
		return Game(h, props, model, pair, {
			seated,
			run,
			calm: reduceMotion || props.pace === "gentle",
		})
	},
})

const big = (h: H, text: string, message: PlayMessage, soft = false) =>
	h.button
		.class("btn btn-big", soft && "btn-soft")
		.attr("type", "button")
		.on("click", message)
		.children(text)

const Nothing = (h: H) =>
	h.div
		.class("celebrate")
		.children(
			h.h1("Nothing to ask yet"),
			h.p
				.class("muted")
				.children("This lesson has no questions a moving game can ask. Try another lesson."),
			sx(h.div, "celebrate-actions", s.actions).children(
				big(h, "Go back", PlayMessage.ClickedLeave()),
			),
		)

/** The family's kids who aren't the one in use. */
const otherKids = (account: AccountState): readonly Kid[] =>
	account._tag === "SignedIn"
		? account.device.family.kids.filter((kid) => kid.id !== account.device.kid)
		: []

/** Who plays: one, or two who take turns. */
function Players(h: H, model: PlayModel, kids: readonly Kid[], race: boolean) {
	const { partner, finding } = model
	const now = finding ?? (partner === null ? "" : (partner.kid ?? "grown-up"))
	const choices = [
		{ who: "", words: "One player" },
		{ who: "grown-up", words: "With a grown-up" },
		...kids.map((kid) => ({ who: kid.id, words: `With ${kid.name}` })),
	]
	const note = race
		? partner === null
			? "You take turns with the game. It thinks ahead now and then. Can you?"
			: partner.kid === null
				? "Take turns to add. Who lands on the number? For grown-ups: play to get there first, and ask which number they want to leave you."
				: "The two of you against the game. Take turns, and plan together."
		: finding !== null
			? "Finding their lesson..."
			: partner === null
				? ""
				: partner.kid === null
					? "Take turns, and fill the stars together."
					: partner.lesson === null
						? `Take turns, and fill the stars together. ${partner.name}'s own lesson can't be reached now, so you share this lesson's questions.`
						: `Take turns, and fill the stars together. ${partner.name}'s questions come from their own lesson.`
	return [
		sx(h.div, "celebrate-actions", s.actions)
			.key("players")
			.attrs({ role: "group", "aria-label": "Who is playing?" })
			.children(
				choices.map(({ who, words }) =>
					h.button
						.key(who || "one")
						.class("btn", now !== who && "btn-soft")
						.attrs({ type: "button", "aria-pressed": now === who ? "true" : "false" })
						.on("click", PlayMessage.PickedPartner({ who }))
						.children(words),
				),
			),
		h.p.key("players-note").class("parent-note").attr("role", "status").children(note),
	]
}

function Ready(
	h: H,
	props: PlayProps,
	model: PlayModel,
	{
		seated,
		kids,
		run,
	}: { readonly seated: boolean; readonly kids: readonly Kid[]; readonly run: Run | null },
) {
	const { spec } = props
	const how = howToStart(spec, seated)
	return h.div.class("celebrate").children(
		spec.look?.hero &&
			sx(h.div, undefined, s.readyHero)
				.attr("aria-hidden", "true")
				.children(PictureArt(h, spec.look.hero)),
		h.h1(spec.title),
		sx(h.p, undefined, s.how).children(how.touch),
		model.trouble !== "" && h.p.class("parent-note").attr("role", "alert").children(model.trouble),
		run &&
			run.best >= A_RUN &&
			sx(h.p, "play-run", s.run).children(
				`${run.now >= A_RUN ? `You have ${run.now} right in a row. ` : ""}Your longest run is ${run.best}. Can you get to ${goalPast(run.best)}?`,
			),
		...Players(h, model, kids, spec.ask.from === "race"),
		sx(h.div, "celebrate-actions", s.actions).children(
			big(h, "Play", PlayMessage.ClickedPlay({ camera: false })).disabled(model.finding !== null),
			big(h, "Play with the camera", PlayMessage.ClickedPlay({ camera: true }), true).disabled(
				model.finding !== null,
			),
		),
		h.p
			.class("parent-note")
			.children(
				`With the camera: ${how.camera} The game helps you find a good spot first. Clear some space, and stay close by. The picture is never recorded or sent anywhere.`,
			),
		sx(h.div, "celebrate-actions", s.actions).children(
			h.button
				.class("btn btn-soft")
				.attr("type", "button")
				.on("click", PlayMessage.ClickedLeave())
				.children(backLabel(props.back)),
			h.button
				.class("btn btn-soft")
				.attrs({ type: "button", role: "switch", "aria-checked": seated ? "true" : "false" })
				.on("click", PlayMessage.ToggledSeated())
				.children(`${seated ? "☑" : "☐"} Play sitting down`),
		),
	)
}

/** How the child's own run stands after a game. */
const runWords = ({ now, best }: Run, toBeat: number): string => {
	if (best > toBeat && now === best && best >= A_RUN)
		return `${now} right in a row: your longest run yet! Next, ${goalPast(best)}?`
	if (best > toBeat && best >= A_RUN) return `You got ${best} right in a row: your longest run yet!`
	return now >= A_RUN
		? `${now} right in a row, and still going. Your longest is ${best}.`
		: best >= A_RUN
			? `Your longest run is ${best}. A new one starts with the next question.`
			: ""
}

/** How the races went, in a game of them. */
const raceWords = (props: PlayProps, { partner, races, total }: PlayModel): string => {
	if (races === null) return ""
	const [ours, theirs] = races
	if (partner?.kid === null) {
		const [first, second] = namesOf(props, partner)
		return `${first} got there first in ${ours}, and ${second.toLowerCase()} in ${theirs}.`
	}
	return ours === 0
		? "The game got there first each time. Which number could you leave it?"
		: `You got there first in ${ours} of ${total}.`
}

const Over = (h: H, props: PlayProps, model: PlayModel, run: Run | null) =>
	h.div
		.class("celebrate")
		.attr("role", "status")
		.children(
			h.div.class("calm-mark").attr("aria-hidden", "true").children("🌿"),
			h.h1(
				model.partner
					? model.races !== null && model.partner.kid === null
						? "Good game!"
						: "You did it together!"
					: `All done${props.name.trim() ? `, ${props.name.trim()}` : ""}!`,
			),
			model.races !== null && sx(h.p, "play-races", s.run).children(raceWords(props, model)),
			run !== null &&
				runWords(run, model.toBeat) !== "" &&
				sx(h.p, "play-run", s.run).children(runWords(run, model.toBeat)),
			model.partner &&
				model.races === null &&
				sx(h.p, undefined, s.stars)
					.attrs({ role: "img", "aria-label": `All ${model.total} stars` })
					.children("⭐".repeat(model.total)),
			h.p
				.class("parent-note")
				.children(
					model.races === null
						? `For grown-ups: ${model.firsts} of ${model.total} right with no misses.`
						: "For grown-ups: don't tell the trick. Ask which number is good to leave for the other player, and why.",
				),
			sx(h.div, "celebrate-actions", s.actions).children(
				big(h, "Play again", PlayMessage.ClickedPlayAgain()).ref(AgainRef),
				big(h, "All done", PlayMessage.ClickedLeave(), true),
			),
		)

interface FaceFit {
	/** What the size of its words is a share of. */
	readonly unit?: string
	readonly on?: Holder
	/** The size its words have, when it has to be that of others beside it. */
	readonly size?: number | undefined
	/** Some of the things beside it are groups, so one alone is drawn as big as each of theirs. */
	readonly amongGroups?: boolean | undefined
}
/** One picture as a group of one. */
const One = (h: H, name: string) =>
	h.span
		.class("pic")
		.children(h.span.class("pic-group").children(h.span.children(PictureArt(h, name))))
/** How wide each of a group is, of the group's own width, when the biggest beside it has `most`. */
const cellOf = (most: number): number => (most <= 4 ? 42 : most === 5 ? 28 : 18)

/** Pictures that need more room above the game than a word or one thing does. */
const tall = (show: Visual) =>
	show.t === "course" ? show.v.model !== undefined : show.t === "group" && show.n > 10

/** Words above a game are never smaller than this, however many they are: about 17 pixels. */
const SHOWN = 0.24
/** The words above a game have a line to themselves: only a long one is smaller. */
function showSize(visual: Visual): number | undefined {
	const words = wordsOf(visual)
	if (words === null) return undefined
	const longest = Math.max(...words.split(/\s+/).map((word) => word.length))
	return Math.min(0.95, 2.5 / Math.max(longest, Math.sqrt(words.length * 2.4)))
}

const Face = (h: H, visual: Visual, { unit = "var(--r)", on, size, amongGroups }: FaceFit = {}) => {
	const words = wordsOf(visual)
	if (amongGroups && words === null && visual.t === "course" && visual.v.picture) {
		const { picture, dots = 1 } = visual.v
		if (dots === 1) return sx(h.span, undefined, s.picture).children(One(h, picture))
	}
	return words === null
		? sx(h.span, undefined, s.picture).children(Art(h, visual, { place: "choice" }))
		: sx(h.span, undefined, s.words)
				.style({ fontSize: `calc(${unit} * ${(size ?? wordSize(words, on)).toFixed(3)})` })
				.children(kept(words))
}

function Game(
	h: H,
	props: PlayProps,
	model: PlayModel,
	{ first, second }: { readonly first: Pair["first"]; readonly second: Pair["second"] | null },
	{
		seated,
		calm,
		run,
	}: { readonly seated: boolean; readonly calm: boolean; readonly run: Run | null },
) {
	const { spec } = props
	const { snap, partner, paused } = model
	/** The camera is on, and what it sees is what is played. */
	const watching = model.camera && !model.blind
	const look = spec.look ?? {}
	const on: Holder = look.on ?? "card"
	const place: PlayPlace = look.place ?? "sky"
	const checking = model.camera && !model.began
	const waiting = watching && model.began && model.seen !== true && !paused
	const sorting = (snap?.bins.length ?? 0) > 0
	/** The boxes stand side by side, so their names are all of one size. */
	const binSize = `${((snap?.binWords ?? 0) * 100).toFixed(2)}cqh`
	const amongGroups = (snap?.most ?? 0) > 1
	return sx(h.div, "play", s.page).children(
		sx(h.div, undefined, s.top).children(
			HoldButton(h, {
				label: backLabel(props.back),
				look: "btn btn-icon player-back kid-hold",
				text: "←",
				onHold: PlayMessage.ClickedLeave(),
			}),
			sx(h.div, undefined, s.ask).children(
				partner &&
					snap &&
					sx(h.p, "play-turn", s.turn, snap.player === 1 && s.turnSecond).children(
						turnOf(props, partner, snap.player).slice(0, -1),
					),
				sx(h.p, "prompt-text", s.prompt)
					.attr("role", "status")
					.children(snap?.say ?? spec.title),
				snap && snap.tally !== "" && sx(h.p, undefined, s.tally).children(snap.tally),
			),
			snap &&
				sx(h.span, undefined, s.rounds)
					.attr(
						"aria-label",
						snap.again
							? "A question from before, again"
							: partner
								? `${snap.stars} of ${snap.total} stars`
								: `Question ${snap.index + 1} of ${snap.total}`,
					)
					.attr("role", "img")
					.children(
						snap.again
							? "🔁"
							: partner
								? `⭐ ${snap.stars}/${snap.total}`
								: `${snap.index + 1}/${snap.total}`,
					),
			snap &&
				run &&
				run.now >= A_RUN &&
				sx(h.span, "play-run", s.row).children(`${run.now} in a row`),
			snap &&
				!paused &&
				sx(h.button, undefined, s.voice, kidFocus.ring)
					.key("pause")
					.attrs({ type: "button", "aria-label": "Pause" })
					.on("click", PlayMessage.ClickedPause())
					.children("⏸️"),
			sx(h.button, undefined, s.voice, kidFocus.ring)
				.key("voice")
				.attrs({ type: "button", "aria-label": "Say it again" })
				.on("click", PlayMessage.ClickedSayAgain())
				.children("🔊"),
		),
		snap?.show &&
			sx(h.div, "play-show", s.show, tall(snap.show) && s.showTall)
				.key(`show-${snap.index}-${snap.again}-${snap.got}`)
				.children(
					Face(h, snap.show, {
						unit: "4.6rem",
						size: Math.max(SHOWN, showSize(snap.show) ?? SHOWN),
					}),
				),
		snap?.scale && ScaleView(h, snap.scale),
		sx(h.div, "play-stage", s.stage, places[place], kidFocus.ring)
			.key(`stage-${model.seed}-${model.camera}`)
			.attrs({
				role: "group",
				"aria-label": spec.title,
				tabindex: "-1",
				"data-paused": paused ? "" : undefined,
			})
			.style({ "--cell": String(cellOf(snap?.most ?? 0)) })
			.onMount(
				Stage({
					spec,
					questions: first,
					second,
					versus: partner?.kid === null,
					seed: model.seed,
					calm,
					camera: model.camera,
					seated,
					checked: model.checked,
				}).pipe(Mount.map((report) => PlayMessage.Reported({ report }))),
			)
			.children(
				// behind the game, so nothing to find is ever under it
				watching &&
					h.video
						.key("camera")
						.attrs({ "data-camera": "", muted: "", playsinline: "", "aria-hidden": "true" })
						.class(
							stylex.props(
								s.mirror,
								!checking && snap?.board && s.mirrorLow,
								checking && s.mirrorBig,
							).className ?? "",
						),
				look.decor?.map((name, i) =>
					sx(h.span, undefined, s.decor)
						.key(`decor-${i}`)
						.attr("aria-hidden", "true")
						.style(DECOR[i % DECOR.length]!)
						.children(PictureArt(h, name)),
				),
				paused && Paused(h, howToStart(spec, seated)[watching ? "camera" : "touch"], model.quiet),
				// what there is to get is put away for the pause: nobody can study it, or press it
				...(paused
					? []
					: [
							snap?.bins.map((bin) =>
								sx(
									h.button,
									"play-bin",
									s.bin,
									// what is thrown up comes from behind the boxes, not in front of their names
									spec.things?.path === "arc" && s.inFront,
									kidFocus.ring,
								)
									.key(bin.key)
									.attrs({
										type: "button",
										"data-act": bin.key,
										"aria-label": `Put it in ${bin.label}`,
									})
									.style({
										left: `${bin.left * 100}%`,
										top: `${bin.top * 100}%`,
										width: `${bin.width * 100}%`,
										height: `${bin.height * 100}%`,
									})
									.children(
										wordsOf(bin.visual) === null
											? sx(h.span, undefined, s.binPicture)
													.style({
														"--wide": `${(bin.width * 80).toFixed(1)}cqw`,
														"--high": `${(bin.height * 100).toFixed(1)}cqh`,
													})
													.children(Face(h, bin.visual))
											: Face(h, bin.visual, { unit: binSize, size: 1 }),
									),
							),
							snap?.board && BoardView(h, snap.board, snap.say),
							snap &&
								!snap.board &&
								snap.options.length > 0 &&
								Options(h, snap, seated ? SEATED_WORDS : MOVE_WORDS),
							snap?.things.map((thing) =>
								sx(
									h.button,
									"play-thing",
									s.thing,
									holders[on],
									thing.wrong && s.wrong,
									(thing.glow || thing.picked) && s.glow,
									kidFocus.ring,
								)
									.key(thing.key)
									.attrs({
										type: "button",
										"data-thing": thing.key,
										"data-act": thing.key,
										"aria-label": thing.label,
										"aria-pressed": thing.picked ? "true" : undefined,
									})
									.children(
										sx(h.span, undefined, s.face, on === "star" && s.faceInStar).children(
											Face(h, thing.visual, { on, amongGroups }),
										),
									),
							),
						]),
				snap?.heroes.map((player) =>
					sx(h.span, "play-hero", s.hero)
						.key(`hero-${player}`)
						.attrs({ "data-hero": String(player), "aria-hidden": "true" })
						.children(
							PictureArt(h, look.hero ?? "robot"),
							player > 0 && sx(h.span, undefined, s.player).children(String(player + 1)),
						),
				),
				model.bursts.map((burst) =>
					sx(h.span, undefined, s.burst)
						.key(`burst-${burst.n}`)
						.attr("aria-hidden", "true")
						.style({ left: `calc(${burst.x / 1000} * 100cqh)`, top: `${burst.y / 10}%` })
						.children(look.burst ? PictureArt(h, look.burst) : "✨", h.b(burst.label)),
				),
				watching &&
					spec.you === "hands" &&
					Array.from({ length: 8 }, (_, i) =>
						sx(h.span, undefined, s.hand)
							.key(`hand-${i}`)
							.attrs({ "data-hand": "", "aria-hidden": "true" })
							.children("🖐️"),
					),
				checking &&
					sx(h.div, "play-check", s.check).children(
						sx(h.p, undefined, s.checkWords)
							.attr("role", "status")
							.children(
								model.fit === null
									? "Getting the camera ready..."
									: fitWords(props, partner, model.fit as Fit),
							),
						h.button
							.class("btn btn-big")
							.attrs({ type: "button", "data-begin": "" })
							.children("Start now"),
					),
				waiting &&
					!sorting &&
					sx(h.p, undefined, s.waiting)
						.attr("role", "status")
						.children(`${FIT_WORDS.nobody} You can touch the screen too.`),
			),
		waiting &&
			sx(h.p, undefined, s.waitingUnder, !sorting && s.onPhones)
				.attr("role", "status")
				.children(`${FIT_WORDS.nobody} You can touch the screen too.`),
		sx(h.p, "play-caption", s.caption, waiting && s.captionWaits, waiting && sorting && s.gone)
			.attr("role", "status")
			.children(model.caption),
		spec.you === "hop" &&
			sx(h.p, undefined, s.under).children("Tap anywhere, or press the up arrow, to jump."),
	)
}

/** The game stands still: how it is played, on with it, and quiet if that is wanted. */
const Paused = (h: H, how: string, quiet: boolean) =>
	sx(h.div, "play-paused", s.paused)
		.key("paused")
		.attrs({ role: "group", "aria-label": "Paused" })
		.children(
			sx(h.p, undefined, s.checkWords).children("Paused"),
			sx(h.p, undefined, s.pausedHow).children(how),
			h.button
				.class("btn btn-big")
				.ref(GoOnRef)
				.attr("type", "button")
				.on("click", PlayMessage.ClickedGoOn())
				.children("Go on"),
			h.button
				.class("btn btn-soft")
				.attrs({ type: "button", role: "switch", "aria-checked": quiet ? "false" : "true" })
				.on("click", PlayMessage.ToggledQuiet())
				.children(`${quiet ? "☐" : "☑"} Voice and sounds`),
		)

/** The answers of a whole-body game: each a card with its move, which can be tapped too. */
const Options = (h: H, snap: Snap, moveWords: Readonly<Record<Move, string>>) => {
	const unit = cardSize(snap.options.flatMap(({ visual }) => wordsOf(visual) ?? []))
	const wide = `clamp(110px, ${(100 / snap.options.length).toFixed(1)}cqw - 52px, 300px)`
	return sx(h.div, undefined, s.options)
		.style({ "--wide": wide })
		.children(
			snap.options.map((option) =>
				sx(
					h.button,
					"play-option",
					s.option,
					option.wrong && s.wrong,
					option.glow && s.glow,
					kidFocus.ring,
				)
					.key(option.key)
					.attrs({
						type: "button",
						"data-move": option.move,
						"aria-label": `${option.label}: ${moveWords[option.move as Move]}`,
					})
					.children(
						sx(
							h.span,
							undefined,
							s.optionFace,
							wordsOf(option.visual) !== null && s.optionWords,
						).children(Face(h, option.visual, { unit, size: 1, amongGroups: snap.most > 1 })),
						sx(h.span, undefined, s.moveSign)
							.attr("aria-hidden", "true")
							.children(`${MOVE_SIGNS[option.move as Move]} ${moveWords[option.move as Move]}`),
					),
			),
		)
}

/** Where the pictures behind the game sit. */
const DECOR = [
	{ left: "4%", bottom: "4%" },
	{ right: "4%", bottom: "6%" },
	{ left: "22%", top: "6%" },
	{ right: "20%", top: "10%" },
	{ left: "44%", bottom: "2%" },
	{ left: "60%", top: "3%" },
] as const

const fly = stylex.keyframes({
	"0%": { opacity: 0, transform: "translate(-50%, -50%) scale(0.6)" },
	"20%": { opacity: 1, transform: "translate(-50%, -60%) scale(1.15)" },
	"100%": { opacity: 0, transform: "translate(-50%, -170%) scale(1)" },
})
const shake = stylex.keyframes({
	"0%": { rotate: "0deg" },
	"25%": { rotate: "-8deg" },
	"75%": { rotate: "8deg" },
	"100%": { rotate: "0deg" },
})

const PHONE = "@media (max-width: 640px)"
/** A phone on its side. */
const SIDEWAYS = "@media (orientation: landscape) and (max-height: 560px)"

const s = stylex.create({
	page: {
		display: "flex",
		flexDirection: "column",
		height: "100dvh",
		padding: 10,
		gap: 8,
		boxSizing: "border-box",
		touchAction: "none",
		userSelect: "none",
	},
	top: {
		display: "flex",
		alignItems: "center",
		gap: 10,
		flexWrap: { default: "nowrap", [PHONE]: "wrap" },
		justifyContent: { default: "flex-start", [PHONE]: "space-between" },
	},
	/** On a phone the question has a line of its own, under the buttons. */
	ask: {
		flexGrow: 1,
		flexBasis: { default: 0, [PHONE]: "100%" },
		order: { default: 0, [PHONE]: 1 },
		minWidth: 0,
		textAlign: "center",
	},
	prompt: {
		margin: 0,
		fontSize: "clamp(1.1rem, 3.4vw, 1.9rem)",
		fontWeight: 800,
		lineHeight: 1.2,
		color: "var(--foreground)",
	},
	turn: { margin: 0, fontWeight: 800, color: "var(--kid-purple)" },
	turnSecond: { color: "var(--kid-blue)" },
	stars: { margin: 0, fontSize: "2.2rem", lineHeight: 1.3 },
	run: { margin: 0, fontWeight: 700, color: "var(--kid-purple)", textWrap: "balance" },
	row: { fontWeight: 700, color: "var(--kid-purple)", whiteSpace: "nowrap" },
	tally: { margin: 0, fontWeight: 700, color: "var(--kid-purple)" },
	rounds: { fontWeight: 700, color: "var(--muted-foreground)" },
	voice: {
		width: 60,
		height: 60,
		flexShrink: 0,
		padding: 0,
		fontSize: "1.6rem",
		backgroundColor: "#fff",
		borderWidth: 2,
		borderStyle: "solid",
		borderColor: "var(--border)",
		borderRadius: 999,
		cursor: "pointer",
	},
	show: {
		display: "flex",
		justifyContent: "center",
		alignItems: "center",
		height: "clamp(70px, 15vh, 130px)",
		"--r": "4rem",
	},
	/** A graph has marks and words to read, and a big group is counted one by one. */
	showTall: { height: "clamp(110px, 26vh, 230px)" },
	stage: {
		position: "relative",
		flexGrow: 1,
		minHeight: 0,
		overflow: "hidden",
		borderRadius: 28,
		containerType: "size",
		touchAction: "none",
		cursor: "pointer",
	},
	thing: {
		position: "absolute",
		left: 0,
		top: 0,
		visibility: "hidden",
		width: "calc(var(--r) * 2)",
		height: "calc(var(--r) * 2)",
		padding: 0,
		borderWidth: 0,
		borderRadius: "50%",
		backgroundColor: "transparent",
		display: "grid",
		placeItems: "center",
		color: "#1f2b2d",
		cursor: "pointer",
		willChange: "transform",
		// a hold fills it up
		boxShadow: "0 0 0 calc(var(--held, 0) * 14px) rgba(255, 209, 63, 0.9)",
		"--tap": "calc(var(--r) * 1.3)",
	},
	face: {
		width: "76%",
		height: "76%",
		display: "grid",
		placeItems: "center",
		pointerEvents: "none",
		overflow: "hidden",
	},
	faceInStar: { width: "56%", height: "50%" },
	picture: { width: "100%", height: "100%", display: "grid", placeItems: "center" },
	words: {
		fontWeight: 800,
		lineHeight: 1.05,
		textAlign: "center",
		color: "#1f2b2d",
	},
	wrong: {
		opacity: 0.55,
		animationName: shake,
		animationDuration: "0.18s",
		animationIterationCount: 3,
	},
	glow: {
		outlineWidth: 8,
		outlineStyle: "solid",
		outlineColor: "var(--kid-yellow)",
		outlineOffset: 3,
	},
	bin: {
		position: "absolute",
		boxSizing: "border-box",
		paddingBlock: 0,
		paddingInline: 8,
		borderWidth: 5,
		borderStyle: "dashed",
		borderColor: "rgba(31, 43, 45, 0.55)",
		borderRadius: 24,
		backgroundColor: "rgba(255, 255, 255, 0.88)",
		display: "grid",
		placeItems: "center",
		cursor: "pointer",
		overflow: "hidden",
		"--r": "7vh",
		"--tap": "10vh",
	},
	/** A picture is a square that fits its box, whichever way round the phone is. */
	binPicture: {
		width: "min(var(--high) - 14px, 15cqh, var(--wide))",
		height: "min(var(--high) - 14px, 15cqh, var(--wide))",
	},
	inFront: { zIndex: 1, backgroundColor: "#fff" },
	hero: {
		position: "absolute",
		left: 0,
		top: 0,
		visibility: "hidden",
		width: "17cqh",
		height: "17cqh",
		display: "grid",
		placeItems: "center",
		pointerEvents: "none",
		"--tap": "17cqh",
	},
	player: {
		position: "absolute",
		top: 0,
		right: 0,
		backgroundColor: "#fff",
		borderRadius: "50%",
		width: 30,
		height: 30,
		display: "grid",
		placeItems: "center",
		fontWeight: 800,
	},
	burst: {
		position: "absolute",
		display: "grid",
		placeItems: "center",
		fontSize: "2.4rem",
		color: "#1f2b2d",
		textShadow: "0 0 8px #fff, 0 0 8px #fff",
		pointerEvents: "none",
		opacity: 0,
		"--tap": "70px",
		maxWidth: 240,
		transform: "translate(-50%, -50%)",
		animationName: fly,
		animationDuration: "1.1s",
		animationTimingFunction: "ease-out",
	},
	decor: {
		position: "absolute",
		width: "14cqh",
		height: "14cqh",
		opacity: 0.55,
		pointerEvents: "none",
		"--tap": "14cqh",
	},
	options: {
		position: "absolute",
		inset: 0,
		padding: { default: 16, [SIDEWAYS]: 8 },
		display: "flex",
		flexWrap: { default: "wrap", [SIDEWAYS]: "nowrap" },
		gap: { default: 16, [SIDEWAYS]: 10 },
		alignItems: "center",
		justifyContent: "center",
	},
	option: {
		flexGrow: 1,
		flexShrink: 1,
		flexBasis: 150,
		minWidth: 0,
		maxHeight: "100%",
		maxWidth: 340,
		minHeight: "min(46%, 260px)",
		borderWidth: 0,
		borderRadius: 28,
		padding: { default: 14, [SIDEWAYS]: 8 },
		backgroundColor: "#fff",
		boxShadow: "0 6px 0 rgba(0, 0, 0, 0.14)",
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		justifyContent: "space-between",
		gap: { default: 10, [SIDEWAYS]: 4 },
		cursor: "pointer",
		color: "#1f2b2d",
		"--r": "4.4rem",
		// what is left for the answer over its move, which can take two lines
		"--high": { default: "calc(46cqh - 98px)", [SIDEWAYS]: "calc(100cqh - 98px)" },
	},
	/** Words have the whole width of their card, and one too long for it sticks out on both sides. */
	optionWords: { maxWidth: "none", gridTemplateColumns: "minmax(0, 1fr)" },
	optionFace: {
		flexGrow: 1,
		width: "100%",
		// a picture is as high as it is wide, and its move has to fit under it
		maxWidth: { default: "56cqh", [SIDEWAYS]: "44cqh" },
		minHeight: 0,
		display: "grid",
		placeItems: "center",
	},
	moveSign: { fontSize: "1.3rem", fontWeight: 800 },
	mirror: {
		position: "absolute",
		left: 10,
		bottom: 10,
		height: "24%",
		borderRadius: 16,
		transform: "scaleX(-1)",
		opacity: 0.8,
		pointerEvents: "none",
	},
	/** Under a board there is less room. */
	mirrorLow: { height: "16%", bottom: 6 },
	/** While finding a good spot, everybody can see themselves. */
	mirrorBig: {
		left: 0,
		right: 0,
		bottom: 0,
		top: 0,
		width: "100%",
		height: "100%",
		borderRadius: 0,
		objectFit: "contain",
		opacity: 1,
	},
	check: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		padding: 16,
		display: "flex",
		flexWrap: "wrap",
		gap: 16,
		alignItems: "center",
		justifyContent: "center",
	},
	checkWords: {
		margin: 0,
		paddingBlock: 16,
		paddingInline: 24,
		borderRadius: 24,
		backgroundColor: "#fff",
		color: "#1f2b2d",
		fontSize: "clamp(1.4rem, 4vw, 2.2rem)",
		fontWeight: 800,
		textAlign: "center",
	},
	paused: {
		position: "absolute",
		inset: 0,
		zIndex: 1,
		padding: 16,
		display: "flex",
		flexDirection: "column",
		gap: 16,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "rgba(255, 255, 255, 0.9)",
		cursor: "default",
	},
	pausedHow: {
		margin: 0,
		maxWidth: "30ch",
		color: "#1f2b2d",
		fontSize: "1.2rem",
		textAlign: "center",
	},
	hand: {
		position: "absolute",
		left: 0,
		top: 0,
		visibility: "hidden",
		fontSize: "9cqh",
		pointerEvents: "none",
	},
	/** At the foot, beside the child's own picture, so it covers nothing they could touch. */
	waiting: {
		display: { default: "block", [PHONE]: "none" },
		position: "absolute",
		right: 10,
		bottom: 10,
		margin: 0,
		width: "fit-content",
		maxWidth: "62%",
		paddingBlock: 12,
		paddingInline: 20,
		borderRadius: 20,
		backgroundColor: "#fff",
		color: "#1f2b2d",
		fontSize: "1.15rem",
		fontWeight: 800,
		textAlign: "center",
		pointerEvents: "none",
	},
	/** Where the foot has things to touch, or no room, it takes the caption's place under the game. */
	waitingUnder: {
		margin: 0,
		minHeight: "1.4em",
		fontSize: { default: "1.15rem", [PHONE]: "0.95rem" },
		fontWeight: 800,
		textAlign: "center",
	},
	onPhones: { display: { default: "none", [PHONE]: "block" } },
	captionWaits: { display: { default: "block", [PHONE]: "none" } },
	gone: { display: "none" },
	caption: {
		margin: 0,
		minHeight: "1.5em",
		textAlign: "center",
		fontWeight: 700,
		color: "var(--foreground)",
	},
	under: { margin: 0, textAlign: "center", color: "var(--muted-foreground)" },
	readyHero: { width: 140, height: 140, "--tap": "140px" },
	how: { fontSize: "1.3rem", maxWidth: "30ch" },
	actions: { justifyContent: "center", marginBlock: 10 },
})

/** What a thing rides in: a look, and nothing else. */
const holders = stylex.create({
	bubble: {
		backgroundImage:
			"radial-gradient(circle at 32% 28%, #ffffff 0 9%, rgba(255,255,255,0.86) 22%, rgba(214,240,255,0.9) 68%, rgba(140,205,245,0.95) 100%)",
	},
	balloon: {
		backgroundImage: "radial-gradient(circle at 34% 28%, #fff6e8 0 30%, #ffd9a8 74%, #ffb870 100%)",
	},
	card: {
		backgroundColor: "#fff",
		borderRadius: "22%",
		borderWidth: 4,
		borderStyle: "solid",
		borderColor: "rgba(31, 43, 45, 0.16)",
	},
	cloud: {
		backgroundColor: "#fff",
		borderRadius: "46% 54% 48% 52% / 58% 56% 44% 42%",
		borderWidth: 4,
		borderStyle: "solid",
		borderColor: "rgba(140, 180, 210, 0.5)",
	},
	star: {
		backgroundColor: "#ffe27a",
		borderRadius: 0,
		clipPath:
			"polygon(50% 0, 63% 24%, 90% 16%, 84% 43%, 100% 62%, 76% 70%, 70% 98%, 50% 80%, 30% 98%, 24% 70%, 0 62%, 16% 43%, 10% 16%, 37% 24%)",
	},
	ball: {
		backgroundColor: "#fff",
		borderWidth: 7,
		borderStyle: "solid",
		borderColor: "#5b8def",
	},
	none: { backgroundColor: "transparent" },
})

/** Where the game is. */
const places = stylex.create({
	meadow: { backgroundImage: "linear-gradient(#bfe6ff 0 62%, #a5dc8a 62% 100%)" },
	sky: { backgroundImage: "linear-gradient(#8fcbf5, #e4f5ff)" },
	space: { backgroundImage: "radial-gradient(circle at 30% 20%, #4a4a9c, #20224f 70%)" },
	sea: { backgroundImage: "linear-gradient(#a9ecf0, #3f9fc9)" },
	snow: { backgroundImage: "linear-gradient(#dbeafc 0 66%, #ffffff 66% 100%)" },
	night: { backgroundImage: "linear-gradient(#2b3a73, #6a5fa8)" },
	paper: { backgroundColor: "#fdf4e3" },
})

export const PlayPage = PlayPageNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			VoiceCommands.pipe(Layer.provideMerge(Voice.layer)),
			KeepMiss.layer,
			KeepTheirMiss.layer,
			FindPartner.layer,
		),
	),
)
