/**
 * Plays a course lesson's interactive screens, following docs/research/screen-and-lesson-design.md:
 * audio first with a replay button, big tap targets and child text by level, a few choices at most,
 * tap and single drag only, a 3-step hint ladder so she always finishes correctly, praise that names
 * the strategy, no buzzers, red marks, stars, coins or streaks, progress that only grows, screen-time
 * limits with a gentle stop, and a calm "All done" screen that never moves on to the next lesson.
 *
 * The player holds the screen, the hint ladder and the caption. Each screen's task is a child
 * component (Task.ts) that tells the player what happened; the scored rows, the screen time and
 * what is saved belong to the play's Session (Session.ts), which ends as "left" if the player goes.
 *
 *   screenPlayerPage({ onFinish })  // a player whose Session reports to onFinish (tests)
 *   ScreenPlayerPage                // the app's player
 */
import { Select } from "@playhouse/uicontext/FormControls"
import {
	LEVEL_NAMES,
	EQUATION_SIGNS,
	equationResult,
	LEVEL_IDS,
	type LevelId,
	type Screen,
	type Visual,
} from "@playhouse/curriculum"
import { ScreenSchema } from "@playhouse/curriculum/schema"
import { childVars } from "@playhouse/ui/sizes"
import { Layer, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema, type View } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { shouldAskWhy, whyPrompt } from "../../engine/askwhy"
import { scoredResult, type Attempt, type HintLevel } from "../../engine/mastery"
import { seedFrom } from "../../engine/rng"
import { isSpoken, SPOKEN_LATER, spokenStep, type SpokenMark } from "../../engine/saymark"
import { limitReached } from "../../engine/screentime"
import { withoutSoundTokens } from "../../engine/sounds"
import type { LevelSource } from "../../engine/voicelevel"
import { isBlendPractice } from "../../engine/voicemeter"
import { backLabel } from "../shared/backLabel"
import { HoldButton } from "../shared/HoldButton"
import { CuedText, CuedTile, CuedWord } from "../shared/Cued"
import { digits, Pic, PictureArt, TokenArt, visualLabel } from "../shared/Pic"
import { BuildTask } from "./BuildTask"
import { DebugTask, ProgramTask, TeachRobotTask } from "./ComputingTasks"
import { CountTask, FlashTask } from "./CountTask"
import { DrawPad } from "./DrawPad"
import { KeepFocus } from "./Mounts"
import { ModelTask } from "./ModelTask"
import { NumberLineTask } from "./NumberLineTask"
import { QuestionSchema, QuestionsPanel, ReadingPanel, SelfCheckCard } from "./Panels"
import { placeKeeper, PlaceProps } from "./place"
import { PlaceTask, SortTask } from "./PlaceTask"
import {
	equationWords,
	gradeOf,
	praiseFor,
	isScored,
	isSoundScreen,
	ladderLine,
	MAX_CHOICES,
	NEXT_WORD_ROBOT,
	soundCardFor,
	spokenLine,
	withChoices,
	capChoices,
	boxesToRead,
	writtenLine,
	choicesToRead,
	withAnswer,
	type Of,
} from "./rules"
import { BuildWordTask, OrderTask, orderOf } from "./SequenceTask"
import {
	CheckTime,
	DropPlace,
	FinishPlay,
	LogPractice,
	LogRow,
	ReachPlace,
	RecordTo,
	RollDice,
	SessionCommands,
	sessionLayer,
	type FinishHow,
	type RowInput,
} from "./Session"
import {
	clipFor,
	hushOnClose,
	PlayClip,
	PlayerSoundsLive,
	recordedSounds,
	SayLine,
	StopSpeaking,
	UnlockAudio,
	voiced,
} from "./Sounds"
import {
	ChoiceGrid,
	forward,
	numberItems,
	tokenItems,
	visualItems,
	TaskEvents,
	type GridItem,
	type TaskBaseProps,
	type TaskEvent,
} from "./Task"
import { micLevelLayer, VoiceMeter, type Scheduler } from "./VoiceMeter"

// ---------------------------------------------------------------- props, model, messages

export const ScreenPlayerProps = Schema.Struct({
	/** The lesson's id: the screens' shuffles are seeded from it. */
	lessonId: Schema.String,
	/** The skill and standard the rows are logged under. */
	skill: Schema.String,
	standard: Schema.NullOr(Schema.String),
	level: Schema.Literals(LEVEL_IDS),
	/** The screens, personalised and ending with a done screen (rules.ts withDone). */
	screens: Schema.Array(ScreenSchema),
	/** The grown-up's line on the first screen. */
	parentIntro: Schema.NullOr(Schema.String),
	/** The child's name, for "Hi Sam!" on the first screen; empty for none. */
	name: Schema.String,
	rate: Schema.Finite,
	sound: Schema.Boolean,
	reduceMotion: Schema.Boolean,
	askWhy: Schema.Boolean,
	voiceMeter: Schema.Boolean,
	/**
	 * "warmup": the unit warm-up check (engine/warmup.ts). No teaching: a wrong answer is noted as
	 * not yet and she moves on, with the same calm "thank you" either way; no hints, no cards.
	 */
	mode: Schema.Literals(["lesson", "warmup"]),
	/** Milliseconds per square when a program runs. */
	stepMs: Schema.Finite,
	/** Handed to the child (Hand to child): opening "Questions for you" takes a press and hold too. */
	handedToChild: Schema.Boolean,
	/** The lesson's "Questions to ask", worded for the grown-up; none in the warm-up. */
	questions: Schema.Array(QuestionSchema),
	/** The passage the lesson reads (course/reading.ts), to look back at; none in the warm-up. */
	reading: Schema.NullOr(Schema.String),
	/** Letter groups to highlight on reading screens, with their strength (engine/cues.ts). */
	cues: Schema.Array(Schema.Tuple([Schema.String, Schema.Finite])),
	/** The grown-up's recorded sounds when the player opened (engine/clips.ts ids). */
	recorded: Schema.Array(Schema.String),
	/** Today's screen time before this play, in milliseconds. */
	usedAtStart: Schema.Finite,
	/** When set, the "All done" screen offers the grown-up a quick look back (engine/selfcheck.ts). */
	selfCheck: Schema.NullOr(Schema.Struct({ lesson: Schema.String, day: Schema.String })),
	/** Where the play's rows are saved. */
	record: RecordTo,
	/** Where the child is in it is kept, to open there again; unset for a review or practice. */
	place: Schema.optional(PlaceProps),
	/** The page to go back to. */
	back: Schema.String,
	/** Where "All done" goes, when it isn't `back`: Today, for a lesson on today's list. */
	finished: Schema.optional(Schema.String),
})
export type ScreenPlayerProps = typeof ScreenPlayerProps.Type

