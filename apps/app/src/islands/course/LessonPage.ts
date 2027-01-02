/**
 * A lesson's page in Effect UI (`#/lesson/<id>`, also `#/lessons/<id>`): the teacher's edition.
 * Its objective, a step-back note when it was hard twice, the button that starts the screen part,
 * the questions to ask, its standards, materials and words, what it builds on and leads to, the
 * guide's sections, printables, checks, "We did this" (the same ticks as Today's) and the grown-up's
 * one-tap log for the off-screen part.
 *
 * Elm style: the Model holds only the log's own state (the "everyday life" tick and the last mark
 * saved); the attempt log and the settings come through the shared atoms. A mark is saved by the
 * LogOffScreen Command, which stamps the attempt with the time and adds it to the shared log.
 */
import type { CourseLesson, LevelId, LogEntry } from "@playhouse/curriculum"
import { canMove } from "../../course/movinggames"
import {
	againKey,
	counting,
	freshFor,
	lessonWords,
	LEVEL_IDS,
	standing,
} from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import * as stylex from "@stylexjs/stylex"
import { Effect, Schema } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Icon } from "../../components/Icon"
import { ps } from "../../components/parentStyles"
import { courseLesson, courseLevel, courseUnit } from "../../course/data"
import { personalize } from "../../course/personalize"
import {
	missedInGame,
	PARENT_MARKS,
	parentAttempt,
	reviewState,
	type Attempt,
} from "../../engine/mastery"
import { isExtra } from "../../parent/extras"
import { levelSeeds } from "../../parent/plan"
import { isQuestionsSection, questionsToAsk } from "../../parent/questions"
import { leadsTo, skillMapPath } from "../../parent/skillmap"
import { dayAgo, dayName, wentBadly } from "../../parent/stepback"
import {
	leftOutBefore,
	lessonDays,
	levelTracks,
	taughtLessons,
	touchedBefore,
} from "../../parent/year"
import { addAttemptsAtom } from "../../state/atoms"
import { Attempts, Log, Played, Settings, ToggleLog } from "../atoms"
import { Crumbs, type Crumb } from "../shared/Crumbs"
import { FamilyNote } from "../shared/FamilyNote"
import { QuestionList } from "../shared/Questions"
import { StepBackNote } from "../shared/StepBack"
import { TimerNote } from "../shared/TimerNote"
import { sx } from "../sx"
import { CoursePageEvents } from "./LevelPage"
import {
	Checks,
	Chips,
	enc,
	ExtraChip,
	FamilyPages,
	FileLinks,
	PrintNote,
	HARDER_HEADING,
	lessonPath,
	manipulativeLabel,
	MasteryChip,
	Missing,
	PrekList,
	SampleNote,
	Sections,
	StandardsList,
	WordList,
} from "./parts"

const Mark = Schema.Literals(["own", "help", "not-yet"])

export const LessonPageMessage = UiSchema.TaggedEnum({
	ClickedPage: { path: Schema.String },
	ToggledEveryday: { checked: Schema.Boolean },
	ClickedMark: { mark: Mark, label: Schema.String },
	/** A day of the lesson was taught, or it was ticked by mistake. */
	ToggledTaught: { key: Schema.String, minutes: Schema.Finite },
	/** Put the lesson back on the list, on the day of the note, or take that note off. */
	ToggledAgain: { day: Schema.String },
})

type LessonPageMessage = typeof LessonPageMessage.Type

/**
 * Saves the grown-up's mark for the off-screen part as an attempt, stamped now, to the shared
 * attempt log (state/atoms.ts addAttemptsAtom, which writes through to localStorage).
 */
export class LogOffScreen extends Command.Service<LogOffScreen>()("lesson/LogOffScreen", {
	args: {
		skill: Schema.String,
		standard: Schema.NullOr(Schema.String),
		level: Schema.Literals(LEVEL_IDS),
		mark: Mark,
		everyday: Schema.Boolean,
		boxBefore: Schema.Finite,
	},
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const registry = yield* AtomRegistry.AtomRegistry
			return ({ skill, standard, level, mark, everyday, boxBefore }) =>
				Effect.sync(() =>
					registry.set(addAttemptsAtom, {
						rows: [parentAttempt({ skill, standard, mark, everyday, boxBefore })],
						skill,
						level,
					}),
				)
		}),
	)
}

