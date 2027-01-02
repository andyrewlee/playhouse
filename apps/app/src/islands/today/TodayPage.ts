/**
 * Today, the parent's landing page, in Effect UI: the day's list. Each subject's next lesson (or the
 * day of a longer one), then reading, art and moving, each with a box to tick. The next thing to do is
 * open, with its buttons and what it needs; the rest are one line each. Then what to read tonight for
 * tomorrow. Everything that can wait is behind two closed lines, each saying what is in it: what is worth
 * ten minutes (a look, a step back, reviews, questions to ask again), and the week. At most one note stands
 * above the list: how to start, a low look, then a quick look that is up. One line under it offers a lesson
 * that went badly once more, before the plan goes on from it. A new thing for the grown-up goes
 * behind one of the two lines, unless it is about safety or has to be known before school starts today.
 * On a first visit it opens with a welcome that picks a level by the child's age. The list comes from
 * the school-year planner (parent/year.ts), and ticking it keeps the school record (engine/log.ts).
 *
 * Elm style, like islands/progress: the page's state is the app's own atoms, read through UiAtom
 * (../atoms.ts), so the Model is only which closed lines are open and the view derives the rest. Messages are
 * what the grown-up did; `update` turns them into atom writes (the level, the first-run setup, a
 * holiday week), which save on the device as before, or into a request to open another page (an
 * event the app shell turns into a navigation, shell/App.ts).
 */
import * as stylex from "@stylexjs/stylex"
import { checkDays, scheduledDay } from "../../parent/checkDays"
import { advancePrep, preparation } from "../../parent/preparation"
import { mathNow } from "../../parent/mathpast"
import {
	againKey,
	againNotes,
	changeDaysOff,
	daysOffOf,
	isBelow,
	LEVEL_NAMES,
	levelOfId,
	minutesOf,
	standing,
	SUBJECT_NAMES,
	type Block,
	type LevelId,
	type LogEntry,
	type CourseLesson,
	type Step,
	habitKind,
	weekdayOf,
} from "@playhouse/curriculum"
import { Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button, type ButtonOptions } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { Checkbox } from "@playhouse/uicontext/Checkbox"
import { Icon } from "../../components/Icon"
import { ps } from "../../components/parentStyles"
import { COURSE, courseLesson, courseLevel, courseUnit } from "../../course/data"
import { Account, type AccountState } from "../../account/Account"
import { fillText } from "../../course/personalize"
import { addDays, dayOf, REVIEW_BUDGET, type Attempt } from "../../engine/mastery"
import type { Played as PlayedLog } from "../../engine/played"
import { STATUS_ORDER } from "../../engine/progress"
import { dueWithCredit } from "../../engine/review"
import { DAILY_CAP_MIN, LESSON_CAP_MIN } from "../../engine/screentime"
import { toggleHoliday } from "../../parent/goal"
import {
	COMPUTING_QUERY,
	COMPUTING_TITLE,
	corePlan,
	EXTRA_LABEL,
	extrasSummary,
	type ExtrasSummary,
} from "../../parent/extras"
import { findAhead, glance, levelSeeds, needsFor, prepOf, startsEarly } from "../../parent/plan"
import {
	childLessons,
	duration,
	lessonProgress,
	taughtLessons,
	yearLessons,
	daysOffAhead,
	hasScreens,
	reachedBefore,
	schoolDay,
	schoolWeek,
	stepPath,
	stepTitle,
	touchedBefore,
	type Family,
	type SchoolDay,
	minuteReadLevel,
} from "../../parent/year"
import { levelForAge, setupAges } from "../../parent/placement"
import {
	lookCheck,
	lookOf,
	looksUp,
	lookStatus,
	skipLooks,
	type Look,
} from "../../parent/quickLooks"
import { askAgainToday, type AskAgain } from "../../parent/questions"
import { reviewGame, reviewedOn } from "../../parent/review"
import { dayAgo, stepBacks, wentBadly } from "../../parent/stepback"
import { placedFrom } from "../../parent/strands"
import { setupOf, withSetup } from "../../state/setup"
import {
	Attempts,
	Log,
	Played,
	ProgressNotes,
	RecordCheck,
	SelfChecks,
	Settings,
	ToggleLog,
} from "../atoms"
import { GrownUpWeek } from "../shared/GrownUpWeek"
import { KnownUnit } from "../shared/KnownUnit"
import { NextMath } from "./NextMath"
import { QuickLooks } from "../shared/QuickLooks"
import { SlowNotes } from "../shared/SlowNotes"
import { StepBackList } from "../shared/StepBack"
import { signInHref } from "../../shell/Sidebar"
import { sx } from "../sx"
import { onTheirOwn } from "../../parent/everyone"
import { EveryoneToday } from "./EveryoneToday"

export const TodayPageMessage = UiSchema.TaggedEnum({
	ClickedAge: { age: Schema.Finite },
	ClickedHoliday: { monday: Schema.String },
	ClickedSchoolOn: { days: Schema.Array(Schema.String) },
	ClickedPage: { path: Schema.String },
	ToggledDone: { key: Schema.String, minutes: Schema.Finite },
	/** Put a lesson back on the list, or take it off again the same day. */
	ToggledAgain: { lesson: Schema.String },
	MarkedLook: { look: Schema.String, status: Schema.Literals(STATUS_ORDER) },
	ClickedSkipLooks: { looks: Schema.Array(Schema.String) },
	ToggledFold: { fold: Schema.String },
})

type TodayPageMessage = typeof TodayPageMessage.Type
type H = Html.H<TodayPageMessage>

/** Events for the host: open another page of the app. */
export const TodayPageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

const PHONE = "@media (max-width: 480px)"