const HintSchema = Schema.Literals([0, 1, 2, 3])

const ScreenPlayerModel = Schema.Struct({
	index: Schema.Finite,
	page: Schema.Finite,
	hint: HintSchema,
	/** The highest step the hint ladder reached on this screen. */
	maxHint: HintSchema,
	/** The wrong choices she made on this screen. */
	chose: Schema.Array(Schema.String),
	solved: Schema.Boolean,
	/** Screens finished, for the progress bar, which only grows. */
	completed: Schema.Finite,
	/** Moving on: the screen time is being read. */
	waiting: Schema.Boolean,
	stopped: Schema.NullOr(Schema.Literals(["lesson", "day"])),
	/** On the screen the lesson was opened at again partway: "Start over" is offered. */
	reopened: Schema.Boolean,
	/** A "How do you know?" card for the grown-up (engine/askwhy.ts). */
	why: Schema.NullOr(Schema.String),
	askedLast: Schema.Boolean,
	/** Feedback (counts, hints, praise) as text, read by screen readers. */
	caption: Schema.String,
	recorded: Schema.Array(Schema.String),
})
type ScreenPlayerModel = typeof ScreenPlayerModel.Type

export const ScreenPlayerMessage = UiSchema.TaggedEnum({
	Task: { event: TaskEvents },
	ClickedNext: {},
	PickedBook: { index: Schema.Finite },
	CheckedTime: {
		index: Schema.Finite,
		book: Schema.optional(Schema.Finite),
		limit: Schema.NullOr(Schema.Literals(["lesson", "day"])),
	},
	ClickedHelp: {},
	ClickedMark: { mark: Schema.Literals(["got-it", "not-yet"]) },
	ClickedWhyDone: {},
	ClickedReplay: {},
	ClickedStartOver: {},
	ClickedSound: { id: Schema.String },
	Rolled: { index: Schema.Finite, roll: Schema.Finite, used: HintSchema },
	HeldBack: {},
	ClickedAllDone: {},
	Recorded: { ids: Schema.Array(Schema.String) },
	Noted: {},
})
type ScreenPlayerMessage = typeof ScreenPlayerMessage.Type
const Msg = ScreenPlayerMessage

export const ScreenPlayerEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

const SayRef = Html.ref("ScreenPlayer.say", "p")
const HeadRef = Html.ref("ScreenPlayer.head", "h1")

// ---------------------------------------------------------------- the player's steps

type P = ScreenPlayerProps
type M = ScreenPlayerModel

const screenOf = (props: P, index: number) => props.screens[index] as Screen

/** Only consecutive stories are a shelf. Never jump past a question between stories. */
function bookChoices(props: P, index: number) {
	const choices: { index: number; title: string }[] = []
	if (screenOf(props, index)?.type !== "story") return choices
	let first = index
	while (first > 0 && screenOf(props, first - 1).type === "story") first--
	let i = first
	for (; i < props.screens.length; i++) {
		const book = screenOf(props, i)
		if (book.type !== "story") break
		choices.push({ index: i, title: book.say || `Book ${i - first + 1}` })
	}
	if (choices.length < 2) return []
	if (screenOf(props, i)?.type === "say-aloud")
		choices.push({ index: i, title: "Talk about my favorite" })
	return choices
}

const STOP_LINES = {
	day: "That's all the screen time for today. Let's play away from the screen!",
	lesson: "Time for a break from the screen. You can finish another time.",
} as const

/** Says a line, with speech never voicing separate sounds on a blending screen. */
const say = (props: P, model: M, text: string) =>
	SayLine.make({
		text: voiced(text, isSoundScreen(screenOf(props, model.index)), model.recorded),
		rate: props.rate,
	})

/** What a line shows as the caption. */
const captionOf = (props: P, model: M, text: string) =>
	isSoundScreen(screenOf(props, model.index)) ? withoutSoundTokens(text) : text

const seedOf = (props: P, model: M) => seedFrom(`${props.lessonId}/${model.index}`)

/** What a screen says, with its choices read out to a child who can't read them yet. */
const lineOf = (props: P, model: M) => {
	const screen = screenOf(props, model.index)
	const shown =
		screen.type === "order"
			? orderOf({ screen, seed: seedOf(props, model) })
			: screen.type === "choose" || screen.type === "next-word"
				? capChoices(
						screen.options.length,
						[screen.answer].flat(),
						MAX_CHOICES[props.level as LevelId],
					)
				: undefined
	const line = withChoices(
		spokenLine(screen, model.page),
		choicesToRead(screen as Screen, props.level, shown),
	)
	const boxes = boxesToRead(screen as Screen, props.level)
	return boxes.length ? withChoices(`${line} The boxes are:`, boxes) : line
}

/** A screen's opening words, the first with a hello. */
const opening = (props: P, model: M) => {
	const name = props.name.trim()
	const hello = model.index === 0 && model.page === 0 && name ? `Hi ${name}! ` : ""
	return hello + lineOf(props, model)
}