const styles = stylex.create({
	courseHead: { marginTop: 6, marginInline: 0, marginBottom: 16 },
	standards: { marginBlock: 12, paddingBlock: 12 },
	standardsTitle: {
		cursor: "pointer",
		fontWeight: 600,
		// Not flex: that takes away the arrow that shows it opens.
		display: "list-item",
		listStylePosition: "inside",
		lineHeight: 1.5,
	},
	/** The lesson's "Start the screen part" card. */
	start: {
		display: "flex",
		flexWrap: "wrap",
		gap: 12,
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 14,
		marginInline: 0,
		marginBottom: 20,
		backgroundColor: "var(--primary-wash)",
		borderColor: {
			default: "color-mix(in oklab, var(--primary) 22%, var(--border))",
			":is(.dark *)": "var(--border)",
		},
		boxShadow: "none",
	},
	/** The child's own "I can" line, in the child's font, as they would read it. */
	iCan: {
		display: "inline-block",
		fontFamily: "var(--type-child)",
		fontSize: "1.05rem",
		backgroundColor: "color-mix(in oklab, var(--accent) 22%, var(--card))",
		borderRadius: 12,
		paddingBlock: 8,
		paddingInline: 14,
		marginTop: 4,
		marginBottom: 12,
	},
	meta: {
		display: "flex",
		alignItems: "center",
		gap: 6,
		fontSize: "0.9rem",
		color: "var(--muted-foreground)",
		margin: 0,
	},
	btnIcon: { display: "inline-flex", marginInlineEnd: 6 },
	objective: { fontSize: "1.075rem", maxWidth: "62ch" },
	startText: { margin: 0, flexGrow: 1, flexShrink: 1, flexBasis: 240 },
	log: { marginBlock: 14, marginInline: 0 },
	logButtons: { display: "flex", flexWrap: "wrap", gap: 10, marginBlock: 10, marginInline: 0 },
	taught: { display: "grid", justifyItems: "start", marginBlock: 6 },
	again: { marginTop: 8 },
	/** The questions on the lesson page. */
	questions: { marginTop: 8, marginInline: 0, marginBottom: 0 },
})

const cap = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t)

/** "K3 · Unit 1 · Math · Week 1": where the lesson sits, with no word said twice. */
export function eyebrowOf(levelName: string, unitNumber: number | undefined, lesson: CourseLesson) {
	const parts = [levelName, unitNumber !== undefined ? `Unit ${unitNumber}` : ""]
	for (const t of [lesson.domain, lesson.strand].map((t) => cap((t ?? "").trim())))
		if (t && !parts.some((p) => p.toLowerCase() === t.toLowerCase())) {
			parts.push(t)
			break
		}
	if (lesson.week) parts.push(`Week ${lesson.week}`)
	return parts.filter(Boolean).join(" · ")
}

/** The PDFs of these mats and cards, of those the unit has. */
const matFiles = (ids: ReadonlyArray<string>, pdfs: ReadonlyArray<string>) =>
	ids.flatMap((id) => pdfs.filter((p) => p.endsWith(`/${id}.pdf`)))

/**
 * The printed mats and cards the lesson uses: a link to each one's PDF when the unit has it, in
 * plain words either way (the content names them by file id).
 */
function Manipulatives(
	h: Html.H<LessonPageMessage>,
	ids: ReadonlyArray<string>,
	pdfs: ReadonlyArray<string>,
) {
	if (ids.length === 0) return null
	const files = matFiles(ids, pdfs)
	const loose = ids.filter((id) => !pdfs.some((p) => p.endsWith(`/${id}.pdf`)))
	return [
		sx(h.h3, undefined, ps.subTitle).key("manip-title").children("Mats and cards to print"),
		files.length > 0 && PrintNote(h),
		files.length > 0 && h.div.key("manip-files").children(FileLinks(h, files, "Manipulatives")),
		Chips(
			h,
			loose.map(manipulativeLabel),
			files.length > 0 ? "More manipulatives" : "Manipulatives",
		),
	]
}