const styles = stylex.create({
	/** The welcome reads as one short column, like a letter, not a dashboard. */
	welcomeFrame: { maxWidth: "64ch", marginInline: "auto", paddingBlockStart: 24 },
	welcome: { marginBlock: 20 },
	lead: { fontSize: "1.1rem", lineHeight: 1.5, maxWidth: "62ch", marginBlock: 8, marginInline: 0 },
	welcomeLinks: { marginTop: 12, marginInline: 0, marginBottom: 0 },
	head: { marginBottom: 20 },
	h1: { margin: 0 },
	/** Today's lesson: the one thing to do, so it gets the most room and the only filled button. */
	todayCard: {
		position: "relative",
		marginBottom: 20,
		padding: { default: 16, "@media (min-width: 720px)": 24 },
	},
	title: { fontSize: "1.125rem", marginTop: 0, marginInline: 0, marginBottom: 8 },
	objective: { maxWidth: "62ch", marginTop: 6, marginBottom: 8 },
	meta: {
		display: "inline-flex",
		alignItems: "center",
		gap: 6,
		fontSize: "0.9rem",
		color: "var(--muted-foreground)",
		marginTop: 0,
		marginBottom: 0,
	},
	actions: { marginTop: 12, marginInline: 0, marginBottom: 10 },
	btnIcon: { display: "inline-flex", marginInlineEnd: 6 },
	listHead: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "baseline",
		justifyContent: "space-between",
		columnGap: 16,
		marginBottom: 10,
	},
	dayList: { listStyle: "none", padding: 0, margin: 0, display: "grid" },
	/** One thing to do: its box, then its name. */
	block: {
		display: "flex",
		gap: 12,
		alignItems: "flex-start",
		paddingBlock: 12,
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: "var(--border)",
	},
	/** The one to do now. */
	blockOpen: {
		marginInline: -12,
		paddingInline: 12,
		paddingBlock: 16,
		borderRadius: "var(--radius-control)",
		backgroundColor: "var(--primary-wash)",
		borderTopColor: "transparent",
	},
	tick: { width: 22, height: 22, marginTop: 1 },
	blockBody: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
	blockHead: {
		display: "flex",
		flexWrap: "wrap",
		justifyContent: "space-between",
		alignItems: "baseline",
		columnGap: 12,
	},
	blockTitle: { fontSize: "0.9375rem", fontWeight: 600, margin: 0, lineHeight: 1.45 },
	blockDone: { color: "var(--muted-foreground)", fontWeight: 400 },
	hardDay: { marginTop: 0, marginInline: 0, marginBottom: 16 },
	tonight: { marginBottom: 20 },
	fold: { marginBottom: 12, paddingBlock: 4 },
	foldTitle: {
		cursor: "pointer",
		fontWeight: 600,
		// Not flex: that takes away the arrow that shows it opens.
		display: "list-item",
		listStylePosition: "inside",
		lineHeight: 1.5,
		paddingBlock: 10,
	},
	/** A closed line inside a card. */
	foldIn: { marginTop: 4 },
	foldBody: { paddingBottom: 12 },
	alsoTitle: { marginTop: 0 },
	strip: {
		listStyle: "none",
		padding: 0,
		marginTop: 0,
		marginInline: 0,
		marginBottom: 22,
		display: "grid",
		gridTemplateColumns: { default: "repeat(5, minmax(0, 1fr))", [PHONE]: "1fr" },
		gap: 8,
	},
	day: {
		paddingBlock: 12,
		paddingInline: 12,
		display: "flex",
		flexDirection: { default: "column", [PHONE]: "row" },
		flexWrap: { default: null, [PHONE]: "wrap" },
		alignItems: { default: null, [PHONE]: "baseline" },
		gap: { default: 6, [PHONE]: 10 },
		minHeight: { default: 104, [PHONE]: 0 },
		fontSize: "0.9rem",
		lineHeight: 1.35,
		borderRadius: "var(--radius)",
		boxShadow: "none",
	},
	dayToday: {
		borderColor: "var(--primary)",
		backgroundColor: "var(--primary-wash)",
		boxShadow: "0 0 0 1px var(--primary) inset",
	},
	dayPast: { opacity: 0.8 },
	dayLabel: {
		fontWeight: 650,
		fontSize: "0.8rem",
		color: "var(--muted-foreground)",
		flexGrow: { default: null, [PHONE]: 0 },
		flexShrink: { default: null, [PHONE]: 0 },
		flexBasis: { default: null, [PHONE]: "3em" },
	},
	dayLabelToday: { color: "var(--primary)" },
	dayLink: {
		textDecorationLine: { default: "none", ":hover": "underline" },
		fontWeight: 600,
		borderRadius: { default: null, ":focus-visible": 4 },
		outline: { default: null, ":focus-visible": "2px solid var(--ring)" },
		outlineOffset: { default: null, ":focus-visible": 2 },
	},
	dayDone: { color: "var(--tone-green-ink)", fontWeight: 700 },
	dayPlan: { color: "var(--foreground)" },
	/** The "Extra: any time" badge beside the extras' heading. */
	extra: { marginBlock: 0, marginInline: 6, verticalAlign: "middle" },
	extras: { marginBottom: 8 },
})

const AGO = ["", "yesterday", "2 days ago", "3 days ago"]

const lessonPath = (id: string) => `lesson/${encodeURIComponent(id)}`
const lessonHref = (id: string) => `#/${lessonPath(id)}`
const page = (path: string) => TodayPageMessage.ClickedPage({ path })

/** A soft button that opens another page of the app. */
/** "Mon, Dec 28" */
const shortDay = (day: string): string =>
	new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
		weekday: "short",
		month: "short",
		day: "numeric",
		timeZone: "UTC",
	})

const pageButton = (h: H, text: string, path: string, options: ButtonOptions = {}) =>
	Button(h, { tone: "primary", emphasis: "soft", ...options })
		.on("click", page(path))
		.children(text)

const small = (h: H, ...text: ReadonlyArray<string>) =>
	sx(h.p, undefined, ps.small, ps.muted).children(...text)