/** What a screen says as it opens, and ends the play on the done screen. */
const arrive = (props: P, model: M) => {
	const screen = screenOf(props, model.index)
	return [
		say(props, model, opening(props, model)),
		...(screen.type === "done" ? [FinishPlay.make({ how: "done" as FinishHow })] : []),
	]
}

const silent = () => Msg.Noted()
const focusSay = HtmlCommand.focus(SayRef, silent)
const focusHead = HtmlCommand.focus(HeadRef, silent)

/** A scored row's note. */
const rowNote = (props: P, model: M, by: "app_auto" | "parent") =>
	`screen ${model.index + 1} (${screenOf(props, model.index).type})${props.mode === "warmup" ? ": warm-up" : ""}${by === "parent" ? ": grown-up marked" : ""}`

/** What was asked and what she chose, for the grown-up's agent, when she chose something else first. */
const missedOn = (props: P, model: M, chose: ReadonlyArray<string>) =>
	chose.length === 0
		? {}
		: { asked: screenOf(props, model.index).say, chose: [...new Set(chose)].slice(0, 6) }

const maxOf = (a: HintLevel, b: HintLevel) => Math.max(a, b) as HintLevel

// ---------------------------------------------------------------- answers

/** What an answer does: the next Model, the line said and shown, the row logged and whether to roll for a card. */
interface Outcome {
	readonly next: M
	readonly text: string
	readonly row: RowInput | null
	/** The hint step the answer needed, when a "How do you know?" card may follow. */
	readonly roll: HintLevel | null
}

const THANKS = "Thank you! Let's look at the next one."

/** A wrong try: one step up the hint ladder. `lead` replaces "That's <label>." before the hint. */
function miss(props: P, model: M, label?: string, lead?: string): Outcome | null {
	if (props.mode === "warmup") {
		// The warm-up doesn't teach: the answer is noted as not yet, and on to the next one.
		if (model.solved) return null
		return {
			next: { ...model, solved: true },
			text: THANKS,
			row: {
				promptType: "recognize_choice",
				numChoices: null,
				result: "incorrect",
				hint: 0,
				scoredBy: "app_auto",
				note: rowNote(props, model, "app_auto"),
				...missedOn(props, model, label ? [label] : []),
			},
			roll: null,
		}
	}
	const next = Math.min(3, model.hint + 1) as HintLevel
	// Older children hear plainly that it isn't right yet; younger ones hear only the smaller question.
	const notYet = label && !lead && gradeOf(props.level as LevelId) >= 3 ? "Not yet. " : ""
	return {
		next: {
			...model,
			hint: next,
			maxHint: maxOf(model.maxHint, next),
			chose: label ? [...model.chose, label] : model.chose,
		},
		text: notYet + ladderLine(screenOf(props, model.index), next, label, lead),
		row: null,
		roll: null,
	}
}

/**
 * A right answer. `note` is said before the praise, e.g. the two parts she made; `after` is said
 * after it (the robot's line on a next-word screen).
 */
function solve(
	props: P,
	model: M,
	r: {
		numChoices: number | null
		promptType: RowInput["promptType"]
		note: string | null
		after: string | null
		by: "app_auto" | "parent"
	},
): Outcome | null {
	if (model.solved) return null
	const used = maxOf(model.maxHint, model.hint)
	const row = {
		promptType: r.promptType,
		numChoices: r.numChoices,
		scoredBy: r.by,
		note: rowNote(props, model, r.by),
		...missedOn(props, model, model.chose),
	}
	const next = { ...model, solved: true }
	if (props.mode === "warmup")
		return { next, text: THANKS, row: { ...row, result: "correct", hint: 0 }, roll: null }
	const screen = screenOf(props, model.index)
	const praise =
		used >= 3
			? "That's it! You kept trying."
			: (screen.praise ?? praiseFor(props.level as LevelId, screen.type))
	return {
		next,
		text: [r.note, praise, r.after].filter(Boolean).join(" "),
		// Finished after the answer was shown (hint 3): she tapped it herself, but it counts as not yet.
		row: { ...row, result: scoredResult(used), hint: used },
		roll: used,
	}
}

/** The grown-up's mark on a speaking screen. */
function markOutcome(props: P, model: M, mark: SpokenMark): Outcome | null {
	if (model.solved) return null
	const step = spokenStep(maxOf(model.maxHint, model.hint), mark)
	if (step.kind === "narrow") return miss(props, model)
	if (mark === "got-it")
		return solve(props, model, {
			numChoices: null,
			promptType: "recall_say",
			note: null,
			after: null,
			by: "parent",
		})
	return {
		next: { ...model, solved: true },
		text: SPOKEN_LATER,
		row: {
			promptType: "recall_say",
			numChoices: null,
			result: "incorrect",
			hint: step.hint,
			scoredBy: "parent",
			note: rowNote(props, model, "parent"),
		},
		roll: null,
	}
}

/** Notes where the child is: the next screen once this one is answered, so no answer is given twice. */
const reach = (props: P, { index, page, maxHint, chose, solved }: M) =>
	props.place === undefined
		? []
		: [
				ReachPlace.make(
					solved
						? { index: index + 1, page: 0, maxHint: 0, chose: [] }
						: { index, page, maxHint, chose },
				),
			]

/** The Commands an answer runs: say it, log its row, maybe roll for a card. */
const settle = (props: P, o: Outcome) => [
	say(props, o.next, o.text),
	...(o.row ? [LogRow.make(o.row)] : []),
	...reach(props, o.next),
	...(o.roll !== null
		? [
				RollDice.make().pipe(
					Command.map((roll) =>
						Msg.Rolled({ index: o.next.index, roll, used: o.roll as HintLevel }),
					),
				),
			]
		: []),
]

// ---------------------------------------------------------------- the screens