const seedOf = (lesson: CourseLesson, attempts: Attempt[]) =>
	levelSeeds(lesson.level, attempts)[lesson.id]

/** The lesson's "Questions to ask", near the top of its page: the routine to follow while teaching it. */
function QuestionsCard(h: Html.H<LessonPageMessage>, lesson: CourseLesson, name: string) {
	const questions = questionsToAsk(lesson, name)
	if (questions.length === 0) return null
	return sx(h.section, "qs-card", ps.card)
		.attr("aria-labelledby", "qs-card-title")
		.children(
			sx(h.h2, undefined, ps.subTitle).id("qs-card-title").children("Questions to ask"),
			sx(h.p, undefined, ps.small, ps.muted).children(
				'Ask one at a time and wait. During the screen part, "Questions for you" at the top opens these again.',
			),
			QuestionList(h, questions, styles.questions),
		)
}

/** "Reviews", "Builds on", "Leads to": links to other lessons. */
function LessonLinks(h: Html.H<LessonPageMessage>, ids: ReadonlyArray<string>, label: string) {
	if (ids.length === 0) return null
	return h.p.children(
		h.b.children(`${label}: `),
		...ids.flatMap((id, i) => {
			const l = courseLesson(id)
			return [
				i > 0 ? ", " : null,
				l
					? h.a
							.key(id)
							.attr("href", `#/${lessonPath(id)}`)
							.children(l.title)
					: h.span.key(id).children(id),
			]
		}),
	)
}

/**
 * "We did this": a box for each day of the lesson, the same ticks as on Today, for a lesson that was
 * taught from its own page or out of turn.
 */
function Taught(
	h: Html.H<LessonPageMessage>,
	days: ReturnType<typeof lessonDays>,
	log: ReadonlyArray<LogEntry>,
	{
		today,
		played,
		stands,
		badly,
	}: {
		today: string
		played: boolean
		stands: ReturnType<typeof standing>
		badly: string | null
	},
) {
	const counts = counting(log)
	const note = stands?.is === "again" ? stands.note : undefined
	const none = !days.some((d) => log.some((e) => e.key === d.key))
	return sx(h.section, undefined, ps.card, styles.log)
		.attr("aria-labelledby", "taught-title")
		.children(
			sx(h.h2, undefined, ps.subTitle).id("taught-title").children("We did this"),
			sx(h.p, undefined, ps.small, ps.muted).children(
				note
					? "It's on the list to do again, before the next lesson. The days you did it before stay in your school records."
					: none && played
						? "Today already counts this lesson as done, because the screen part or a mark was saved. Tick the days you taught to put them in your school records."
						: days.length > 1
							? "Tick each day once you've taught it. It's the same tick as on Today, so it counts in your school records and Today goes on from there."
							: "Tick it once you've taught it. It's the same tick as on Today, so it counts in your school records and Today goes on from there.",
			),
			sx(h.div, undefined, styles.taught).children(
				days.map(({ key, minutes }, i) => {
					const done = counts.findLast((e) => e.key === key)
					const before = done ? undefined : log.findLast((e) => e.key === key)
					const when = done
						? `, done ${dayAgo(done.day, today)}`
						: before
							? `, done before, ${dayAgo(before.day, today)}`
							: ""
					return sx(h.label, undefined, ps.check)
						.key(key)
						.children(
							h.input
								.attr("type", "checkbox")
								.checked(done !== undefined)
								// one tick a day: done and put back on one day, it is ticked again from the next
								.disabled(before?.day === today)
								.on("change", () => LessonPageMessage.ToggledTaught({ key, minutes })),
							` ${days.length > 1 ? `Day ${i + 1}` : "We did this lesson"}${when}`,
						)
				}),
			),
			badly !== null &&
				sx(h.p, "went-badly", ps.m0)
					.key("badly")
					.children(
						`It was hard going ${dayAgo(badly, today)}, and that's normal. If you like, do it once more before you go on.`,
					),
			(note || stands?.is === "done") &&
				Button(h, { tone: "neutral", emphasis: "soft", style: styles.again })
					.key("again")
					.on("click", LessonPageMessage.ToggledAgain({ day: note?.day ?? today }))
					.children(note ? "Take it off the list" : "Do this again"),
		)
}