export const TodayPageNoDeps = Html.component({
	name: "TodayPage",
	props: Schema.Struct({
		/** This device's date and time when the page opened, as an ISO string. */
		now: Schema.String,
		/** The child's screen time so far today, in milliseconds (engine/screentime.ts). */
		screenMs: Schema.Finite,
	}),
	/** Which of the closed lines the grown-up has opened. */
	model: Schema.Struct({ open: Schema.Array(Schema.String) }),
	message: TodayPageMessage,
	events: TodayPageEvents,
	reads: {
		settings: Settings,
		attempts: Attempts,
		played: Played,
		selfChecks: SelfChecks,
		log: Log,
		progress: ProgressNotes,
		account: Account,
	},
}).make({
	init: () => ({ open: [] }),
	update: {
		// A child in use has a level already: the welcome never writes over it.
		ClickedAge: ($, { age }) =>
			notYetKnown($.reads.account)
				? $
				: $.run(Settings.set(withSetup($.reads.settings, { level: levelForAge(age), age }))),
		ClickedHoliday: ($, { monday }) => {
			const settings = $.reads.settings
			return $.run(
				Settings.set({
					...settings,
					holidayWeeks: toggleHoliday(settings.holidayWeeks ?? [], monday),
				}),
			)
		},
		ClickedSchoolOn: ($, { days }) => {
			const settings = $.reads.settings
			return $.run(
				Settings.set({
					...settings,
					daysOff: { ...changeDaysOff(settings, days, null) },
				}),
			)
		},
		ToggledAgain: ($, { lesson }) =>
			$.run(ToggleLog.set({ day: dayOf($.props.now), key: againKey(lesson), minutes: 0 })),
		ToggledFold: ($, { fold }) => ({
			open: $.model.open.includes(fold)
				? $.model.open.filter((f) => f !== fold)
				: [...$.model.open, fold],
		}),
		ClickedPage: ($, { path }) => $.emit(TodayPageEvents.RequestedPage({ path })),
		ToggledDone: ($, { key, minutes }) =>
			$.run(ToggleLog.set({ day: dayOf($.props.now), key, minutes })),
		MarkedLook: ($, { look: id, status }) => {
			const look = lookOf(id)
			return look ? $.run(RecordCheck.set({ ...lookCheck(look), status })) : $
		},
		ClickedSkipLooks: ($, { looks }) => $.run(Settings.set(skipLooks($.reads.settings, looks))),
	},
	view: (h, model) => {
		const { settings, attempts, played, selfChecks, log } = h.reads
		// Before there is a child to plan for, the welcome is the whole page.
		if (!setupOf(settings).done)
			return sx(h.div, "today-page", ps.page).children(
				notYetKnown(h.reads.account) ? Waiting(h) : Welcome(h),
			)
		const now = new Date(h.props.now)
		const level = settings.current.level
		const setup = setupOf(settings)
		const name = settings.name.trim()
		const plan = childLessons(settings)
		const core = placedFrom(corePlan(level), setup.strands)
		const today = dayOf(now.toISOString())
		const seeds = levelSeeds(level, attempts, today)
		const family = { settings, attempts, played, log }
		const day = schoolDay(family, today)
		const firstWeek = inFirstWeek(family, today)
		const week = schoolWeek(family, today, name)
		const year = yearLessons(settings)
		const { done, finished } = lessonProgress(family)
		const g = glance(year ?? core, attempts, played, seeds, done)
		const lv = courseLevel(level)

		const off = daysOffOf(settings)[today]
		const slow = SlowNotes(
			h,
			h.reads.progress,
			{
				reading: minuteReadLevel(family, today),
				math: setup.catchUp?.math ? mathNow(family, today).level : (setup.subjects?.math ?? level),
			},
			(look) => TodayPageMessage.MarkedLook({ look: look.id, status: "emerging" }),
		).filter((n) => n !== null)
		const looks =
			off === undefined
				? looksUp(
						reachedBefore(family, day.tracks, today),
						{ progress: h.reads.progress, settings },
						today,
					)
				: []
		const look = looks.find((l) => lookStatus(h.reads.progress, l) === undefined)
		// One note above the list, the most important first.
		const untouched = log.length + attempts.length + Object.keys(played).length === 0
		const note = untouched
			? JustStarted(h, level, setup.age, setup.placedOn !== undefined)
			: slow.length > 0
				? slow
				: look
					? LookUp(h, look)
					: // Halfway through Grade 8 there is still time to choose what comes next.
						level === "g8" && g.total > 0 && g.done * 5 >= g.total * 2
						? sx(h.div, undefined, ps.header).children(
								Callout(h, { tone: "info", title: "What comes after Grade 8?" }, [
									"High school choices are made this winter and spring. ",
									h.a
										.attr("href", "#/level/g8?at=after-grade-8")
										.children("Your choices, and what to do now"),
								]).attr("role", "note"),
							)
						: null
		const back = stepBacks(plan, attempts, today)
		const again = askAgainToday(finished, today, { name })
		// Lessons practised inside a harder lesson can wait (hidden review, engine/review.ts).
		const taught = taughtLessons(settings, log)
		const reviews = dueWithCredit(attempts, plan, level, today, REVIEW_BUDGET[level], seeds, taught)
		const game = reviewGame(attempts, level, today, { lessons: plan, seeds, taught }) !== null
		const waiting = [
			looks.length > 0 ? "a quick look" : null,
			back.length > 0 ? "a step back" : null,
			reviews.due.length > 0 ? count(reviews.due.length, "review") : null,
			again.length > 0 ? `${count(again.length, "question")} to ask again` : null,
		].filter((w) => w !== null)
		const trips = daysOffAhead(settings, today)
		const trip = ({ why, days }: (typeof trips)[number]) =>
			sx(h.p, "days-off", ps.small)
				.key(`off ${why}`)
				.children(
					`${why}: no school on ${days.map(shortDay).join("; ")}. The lessons wait. `,
					Button(h, { size: "sm", emphasis: "ghost" })
						.attr("aria-label", `Have school after all: ${why}`)
						.on("click", TodayPageMessage.ClickedSchoolOn({ days }))
						.children("Have school after all"),
				)

		return sx(h.div, "today-page", ps.page).children(
			sx(h.div, undefined, styles.head).children(
				sx(h.p, undefined, ps.eyebrow).children(
					now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }),
				),
				sx(h.h1, undefined, styles.h1).children(name ? `Today with ${name}` : "Today"),
			),
			COURSE.samples.has(level)
				? Callout(
						h,
						{ tone: "warning" },
						`This build only has a short sample of ${LEVEL_NAMES[level]}.`,
					).attr("role", "note")
				: null,

			note,
			EveryoneToday(h, { key: "everyone", props: { today, firstWeek } }),
			DayList(
				h,
				log,
				today,
				day,
				level,
				name,
				game
					? "ready"
					: attempts.length === 0 && taught.size === 0
						? "none yet"
						: reviewedOn(attempts, played, today)
							? "done"
							: reviews.due.length > 0
								? "off screen"
								: "not due",
				new Set(Object.keys(played).filter((id) => played[id]?.last === today)),
				off,
				firstWeek ? model.open : null,
			),
			trips.filter(({ days }) => days.includes(today)).map(trip),
			sx(h.p, undefined, ps.small, ps.muted, styles.hardDay).children(
				awayLong(family, today)
					? "Back after a break? Nothing is late: the list goes on from where you stopped. "
					: 'Tears, a sick day or "I\'m not doing it"? ',
				h.a
					.attr("href", "#/help?at=help-stuck")
					.children(awayLong(family, today) ? "The first days back" : "What to do on a hard day"),
			),
			AgainNote(h, day, { attempts, played, log }, name, today),
			KnownUnit(h, { key: "known", props: { today } }),
			NextMath(h, { key: "next-math", props: { today } }),
			// The first evening is for the list itself. This one starts once something is done.
			untouched ? null : Tonight(h, day, name, model.open, firstWeek),

			waiting.length > 0
				? Fold(h, model.open, "ten-minutes", `When you have ten minutes: ${inWords(waiting)}`, [
						QuickLooks(h, {
							looks,
							progress: h.reads.progress,
							noTimers: settings.timers === false,
							onMark: (look, status) => TodayPageMessage.MarkedLook({ look: look.id, status }),
							onSkip: (skip) => TodayPageMessage.ClickedSkipLooks({ looks: skip.map((l) => l.id) }),
						}),
						StepBackList(h, { items: back, name, today }),
						Reviews(h, reviews, game, name),
						AskAgainList(h, again, name),
					])
				: null,

			Fold(h, model.open, "the-week", "Your week, and how far you've got", [
				h.section.attr("aria-labelledby", "week-title").children(
					sx(h.h2, undefined, ps.sectionTitle)
						.id("week-title")
						.children(week.some((d) => d.isToday) ? "This week" : "Next week"),
					sx(h.ol, "week-strip", styles.strip).children(
						week.map((d) =>
							sx(
								h.li,
								undefined,
								ps.card,
								styles.day,
								d.isToday && styles.dayToday,
								d.isPast && styles.dayPast,
							)
								.key(d.day)
								.attr("aria-current", d.isToday ? "date" : undefined)
								.children(
									sx(
										h.span,
										undefined,
										styles.dayLabel,
										d.isToday && styles.dayLabelToday,
									).children(
										d.label,
										d.isToday ? sx(h.span, undefined, ps.srOnly).children(" (today)") : null,
									),
									d.done.map((l) =>
										sx(h.a, undefined, styles.dayLink, styles.dayDone)
											.key(`done ${l.path}`)
											.attr("href", `#/${l.path}`)
											.children(
												h.span.attr("aria-hidden", "true").children("✓ "),
												sx(h.span, undefined, ps.srOnly).children("Done: "),
												l.title,
											),
									),
									d.planned.map((l) =>
										sx(h.a, "week-day-plan", styles.dayLink, styles.dayPlan)
											.key(l.path)
											.attr("href", `#/${l.path}`)
											.children(sx(h.span, undefined, ps.srOnly).children("Planned: "), l.title),
									),
									d.done.length + d.planned.length === 0
										? sx(h.span, undefined, ps.small, ps.muted).children(
												d.off !== undefined
													? `Day off: ${d.off}`
													: d.isPast
														? "Rest day"
														: "Practice and catch up",
											)
										: null,
								),
						),
					),
					trips.filter(({ days }) => !days.includes(today)).map(trip),
				),
				GrownUpWeek(h, {
					settings,
					attempts,
					played,
					log,
					selfChecks,
					today,
					onHoliday: (monday) => TodayPageMessage.ClickedHoliday({ monday }),
				}),
				h.section
					.attr("aria-labelledby", "glance-title")
					.children(
						sx(h.h2, undefined, ps.sectionTitle)
							.id("glance-title")
							.children("Progress at a glance"),
						sx(h.p, undefined, ps.m0).children(
							`${g.done} of ${g.total} ${year ? "of this year's" : (lv?.name ?? "")} lessons done.`,
						),
						small(
							h,
							`Screen time today: about ${Math.round(h.props.screenMs / 60_000)} of ${DAILY_CAP_MIN[level]} minutes (${LESSON_CAP_MIN[level]} at most per lesson).`,
						),
						sx(h.div, undefined, ps.actions).children(
							pageButton(h, "See progress", "progress"),
							pageButton(h, "Practice games", "practice"),
						),
					),
				ExtrasCard(h, extrasSummary(level, attempts, played), name),
			]),
			h.reads.account._tag === "SignedOut" &&
				h.reads.account.reachable &&
				sx(h.p, "only-here", ps.small, ps.muted).children(
					"What you do is kept only on this device. ",
					h.a.attr("href", signInHref("kids")).children("Sign in, free,"),
					" to keep it safe and use it on others.",
				),
		)
	},
})

