/**
 * The weekly one-minute read in Effect UI (engine/fluency.ts): the child reads a short
 * passage aloud for one minute while the grown-up taps any word read wrong, then taps the last word
 * reached. The score is words read right in one minute, kept on this device only: nothing is
 * recorded, and there is no speech recognition. The child reads from this screen, so it shows no
 * clock: a countdown makes a child race. From Grade 1 the result says what the number means.
 *
 * Elm style: the step, the words marked wrong, the last word and the minute's clock readings are
 * the Model. The time comes from the MinuteClock service, through a Command when the minute starts
 * or ends early and a Subscription that ticks while it runs, so a test can own the clock. Saving
 * adds the read to the app's reads atom (shared with the app through ../atoms.ts) and asks the host
 * for the Progress page. Each step moves focus to its heading.
 */
import * as stylex from "@stylexjs/stylex"
import { LEVEL_IDS } from "@playhouse/curriculum"
import { Clock, Context, Data, Effect, Layer, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { Button } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { FormField, Select } from "@playhouse/uicontext/FormControls"
import { SkeletonList } from "@playhouse/uicontext/Skeleton"
import { ps } from "../../components/parentStyles"
import { fillText } from "../../course/personalize"
import { storyPassages } from "../../course/passages"
import { loadTogether } from "../../course/together"
import { dayOf, newId } from "../../engine/mastery"
import {
	bareWord,
	choiceOf,
	meaningOf,
	READ_SECONDS,
	readsOf,
	readsStories,
	scoreRead,
	weekOf,
	type FluencyRead,
	type Meaning,
} from "../../engine/fluency"
import { Reads } from "../atoms"
import { MeaningLine } from "../shared/MeaningLine"
import { sx } from "../sx"

const Passage = Schema.Struct({
	lessonId: Schema.String,
	title: Schema.String,
	words: Schema.Array(Schema.String),
})
type Passage = typeof Passage.Type

const Step = Schema.Literals(["pick", "reading", "end", "result"])
type Step = typeof Step.Type

export const OneMinuteReadProps = Schema.Struct({
	/** The grade the passages are from: "k3" for the books up to Kindergarten. */
	level: Schema.Literals(LEVEL_IDS),
	/** How far through that grade the child is; null up to Kindergarten, which has no norms. */
	season: Schema.NullOr(Schema.Literals(["fall", "winter", "spring"])),
	/** Days of Word work done, for Grade 1: its stories are the passages. */
	wordDays: Schema.Finite,
	/** The passages, in order; none yet in Grade 1, whose stories load when the page opens. */
	list: Schema.Array(Passage),
	/** The one to read this week, if any. */
	suggestedId: Schema.NullOr(Schema.String),
})

export const OneMinuteReadModel = Schema.Struct({
	passageId: Schema.String,
	step: Step,
	/** Indexes of the words marked wrong. */
	missed: Schema.Array(Schema.Finite),
	/** Index of the last word read, once tapped. */
	end: Schema.NullOr(Schema.Finite),
	/** When the minute started and the latest reading of the clock, in milliseconds. */
	startedAt: Schema.Finite,
	now: Schema.Finite,
	/** Seconds the child read for (0 until the minute ends). */
	seconds: Schema.Finite,
	/** Grade 1's stories, once loaded. */
	stories: Schema.NullOr(
		Schema.Struct({
			list: Schema.Array(Passage),
			suggestedId: Schema.NullOr(Schema.String),
		}),
	),
	failed: Schema.Boolean,
	/** Counts the minutes started, so each start runs its own clock. */
	attempt: Schema.Finite,
})

type OneMinuteReadModel = typeof OneMinuteReadModel.Type

export const OneMinuteReadMessage = UiSchema.TaggedEnum({
	LoadedStories: { list: Schema.Array(Passage), behind: Schema.Array(Schema.String) },
	FailedStories: {},
	ClickedRetry: {},
	PickedPassage: { id: Schema.String },
	ClickedStart: {},
	Started: { at: Schema.Finite },
	Ticked: { at: Schema.Finite },
	ClickedWord: { index: Schema.Finite },
	ClickedFinishedEarly: {},
	FinishedEarly: { at: Schema.Finite },
	ClickedStop: {},
	ClickedSeeScore: {},
	ClickedReadAll: {},
	ClickedSave: {},
	Stamped: { id: Schema.String, day: Schema.String },
	ClickedLeave: {},
})

type OneMinuteReadMessage = typeof OneMinuteReadMessage.Type
type H = Html.H<OneMinuteReadMessage>
type Props = typeof OneMinuteReadProps.Type

/** Events for the host: open another page of the app. */
export const OneMinuteReadEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

// ---------------------------------------------------------------- the clock

export interface MinuteClockShape {
	/** The time now, in milliseconds. */
	readonly now: Effect.Effect<number>
	/** How often the minute's countdown looks at the clock. */
	readonly tickMs: number
}

/** The clock the minute runs on: Effect's Clock in the app, a test's own in tests. */
export class MinuteClock extends Context.Service<MinuteClock, MinuteClockShape>()(
	"one-minute-read/MinuteClock",
) {
	static readonly layer = Layer.succeed(MinuteClock, { now: Clock.currentTimeMillis, tickMs: 250 })
}

/** The time now: when the minute starts, or ends before it is up. */
export class ReadTime extends Command.Service<ReadTime>()("one-minute-read/ReadTime", {
	success: Schema.Finite,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const clock = yield* MinuteClock
			return () => clock.now
		}),
	)
}