type H = Html.H<ScreenPlayerMessage>
type Body = View.Content<ScreenPlayerMessage, any>

const toTask = (event: TaskEvent) => Msg.Task({ event })
const taskEmit = forward(toTask)

const Grid = (
	h: H,
	base: TaskBaseProps,
	items: ReadonlyArray<GridItem>,
	correct: ReadonlyArray<number>,
) =>
	ChoiceGrid(h, {
		key: "grid",
		props: { ...base, items: [...items], correct: [...correct], promptType: "recognize_choice" },
		onEmit: taskEmit,
	})

/** The pictures of an equation, the sum and its number choices. */
function EquationBody(h: H, screen: Of<"equation">, base: TaskBaseProps): Body {
	const solved = base.solved
	const unknown = screen.unknown ?? "result"
	const result = equationResult(screen)
	const value = (slot: "a" | "b" | "result") =>
		slot === "a" ? screen.a : slot === "b" ? screen.b : result
	const shown = (slot: "a" | "b" | "result") =>
		slot === unknown && !solved ? "?" : digits(value(slot))
	const parts = [shown("a"), EQUATION_SIGNS[screen.op], shown("b")].join(" ")
	const text = screen.resultFirst
		? `${shown("result")} = ${parts}`
		: `${parts} = ${shown("result")}`
	const label = equationWords(screen, solved)
	const pic = screen.picture
	const cell = (key: string, blank: boolean, faded = false) =>
		blank
			? h.span.key(key).class("sp-cell sp-blank")
			: h.span
					.key(key)
					.class("sp-cell", faded && "faded")
					.children(PictureArt(h, pic!))
	// The objects: a missing part is drawn as empty boxes she can count, filled in once she finds it.
	const group = (n: number, key: string, missing: boolean) =>
		Array.from({ length: n }, (_, i) => cell(`${key}${i}`, missing && !solved))
	const opts = withAnswer(screen.options, screen.answer)
	// Times and divided by are drawn as equal rows: 3 × 4 is 3 rows of 4, 12 ÷ 3 = 4 is 12 shared into 3 rows of 4.
	// A missing number shows as empty boxes until the child finds it; a fact too big to draw shows no pictures.
	const rows = screen.op === "×" ? screen.a : screen.op === "÷" ? screen.b : 0
	const perRow = screen.op === "×" ? screen.b : screen.op === "÷" ? result : 0
	const drawRows = rows >= 1 && perRow >= 1 && rows <= 10 && perRow <= 10 && rows * perRow <= 50
	const rowsHidden = !solved && unknown !== "result"
	return h.div.children(
		pic &&
			(screen.op === "×" || screen.op === "÷") &&
			drawRows &&
			h.div
				.key("array")
				.class("sp-array")
				.attr("aria-hidden", "true")
				.children(
					Array.from({ length: rows }, (_, r) =>
						h.div
							.key(`r${r}`)
							.class("sp-row sp-groups")
							.children(Array.from({ length: perRow }, (_, i) => cell(`c${i}`, rowsHidden))),
					),
				),
		pic &&
			(screen.op === "+" || screen.op === "-") &&
			h.div
				.key("groups")
				.class("sp-row sp-groups")
				.attr("aria-hidden", "true")
				.children(
					screen.op === "+"
						? [
								...group(screen.a, "a", unknown === "a"),
								h.span.key("op").class("sp-op").children("+"),
								...group(screen.b, "b", unknown === "b"),
							]
						: // What is taken away is faded. When that is the missing number, nothing is faded until she
							// finds it; when the start is missing, what was taken away is empty boxes to put back.
							Array.from({ length: screen.a }, (_, i) => {
								const gone = i >= result
								return cell(
									`a${i}`,
									gone && unknown === "a" && !solved,
									gone && (unknown !== "b" || solved),
								)
							}),
				),
		h.p
			.key("sum")
			.class("sp-equation", text.length > 12 && "sp-equation-long")
			.attrs({ role: "math", "aria-label": label })
			.children(text),
		Grid(h, base, numberItems(opts), [opts.indexOf(screen.answer)]),
	)
}

/** A list written in one text, "Bold   Captions   Index", as one text each. */
const oneEach = (v: Visual): ReadonlyArray<Visual> =>
	v.text !== undefined && / {2,}/.test(v.text.trim())
		? v.text
				.trim()
				.split(/ {2,}/)
				.map((text) => ({ ...v, text }))
		: [v]

/** The same thing in different sizes: one under the other from the same edge, so the longer one shows. */
export const linedUp = (vs: ReadonlyArray<Visual>): boolean =>
	vs.length > 1 &&
	vs.every((v) => v.picture !== undefined && v.picture === vs[0]!.picture) &&
	new Set(vs.map((v) => v.size ?? 1)).size > 1