/** A quick look is up: it finds a child who is falling behind, so it isn't left behind a closed line. */
const LookUp = (h: H, look: Look) =>
	sx(h.div, undefined, ps.header).children(
		Callout(h, { tone: "info" }, [
			"Is your child keeping up? Take a few minutes for ",
			h.a
				.attr("href", `#/level/${look.level}?at=quick-looks`)
				.children(`the ${look.season} ${look.part === "math" ? "number" : "reading"} look`),
			', then mark it below, under "When you have ten minutes".',
		]).attr("role", "note"),
	)

/** "1 review", "3 reviews" */
const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? "" : "s"}`

/** "a step back, 2 reviews and 1 question to ask again" */
const inWords = (parts: readonly string[]): string =>
	parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`

/** The days before today with something done, the earliest first. */
const daysBefore = ({ log, attempts, played }: Family, today: string): string[] =>
	[
		...log.map((e) => e.day),
		...attempts.map((a) => dayOf(a.timestamp)),
		...Object.values(played).map((p) => p.last),
	]
		.filter((day) => day < today)
		.sort()

/** Until a week after the first thing was done: a lesson or two and a story are enough (help, "start"). */
const inFirstWeek = (family: Family, today: string): boolean => {
	const first = daysBefore(family, today)[0]
	return first === undefined || first > addDays(today, -7)
}

/**
 * The tracks a first week is made of. Science and history can wait, and in Kindergarten the lessons on
 * books too, which come beside phonics there.
 */
const inFirstTracks = (step: Step): boolean =>
	step.track !== "world" && !(step.track === "english" && levelOfId(step.unitId) === "k3")

/** What a day of the first week asks for: the first lesson of each main subject, and the story. */
function firstThings(blocks: readonly Block[]): readonly Block[] {
	const tracks = new Set<string>()
	return blocks.filter((b) => {
		if (b.kind === "habit") return b.habit.id === "read-aloud" || b.habit.id === "book:g1"
		if (b.kind !== "step" || !inFirstTracks(b.step) || tracks.has(b.track.id)) return false
		tracks.add(b.track.id)
		return true
	})
}

/** Two weeks or more with nothing done, before today. */
const awayLong = (family: Family, today: string): boolean => {
	const last = daysBefore(family, today).at(-1)
	return last !== undefined && last <= addDays(today, -14)
}