class NotLoaded extends Data.TaggedError("NotLoaded") {}

/** Grade 1's stories, and the ids of those behind the child. */
export class LoadStories extends Command.Service<LoadStories>()("one-minute-read/LoadStories", {
	args: { level: Schema.Literals(LEVEL_IDS), days: Schema.Finite },
	success: OneMinuteReadMessage,
}) {
	static readonly layer = this.toLayer(({ level, days }) =>
		Effect.tryPromise({ try: () => loadTogether(level), catch: () => new NotLoaded() }).pipe(
			Effect.map(({ words = [] }) => {
				const { list, met } = storyPassages(level, words, days)
				return OneMinuteReadMessage.LoadedStories({ list, behind: [...met] })
			}),
			Effect.orElseSucceed(() => OneMinuteReadMessage.FailedStories()),
		),
	)
}

/** A new read's id and day, from this device's clock. */
export class StampRead extends Command.Service<StampRead>()("one-minute-read/StampRead", {
	success: OneMinuteReadMessage,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const clock = yield* MinuteClock
			return () =>
				clock.now.pipe(
					Effect.map((at) =>
						OneMinuteReadMessage.Stamped({ id: newId(), day: dayOf(new Date(at).toISOString()) }),
					),
				)
		}),
	)
}

/** The clock's readings while the minute runs. */
const ticks = Stream.unwrap(
	Effect.gen(function* () {
		const clock = yield* MinuteClock
		return Stream.tick(clock.tickMs).pipe(
			Stream.mapEffect(() => clock.now),
			Stream.map((at) => OneMinuteReadMessage.Ticked({ at })),
		)
	}),
)

// ---------------------------------------------------------------- the page

/** Each step's heading, which takes focus when the step starts. */
export const PickHeading = Html.ref("PickHeading", "h1")
export const ReadingHeading = Html.ref("ReadingHeading", "h1")
export const EndHeading = Html.ref("EndHeading", "h1")
export const ResultHeading = Html.ref("ResultHeading", "h1")

const focus = (ref: typeof PickHeading) => HtmlCommand.focus(ref, () => Component.noop)