/** "today", "on Monday", "on January 8" */
const reviewOn = (due: string, today: string): string =>
	due <= today ? "today" : `on ${dayName(due, today)}`

/** The grown-up's one tap after the off-screen part; it feeds the review schedule. */
function ParentLog(
	h: Html.H<LessonPageMessage>,
	lesson: CourseLesson,
	attempts: Attempt[],
	model: { everyday: boolean; saved: string },
	today: string,
	ticked: boolean,
) {
	const seed = seedOf(lesson, attempts)
	const st = reviewState(attempts, lesson.id, lesson.level, seed)
	const note = (text: string) => sx(h.span, undefined, ps.small, ps.muted).children(text)
	return sx(h.section, undefined, ps.card, styles.log)
		.attr("aria-label", "Log off-screen work")
		.children(
			sx(h.h2, undefined, ps.subTitle).children("How did the off-screen part go?"),
			sx(h.p, undefined, ps.small, ps.muted).children(
				"One tap after you try the activity or the check together. It feeds the review schedule.",
			),
			sx(h.div, undefined, styles.logButtons).children(
				PARENT_MARKS.map((m) =>
					Button(h, { tone: m.mark === "own" ? "primary" : "neutral" })
						.key(m.mark)
						.on("click", LessonPageMessage.ClickedMark({ mark: m.mark, label: m.label }))
						.children(m.label),
				),
			),
			sx(h.label, undefined, ps.check).children(
				h.input
					.attr("type", "checkbox")
					.checked(model.everyday)
					.on("change", ({ checked }) => LessonPageMessage.ToggledEveryday({ checked })),
				" I saw it in everyday life, unprompted",
			),
			h.p.attr("aria-live", "polite").children(
				model.saved && h.span.children(`Saved "${model.saved}". `),
				"Now: ",
				MasteryChip(
					h,
					st.mastery,
					attempts.some((a) => a.skill_id === lesson.id && !missedInGame(a)),
				),
				st.due
					? note(` · next review ${reviewOn(st.due, today)}`)
					: ticked && note(" · comes back for review soon"),
				st.reteach && note(" · try the re-teach in the guide"),
				seed && !attempts.some((a) => a.skill_id === lesson.id) && note(` · ${seed.why}`),
			),
		)
}