/** One screen's body: a picture to look at, or the task to do. */
function ScreenBody(h: H, screen: Screen, base: TaskBaseProps, key: string): Body {
	const cues = new Map(base.cues)
	const task = { key, props: { ...base, screen }, onEmit: taskEmit }
	switch (screen.type) {
		case "show": {
			const vs = (Array.isArray(screen.show) ? screen.show : [screen.show]).flatMap(oneEach)
			const one = vs.length === 1 && (vs[0]!.text?.length ?? 99) <= 40
			const many = vs.length > 4 && vs.every((v) => v.picture !== undefined)
			if (linedUp(vs))
				return h.div.class("sp-show sp-show-lined").children(
					vs.map(({ size = 1, ...v }, i) =>
						h.span
							.key(String(i))
							.style({ width: `${Math.max(0.3, Math.min(1, size)) * 100}%` })
							.children(Pic(h, v)),
					),
				)
			return h.div
				.class("sp-show", many && "sp-show-many", one && "sp-show-one")
				.children(vs.map((v, i) => h.span.key(String(i)).children(Pic(h, v))))
		}
		case "listen":
			return h.div
				.class("sp-show")
				.children(
					screen.word
						? PictureArt(h, screen.word)
						: h.span.class("pic-emoji").attr("aria-hidden", "true").children("👂"),
				)
		case "say-aloud":
			return h.div.class("sp-show").children(
				h.span
					.class("pic-emoji")
					.attrs({
						role: "img",
						"aria-label": screen.allowPointing ? "Point or say it" : "Say it out loud",
					})
					.children(screen.allowPointing ? "👉" : "🗣️"),
			)
		case "choose": {
			const ans = Array.isArray(screen.answer) ? screen.answer : [screen.answer]
			return h.div.children(Grid(h, base, visualItems(screen.options), ans))
		}
		case "count":
			return CountTask(h, task)
		case "flash":
			return FlashTask(h, task)
		case "sort":
			return SortTask(h, task)
		case "build":
			return BuildTask(h, task)
		case "trace":
			return DrawPad(h, {
				key,
				props: {
					glyph: screen.case === "lower" ? screen.glyph.toLowerCase() : screen.glyph,
					label: `Trace ${screen.glyph}`,
				},
			})
		case "order":
			return OrderTask(h, task)
		case "pattern":
			return h.div.children(
				h.div
					.key("row")
					.class("sp-row")
					.attrs({ role: "group", "aria-label": "The pattern" })
					.children(
						screen.sequence
							.filter((t) => t.trim() !== "?" && t.trim() !== "")
							.map((t, i) => h.span.key(String(i)).class("sp-cell").children(TokenArt(h, t))),
						h.span
							.key("blank")
							.class("sp-cell sp-blank")
							.children(base.solved ? TokenArt(h, screen.options[screen.answer] ?? "") : "?"),
					),
				Grid(h, base, tokenItems(screen.options), [screen.answer]),
			)
		case "blend":
			return h.div.children(
				h.div
					.key("row")
					.class("sp-row")
					.attrs({ role: "group", "aria-label": "The sounds" })
					.children(
						screen.parts.map((p, i) => {
							// With the grown-up's recording, a tile plays it. Without one it is shown, not voiced:
							// speech can't make pure sounds that blend, so the grown-up says them.
							const clip = clipFor(base.recorded, p)
							return clip
								? h.button
										.key(String(i))
										.class("sp-sound sp-sound-play")
										.attrs({ type: "button", "aria-label": `Play sound ${p}` })
										.on("click", Msg.ClickedSound({ id: clip }))
										.children(CuedTile(h, p, cues))
								: h.span
										.key(String(i))
										.class("sp-sound")
										.attrs({ role: "img", "aria-label": `Sound ${p}` })
										.children(CuedTile(h, p, cues))
						}),
					),
				Grid(h, base, visualItems(screen.options), [screen.answer]),
			)
		case "build-word":
			return BuildWordTask(h, task)
		case "read-word":
			return h.div.children(
				h.p
					.key("word")
					.class("sp-word")
					.attr("lang", "en")
					.children(CuedWord(h, screen.word, cues)),
				screen.options &&
					screen.answer !== undefined &&
					Grid(h, base, visualItems(screen.options), [screen.answer]),
			)
		case "equation":
			return EquationBody(h, screen, base)
		case "number-line":
			return NumberLineTask(h, task)
		case "model":
			return ModelTask(h, task)
		case "place":
			return PlaceTask(h, task)
		case "program":
			return ProgramTask(h, task)
		case "debug":
			return DebugTask(h, task)
		case "teach-robot":
			return TeachRobotTask(h, task)
		case "next-word": {
			// Guess the next word: the line with a gap at the end, and picture choices. Once she chooses,
			// the robot says that talking computers guess the next word the same way, and can be wrong.
			const robot = screen.robot ?? NEXT_WORD_ROBOT
			const answer = screen.options[screen.answer]
			return h.div.class("sp-next-word").children(
				h.p
					.key("line")
					.class("sp-sentence")
					.attr("lang", "en")
					.children(
						`${screen.words} `,
						h.span
							.class("sp-blank-word", base.solved && "filled")
							.children(base.solved && answer ? visualLabel(answer as Visual) : "?"),
					),
				Grid(h, base, visualItems(screen.options), [screen.answer]),
				base.solved &&
					h.div
						.key("robot")
						.class("sp-robot-head")
						.children(
							h.span.class("sp-robot-pic").children(PictureArt(h, "robot")),
							h.p.class("sp-bubble").children(robot),
						),
			)
		}
		case "story":
			return h.div.class("sp-show") // drawn by the player, page by page
		case "draw":
			return DrawPad(h, { key, props: { glyph: null, label: "Drawing space" } })
		case "done":
			return h.div
	}
}

// ---------------------------------------------------------------- the player