/** Things that can wait: one closed line that says what is in it. */
const Fold = (
	h: H,
	opened: readonly string[],
	key: string,
	title: string,
	children: ReadonlyArray<View.Input<TodayPageMessage>>,
	inCard = false,
) =>
	sx(h.details, "today-fold", !inCard && ps.card, inCard ? styles.foldIn : styles.fold)
		.key(key)
		.attr("open", opened.includes(key) ? "" : undefined)
		.children(
			sx(h.summary, undefined, styles.foldTitle)
				// The page keeps which are open, so an answer pressed inside one doesn't close it.
				.on("click", TodayPageMessage.ToggledFold({ fold: key }), { preventDefault: true })
				.children(title),
			sx(h.div, undefined, styles.foldBody).children(...children),
		)

/** Whose day this is isn't here yet: the first answer is slow, or a child's own settings are on their way. */
const notYetKnown = (account: AccountState): boolean =>
	account._tag === "SignedIn" ? account.device.kid !== null : account.asking === true

const Waiting = (h: H) =>
	h.div.children(
		h.h1("Today"),
		sx(h.p, undefined, styles.lead).attr("role", "status").children("Getting your day ready..."),
	)

/** The first page a new family sees: what this is, and the child's age, which picks a level to start with. */
function Welcome(h: H) {
	const ages = setupAges()
	return sx(h.div, undefined, styles.welcomeFrame).children(
		h.h1("Teach your child at home, one short lesson a day"),
		sx(h.p, undefined, styles.lead).children(
			"Playhouse gives you today's lesson, the words to say and what to have on the table, and it's free, from age 3 to Grade 8.",
		),
		sx(h.section, undefined, ps.card, styles.welcome)
			.attr("aria-labelledby", "welcome-title")
			.children(
				h.h2.id("welcome-title").children("Start here: how old is your child?"),
				sx(h.p, undefined, ps.muted).children(
					"Pick an age and today's lesson is ready. You can change it any time.",
				),
				sx(h.div, undefined, ps.ages)
					.attrs({ role: "group", "aria-label": "Child's age" })
					.children(
						ages.map((a) =>
							Button(h, { size: "lg", style: ps.age })
								.key(String(a))
								.on("click", TodayPageMessage.ClickedAge({ age: a }))
								.children(a === ages.at(-1) ? `${a} or older` : String(a)),
						),
					),
			),
		sx(h.p, undefined, ps.small, ps.muted, styles.welcomeLinks).children(
			"Just looking? ",
			h.a.attr("href", "#/library").children("Browse the lessons"),
			" or read ",
			h.a.attr("href", "#/help").children("how to teach"),
			".",
		),
	)
}

/** Until the first thing is done: which level was picked, how to change it, and what to read first. */
function JustStarted(h: H, level: LevelId, age: number | undefined, checked: boolean) {
	// The level may have been picked elsewhere: by the check, on Kids or in Settings.
	const usual = !checked && age !== undefined && levelForAge(age) === level
	return sx(h.div, undefined, ps.header).children(
		Callout(
			h,
			{
				tone: "info",
				title: usual
					? `We picked ${LEVEL_NAMES[level]}, the usual level for age ${age}`
					: `You're starting in ${LEVEL_NAMES[level]}`,
			},
			[
				"Today's lesson is below: open it and follow along. New to teaching? ",
				h.a.attr("href", "#/help").children("Read this first"),
				" (five minutes). ",
				checked ? "If the level feels wrong, " : "If your child might be ahead or behind, ",
				h.a.attr("href", "#/setup").children(checked ? "change it" : "take the short check"),
				".",
			],
		).attr("role", "note"),
	)
}

/** A subject with no lesson today has it on a later day: "" when it is on today's list. */
const whenAgain = (id: string, blocks: readonly Block[], next: SchoolDay["next"]): string =>
	blocks.some((b) => b.kind === "step" && b.step.lessonId === id)
		? ""
		: next.steps.some((step) => step.lessonId === id)
			? `, on ${WEEKDAYS[weekdayOf(next.day)]}`
			: ", on that subject's next lesson day"

/** A lesson that went badly and that the plan would go on from, or the one just put back on the list. */
function AgainNote(
	h: H,
	{ tracks, plan, next }: SchoolDay,
	{ attempts, played, log }: { attempts: Attempt[]; played: PlayedLog; log: readonly LogEntry[] },
	name: string,
	today: string,
) {
	const touched = touchedBefore(attempts, played, today)
	const line = (id: string, text: string, label: string) => {
		const lesson = courseLesson(id)
		return lesson === undefined
			? null
			: sx(h.p, "do-again", ps.small, styles.hardDay)
					.key("do-again")
					.children(
						h.a
							.attr("href", `#/lesson/${encodeURIComponent(id)}`)
							.children(fillText(lesson.title, name)),
						` ${text} `,
						Button(h, { size: "sm", emphasis: "ghost" })
							.on("click", TodayPageMessage.ToggledAgain({ lesson: id }))
							.children(label),
					)
	}
	for (const [id, note] of againNotes(log))
		if (note.day === today && standing(tracks, id, log, touched)?.is === "again")
			return line(
				id,
				`is on the list to do again${whenAgain(id, plan.blocks, next)}.`,
				"Take it off",
			)
	const badly = [...new Set(attempts.map((a) => a.skill_id))]
		.flatMap((id) => {
			const day = wentBadly(id, { tracks, attempts, log, touched }, today)
			return day === null ? [] : [{ id, day }]
		})
		.sort((a, b) => b.day.localeCompare(a.day))[0]
	return badly
		? line(
				badly.id,
				`was hard going ${dayAgo(badly.day, today)}. If you like, do it once more before you go on.`,
				"Do it again",
			)
		: null
}

/** The page a habit opens: its game, or this week's ideas and books. */
const HABIT_PAGES: Readonly<Record<string, string>> = {
	practice: "review",
	words: "words",
	mix: "mix",
	book: "book",
	"read-aloud": "together",
	"own-reading": "together",
	song: "together",
	make: "together",
	move: "together",
}

/** What the button to that page says. */
const PAGE_BUTTONS: Readonly<Record<string, string>> = {
	review: "Play the Review game",
	words: "Open this week's words",
	mix: "Open the math mix",
	book: "Open the book page",
}