const s = stylex.create({
	steps: {
		listStyleType: "decimal",
		paddingLeft: "1.6em",
		marginBlock: 12,
		marginInline: 0,
		display: "grid",
		gap: 6,
	},
	actions: { marginTop: 16 },
	/** The book picker. */
	pick: { marginBlock: 12 },
	words: {
		display: "flex",
		flexWrap: "wrap",
		rowGap: 8,
		columnGap: 6,
		marginBlock: 14,
		marginInline: 0,
		fontSize: "clamp(1.4rem, 4vw, 2rem)",
		lineHeight: 1.3,
	},
	word: {
		minHeight: 48,
		minWidth: 48,
		paddingBlock: 4,
		paddingInline: 10,
		borderRadius: 12,
		borderWidth: 2,
		borderStyle: "solid",
		borderColor: "var(--border)",
		backgroundColor: "var(--card)",
		color: "var(--foreground)",
		fontFamily: "inherit",
		fontSize: "inherit",
		lineHeight: "inherit",
		fontWeight: 700,
		cursor: "pointer",
	},
	/** A page of prose: words sit close together, as in a book. */
	page: { rowGap: 0, columnGap: 0, fontSize: "clamp(1.15rem, 2.6vw, 1.45rem)" },
	pageWord: {
		minWidth: 0,
		paddingInline: 4,
		borderColor: "transparent",
		backgroundColor: "transparent",
		fontWeight: 500,
	},
	wrong: {
		borderColor: "#b3261e",
		textDecorationLine: "line-through",
		textDecorationThickness: "3px",
	},
	last: { borderColor: "var(--primary)", boxShadow: "0 0 0 3px var(--primary)" },
	after: { opacity: 0.6 },
})

/** The passage chosen, or the first. */
const passageOf = (list: ReadonlyArray<Passage>, id: string) =>
	list.find((p) => p.lessonId === id) ?? list[0]

/** The passages to choose from, and the one to suggest. */
const choice = (props: Props, model: OneMinuteReadModel) => model.stories ?? props

const loadStories = ({ level, wordDays }: Props) => LoadStories.make({ level, days: wordDays })

/** The passage's words as shown: the child's name left out of any placeholder. */
const wordsOf = (passage: Passage | undefined) => (passage?.words ?? []).map((w) => fillText(w, ""))

const scoreOf = (model: OneMinuteReadModel, words: ReadonlyArray<string>) =>
	model.end === null
		? null
		: scoreRead({
				words,
				missed: model.missed,
				end: model.end,
				seconds: model.seconds || READ_SECONDS,
			})

/** The words read wrong, up to the last word read, in order. */
const missedWords = (model: OneMinuteReadModel, words: ReadonlyArray<string>) =>
	model.missed
		.filter((i) => i <= (model.end ?? -1))
		.sort((a, b) => a - b)
		.map((i) => bareWord(words[i] ?? ""))