export const ScreenPlayerNoDeps = Html.component({
	name: "ScreenPlayer",
	props: ScreenPlayerProps,
	model: ScreenPlayerModel,
	message: ScreenPlayerMessage,
	events: ScreenPlayerEvents,
}).make({
	init: ($) => {
		const props = $.props
		const start = props.place?.start
		const model: M = {
			index: start?.index ?? 0,
			page: start?.page ?? 0,
			hint: 0,
			maxHint: start?.maxHint ?? 0,
			chose: start?.chose ?? [],
			solved: false,
			completed: start?.index ?? 0,
			waiting: false,
			stopped: null,
			reopened: start ? start.index + start.page > 0 : false,
			why: null,
			askedLast: false,
			caption: "",
			recorded: [...props.recorded],
		}
		// Already over today's limit before starting: stop straight away.
		if (limitReached(props.level as LevelId, 0, props.usedAtStart) === "day")
			return $.set({ ...model, stopped: "day" }).run(
				SayLine.make({ text: STOP_LINES.day, rate: props.rate }),
				FinishPlay.make({ how: "stopped" }),
			)
		return $.set(model).run(...arrive(props, model))
	},
	update: {
		Task: ($, { event }) => {
			const { props, model } = $
			const screen = screenOf(props, model.index)
			let o: Outcome | null
			switch (event._tag) {
				case "Said":
					o = { next: model, text: event.text, row: null, roll: null }
					break
				case "Stepped":
					return $.evolve({ hint: 0 })
				case "Missed":
					o = miss(props, model, event.label ?? undefined, event.lead ?? undefined)
					break
				case "Solved":
					o = solve(props, model, {
						numChoices: event.numChoices,
						promptType: event.promptType,
						note: event.note,
						after:
							event.after ??
							(screen.type === "next-word" ? (screen.robot ?? NEXT_WORD_ROBOT) : null),
						by: "app_auto",
					})
					break
			}
			if (!o) return model
			return $.set({ ...o.next, caption: captionOf(props, o.next, o.text) }).run(
				...settle(props, o),
			)
		},
		Rolled: ($, { index, roll, used }) => {
			const { props, model } = $
			if (index !== model.index) return model
			// "How do you know?" cards: now and then after a right answer, never twice in a row.
			const ask = shouldAskWhy({
				level: props.level as LevelId,
				hint: used,
				askedLast: model.askedLast,
				roll,
				enabled: props.askWhy,
			})
			return $.evolve({
				askedLast: ask,
				why: ask ? whyPrompt(screenOf(props, index)) : model.why,
			})
		},
		/**
		 * The grown-up's mark on a speaking screen (engine/saymark.ts): "Got it" counts like a right
		 * answer, "Not yet" like a wrong tap. The child hears the usual hints and praise, never a score.
		 */
		ClickedMark: ($, { mark }) => {
			const { props, model } = $
			const o = markOutcome(props, model, mark)
			if (!o) return $.run(UnlockAudio.make())
			return $.set({ ...o.next, caption: captionOf(props, o.next, o.text) }).run(
				UnlockAudio.make(),
				...settle(props, o),
			)
		},
		// In the warm-up, "Not sure" notes it as not yet and moves on (no hints there).
		ClickedHelp: ($) => {
			const { props, model } = $
			const o = miss(props, model)
			if (!o) return model
			return $.set({ ...o.next, caption: captionOf(props, o.next, o.text) }).run(
				...settle(props, o),
			)
		},
		ClickedWhyDone: ($) => $.evolve({ why: null }),
		ClickedReplay: ($) => $.run(say($.props, $.model, lineOf($.props, $.model))),
		ClickedSound: ($, { id }) => $.run(PlayClip.make({ id })),
		PickedBook: ($, { index }) => {
			const { props, model } = $
			if (
				model.waiting ||
				index === model.index ||
				!bookChoices(props, model.index).some((b) => b.index === index)
			)
				return model
			return $.evolve({ waiting: true }).run(
				UnlockAudio.make(),
				CheckTime.make({ level: props.level, usedAtStart: props.usedAtStart }).pipe(
					Command.map((limit) => Msg.CheckedTime({ index: model.index, book: index, limit })),
				),
			)
		},
		ClickedNext: ($) => {
			const { props, model } = $
			const screen = screenOf(props, model.index)
			if (screen.type === "story" && model.page + 1 < screen.pages.length) {
				const next = { ...model, page: model.page + 1, caption: "" }
				return $.set(next).run(
					UnlockAudio.make(),
					...reach(props, next),
					...arrive(props, next),
					focusSay,
				)
			}
			if (model.waiting) return $.run(UnlockAudio.make())
			// Tracing on screen is practice only: logged as exposure, never scored (see engine/mastery).
			const practice =
				screen.type === "trace"
					? [LogPractice.make({ note: `screen ${model.index + 1} (trace): practice only` })]
					: []
			return $.evolve({
				completed: Math.max(model.completed, model.index + 1),
				waiting: true,
			}).run(
				UnlockAudio.make(),
				...practice,
				...reach(props, { ...model, solved: true }),
				CheckTime.make({ level: props.level, usedAtStart: props.usedAtStart }).pipe(
					Command.map((limit) => Msg.CheckedTime({ index: model.index, limit })),
				),
			)
		},
		CheckedTime: ($, { index, book, limit }) => {
			const destination = book ?? index + 1
			const { props, model } = $
			if (index !== model.index || !model.waiting) return model
			if (limit && screenOf(props, destination)?.type !== "done") {
				const stopped = { ...model, waiting: false, stopped: limit, caption: "" }
				return $.set(stopped).run(
					SayLine.make({ text: STOP_LINES[limit], rate: props.rate }),
					FinishPlay.make({ how: "stopped" }),
					focusHead,
				)
			}
			const next: M = {
				...model,
				index: destination,
				completed: Math.max(model.completed, destination),
				page: 0,
				hint: 0,
				maxHint: 0,
				chose: [],
				solved: false,
				waiting: false,
				reopened: false,
				why: null,
				caption: "",
			}
			const done = screenOf(props, next.index)?.type === "done"
			return $.set(next).run(
				...(book !== undefined ? reach(props, next) : []),
				...arrive(props, next),
				done ? focusHead : focusSay,
			)
		},
		ClickedStartOver: ($) => {
			const { props, model } = $
			const next: M = {
				...model,
				index: 0,
				page: 0,
				hint: 0,
				maxHint: 0,
				chose: [],
				solved: false,
				completed: 0,
				waiting: false,
				reopened: false,
				why: null,
				caption: "",
			}
			return $.set(next).run(UnlockAudio.make(), DropPlace.make(), ...arrive(props, next), focusSay)
		},
		HeldBack: ($) =>
			$.run(FinishPlay.make({ how: "left" }), StopSpeaking.make()).emit(
				ScreenPlayerEvents.RequestedPage({ path: $.props.back }),
			),
		ClickedAllDone: ($) =>
			$.emit(ScreenPlayerEvents.RequestedPage({ path: $.props.finished ?? $.props.back })),
		Recorded: ($, { ids }) => $.evolve({ recorded: [...ids] }),
		Noted: ($) => $.model,
	},
	subscriptions: () => [
		Subscription.make("hush", hushOnClose),
		Subscription.make(
			"recorded",
			recordedSounds.pipe(Stream.map((ids) => Msg.Recorded({ ids: [...ids] }))),
		),
	],
	view: (h, model) => {
		const props = h.props
		const level = props.level as LevelId
		const warmup = props.mode === "warmup"
		const rootClass = ["sp", `sp-${level}`, props.reduceMotion && "reduce-motion"]
		const style = childVars(level)
		const last = props.screens.at(-1) as Screen | undefined
		const offscreen = last?.type === "done" ? last.offscreen : undefined
		const screen = screenOf(props, model.index)

		// "All done" is the button's words; a screen whose heading and line say it already gets another.
		const finish = props.lessonId.startsWith("review-") ? "Finish" : "All done"
		const doneBox = (title: string, ...rest: ReadonlyArray<View.Input<ScreenPlayerMessage, any>>) =>
			h.div
				.class(...rootClass)
				.style(style)
				.attr("data-level", level)
				.onMount(KeepFocus())
				.children(
					h.div
						.class("sp-done")
						.attr("role", "status")
						.children(
							h.span.class("pic-emoji").attr("aria-hidden", "true").children("🌿"),
							h.h1.ref(HeadRef).attr("tabindex", "-1").children(title),
							...rest,
							h.button
								.class("btn btn-big")
								.attr("type", "button")
								.on("click", Msg.ClickedAllDone())
								.children(finish),
						),
				)

		if (model.stopped) {
			const day = model.stopped === "day"
			return doneBox(
				"Time for a break",
				h.p
					.class("sp-say")
					.children(
						day
							? "That's all the screen time for today."
							: "That's enough screen time for this lesson.",
					),
				offscreen && h.p.class("sp-offscreen").children(`Away from the screen: ${offscreen}`),
				h.p
					.class("adult-strip")
					.attr("data-adult", "")
					.children(
						`For grown-ups: ${day ? "today's" : "this lesson's"} on-screen limit for ${LEVEL_NAMES[level]} was reached. The rest can wait for another day.`,
					),
			)
		}

		if (screen.type === "done") {
			return doneBox(
				"All done",
				h.p.class("sp-say").children(screen.say),
				screen.offscreen &&
					h.p.class("sp-offscreen").children(`Away from the screen: ${screen.offscreen}`),
				screen.parentCard &&
					h.p
						.class("adult-strip")
						.attr("data-adult", "")
						.children(`For grown-ups: ${screen.parentCard}`),
				props.selfCheck !== null &&
					!warmup &&
					!props.handedToChild &&
					SelfCheckCard(h, { key: "self-check", props: props.selfCheck }),
			)
		}

		const scored = isScored(screen)
		const showNext = !scored || model.solved
		// Handed to the child, no grown-up is listening, so a speaking screen is not marked.
		const allowPointing = screen.type === "say-aloud" && screen.allowPointing
		const markable = isSpoken(screen) && !props.handedToChild
		// The voice line is the grown-up's to start, so not in Hand to child or the warm-up. Keyed by
		// screen, so the microphone goes off the moment the screen ends.
		const voiceMeter =
			props.voiceMeter && !props.handedToChild && !warmup && isBlendPractice(screen)
		const books = bookChoices(props, model.index)
		const storyPage = screen.type === "story" ? screen.pages[model.page] : undefined
		const total = props.screens.length - 1
		const cues = new Map(props.cues)
		const soundCard = isSoundScreen(screen)
			? soundCardFor(screen, (s) => clipFor(model.recorded, s))
			: undefined
		const intro = screen.parentCard ?? (model.index === 0 ? props.parentIntro : null)
		const key = `${model.index}-${model.page}`
		const base: TaskBaseProps = {
			level,
			max: MAX_CHOICES[level],
			seed: seedOf(props, model),
			hint: model.hint,
			solved: model.solved,
			sound: props.sound,
			cues: props.cues,
			recorded: model.recorded,
			stepMs: props.reduceMotion ? Math.min(props.stepMs, 200) : props.stepMs,
		}

		return h.div
			.class(...rootClass)
			.style(style)
			.attrs({ "data-level": level, "data-screen-type": screen.type })
			.onMount(KeepFocus())
			.children(
				h.div
					.key("top")
					.class("sp-top")
					.children(
						// Press and hold, so a child's stray tap doesn't end the lesson.
						HoldButton(h, {
							key: "back",
							label: backLabel(props.back),
							look: "btn btn-icon sp-back",
							text: "←",
							onHold: Msg.HeldBack(),
						}),
						h.div
							.class("sp-progress")
							.attrs({
								role: "progressbar",
								"aria-label": "Lesson progress",
								"aria-valuemin": "0",
								"aria-valuemax": String(total),
								"aria-valuenow": String(model.completed),
							})
							.children(
								h.span.style({ width: `${(model.completed / Math.max(1, total)) * 100}%` }),
							),
						h.button
							.class("btn btn-icon sp-replay")
							.attrs({ type: "button", "aria-label": "Say it again" })
							.on("click", Msg.ClickedReplay())
							.children("🔊"),
						props.reading !== null &&
							ReadingPanel(h, { key: "reading", props: { text: props.reading } }),
						props.questions.length > 0 &&
							QuestionsPanel(h, {
								key: "questions",
								props: { questions: props.questions, hold: props.handedToChild },
							}),
					),
				intro &&
					h.aside
						.key("intro")
						.class("adult-strip")
						.attr("data-adult", "")
						.children(`For grown-ups: ${intro}`),
				soundCard &&
					h.aside
						.key("sounds")
						.class("adult-strip")
						.attrs({ "data-adult": "", "data-testid": "sounds-card" })
						.children(`For grown-ups: ${soundCard}`),
				books.length > 0 &&
					h.label
						.key("books")
						.class("sp-books")
						.children(
							"Choose a book",
							Select(h)
								.attrs({ "aria-label": "Choose a book" })
								.value(String(model.index))
								.on("change", ({ value }) => Msg.PickedBook({ index: Number(value) }))
								.children(
									books.map((book) =>
										h.option
											.key(String(book.index))
											.attrs({ value: String(book.index) })
											.children(book.title),
									),
								),
						),
				h.p
					.key("say")
					.ref(SayRef)
					.class("sp-say")
					.attr("tabindex", "-1")
					.children(
						storyPage
							? storyPage.text
								? CuedText(h, storyPage.text, cues)
								: storyPage.say
							: writtenLine(screen as Screen),
					),
				h.p.key("feedback").class("sp-feedback").attr("role", "status").children(model.caption),
				h.div
					.key(`body-${key}`)
					.class("sp-body")
					.children(
						screen.look &&
							h.div
								.key("look")
								.class("sp-show sp-look")
								.children(h.span.children(Pic(h, screen.look as Visual))),
						storyPage
							? h.div
									.class("sp-show")
									.children(storyPage.picture ? PictureArt(h, storyPage.picture) : null)
							: ScreenBody(h, screen, base, `task-${key}`),
					),
				voiceMeter &&
					VoiceMeter(h, {
						key: `voice-${model.index}`,
						props: { reduceMotion: props.reduceMotion },
					}),
				markable &&
					!model.solved &&
					h.aside
						.key("mark")
						.class("adult-strip sp-why sp-mark-say")
						.attrs({
							"data-adult": "",
							"aria-label": allowPointing
								? "For grown-ups: did your child show or say the answer?"
								: "For grown-ups: did your child say it?",
						})
						.children(
							h.span.children(
								allowPointing
									? "For grown-ups: pointing or saying the answer counts. Tap one."
									: "For grown-ups: listen, then tap one. Your child sees no score.",
							),
							h.button
								.class("btn btn-soft")
								.attrs({ type: "button", "aria-label": "Got it" })
								.on("click", Msg.ClickedMark({ mark: "got-it" }))
								.children(h.span.attr("aria-hidden", "true").children("👍 "), "Got it"),
							h.button
								.class("btn btn-soft")
								.attr("type", "button")
								.on("click", Msg.ClickedMark({ mark: "not-yet" }))
								.children("Not yet"),
						),
				model.why !== null &&
					h.aside
						.key("why")
						.class("adult-strip sp-why")
						.attrs({ "data-adult": "", "aria-label": "For grown-ups: how do you know?" })
						.children(
							h.span.children(`For grown-ups: ${model.why}`),
							h.button
								.class("btn btn-soft sp-why-done")
								.attr("type", "button")
								.on("click", Msg.ClickedWhyDone())
								.children("Done"),
						),
				h.div
					.key("actions")
					.class("sp-actions")
					.children(
						scored &&
							!model.solved &&
							h.button
								.class("btn btn-soft sp-help")
								.attrs({ type: "button", "aria-label": warmup ? "Not sure" : "Help" })
								.on("click", Msg.ClickedHelp())
								.children(warmup ? "Not sure" : "Help"),
						showNext &&
							h.button
								// a new button for each screen, so its short pause (styles.css) starts again
								.key(`next-${key}`)
								// there as the screen opens; after an answer it comes when it is wanted
								.class("btn btn-big sp-next", !scored && "sp-next-first")
								.attr("type", "button")
								.on("click", Msg.ClickedNext())
								.children(
									screen.type === "story" && model.page + 1 < screen.pages.length
										? "Next page"
										: "Next",
								),
						model.reopened &&
							h.div
								.key("reopened")
								.class("sp-reopened")
								.children(
									h.span.children("You're back where you stopped."),
									h.button
										.class("btn btn-soft")
										.attr("type", "button")
										.on("click", Msg.ClickedStartOver())
										.children("Start over"),
								),
					),
			)
	},
})

