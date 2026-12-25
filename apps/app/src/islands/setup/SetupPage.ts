/**
 * Setup in Effect UI: pick a level by age, then optionally "Where should we start?", an adaptive
 * placement check made from the course's own checks (parent/placement.ts). One item at a time,
 * each strand moving up or down by the answers and stopping at the child's limit, with a way to
 * stop early. The result is a starting lesson per strand, saved in the settings on this device.
 *
 * The page's own state (the age, the level, the step, the answers so far, the chosen unit) is its
 * Model. The props are where it starts: today's date and what the settings already hold. Saving
 * writes the settings atom (shared with the app through ../atoms.ts) and asks the host for Today.
 * Each step and each new item moves focus to its heading, so keyboard and screen reader users
 * know the page moved on. The check stops itself after a while (checkMinutes): a Subscription on the clock
 * marks the time as up, and the next answer ends the check.
 */
import * as stylex from "@stylexjs/stylex"
import {
	LEVEL_NAMES,
	LEVEL_IDS,
	startsFrom,
	gradesFor,
	SUBJECT_LEVELS,
	type CatchUp,
	type LevelId,
} from "@playhouse/curriculum"
import { Effect, Schema, Stream } from "effect"
import { Component, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { Button } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { FormField, Select } from "@playhouse/uicontext/FormControls"
import { RadioGroup } from "@playhouse/uicontext/RadioGroup"
import { ToggleGroup } from "@playhouse/uicontext/ToggleGroup"
import { ps, statusBtn } from "../../components/parentStyles"
import { COURSE, courseLesson, courseLevel, courseLevelIds, courseUnit } from "../../course/data"
import { fillText } from "../../course/personalize"
import type { Settings as SettingsValue } from "../../engine/settings"
import {
	ANSWERS,
	firstUnit,
	levelForAge,
	nextItem,
	PLACEMENT,
	setupAges,
	suggestPlacement,
	checkMinutes,
	type Given,
	type StrandResult,
} from "../../parent/placement"
import { compareLevels, strandLabel } from "../../parent/strands"
import { levelTracks, mathWays } from "../../parent/year"
import { catchUpFor, placedSubjects, withSetup, type CatchUpOffer } from "../../state/setup"
import { Settings } from "../atoms"
import { leftOut, NO_SHAME } from "../settings/CatchUpCard"
import { SettingCheck } from "../shared/SettingCheck"
import { sx } from "../sx"

const Level = Schema.Literals(LEVEL_IDS)
const Answer = Schema.Literals(["not-yet", "sometimes", "easily", "skip"])
const MathWay = Schema.Literals(["quick", "every"])
const Step = Schema.Literals(["level", "check", "result"])

/** Why the check ended early: the grown-up stopped it, or it reached its time limit. */
const Stopped = Schema.NullOr(Schema.Literals(["tired", "time"]))

export const SetupPageProps = Schema.Struct({
	/** Today's date on this device, saved with a placement. */
	today: Schema.String,
	/** What the settings already hold: the child's age, the level and its starting unit. */
	age: Schema.NullOr(Schema.Finite),
	level: Level,
	unitId: Schema.String,
})

export const SetupPageModel = Schema.Struct({
	age: Schema.NullOr(Schema.Finite),
	level: Level,
	step: Step,
	given: Schema.Array(Schema.Struct({ itemId: Schema.String, answer: Answer })),
	/** Counts the checks started, so a new start runs a new time limit. */
	attempt: Schema.Finite,
	timeUp: Schema.Boolean,
	stopped: Stopped,
	unitId: Schema.String,
	/** Whether word lessons from a lower grade are taken, when the result offers them. */
	wordLessons: Schema.Boolean,
	/** How math catches up, when the result asks: the parent's own choice, so none until they make it. */
	mathWay: Schema.NullOr(MathWay),
	/** Saving was pressed with that still open. */
	wayMissing: Schema.Boolean,
})

type SetupPageModel = typeof SetupPageModel.Type

export const SetupPageMessage = UiSchema.TaggedEnum({
	ClickedAge: { age: Schema.Finite },
	ClickedLevel: { level: Level },
	ClickedTryCheck: {},
	ClickedStartAtBeginning: {},
	ClickedAnswer: { answer: Answer },
	ClickedStop: {},
	ClickedUndo: {},
	ClickedBack: {},
	ChangedUnit: { unitId: Schema.String },
	ClickedSave: {},
	ToggledWords: { on: Schema.Boolean },
	PickedWay: { way: MathWay },
	ReachedTimeLimit: {},
})

type SetupPageMessage = typeof SetupPageMessage.Type

/** Events for the host: open another page of the app. */
export const SetupPageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

/** The headings focus moves to: the first step's (the age question, or the start once the age is known), the item to try, the suggestion. */
export const AgeHeading = Html.ref("AgeHeading", "h2")
export const ItemHeading = Html.ref("ItemHeading", "h3")
export const ResultHeading = Html.ref("ResultHeading", "h2")
const WayMissing = Html.ref("WayMissing", "p")

const focus = (ref: typeof AgeHeading) => HtmlCommand.focus(ref, () => Component.noop)

const s = stylex.create({
	step: { marginBlock: 14 },
	/** The chosen level. */
	picked: { boxShadow: "0 0 0 3px var(--primary) inset" },
	item: { marginBlock: 12 },
	ask: { fontSize: "1.2rem", lineHeight: 1.4, marginTop: 6, marginInline: 0, marginBottom: 8 },
	results: { paddingLeft: "1.2em", display: "grid", gap: 8, marginBlock: 12, marginInline: 0 },
	unit: { marginBlock: 12 },
	change: { cursor: "pointer", fontWeight: 600, lineHeight: 1.5, paddingBlock: 10 },
	ages: { marginBlock: 12 },
	answer: {
		flexGrow: 1,
		flexShrink: 1,
		flexBasis: 90,
		minWidth: "max-content",
		minHeight: 44,
		paddingInline: 10,
	},
	/** The quiet buttons under the check: a parent may be holding a child. */
	small: { minHeight: 44 },
	actions: { marginTop: 14 },
})

const levelName = (l: LevelId) => LEVEL_NAMES[l]

/** "K2, Unit 3: Title", or the id when the unit isn't in the course. */
export function unitName(unitId: string): string {
	const u = courseUnit(unitId)
	if (!u) return unitId
	return `${LEVEL_NAMES[u.level]}, Unit ${u.number}: ${u.title}`
}

const lastPhonics = PLACEMENT.findLast((i) => i.strand === "phonics")?.id

/** One plain line per strand for the result. */
export function strandLine(
	r: StrandResult,
	level: LevelId,
	english: LevelId = level,
	catchUp: CatchUp = {},
): string {
	if (r.checked && !r.start && r.best && r.strand === "phonics" && r.best.id !== lastPhonics)
		return `Your child ${r.best.can}. The longer words come up in what they read in ${levelName(level)}, so there's nothing to go back for.`
	if (r.checked && !r.start && r.best)
		return `Your child ${r.best.can}, so there's nothing more to teach here. Keep reading together.`
	if (!r.checked || !r.start)
		return `Not tried today, so it starts at the beginning of ${levelName(level)}.`
	const lesson = `"${fillText(r.start.title, "")}" in ${unitName(r.start.unitId)}`
	const lead = r.best ? `Your child ${r.best.can}. Start with ${lesson}.` : `Start with ${lesson}.`
	const cmp = compareLevels(r.start.level, level)
	// A subject can come from a grade of its own. Phonics and language are one subject, at the lower of the two.
	const apart =
		(SUBJECT_LEVELS.includes(r.start.level) && SUBJECT_LEVELS.includes(level)) ||
		(r.strand === "math" && gradesFor(level, "math").includes(r.start.level))
	if (cmp < 0 && r.strand === "phonics" && catchUp.reading)
		return `${lead} A word lesson comes from there each day.`
	const comes = r.strand === "math" ? "math comes" : "reading and writing come"
	if (apart && (cmp < 0 || (cmp > 0 && (r.strand === "math" || r.start.level === english))))
		return `${lead} That's ${levelName(r.start.level)}, so ${comes} from there. You can change it in Settings.`
	const [first] = SUBJECT_LEVELS
	if (first && cmp < 0 && compareLevels(level, first) > 0)
		return `${lead} That's before ${levelName(first)}, so ${comes} from the beginning of ${levelName(first)}. You can change it in Settings.`
	if (apart && cmp > 0)
		return r.strand === "phonics"
			? `${lead} That's ahead of the rest of their reading and writing, which starts in ${levelName(english)}. The ${levelName(english)} word lessons come last, as review.`
			: `${lead} That's ahead of their word reading. The two are taught together, so both start in ${levelName(english)}.`
	if (cmp > 0)
		return `${lead} That's ahead of ${levelName(level)}, so Today leaves it out: open it from All lessons. The ${levelName(level)} lessons on this come last, as review.`
	if (cmp < 0)
		return `${lead} That's before ${levelName(level)}, so these lessons start at the beginning of ${levelName(level)}. The earlier ones are there if it feels hard.`
	return lead
}

const answers = (model: SetupPageModel): Given[] => model.given.map((g) => ({ ...g }))

/** The item the check shows now, if it is running and has one left. */
const currentItem = (model: SetupPageModel) =>
	model.step === "check" ? nextItem(answers(model), model.level) : null

/** Everything from one unit: its own subject there, and the others as far into the year. */
const atUnit = (unitId: string, usual: LevelId, age: number | undefined) => {
	const level = courseUnit(unitId)?.level ?? usual
	return { level, age, unitId, from: startsFrom(levelTracks(level), unitId) }
}

/** What the parent has said yes to of the offer. */
const catchUpIn = (model: SetupPageModel, offer: CatchUpOffer | null): CatchUp => ({
	...(offer?.math && model.mathWay
		? { math: model.mathWay === "quick" ? (true as const) : ("every" as const) }
		: {}),
	...(offer?.reading && model.wordLessons ? { reading: offer.reading } : {}),
})

/** The check is over: show the suggestion and start at its unit. */
const finished = (
	model: SetupPageModel,
	given: SetupPageModel["given"],
	stopped: SetupPageModel["stopped"],
): SetupPageModel => ({
	...model,
	given,
	step: "result",
	stopped,
	unitId: suggestPlacement([...given], model.level).unitId,
})

export const SetupPage = Html.component({
	name: "SetupPage",
	props: SetupPageProps,
	model: SetupPageModel,
	message: SetupPageMessage,
	events: SetupPageEvents,
	reads: { settings: Settings },
}).make({
	init: ($) => ({
		age: $.props.age,
		level: $.props.level,
		step: "level" as const,
		wordLessons: true,
		mathWay: null,
		wayMissing: false,
		given: [],
		attempt: 0,
		timeUp: false,
		stopped: null,
		unitId: $.props.unitId,
	}),
	update: {
		ClickedAge: ($, { age }) => {
			const level = levelForAge(age)
			return $.set({ ...$.model, age, level, unitId: firstUnit(level) })
		},
		ClickedLevel: ($, { level }) => $.set({ ...$.model, level, unitId: firstUnit(level) }),
		ClickedTryCheck: ($) =>
			$.set({
				...$.model,
				step: "check",
				given: [],
				stopped: null,
				timeUp: false,
				attempt: $.model.attempt + 1,
			}).run(focus(ItemHeading)),
		ClickedStartAtBeginning: ($) => {
			const { level, age } = $.model
			const choice = { level, age: age ?? undefined, unitId: firstUnit(level) }
			return $.run(Settings.set(withSetup($.reads.settings, choice))).emit(
				SetupPageEvents.RequestedPage({ path: "" }),
			)
		},
		ClickedAnswer: ($, { answer }) => {
			const item = currentItem($.model)
			if (!item) return $.model
			const given = [...$.model.given, { itemId: item.id, answer }]
			if (nextItem([...given], $.model.level) === null)
				return $.set(finished($.model, given, null)).run(focus(ResultHeading))
			if ($.model.timeUp) return $.set(finished($.model, given, "time")).run(focus(ResultHeading))
			return $.set({ ...$.model, given }).run(focus(ItemHeading))
		},
		ClickedStop: ($) => $.set(finished($.model, $.model.given, "tired")).run(focus(ResultHeading)),
		ClickedUndo: ($) =>
			$.set({ ...$.model, given: $.model.given.slice(0, -1) }).run(focus(ItemHeading)),
		ClickedBack: ($) => $.set({ ...$.model, step: "level" }).run(focus(AgeHeading)),
		ChangedUnit: ($, { unitId }) => $.set({ ...$.model, unitId }),
		ClickedSave: ($) => {
			const { model } = $
			const result = suggestPlacement(answers(model), model.level)
			const age = model.age ?? undefined
			const offer = catchUpFor(model.level, result.level, result.strands)
			// The quick way leaves units out, so nobody is given it, or refused it, without being asked.
			if (offer?.math && !model.mathWay && model.unitId === result.unitId)
				return $.set({ ...model, wayMissing: true }).run(focus(WayMissing))
			const choice =
				model.unitId === result.unitId
					? {
							level: offer?.level ?? result.level,
							age,
							unitId: model.unitId,
							strands: result.strands,
							placedOn: $.props.today,
							catchUp: catchUpIn(model, offer),
						}
					: atUnit(model.unitId, model.level, age)
			return $.run(Settings.set(withSetup($.reads.settings, choice))).emit(
				SetupPageEvents.RequestedPage({ path: "" }),
			)
		},
		ToggledWords: ($, { on }) => $.set({ ...$.model, wordLessons: on }),
		PickedWay: ($, { way }) => $.set({ ...$.model, mathWay: way, wayMissing: false }),
		ReachedTimeLimit: ($) => $.set({ ...$.model, timeUp: true }),
	},
	subscriptions: ({ model }) => [
		model.step === "check" &&
			!model.timeUp &&
			Subscription.make("time-limit", model.attempt, () =>
				Stream.fromEffect(
					Effect.sleep(checkMinutes(model.level) * 60_000).pipe(
						Effect.as(SetupPageMessage.ReachedTimeLimit()),
					),
				),
			),
	],
	view: (h, model) =>
		sx(h.div, undefined, ps.page).children(
			h.h1("Set up"),
			model.step === "level" &&
				sx(h.p, undefined, ps.muted).children(
					h.props.age === null
						? "Two quick questions. You can change it any time."
						: "You can change it any time.",
				),
			model.step === "level" && LevelStep(h, model, h.props.age !== null),
			model.step === "check" && CheckStep(h, model),
			model.step === "result" && ResultStep(h, model, h.reads.settings, h.props.today),
		),
})

/** How old the child is and the level, unless they are known, and the choice of a quick check or the level's beginning. */
function LevelStep(h: Html.H<SetupPageMessage>, model: SetupPageModel, known: boolean) {
	const start = StartStep(h, model, known)
	if (!known) return [AgeStep(h, model, false), start]
	return [
		start,
		h.details
			.key("change")
			.children(
				sx(h.summary, undefined, s.change).children("Change the age or level"),
				AgeStep(h, model, true),
			),
	]
}

/** The child's age and level. Known already, it is behind a closed line, and the start is the page's first heading. */
function AgeStep(h: Html.H<SetupPageMessage>, model: SetupPageModel, known: boolean) {
	const ages = setupAges()
	const heading = h.h2.id("age-q").children("How old is your child?")
	return sx(h.section, undefined, ps.card, s.step)
		.key("age")
		.attr("aria-labelledby", "age-q")
		.children(
			known ? heading : heading.ref(AgeHeading).attr("tabindex", "-1"),
			ToggleGroup(h, {
				label: "Child's age",
				items: ages.map((a) => ({
					value: String(a),
					label: a === ages.at(-1) ? `${a} or older` : String(a),
				})),
				value: model.age === null ? [] : [String(model.age)],
				// pressing the age that is already on keeps it on
				onChange: (value) =>
					SetupPageMessage.ClickedAge({ age: Number(value[0] ?? model.age ?? ages[0]) }),
				style: s.ages,
			}),
			sx(h.h3, undefined, ps.subTitle).children("Level"),
			sx(h.div, undefined, ps.levelGrid).children(
				courseLevelIds().map((id) => {
					const l = courseLevel(id)
					const on = model.level === id
					return sx(h.button, undefined, ps.card, ps.levelCard, on && s.picked)
						.key(id)
						.attrs({ type: "button", "aria-pressed": on ? "true" : "false" })
						.on("click", SetupPageMessage.ClickedLevel({ level: id }))
						.children(
							sx(h.span, undefined, ps.levelBadge).children(LEVEL_NAMES[id]),
							l?.ages && sx(h.span, undefined, ps.levelAges).children(`Ages ${l.ages}`),
							on && sx(h.span, undefined, ps.small).children("Chosen"),
						)
				}),
			),
		)
}

/** The quick check, or the level's beginning. */
function StartStep(h: Html.H<SetupPageMessage>, model: SetupPageModel, known: boolean) {
	const heading = h.h2.id("start-q").children("Where should we start?")
	return sx(h.section, undefined, ps.card, s.step)
		.key("start")
		.attr("aria-labelledby", "start-q")
		.children(
			known ? heading.ref(AgeHeading).attr("tabindex", "-1") : heading,
			known &&
				h.p(
					h.b(`${levelName(model.level)}.`),
					model.age === null ? "" : ` You said your child is ${model.age}.`,
				),
			h.p(
				`A short check you do together, one thing at a time: math, phonics and reading, and language. Each part gets a little harder and stops when your child reaches their edge, so it takes ${checkMinutes(model.level) === 10 ? "5 to 10" : "10 to 25"} minutes. You get a starting point for each part. Children grow unevenly, so that's normal.`,
			),
			sx(h.div, undefined, ps.actions, s.actions).children(
				Button(h, { tone: "primary", size: "lg" })
					.on("click", SetupPageMessage.ClickedTryCheck())
					.children("Try the quick check"),
				Button(h, { tone: "primary", emphasis: "soft", size: "lg" })
					.on("click", SetupPageMessage.ClickedStartAtBeginning())
					.children(`Start ${levelName(model.level)} at week 1`),
			),
		)
}

/** One item of the check, its three answers, and the ways to skip, stop, undo or go back. */
function CheckStep(h: Html.H<SetupPageMessage>, model: SetupPageModel) {
	const item = currentItem(model)
	if (!item) return null
	const tried = model.given.length
	return h.section
		.key("check")
		.attr("aria-labelledby", "check-q")
		.children(
			h.h2.id("check-q").children("Where should we start?"),
			tried === 0 &&
				sx(h.p, undefined, ps.muted)
					.key("about")
					.children(
						"It's not a test, and your child doesn't need to get them all: the check stops on its own when things get hard. Stop any time your child has had enough.",
					),
			sx(h.div, undefined, ps.card, s.item).children(
				sx(h.p, undefined, ps.eyebrow).children(
					`${strandLabel(item.strand)} · question ${tried + 1} · ${item.wholeLevel ? `the end of ${levelName(courseLesson(item.lessonId)!.level)}` : `from the lesson "${fillText(courseLesson(item.lessonId)?.title ?? "", "")}"`}`,
				),
				sx(h.h3, undefined, s.ask)
					.ref(ItemHeading)
					.id("item-q")
					.attr("tabindex", "-1")
					.children(item.ask),
				sx(h.p, undefined, ps.small, ps.muted).children(`Look for: ${item.lookFor}`),
				sx(h.div, undefined, statusBtn.row)
					.attrs({ role: "group", "aria-label": "How did it go?", "aria-describedby": "item-q" })
					.children(
						ANSWERS.map((a) =>
							Button(h, { size: "lg", style: s.answer })
								.key(a.id)
								.on("click", SetupPageMessage.ClickedAnswer({ answer: a.id }))
								.children(a.label),
						),
					),
				sx(h.p, undefined, ps.small, ps.muted).children(
					'Only some of it? Sometimes. A slip they put right when you say "Check that one" is still Easily.',
				),
			),
			sx(h.div, undefined, ps.actions, s.actions).children(
				Button(h, { tone: "primary", emphasis: "ghost", size: "sm", style: s.small })
					.on("click", SetupPageMessage.ClickedAnswer({ answer: "skip" }))
					.children("Can't try this one now"),
				Button(h, { tone: "primary", emphasis: "ghost", size: "sm", style: s.small })
					.on("click", SetupPageMessage.ClickedStop())
					.children("Stop here, my child has had enough"),
				tried > 0
					? Button(h, { tone: "primary", emphasis: "ghost", size: "sm", style: s.small })
							.key("undo")
							.on("click", SetupPageMessage.ClickedUndo())
							.children("Undo the last answer")
					: Button(h, { tone: "primary", emphasis: "ghost", size: "sm", style: s.small })
							.key("back")
							.on("click", SetupPageMessage.ClickedBack())
							.children("Back"),
			),
		)
}

/** The suggestion: a line per strand, a note when it differs from the age's level, and the save. */
function ResultStep(
	h: Html.H<SetupPageMessage>,
	model: SetupPageModel,
	settings: SettingsValue,
	today: string,
) {
	const result = suggestPlacement(answers(model), model.level)
	const levelIds = courseLevelIds()
	const offer = catchUpFor(model.level, result.level, result.strands)
	const level = offer?.level ?? result.level
	const catchUp = catchUpIn(model, offer)
	const { english } = placedSubjects(level, result.strands, catchUp)
	return sx(h.section, undefined, ps.card, s.step)
		.key("result")
		.attrs({ "aria-labelledby": "result-q", "aria-live": "polite" })
		.children(
			sx(h.p, undefined, ps.eyebrow).children("Our suggestion"),
			h.h2
				.ref(ResultHeading)
				.id("result-q")
				.attr("tabindex", "-1")
				.children(`Start in ${levelName(level)}`),
			model.stopped === "time" &&
				h.p(
					`That's about ${checkMinutes(model.level)} minutes, a good place to stop. Here's what we saw.`,
				),
			model.stopped === "tired" && h.p("Good call to stop. Here's what we saw so far."),
			sx(h.ul, "placement-results", s.results).children(
				result.results.map((r) =>
					h.li
						.key(r.strand)
						.children(
							h.b(`${strandLabel(r.strand)}:`),
							` ${strandLine(r, level, english, catchUp)}`,
						),
				),
			),
			offer?.math &&
				sx(h.div, undefined, s.unit)
					.key("math-way")
					.children(
						// Saving too early brings the parent up here: the button can be a screen further down.
						model.wayMissing &&
							h.p
								.key("missing")
								.ref(WayMissing)
								.attr("tabindex", "-1")
								.children(h.b("First choose one of these two for math.")),
						RadioGroup(h, {
							id: "math-way",
							name: "math-way",
							label: `Math starts in ${levelName(offer.math)}. How should it get to ${levelName(level)}?`,
							value: model.mathWay,
							options: mathWays(
								{
									settings: withSetup(settings, {
										level,
										strands: result.strands,
										placedOn: today,
									}),
									attempts: [],
									played: {},
									log: [],
								},
								today,
							).map(({ way, label }) => ({
								value: way === true ? "quick" : way,
								label,
								description:
									way === true
										? `What we suggest. ${leftOut(level)}`
										: "Slower. Leaves nothing out.",
							})),
							onChange: (value) =>
								SetupPageMessage.PickedWay({ way: value === "quick" ? "quick" : "every" }),
						}),
						sx(h.p, undefined, ps.small, ps.muted).children(
							`That's at ${settings.weeklyGoal > 0 ? settings.weeklyGoal : 5} school days a week, with every lesson done on its day. ${NO_SHAME}`,
						),
					),
			offer?.reading &&
				sx(h.div, undefined, s.unit)
					.key("word-lessons")
					.children(
						SettingCheck<SetupPageMessage>(h, {
							id: "word-lessons",
							label: `A word lesson a day, from ${levelName(offer.reading)}`,
							description: `15 to 30 minutes. The rest of their English stays in ${levelName(placedSubjects(level, result.strands, { reading: offer.reading }).english ?? level)}: read its texts aloud to them.`,
							checked: model.wordLessons,
							onToggle: (on) => SetupPageMessage.ToggledWords({ on }),
						}),
					),
			// From Grade 1 a start is the beginning of a grade, so nothing in it lies before.
			!SUBJECT_LEVELS.slice(1).includes(level) &&
				sx(h.p, undefined, ps.small, ps.muted).children(
					"Lessons before each starting point aren't skipped for good: the review game checks them over the next days.",
				),
			model.age !== null &&
				levelForAge(model.age) !== level &&
				Callout(
					h,
					{ tone: "info", style: ps.my3 },
					`That's a different level from the usual one for age ${model.age}. Go with what you see: you can move up or back any time.`,
				),
			sx(h.div, undefined, s.unit).children(
				FormField(
					h,
					{
						id: "start-unit",
						label: "Or choose one place to start everything",
						description:
							"Leaving school partway through the year? Choose the math unit your child had reached. The other subjects start as far into the year.",
					},
					(attrs) =>
						Select(h)
							.attrs(attrs)
							.value(model.unitId)
							.on("change", ({ value }) => SetupPageMessage.ChangedUnit({ unitId: value }))
							.children(
								levelIds.flatMap((id) =>
									(COURSE.levels.get(id)?.units ?? []).map((u) =>
										h.option.key(u.id).attr("value", u.id).children(unitName(u.id)),
									),
								),
							),
				),
			),
			sx(h.div, undefined, ps.actions, s.actions).children(
				Button(h, { tone: "primary", size: "lg" })
					.on("click", SetupPageMessage.ClickedSave())
					.children("Use this and go to Today"),
				Button(h, { tone: "primary", emphasis: "soft" })
					.on("click", SetupPageMessage.ClickedTryCheck())
					.children("Try the check again"),
			),
		)
}