export const OneMinuteReadPageNoDeps = Html.component({
	name: "OneMinuteReadPage",
	props: OneMinuteReadProps,
	model: OneMinuteReadModel,
	message: OneMinuteReadMessage,
	events: OneMinuteReadEvents,
	reads: { reads: Reads },
}).make({
	init: ($) => {
		const model = $.set({
			passageId: $.props.suggestedId ?? $.props.list[0]?.lessonId ?? "",
			step: "pick",
			missed: [],
			end: null,
			startedAt: 0,
			now: 0,
			seconds: 0,
			stories: null,
			failed: false,
			attempt: 0,
		})
		return readsStories($.props.level) ? model.run(loadStories($.props)) : model
	},
	update: {
		LoadedStories: ($, { list, behind }) => {
			const stories = choiceOf(
				list.map((p) => ({ ...p, words: [...p.words] })),
				new Set(behind),
				readsOf($.reads.reads, $.props.level),
			)
			return {
				...$.model,
				stories,
				failed: false,
				passageId: stories.suggestedId ?? stories.list[0]?.lessonId ?? "",
			}
		},
		FailedStories: ($) => ({ ...$.model, failed: true }),
		ClickedRetry: ($) => $.set({ ...$.model, failed: false }).run(loadStories($.props)),
		PickedPassage: ($, { id }) => $.set({ ...$.model, passageId: id }),
		ClickedStart: ($) =>
			$.run(ReadTime.make({}).pipe(Command.map((at) => OneMinuteReadMessage.Started({ at })))),
		Started: ($, { at }) =>
			$.set({
				...$.model,
				step: "reading",
				missed: [],
				end: null,
				startedAt: at,
				now: at,
				seconds: 0,
				attempt: $.model.attempt + 1,
			}).run(focus(ReadingHeading)),
		Ticked: ($, { at }) => {
			if ($.model.step !== "reading") return $.model
			if ((at - $.model.startedAt) / 1000 >= READ_SECONDS)
				return $.set({ ...$.model, now: at, seconds: READ_SECONDS, step: "end" }).run(
					focus(EndHeading),
				)
			return $.set({ ...$.model, now: at })
		},
		ClickedWord: ($, { index }) => {
			const { model } = $
			if (model.step === "reading")
				return $.set({
					...model,
					missed: model.missed.includes(index)
						? model.missed.filter((i) => i !== index)
						: [...model.missed, index],
				})
			if (model.step === "end") return $.set({ ...model, end: index })
			return model
		},
		ClickedFinishedEarly: ($) =>
			$.run(
				ReadTime.make({}).pipe(Command.map((at) => OneMinuteReadMessage.FinishedEarly({ at }))),
			),
		FinishedEarly: ($, { at }) => {
			if ($.model.step !== "reading") return $.model
			const words = wordsOf(passageOf(choice($.props, $.model).list, $.model.passageId))
			const seconds = Math.max(
				1,
				Math.min(READ_SECONDS, Math.round((at - $.model.startedAt) / 1000)),
			)
			return $.set({ ...$.model, now: at, seconds, end: words.length - 1, step: "result" }).run(
				focus(ResultHeading),
			)
		},
		ClickedStop: ($) => $.set({ ...$.model, step: "pick" }).run(focus(PickHeading)),
		ClickedSeeScore: ($) =>
			$.model.end === null
				? $.model
				: $.set({ ...$.model, step: "result" }).run(focus(ResultHeading)),
		ClickedReadAll: ($) => {
			const words = wordsOf(passageOf(choice($.props, $.model).list, $.model.passageId))
			return $.set({ ...$.model, end: words.length - 1 })
		},
		ClickedSave: ($) => ($.model.end === null ? $.model : $.run(StampRead.make({}))),
		Stamped: ($, { id, day }) => {
			const { model } = $
			const passage = passageOf(choice($.props, $.model).list, model.passageId)
			const words = wordsOf(passage)
			const score = scoreOf(model, words)
			if (!passage || !score) return model
			const read: FluencyRead = {
				id,
				day,
				week: weekOf(day),
				passageId: passage.lessonId,
				title: passage.title,
				read: score.read,
				errors: score.errors,
				seconds: model.seconds || READ_SECONDS,
				wcpm: score.wcpm,
				missed: missedWords(model, words),
				...($.props.season ? { level: $.props.level, season: $.props.season } : {}),
			}
			return $.run(Reads.set([...$.reads.reads, read])).emit(
				OneMinuteReadEvents.RequestedPage({ path: "progress" }),
			)
		},
		ClickedLeave: ($) => $.emit(OneMinuteReadEvents.RequestedPage({ path: "progress" })),
	},
	subscriptions: ({ model }) => [
		model.step === "reading" && Subscription.make("minute", model.attempt, () => ticks),
	],
	view: (h, model) => {
		const { list, suggestedId } = choice(h.props, model)
		const passage = passageOf(list, model.passageId)
		if (model.failed)
			return sx(h.div, undefined, ps.page).children(
				h.h1("One-minute read"),
				Callout(h, { tone: "warning" }, "This couldn't be loaded. Check your connection."),
				Button(h, { tone: "neutral" })
					.on("click", OneMinuteReadMessage.ClickedRetry())
					.children("Try again"),
			)
		if (!passage && readsStories(h.props.level) && !model.stories)
			return sx(h.div, undefined, ps.page).children(
				h.h1("One-minute read"),
				SkeletonList(h, { label: "Loading the stories", count: 3 }),
			)
		if (!passage)
			return sx(h.div, undefined, ps.page).children(
				h.h1("One-minute read"),
				h.p("There are no reading passages in this course yet."),
			)
		const words = wordsOf(passage)
		return sx(h.div, undefined, ps.page).children(
			model.step === "pick" && PickStep(h, passage, list, suggestedId, isBook(h.props.level)),
			model.step === "reading" && ReadingStep(h, model, passage, words, isBook(h.props.level)),
			model.step === "end" && EndStep(h, model, words, isBook(h.props.level)),
			model.step === "result" &&
				ResultStep(
					h,
					model,
					passage,
					words,
					h.props.level,
					meaningNow(h.props, h.reads.reads, model, words),
				),
		)
	},
})

/** Up to Kindergarten the passages are whole little books. */
const isBook = (level: Props["level"]) => level === "k3"