export const LessonPageNoDeps = Html.component({
	name: "LessonPage",
	props: Schema.Struct({ id: Schema.String, today: Schema.String }),
	model: Schema.Struct({ everyday: Schema.Boolean, saved: Schema.String }),
	message: LessonPageMessage,
	events: CoursePageEvents,
	reads: { attempts: Attempts, settings: Settings, played: Played, log: Log },
}).make({
	init: () => ({ everyday: false, saved: "" }),
	update: {
		ClickedPage: ($, { path }) => $.emit(CoursePageEvents.RequestedPage({ path })),
		ToggledEveryday: ($, { checked }) => $.evolve({ everyday: checked }),
		ToggledTaught: ($, { key, minutes }) => {
			// A tick is taken off the day it was made on, which may not be today.
			const made = counting($.reads.log).filter((e) => e.key === key)
			if (made.length === 0) return $.run(ToggleLog.set({ day: $.props.today, key, minutes }))
			return $.run(...made.map((entry) => ToggleLog.set(entry)))
		},
		ToggledAgain: ($, { day }) =>
			$.run(ToggleLog.set({ day, key: againKey($.props.id), minutes: 0 })),
		ClickedMark: ($, { mark, label }) => {
			const lesson = courseLesson($.props.id)
			if (!lesson) return $
			const attempts = $.reads.attempts
			const st = reviewState(attempts, lesson.id, lesson.level, seedOf(lesson, attempts))
			return $.evolve({ saved: label }).run(
				LogOffScreen.make({
					skill: lesson.id,
					standard: lesson.standards[0] ?? null,
					level: lesson.level as LevelId,
					mark,
					everyday: $.model.everyday,
					boxBefore: st.box,
				}),
			)
		},
	},
	view: (h, model) => {
		const { attempts, settings, played, log } = h.reads
		const found = courseLesson(h.props.id)
		if (!found) return Missing(h, "lesson", LessonPageMessage.ClickedPage({ path: "library" }))
		const name = settings.name
		const lesson = personalize(found, name, "parent")
		const unit = courseUnit(lesson.unitId)
		const level = courseLevel(lesson.level)!
		const mats = matFiles(lesson.manipulatives, unit?.manipulativePdfs ?? []).length > 0
		const screens = lesson.interactive?.screens.length ?? 0
		// a check may say to play one of the unit's games, which are on the unit's page
		const unitGames = (unit?.activities ?? [])
			.map((each) => each.heading)
			.filter((game) => lesson.checks.some((check) => check.ifNotYet.includes(game)))
		const tracks = levelTracks(settings.current.level, settings)
		const touched = touchedBefore(attempts, played, h.props.today)
		const crumbs: Crumb[] = [
			["All lessons", "#/library"],
			[level.name, `#/level/${level.id}`],
		]
		if (unit) crumbs.push([`Unit ${unit.number}`, `#/unit/${enc(unit.id)}`])
		crumbs.push([lesson.title, `#/${lessonPath(lesson.id)}`])
		const subTitle = (text: string, key: string) =>
			sx(h.h2, undefined, ps.subTitle).key(key).attrs({ id: key, tabindex: "-1" }).children(text)
		const muted = (text: string) => sx(h.p, undefined, ps.small, ps.muted).children(text)
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, crumbs),
			sx(h.header, "course-head", styles.courseHead).children(
				sx(h.p, undefined, ps.eyebrow).children(eyebrowOf(level.name, unit?.number, lesson)),
				h.h1.children(lesson.title),
				sx(h.p, undefined, styles.objective).children(lesson.objective),
				lesson.objectiveChild &&
					sx(h.p, undefined, styles.iCan).children(`"${lesson.objectiveChild}"`),
				FamilyNote(h, { lessonId: lesson.id, unitId: lesson.unitId }),
				isExtra(lesson) &&
					sx(h.p, "extra-note", ps.extraNote).children(
						ExtraChip(h, true),
						" Thinking like a computer. Optional: do it any time, it never puts you behind.",
					),
				sx(h.p, undefined, styles.meta).children(
					Icon(h, "clock", { size: 18 }),
					`About ${lesson.durationMin} minutes${lesson.sessions && lesson.sessions > 1 ? ` a day for ${lesson.sessions} days` : ""}${lesson.interactive?.screenMin ? `, with ${lesson.interactive.screenMin} on screen in all` : ""}, plus getting ready.`,
				),
			),
			LessonLinks(
				h,
				leftOutBefore(found, { settings, attempts, played, log }).map((l) => l.id),
				"Do this first. It isn't in your child's plan, and this lesson builds on it",
			),
			SampleNote(h, lesson.level),
			TimerNote(h, settings, lesson),
			StepBackNote(h, { lesson: found, attempts, name, today: h.props.today }),
			screens > 0
				? sx(h.section, undefined, ps.card, styles.start).children(
						sx(h.p, undefined, styles.startText).children(
							lesson.interactive?.parentIntro ??
								`${screens} short screens for your child to do, then an off-screen activity.`,
						),
						Button(h, { tone: "primary", size: "lg" })
							.on("click", LessonPageMessage.ClickedPage({ path: `${lessonPath(lesson.id)}/play` }))
							.children(
								sx(h.span, undefined, styles.btnIcon).children(Icon(h, "play", { size: 16 })),
								"Start the screen part",
							),
					)
				: sx(h.p, undefined, ps.muted).children(
						"This lesson has no screen part. Everything happens off screen.",
					),
			canMove(lesson) &&
				h.p.children(
					h.a
						.attr("href", `#/games/${enc(lesson.id)}`)
						.children("Play this lesson as a moving game"),
				),
			freshFor(found) &&
				sx(h.p, undefined, ps.header).children(
					h.a
						.attr("href", `#/${lessonPath(lesson.id)}/more`)
						.children("More problems like these, easier or harder, to print or do here"),
				),
			unit?.guide.some((part) => part.heading === HARDER_HEADING) &&
				sx(h.p, undefined, ps.header).children(
					h.a
						.attr("href", `#/unit/${enc(unit.id)}?at=harder`)
						.children("Was that easy? Harder problems for this unit, with hints and answers"),
				),
			QuestionsCard(h, lesson, name),
			// The standards matter to a parent who keeps records; they wait behind one line for the rest.
			((lesson.prek && lesson.prek.length > 0) || lesson.standards.length > 0) &&
				sx(h.details, "lesson-standards", ps.card, styles.standards).children(
					sx(h.summary, undefined, styles.standardsTitle).children(
						"What this lesson teaches, in the standards' words",
					),
					lesson.prek && lesson.prek.length > 0 && PrekList(h, lesson.prek),
					StandardsList(h, lesson.standards),
				),
			lesson.materials.length > 0 && subTitle("Materials", "materials-title"),
			Chips(h, lesson.materials, "Materials"),
			Manipulatives(h, lesson.manipulatives, unit?.manipulativePdfs ?? []),
			lesson.vocabulary.length > 0 && subTitle("Words to use", "words-title"),
			WordList(h, lessonWords(lesson, unit)),
			LessonLinks(h, lesson.review, "Reviews"),
			LessonLinks(h, lesson.prerequisites, "Builds on"),
			LessonLinks(
				h,
				leadsTo(lesson.id).map((l) => l.id),
				"Leads to",
			),
			h.p.children(
				h.a
					.attr("href", `#/${skillMapPath(lesson.level, lesson.strand)}`)
					.children("See where this lesson sits on the skill map"),
			),
			subTitle("Teacher's edition", "te-title"),
			Sections(
				h,
				lesson.teacherEdition.filter((s) => !isQuestionsSection(s.heading)),
				name,
				{ open: true },
			),
			lesson.printablePdfs.length > 0 && subTitle("Printables", "pdfs-title"),
			lesson.printablePdfs.length > 0 && !mats && PrintNote(h),
			lesson.printablePdfs.length > 0 &&
				h.div.key("pdfs").children(FileLinks(h, lesson.printablePdfs, "Printable PDFs")),
			FamilyPages(
				h,
				lesson.pages,
				"Your family's worksheets",
				"sub",
				lesson.id,
				mats || lesson.printablePdfs.length > 0,
			),
			lesson.checks.length > 0 && subTitle("Check for understanding", "checks-title"),
			Checks(h, lesson.checks, name),
			unit !== undefined &&
				unitGames.length > 0 &&
				sx(h.p, undefined, ps.small)
					.key("unit-games")
					.children(
						h.a
							.attr("href", `#/unit/${enc(unit.id)}`)
							.children(
								`${unitGames.join(" and ")}: how to play, under Activities on the unit's page`,
							),
					),
			Taught(h, lessonDays(found, settings), log, {
				today: h.props.today,
				played: touched.has(found.id),
				stands: standing(tracks, found.id, log, touched),
				badly: wentBadly(found.id, { tracks, attempts, log, touched }, h.props.today),
			}),
			ParentLog(
				h,
				lesson,
				attempts,
				model,
				h.props.today,
				taughtLessons(settings, log).has(lesson.id),
			),
			lesson.interactive?.unsupported?.length
				? muted(
						`${lesson.interactive.unsupported.length} screens from the source can't be played in the app yet.`,
					)
				: null,
		)
	},
})

/** The page with its Command's Layer; the host provides the AtomRegistry. */
export const LessonPage = LessonPageNoDeps.pipe(Component.provide(LogOffScreen.layer))