// ---------------------------------------------------------------- with its services

/** Ways to watch or steer a player from outside, for tests. */
export interface ScreenPlayerOptions {
	/** Milliseconds clock; Date.now by default. */
	readonly clock?: (() => number) | undefined
	/** Called once with the scored rows when the play ends, stops or is left. */
	readonly onFinish?: ((rows: Attempt[], how: FinishHow) => void) | undefined
	/** Random numbers in [0, 1) for the "How do you know?" cards; by default seeded from the session. */
	readonly random?: (() => number) | undefined
	/** Opens the microphone level for the voice line (tests pass a fake analyser). */
	readonly openMic?: (() => Promise<LevelSource>) | undefined
	readonly schedule?: Scheduler | undefined
}

/** A player whose Session, sounds and microphone are this device's, steered by `options`. */
export const screenPlayerPage = (options: ScreenPlayerOptions = {}) => {
	const shared = Layer.mergeAll(
		PlayerSoundsLive,
		micLevelLayer({ open: options.openMic, schedule: options.schedule }),
	)
	return ScreenPlayerNoDeps.pipe(
		Component.provide(shared),
		Component.provide((props: ScreenPlayerProps) =>
			SessionCommands.pipe(
				Layer.provideMerge(
					sessionLayer(
						{
							skill: props.skill,
							standard: props.standard,
							level: props.level as LevelId,
							record: props.record,
						},
						options,
						props.place === undefined ? null : placeKeeper(props.place),
					),
				),
			),
		),
	)
}

/** The app's player. */
export const ScreenPlayerPage = screenPlayerPage()