/** What this read's number means, from Grade 1. */
function meaningNow(
	{ level, season }: Props,
	reads: ReadonlyArray<FluencyRead>,
	model: OneMinuteReadModel,
	words: ReadonlyArray<string>,
) {
	const score = scoreOf(model, words)
	return score && season ? meaningOf({ ...score, level, season }, readsOf(reads, level)) : null
}

/** What the read is, how to do it, the passage, and Start. */
function PickStep(
	h: H,
	passage: Passage,
	list: ReadonlyArray<Passage>,
	suggestedId: string | null,
	book: boolean,
) {
	return h.section
		.key("pick")
		.attr("aria-labelledby", "omr-pick")
		.children(
			h.h1.ref(PickHeading).id("omr-pick").attr("tabindex", "-1").children("One-minute read"),
			h.p(
				`Once a week, your child reads ${book ? "a short book" : "a page"} aloud for one minute. You tap any word read wrong. It shows how reading grows, week by week. No sound is recorded, only the score. Only your family and the agents you connect can see it.`,
			),
			sx(h.ol, undefined, s.steps).children(
				h.li(
					`Sit side by side. Your child reads from the screen${book ? ", or from the printed book" : ""}.`,
				),
				h.li(`Press Start, and say: "Read this to me. Do your best reading."`),
				h.li(
					"Tap a word if your child reads it wrong or skips it. If they fix it straight away, it counts as right: tap it again.",
				),
				h.li("If your child gets stuck for 3 seconds, say the word and tap it."),
				h.li(
					"The app keeps the minute, and no clock shows. When it tells you to stop, tap the last word your child read.",
				),
			),
			FormField(
				h,
				{ id: "omr-book", label: book ? "Which book" : "Which passage", style: s.pick },
				(attrs) =>
					Select(h)
						.attrs(attrs)
						.value(passage.lessonId)
						.on("change", ({ value }) => OneMinuteReadMessage.PickedPassage({ id: value }))
						.children(
							list.map((p) =>
								h.option
									.key(p.lessonId)
									.attr("value", p.lessonId)
									.children(
										`${p.title} (${p.words.length} words)${p.lessonId === suggestedId ? ", suggested" : ""}`,
									),
							),
						),
			),
			sx(h.p, undefined, ps.small, ps.muted).children(
				book
					? "The suggested book is the latest one your child has read in the lessons, so it is at their level and familiar."
					: "The suggested one is from earlier weeks. Last time's isn't in the list, because a page just read comes out faster than your child really reads.",
			),
			sx(h.div, undefined, ps.actions, s.actions).children(
				Button(h, { tone: "primary", size: "lg" })
					.on("click", OneMinuteReadMessage.ClickedStart())
					.children("Start the minute"),
				Button(h, { tone: "primary", emphasis: "soft" })
					.on("click", OneMinuteReadMessage.ClickedLeave())
					.children("Not now"),
			),
		)
}

/** The passage as buttons: tap a word read wrong, or (at the end) the last word read. */
function WordButtons(
	h: H,
	model: OneMinuteReadModel,
	words: ReadonlyArray<string>,
	mode: "mark" | "end",
	book: boolean,
) {
	return sx(h.div, undefined, s.words, !book && s.page)
		.attrs({
			role: "group",
			"aria-label": mode === "mark" ? "Tap a word read wrong" : "Tap the last word read",
		})
		.children(
			words.map((w, i) => {
				const wrong = model.missed.includes(i)
				const last = mode === "end" && model.end === i
				const after = mode === "end" && model.end !== null && i > model.end
				return sx(
					h.button,
					"omr-word",
					s.word,
					!book && s.pageWord,
					wrong && s.wrong,
					last && s.last,
					after && s.after,
				)
					.key(String(i))
					.attrs({
						type: "button",
						"aria-pressed": (mode === "mark" ? wrong : last) ? "true" : "false",
						"aria-label": `${bareWord(w)}${wrong ? ", marked wrong" : ""}`,
					})
					.on("click", OneMinuteReadMessage.ClickedWord({ index: i }))
					.children(w)
			}),
		)
}