/** What a line of the day is called, what it says under its name, and the page it opens. */
function line(b: Block, name: string): { title: string; about: string; path?: string | undefined } {
	if (b.kind === "step") {
		// Catching up goes through several grades, so each lesson from a lower one says which.
		const lower = isBelow(b.track, b.step) ? levelOfId(b.step.unitId) : undefined
		const about = lower ? `${b.track.name}, ${LEVEL_NAMES[lower]}` : b.track.name
		return {
			title: stepTitle(b.step, name),
			about: b.step.again ? `${about}, once more` : about,
			path: stepPath(b.step),
		}
	}
	if (b.kind === "practice")
		return {
			title: b.practice.title,
			about: SUBJECT_NAMES[b.practice.track === "math" ? "math" : "english"],
		}
	return {
		title: b.habit.title,
		about: SUBJECT_NAMES[b.habit.subject],
		path: HABIT_PAGES[habitKind(b.habit.id)],
	}
}

/** The day's list: a box to tick for each thing, the next one open and the rest one line each. */
function DayList(
	h: H,
	log: readonly LogEntry[],
	today: string,
	day: SchoolDay,
	level: LevelId,
	name: string,
	review: ReviewNow,
	playedIds: ReadonlySet<string>,
	off: string | undefined,
	/** In the first week, which closed lines are open: the list is short, and the rest is behind one. */
	firstWeek: readonly string[] | null,
) {
	const first = firstWeek ? firstThings(day.plan.blocks) : []
	const blocks = first.length > 0 ? first : day.plan.blocks
	const rest = day.plan.blocks.filter((b) => !blocks.includes(b))
	const done = blocks.filter((b) => b.done).length
	const all = day.plan.blocks.every((b) => b.done)
	const now = blocks.find((b) => !b.done) ?? day.now
	const minutes = blocks.reduce((n, b) => n + minutesOf(b), 0)
	// The second math lesson of a day, which a family catching up can choose in Settings.
	const secondMath = day.tracks.some((t) => t.id === "math" && t.perWeek > 5)
		? day.plan.blocks.filter((b) => b.kind === "step" && b.step.track === "math")[1]
		: undefined
	const row = (b: Block) => {
		const { title, about, path } = line(b, name)
		const open = b === now
		const prep = b.kind === "step" && !b.done ? preparation(b.step, log, today) : null
		const minutes = minutesOf(b)
		return sx(h.li, undefined, styles.block, open && styles.blockOpen)
			.key(b.key)
			.attr("aria-current", open ? "step" : undefined)
			.children(
				Checkbox(h, {
					key: `tick ${b.key}`,
					checked: b.done,
					ariaLabel: `Done: ${title}`,
					onToggle: () => TodayPageMessage.ToggledDone({ key: b.key, minutes }),
					style: styles.tick,
				}),
				sx(h.div, undefined, styles.blockBody).children(
					sx(h.div, undefined, styles.blockHead).children(
						path && !open
							? sx(h.a, undefined, styles.blockTitle, b.done && styles.blockDone)
									.attr("href", `#/${path}`)
									.children(title)
							: sx(h.h3, undefined, styles.blockTitle, b.done && styles.blockDone).children(title),
						sx(h.span, undefined, ps.small, ps.muted).children(
							`${about} · ${minutes} min${onTheirOwn(level, b) ? " · on their own" : ""}`,
						),
					),
					b === secondMath && !b.done
						? sx(h.p, undefined, ps.small, ps.muted)
								.key("second-math")
								.children("Best at another time of day, not straight after the first.")
						: null,
					prep ? sx(h.p, undefined, ps.small).key("preparation").children(prep) : null,
					open ? NowPart(h, b, name, review, playedIds) : null,
				),
			)
	}
	return sx(h.section, undefined, ps.card, styles.todayCard)
		.attr("aria-labelledby", "today-list")
		.children(
			sx(h.div, undefined, styles.listHead).children(
				sx(h.h2, undefined, styles.title)
					.id("today-list")
					.children(
						off !== undefined
							? "A day off"
							: day.plan.weekend
								? "It's the weekend"
								: "Today's school day",
					),
				off === undefined &&
					sx(h.p, undefined, styles.meta).children(
						Icon(h, "clock", { size: 18 }),
						`About ${duration(minutes)}. ${done} of ${blocks.length} done.`,
					),
			),
			off !== undefined &&
				sx(h.p, undefined, ps.muted).children(
					`${off}. Nothing is due today: this list waits for the next school day.`,
				),
			day.plan.weekend
				? sx(h.p, undefined, ps.muted).children("Rest, or get ahead: this is Monday's list.")
				: null,
			rest.length > 0 &&
				off === undefined &&
				sx(h.p, undefined, ps.muted, styles.hardDay)
					.key("first-week")
					.children(
						"In your first week, this is enough. Starting tomorrow? It will still be here.",
					),
			sx(h.ol, "day-list", styles.dayList).children(blocks.map(row)),
			rest.length > 0 && done === blocks.length && !all
				? Callout(
						h,
						{ tone: "success", style: ps.my3 },
						"That's enough for today. Well done, both of you.",
					)
						.key("enough")
						.attr("role", "note")
				: null,
			rest.length > 0
				? Fold(
						h,
						firstWeek ?? [],
						"the-rest",
						`The rest of a full day, for when you're ready: ${rest.length} more`,
						[sx(h.ol, "day-list", styles.dayList).children(rest.map(row))],
						true,
					)
				: null,
			all
				? Callout(
						h,
						{ tone: "success", style: ps.my3 },
						"That's the whole day. Well done, both of you. Stop here, or carry on if your child is keen.",
					)
						.key("all-done")
						.attr("role", "note")
				: null,
			all && day.more.length > 0
				? sx(h.p, undefined, ps.m0)
						.key("more")
						.children(
							"Next up: ",
							day.more.map((s, i) =>
								h.span
									.key(s.key)
									.children(
										i > 0 ? ", " : null,
										h.a.attr("href", `#/${stepPath(s)}`).children(stepTitle(s, name)),
									),
							),
							".",
						)
				: null,
		)
}

/** Which questions of the year-end check a day in this track asks. */
const READY_ASKS: Readonly<Record<string, string>> = {
	math: "math",
	world: "science and history",
}

function readinessInstructions(step: Step): string {
	const level = step.ready && courseLevel(step.ready)
	const day =
		level && scheduledDay(checkDays(level.guide, level.readiness), `${step.track}/${step.session}`)
	if (day?.independent)
		return `${day.name} is independent work. Give your child the student pages and no hints. Keep the answer guide with you and score the work afterward.`
	const subject = READY_ASKS[step.track] ?? "reading, writing and language"
	return `See what stuck from the whole year. Ask only the ${subject} questions for this day, with one small hint at most. Your answers are kept as you go.`
}