function ReadingStep(
	h: H,
	model: OneMinuteReadModel,
	passage: Passage,
	words: ReadonlyArray<string>,
	book: boolean,
) {
	return h.section
		.key("reading")
		.attr("aria-labelledby", "omr-reading")
		.children(
			h.h1.ref(ReadingHeading).id("omr-reading").attr("tabindex", "-1").children(passage.title),
			sx(h.p, undefined, ps.small, ps.muted).children("Tap any word read wrong or skipped."),
			WordButtons(h, model, words, "mark", book),
			sx(h.div, undefined, ps.actions, s.actions).children(
				Button(h, { tone: "primary", emphasis: "soft" })
					.on("click", OneMinuteReadMessage.ClickedFinishedEarly())
					.children("Read it all before the minute"),
				Button(h, { tone: "primary", emphasis: "ghost" })
					.on("click", OneMinuteReadMessage.ClickedStop())
					.children("Stop"),
			),
		)
}

function EndStep(h: H, model: OneMinuteReadModel, words: ReadonlyArray<string>, book: boolean) {
	return h.section
		.key("end")
		.attr("aria-labelledby", "omr-end")
		.children(
			h.h1
				.ref(EndHeading)
				.id("omr-end")
				.attr("tabindex", "-1")
				.children("Stop there. Tap the last word your child read."),
			sx(h.p, undefined, ps.small, ps.muted).children(
				"Words after it don't count. You can still change a word marked wrong in the result.",
			),
			WordButtons(h, model, words, "end", book),
			sx(h.div, undefined, ps.actions, s.actions).children(
				Button(h, { tone: "primary", size: "lg" })
					.disabled(model.end === null)
					.on("click", OneMinuteReadMessage.ClickedSeeScore())
					.children("See the score"),
				Button(h, { tone: "primary", emphasis: "soft" })
					.on("click", OneMinuteReadMessage.ClickedReadAll())
					.children("They read it all"),
			),
		)
}

function ResultStep(
	h: H,
	model: OneMinuteReadModel,
	passage: Passage,
	words: ReadonlyArray<string>,
	level: Props["level"],
	meaning: Meaning | null,
) {
	const score = scoreOf(model, words)
	if (!score) return null
	const { seconds } = model
	return h.section
		.key("result")
		.attrs({ "aria-labelledby": "omr-result", "aria-live": "polite" })
		.children(
			sx(h.p, undefined, ps.eyebrow).children(passage.title),
			h.h1
				.ref(ResultHeading)
				.id("omr-result")
				.attr("tabindex", "-1")
				.children(`${score.wcpm} words read right in one minute`),
			h.p(
				`Your child read ${score.read} words, ${score.correct} of them right${seconds && seconds < READ_SECONDS ? `, in ${seconds} seconds` : ""}.`,
			),
			meaning && MeaningLine(h, level, meaning),
			score.errors > 0 && h.p(`Words to practice: ${missedWords(model, words).join(", ")}`),
			sx(h.p, undefined, ps.small, ps.muted).children(
				`Name one thing your child did well, like "You kept going on a tricky word." The number is for you, not for them.`,
			),
			sx(h.div, undefined, ps.actions, s.actions).children(
				Button(h, { tone: "primary", size: "lg" })
					.on("click", OneMinuteReadMessage.ClickedSave())
					.children("Save this week's read"),
				// The same page again would come out faster: from Grade 1 a read counts the first time.
				!meaning &&
					Button(h, { tone: "primary", emphasis: "soft" })
						.on("click", OneMinuteReadMessage.ClickedStart())
						.children("Try again"),
				Button(h, { tone: "primary", emphasis: "ghost" })
					.on("click", OneMinuteReadMessage.ClickedLeave())
					.children("Don't save"),
			),
		)
}

/** The page on a clock: Effect's own by default; the host provides the AtomRegistry. */
export const oneMinuteReadPage = (clock: Layer.Layer<MinuteClock> = MinuteClock.layer) =>
	OneMinuteReadPageNoDeps.pipe(
		Component.provide(
			Layer.mergeAll(ReadTime.layer, StampRead.layer, LoadStories.layer).pipe(
				Layer.provideMerge(clock),
			),
		),
	)

export const OneMinuteReadPage = oneMinuteReadPage()