/** Whether there is a Review game now, and if not, why. */
type ReviewNow = "ready" | "done" | "not due" | "off screen" | "none yet"
const NO_REVIEW: Readonly<Record<Exclude<ReviewNow, "ready">, string>> = {
	done: "Review is done for today. A round of math facts finishes this one; then tick the box.",
	"not due":
		"Nothing needs review today, so this is a round of math facts. Old lessons come back here when it's time.",
	"off screen":
		'A round of math facts. Today\'s reviews have no game: they are below, under "When you have ten minutes".',
	"none yet":
		"A round of math facts. There are no old lessons to review yet: they join in here once you've taught a few.",
}

/** The goal in one sentence. The lesson's page has all of it. */
const firstSentence = (text: string): string => /^.+?[.!?](?=\s+[A-Z])/su.exec(text)?.[0] ?? text

/** The open line: what it is for, its buttons and what to have ready. */
function NowPart(h: H, b: Block, name: string, review: ReviewNow, playedIds: ReadonlySet<string>) {
	if (b.kind === "habit" && b.habit.id === "practice" && review !== "ready")
		return [
			h.p.key("text").children(NO_REVIEW[review]),
			sx(h.div, undefined, ps.actions, styles.actions)
				.key("actions")
				.children(pageButton(h, "Math facts", "facts")),
		]
	if (b.kind !== "step") {
		const { path } = line(b, name)
		return [
			h.p.key("text").children(b.kind === "practice" ? b.practice.text : b.habit.text),
			path
				? sx(h.div, undefined, ps.actions, styles.actions)
						.key("actions")
						.children(
							pageButton(h, PAGE_BUTTONS[path] ?? "This week's ideas and books", path),
							path === "review" ? pageButton(h, "Math facts", "facts") : null,
						)
				: null,
		]
	}
	const { step } = b
	const lesson = courseLesson(step.lessonId ?? "")
	if (!lesson)
		return [
			h.p
				.key("text")
				.children(
					step.ready && step.sessions > 1
						? readinessInstructions(step)
						: step.sessions > 1
							? `See what stuck: sitting ${step.session} of ${step.sessions}. "How to run it" says which questions to ask in each sitting, and what you can count from work already done. One small hint at most. What your child misses tells you what to go back to.`
							: "See what stuck. Ask the questions as they are written, with one small hint at most. What your child misses tells you what to go back to.",
				),
			sx(h.div, undefined, ps.actions, styles.actions)
				.key("actions")
				.children(
					pageButton(
						h,
						step.ready ? "Open the year-end check" : "Open the unit check",
						stepPath(step),
						{
							emphasis: "solid",
						},
					),
					step.ready
						? null
						: pageButton(h, "How to run it", `unit/${encodeURIComponent(step.unitId)}?at=check`),
				),
		]
	const needs = needsFor(lesson, name)
	const playedToday = playedIds.has(lesson.id)
	const screens = hasScreens(step)
	return [
		step.session === 1
			? sx(h.p, undefined, styles.objective)
					.key("objective")
					.children(firstSentence(fillText(lesson.objective, name)))
			: null,
		sx(h.div, undefined, ps.actions, styles.actions)
			.key("actions")
			.children(
				Button(h, { tone: "primary" })
					.on("click", page(stepPath(step)))
					.children(step.sessions > 1 ? `Teach day ${step.session}` : "Open today's lesson"),
				// One button leads; the others are there, quietly, for a parent who knows the lesson.
				step.session === 1 && prepOf(lesson)
					? pageButton(h, "Get ready first", `${lessonPath(lesson.id)}?at=prep`, {
							emphasis: "ghost",
						})
					: null,
				screens
					? Button(h, { tone: "primary", emphasis: "ghost" })
							.on("click", page(`${lessonPath(lesson.id)}/play`))
							.children(
								sx(h.span, undefined, styles.btnIcon).children(Icon(h, "play", { size: 16 })),
								playedToday ? "Play the screen part again" : "Start the screen part",
							)
					: null,
			),
		playedToday
			? sx(h.p, undefined, ps.m0)
					.key("played")
					.children("The screen part is done for today. Tick the box when you've taught the rest.")
			: null,
		sx(h.p, undefined, ps.small, ps.muted)
			.key("needs")
			.children(
				needs.length > 0 ? `Have ready: ${needs.join("; ")}.` : "Nothing special to get ready.",
			),
	]
}

interface Soon {
	readonly step: Step
	readonly lesson: CourseLesson
	readonly things: readonly string[]
	readonly start: string | null
}

const SoonList = (h: H, find: readonly Soon[], name: string) =>
	find.length === 0
		? null
		: sx(h.ul, "tonight-soon", ps.stack).children(
				find.map(({ step, lesson, things, start }) =>
					h.li
						.key(step.key)
						.children(
							h.a
								.attr("href", `#/${lessonPath(lesson.id)}?at=prep`)
								.children(fillText(lesson.title, name)),
							start ? h.strong.children(` ${start}`) : null,
							things.length > 0
								? sx(h.span, undefined, ps.small, ps.muted).children(` ${things.join("; ")}.`)
								: null,
						),
				),
			)

/**
 * This evening's ten minutes: the parent's own page for a unit that starts next, what each lesson of the
 * next school day needs on the table, and what to look for in time for the days after it.
 */
function Tonight(
	h: H,
	day: SchoolDay,
	name: string,
	opened: readonly string[],
	firstWeek: boolean,
) {
	const wanted = (steps: readonly Step[]) => (firstWeek ? steps.filter(inFirstTracks) : steps)
	const next = wanted(day.next.steps)
	const units = day.tonight
		.filter((id) => !firstWeek || next.some((step) => step.unitId === id))
		.flatMap((id) => courseUnit(id) ?? [])
	const lessonsOf = (steps: readonly Step[]) =>
		steps.flatMap((step) => {
			const lesson = courseLesson(step.lessonId ?? "")
			return lesson ? [{ step, lesson }] : []
		})
	const find = lessonsOf(wanted(day.soon)).flatMap(({ step, lesson }) => {
		const things = step.session === 1 ? findAhead(lesson, name) : []
		const start = step.session === 1 ? advancePrep(lesson) : null
		return things.length > 0 || start ? [{ step, lesson, things, start }] : []
	})
	if (units.length === 0 && next.length === 0 && find.length === 0) return null
	return sx(h.section, "tonight", ps.card, styles.tonight)
		.attr("aria-labelledby", "tonight-title")
		.children(
			sx(h.h2, undefined, ps.subTitle, styles.alsoTitle)
				.id("tonight-title")
				.children("Tonight, for you"),
			units.length > 0
				? sx(h.p, undefined, ps.m0)
						.key("new-unit")
						.children(
							`${units.length === 1 ? "A new unit starts" : "New units start"} next time. Five minutes with "Learn it yourself first" and you'll know the subject before your child asks.`,
						)
				: null,
			units.length > 0
				? sx(h.div, undefined, ps.actions, styles.actions)
						.key("units")
						.children(
							...units.map((u) =>
								pageButton(
									h,
									fillText(u.title, name),
									`unit/${encodeURIComponent(u.id)}?at=learn`,
								).key(u.id),
							),
						)
				: null,
			next.length > 0
				? sx(h.p, undefined, ps.m0)
						.key("next-day")
						.children(
							`For ${WEEKDAYS[weekdayOf(day.next.day)]}: read what comes first in each new lesson, and put its things on the table.`,
						)
				: null,
			sx(h.ul, undefined, ps.stack)
				.key("next")
				.children(
					...next.map((step) => {
						const lesson = courseLesson(step.lessonId ?? "")
						const needs = lesson ? needsFor(lesson, name) : []
						const prep =
							lesson && step.session === 1
								? (advancePrep(lesson) ??
									(startsEarly(lesson).night ? "Some of it is for tonight. Open it now." : null))
								: null
						return h.li
							.key(step.key)
							.children(
								h.a
									.attr(
										"href",
										`#/${lesson && step.session === 1 ? `${lessonPath(lesson.id)}?at=prep` : stepPath(step)}`,
									)
									.children(stepTitle(step, name)),
								prep ? h.strong.children(` ${prep}`) : null,
								sx(h.span, undefined, ps.small, ps.muted).children(
									!lesson
										? " Open it to see how it goes and what to have out."
										: step.session > 1
											? " Keep out the things from last time."
											: needs.length > 0
												? ` Have ready: ${needs.join("; ")}.`
												: " Nothing special to get ready.",
								),
							)
					}),
				),
			// What has to be started days ahead can't wait behind a closed line.
			SoonList(
				h,
				find.filter((f) => f.start !== null),
				name,
			),
			find.some((f) => f.start === null)
				? Fold(
						h,
						opened,
						"soon",
						"In the days after that: things to look for now",
						[
							SoonList(
								h,
								find.filter((f) => f.start === null),
								name,
							),
						],
						true,
					)
				: null,
		)
}

const WEEKDAYS = [
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
	"Sunday",
] as const

/** Reviews due today, the 1-tap Review game, and what was moved to tomorrow. */
function Reviews(
	h: H,
	{ due, postponed }: ReturnType<typeof dueWithCredit>,
	game: boolean,
	name: string,
) {
	if (due.length === 0) return null
	return [
		sx(h.h3, undefined, ps.subTitle).key("reviews-title").children("Reviews due"),
		h.p.key("due").children(
			`${due.length} ${due.length === 1 ? "lesson is" : "lessons are"} due: `,
			due.map((d, i) =>
				h.span
					.key(d.skill_id)
					.children(
						i > 0 ? ", " : null,
						h.a
							.attr("href", lessonHref(d.skill_id))
							.children(fillText(COURSE.lessons.get(d.skill_id)?.title ?? d.skill_id, name)),
						d.reteach
							? sx(h.span, undefined, ps.small, ps.muted).children(" (re-teach first)")
							: null,
					),
			),
			".",
		),
		game
			? Button(h, { tone: "primary", emphasis: "soft", size: "lg" })
					.key("review-game")
					.on("click", page("review"))
					.children(h.span.attr("aria-hidden", "true").children("🔁"), " Review game")
			: small(h, "These are reviewed off screen: open each lesson and try its check together.").key(
					"off-screen-reviews",
				),
		small(
			h,
			`${game ? "Did one without the screen? Tap" : "Then tap"} how it went, on its page, and it comes back when it's time.`,
		).key("mark-review"),
		postponed.length > 0 ? small(h, "The others can wait.").key("postponed") : null,
	]
}

/** "Come back to it" from lessons finished one to three days ago (docs/socratic-teaching.md section 6). */
function AskAgainList(h: H, items: ReadonlyArray<AskAgain>, name: string) {
	if (items.length === 0) return null
	return [
		sx(h.h3, undefined, ps.subTitle)
			.key("ask-again-title")
			.id("ask-again-title")
			.children("Ask again today"),
		small(
			h,
			"Out of the blue, with no warm-up. A skill your child can show again days later is really theirs.",
		).key("ask-again-why"),
		sx(h.ul, "ask-again-list")
			.key("ask-again-list")
			.attr("aria-labelledby", "ask-again-title")
			.children(
				items.map((a) =>
					h.li
						.key(a.lesson.id)
						.children(
							h.a.attr("href", lessonHref(a.lesson.id)).children(fillText(a.lesson.title, name)),
							" ",
							sx(h.span, undefined, ps.small, ps.muted).children(`(${AGO[a.daysAgo] ?? ""})`),
							sx(h.p, undefined, ps.m0).children(a.text),
						),
				),
			),
	]
}

/** The optional computing lessons: offered any time, never counted as behind. */
function ExtrasCard(h: H, extras: ExtrasSummary, name: string) {
	if (extras.lessons.length === 0) return null
	const { next, tried, lessons } = extras
	return sx(h.section, "extras-card", ps.card, styles.extras)
		.attr("aria-labelledby", "extras-title")
		.children(
			sx(h.h2, undefined, ps.subTitle)
				.id("extras-title")
				.children(
					`${COMPUTING_TITLE} `,
					Badge(h, { tone: "success", pill: true, style: styles.extra }).children(EXTRA_LABEL),
				),
			h.p.children(
				"Optional lessons on step-by-step instructions, finding mistakes and how computers learn. Do them whenever your child is keen.",
			),
			small(h, `${tried} of ${lessons.length} tried.`),
			sx(h.div, undefined, ps.actions).children(
				next
					? pageButton(
							h,
							`${tried > 0 ? "Next extra" : "Try one"}: ${fillText(next.title, name)}`,
							lessonPath(next.id),
						)
					: null,
				h.a
					.attr("href", `#/search?q=${encodeURIComponent(COMPUTING_QUERY)}`)
					.children("See them all"),
			),
		)
}

/** The page, ready to mount; it runs no Commands of its own, and the host provides the AtomRegistry. */
export const TodayPage = TodayPageNoDeps
