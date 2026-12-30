/**
 * School records: the days and hours of the school year by subject, what was taught, how the checks went, and
 * everything the family marked done, ready to print for a state that asks or a school the child is joining.
 * It comes from the log that ticking Today keeps (engine/log.ts); a family adds what else they did here.
 */
import {
	entryName as nameOfEntry,
	hoursOf,
	isDay,
	LEVEL_IDS,
	LEVEL_NAMES,
	MOST_MINUTES,
	recorded,
	schoolYearOf,
	SUBJECT_IDS,
	SUBJECT_NAMES,
	subjectOf,
	YEAR_DAYS,
	yearEndSitting,
	type LogEntry,
	type SubjectId,
} from "@playhouse/curriculum"
import { KEEP_OUT } from "@playhouse/family/api"
import { Button } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { FormField, Input, Select } from "@playhouse/uicontext/FormControls"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { Table } from "@playhouse/uicontext/Table"
import * as stylex from "@stylexjs/stylex"
import { Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { COURSE, courseLesson, courseUnit } from "../../course/data"
import { fillText } from "../../course/personalize"
import { MASTERY_LABEL, dayOf } from "../../engine/mastery"
import { STATUS_LABEL } from "../../engine/progress"
import { masteryMap } from "../../parent/plan"
import { daysOf, duration, strandOfId } from "../../parent/year"
import { Attempts, Log, ProgressNotes, Settings, ToggleLog } from "../atoms"
import { sx } from "../sx"
import { checkRows, checkDates } from "./checks"

const months = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
] as const

const Draft = Schema.Struct({
	/** A day in the school year on show, when it isn't this one. */
	yearOf: Schema.NullOr(Schema.String),
	firstMonth: Schema.Finite,
	title: Schema.String,
	subject: Schema.Literals(SUBJECT_IDS),
	minutes: Schema.String,
	day: Schema.String,
	/** Why the thing typed in wasn't added. */
	problem: Schema.NullOr(Schema.String),
	/** What was just taken off, so it can be put back. */
	removed: Schema.NullOr(
		Schema.Struct({
			day: Schema.String,
			key: Schema.String,
			minutes: Schema.Finite,
			title: Schema.optional(Schema.String),
			subject: Schema.optional(Schema.Literals(SUBJECT_IDS)),
		}),
	),
})

export const RecordsPageMessage = UiSchema.TaggedEnum({
	PickedMonth: { month: Schema.Finite },
	PickedYear: { from: Schema.String },
	ChangedTitle: { value: Schema.String },
	PickedSubject: { value: Schema.Literals(SUBJECT_IDS) },
	ChangedMinutes: { value: Schema.String },
	ChangedDay: { value: Schema.String },
	SubmittedAdd: {},
	ClickedRemove: { day: Schema.String, key: Schema.String },
	ClickedPutBack: {},
	ClickedPrint: {},
})

/** Opens the browser's own print window for the page. */
export class PrintPage extends Command.Service<PrintPage>()("records/PrintPage") {
	static readonly layer = this.toLayer(Effect.succeed(() => Effect.sync(() => window.print())))
}

const PRINT = "@media print"

const styles = stylex.create({
	noPrint: { display: { default: null, [PRINT]: "none" } },
	onlyPrint: { display: { default: "none", [PRINT]: "block" }, marginBlock: 8 },
	printDays: {
		display: { default: "none", [PRINT]: "table" },
		width: "100%",
		borderCollapse: "collapse",
		fontSize: "10pt",
		lineHeight: 1.3,
	},
	printDay: { breakInside: "avoid" },
	printCell: {
		textAlign: "start",
		verticalAlign: "top",
		paddingBlock: 5,
		paddingInline: 4,
		borderBottomWidth: 1,
		borderBottomStyle: "solid",
		borderBottomColor: "#ccc",
	},
	printList: { whiteSpace: "pre-line", overflowWrap: "anywhere" },
	printDate: { whiteSpace: "nowrap" },
	newPage: { breakBefore: { default: null, [PRINT]: "page" } },
	year: { maxWidth: 220, marginBlock: 12 },
	numbers: { display: "flex", flexWrap: "wrap", columnGap: 40, rowGap: 12, marginBlock: 16 },
	number: { fontSize: "1.625rem", fontWeight: 600, display: "block", lineHeight: 1.2 },
	form: {
		display: "grid",
		gridTemplateColumns: { default: "2fr 1fr 1fr 1fr", "@media (max-width: 720px)": "1fr" },
		gap: 12,
		alignItems: "end",
		marginBottom: 12,
	},
})

/** "Grade 1, Grade 5 and Grade 6" */
const inWords = (names: readonly string[]): string =>
	names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`

/** What a log entry was, in words. */
export const entryName = (e: LogEntry, name = ""): string =>
	fillText(nameOfEntry(e, COURSE.lessons, COURSE.units), name)

const isSubject = (value: string): value is SubjectId =>
	(SUBJECT_IDS as readonly string[]).includes(value)

export const RecordsPageNoDeps = Html.component({
	name: "RecordsPage",
	props: Schema.Struct({ today: Schema.String }),
	model: Draft,
	message: RecordsPageMessage,
	reads: { settings: Settings, attempts: Attempts, log: Log, progress: ProgressNotes },
}).make({
	init: ($) => ({
		yearOf: null,
		firstMonth: 7,
		title: "",
		subject: "other" as const,
		minutes: "60",
		day: $.props.today,
		problem: null,
		removed: null,
	}),
	update: {
		PickedMonth: ($, { month }) => $.evolve({ firstMonth: month }),
		PickedYear: ($, { from }) => $.evolve({ yearOf: from }),
		ChangedTitle: ($, { value }) => $.evolve({ title: value, problem: null }),
		PickedSubject: ($, { value }) => $.evolve({ subject: value }),
		ChangedMinutes: ($, { value }) => $.evolve({ minutes: value, problem: null }),
		ChangedDay: ($, { value }) => $.evolve({ day: value, problem: null }),
		SubmittedAdd: ($) => {
			const { title, subject, day } = $.model
			const minutes = Math.round(Number($.model.minutes))
			const not = (problem: string) => $.evolve({ problem })
			if (!title.trim()) return not("Say what you did first.")
			if (!(minutes > 0 && minutes <= MOST_MINUTES))
				return not(`Say how many minutes it took, from 1 to ${MOST_MINUTES}.`)
			if (!isDay(day) || day > $.props.today) return not("Pick the day it happened, up to today.")
			const key = `other:${title.trim().toLowerCase()}`
			// The same thing twice on one day is one thing.
			if ($.reads.log.some((e) => e.day === day && e.key === key))
				return not("That's in the record for that day already.")
			return $.evolve({ title: "", yearOf: day, problem: null }).run(
				ToggleLog.set({ day, key, minutes, title: title.trim(), subject }),
			)
		},
		ClickedRemove: ($, { day, key }) => {
			const entry = $.reads.log.find((e) => e.day === day && e.key === key)
			if (!entry) return $
			const { minutes, title, subject } = entry
			return $.evolve({ removed: { day, key, minutes, title, subject } }).run(
				ToggleLog.set({ day, key, minutes: 0 }),
			)
		},
		ClickedPutBack: ($) => {
			const { removed } = $.model
			if (removed === null) return $
			const back = $.evolve({ removed: null, yearOf: removed.day })
			// ticked again meanwhile, here or on another device
			return $.reads.log.some((e) => e.day === removed.day && e.key === removed.key)
				? back
				: back.run(ToggleLog.set(removed))
		},
		ClickedPrint: ($) => $.run(PrintPage.make()),
	},
	view: (h, model) => {
		const { settings, attempts, progress } = h.reads
		const log = recorded(h.reads.log)
		// Parents may have replaced this entry here or in another tab.
		const { removed } = model
		const canRestore =
			removed !== null && !log.some((e) => e.day === removed.day && e.key === removed.key)
		const name = settings.name.trim()
		const year = schoolYearOf(model.yearOf ?? h.props.today, model.firstMonth)
		// Every school year with something in it, and this one: the record of the whole journey.
		const years = [
			...new Map(
				[h.props.today, year.from, ...log.map((e) => e.day), ...checkDates(progress.entries)].map(
					(day) => {
						const y = schoolYearOf(day, model.firstMonth)
						return [y.from, y] as const
					},
				),
			).values(),
		].sort((a, b) => (a.from < b.from ? 1 : -1))
		const mine = log.filter((e) => e.day >= year.from && e.day <= year.to)
		const hours = hoursOf(mine, year.from, year.to, strandOfId)
		let mixedMinutes = 0
		const checkedLevels = new Set<string>()
		// A check records a level even when no individual question was marked.
		// Only lessons count toward the number taught.
		const units = new Map<string, Set<string>>()
		for (const e of mine) {
			const [id, part] = e.key.split(":")
			if (!id) continue
			const lesson = courseLesson(id)
			if (lesson) {
				units.set(lesson.unitId, (units.get(lesson.unitId) ?? new Set()).add(lesson.id))
				continue
			}
			const ready = yearEndSitting(e.key)
			if (ready) checkedLevels.add(ready.level)
			const unit = part?.startsWith("check") && courseUnit(id)
			if (unit) {
				checkedLevels.add(unit.level)
				if (!e.subject && !strandOfId(id)) mixedMinutes += e.minutes
			}
		}
		const marked = new Set(log.filter((e) => e.day <= year.to).map((e) => e.key))
		const throughYear = attempts.filter((a) => dayOf(a.timestamp) <= year.to)
		const taught = [...units].flatMap(([id, lessons]) => {
			const unit = courseUnit(id)
			if (!unit) return []
			const mastery = masteryMap(unit.lessons, throughYear)
			const secure = unit.lessons.filter(
				(l) => lessons.has(l.id) && mastery.get(l.id) === "secure",
			).length
			// A lesson of several days is done on its last.
			const done = unit.lessons.filter((l) => {
				const days = daysOf(l, marked)
				return lessons.has(l.id) && days.done === days.of
			}).length
			const subjects = new Set(
				[...lessons].map((key) => subjectOf({ day: "", key, minutes: 0 }, strandOfId)),
			)
			return [
				{
					id,
					unit,
					lessons: done,
					secure,
					subjects: [...subjects].map((s) => SUBJECT_NAMES[s]).join(", "),
				},
			]
		})
		// What they were taught that year, not what they are taught now.
		const checks = checkRows(progress.entries, year.from, year.to)
		const grades = LEVEL_IDS.filter(
			(id) =>
				checkedLevels.has(id) ||
				taught.some((t) => t.unit.level === id) ||
				checks.some((c) => c.level === id),
		)
		const levels = grades.map((id) => LEVEL_NAMES[id])
		const onlyPreK = grades.length > 0 && grades.every((id) => id === "k1" || id === "k2")
		const reportTitle = `${name ? `${name}, ` : ""}${inWords(levels) || (mine.length ? "Home study" : LEVEL_NAMES[settings.current.level])}. School year ${year.name}. ${months[model.firstMonth - 1]} through ${months[(model.firstMonth + 10) % 12]}.`
		const when = (day: string) =>
			new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
				month: "short",
				day: "numeric",
				year: "numeric",
			})
		// The screen table mounts only visible rows above 200 entries. Printing
		// that viewport would silently drop most of a school year. Group the
		// complete log by date so a day's activities stay together on paper.
		const daily = new Map<string, { minutes: number; lines: string[] }>()
		if (mine.length > 200) {
			for (const entry of [...mine].reverse()) {
				const day = daily.get(entry.day) ?? { minutes: 0, lines: [] }
				day.minutes += entry.minutes
				day.lines.push(
					`${entryName(entry, name)} · ${SUBJECT_NAMES[subjectOf(entry, strandOfId)]} · ${entry.minutes} min`,
				)
				daily.set(entry.day, day)
			}
		}
		return sx(h.div, undefined, ps.page).children(
			PageHeader(h, {
				title: "School records",
				description: reportTitle,
				actions: Button(h, { tone: "neutral", emphasis: "soft", style: styles.noPrint })
					.on("click", RecordsPageMessage.ClickedPrint())
					.children("Print or save as PDF"),
			}),
			sx(h.div, undefined, styles.year, styles.noPrint)
				.key("report-month")
				.children(
					FormField(h, { id: "record-start", label: "Report starts in" }, (attrs) =>
						Select(h)
							.attrs(attrs)
							.value(String(model.firstMonth))
							.on("change", ({ value }) => RecordsPageMessage.PickedMonth({ month: Number(value) }))
							.children(
								months.map((name, i) =>
									h.option
										.key(name)
										.attr("value", String(i + 1))
										.children(name),
								),
							),
					),
				),
			years.length > 1
				? sx(h.div, undefined, styles.year, styles.noPrint)
						.key("year")
						.children(
							FormField(h, { id: "record-year", label: "School year" }, (attrs) =>
								Select(h)
									.attrs(attrs)
									.value(year.from)
									.on("change", ({ value }) => RecordsPageMessage.PickedYear({ from: value }))
									.children(
										years.map((y) => h.option.key(y.from).attr("value", y.from).children(y.name)),
									),
							),
						)
				: null,
			sx(h.div, undefined, styles.onlyPrint).children(
				h.p("Child's full name: ______________________________"),
				h.p(
					`Taught at home with Playhouse, a full course for each grade. ${
						onlyPreK
							? "It follows New York State's Prekindergarten Learning Standards."
							: "Math and English follow the Common Core State Standards, science the Next Generation Science Standards, and history and social studies the C3 Framework."
					} This record was kept by the family. Printed ${new Date(`${h.props.today}T12:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}.`,
				),
			),
			sx(h.div, undefined, styles.numbers).children(
				h.div
					.key("days")
					.children(
						sx(h.b, undefined, styles.number).children(String(hours.days)),
						`${hours.days === 1 ? "day" : "days"} of ${YEAR_DAYS}`,
					),
				h.div
					.key("hours")
					.children(sx(h.b, undefined, styles.number).children(duration(hours.minutes))),
			),
			sx(h.p, undefined, ps.small, ps.muted, styles.noPrint).children(
				"Mark lessons done to add them here. The starting month applies only to this report. Your saved dates and progress stay the same. The 180 days shown are a guide. Check local requirements. See ",
				h.a.attr("href", "#/help?at=help-law").children("how to find your state's rules"),
				". Is your child joining a school? ",
				h.a.attr("href", "#/help?at=help-school").children("What to print and bring"),
				".",
			),
			sx(h.h2, undefined, ps.sectionTitle).children("Hours by subject"),
			Table(h, {
				label: "Hours by subject",
				empty: "Nothing marked done yet this school year.",
				density: "compact",
				rows: SUBJECT_IDS.filter((s) => hours.bySubject[s] > 0),
				rowKey: (s) => s,
				columns: [
					{ key: "subject", heading: "Subject", rowHeader: true, cell: (s) => SUBJECT_NAMES[s] },
					{
						key: "time",
						heading: "Time",
						numeric: true,
						cell: (s) => duration(hours.bySubject[s]),
					},
				],
			}),
			mixedMinutes > 0
				? sx(h.p, undefined, ps.muted).children(
						`Other includes ${duration(mixedMinutes)} for unit checks covering more than one subject. Each check counts once.`,
					)
				: null,
			sx(h.h2, undefined, ps.sectionTitle).children("What was taught"),
			Table(h, {
				label: "What was taught",
				empty: "Units show here once a lesson in them is marked done.",
				density: "compact",
				rows: taught,
				rowKey: (r) => r.id,
				columns: [
					{
						key: "unit",
						heading: "Unit",
						rowHeader: true,
						cell: (r) => fillText(r.unit.title, name),
					},
					{
						key: "subject",
						heading: "Subject",
						optional: true,
						cell: (r) => r.subjects,
					},
					{
						key: "lessons",
						heading: "Lessons",
						numeric: true,
						cell: (r) => `${r.lessons} of ${r.unit.lessons.length}`,
					},
					{
						key: "secure",
						heading: MASTERY_LABEL.secure,
						numeric: true,
						cell: (r) => String(r.secure),
					},
				],
			}),
			taught.length > 0 &&
				sx(h.p, undefined, ps.small, ps.muted).children(
					"Secure means the child did it without help, on more than one day.",
				),
			sx(h.h2, undefined, ps.sectionTitle).children("How the checks went"),
			// said in a line of its own: inside the table, wider than a phone, it was cut off
			checks.length === 0 &&
				sx(h.p, undefined, ps.muted)
					.key("no-checks")
					.children("Unit checks and the year-end check show here once you mark their questions."),
			checks.length > 0 &&
				Table(h, {
					label: "How the checks went",
					density: "compact",
					empty: "No checks marked yet.",
					rows: checks,
					rowKey: (r) => r.id,
					columns: [
						{
							key: "check",
							heading: "Check",
							rowHeader: true,
							cell: (r) =>
								r.unit === null
									? `${LEVEL_NAMES[r.level]}, year-end check: ${SUBJECT_NAMES[r.subject]}`
									: `${LEVEL_NAMES[r.level]}, ${fillText(r.unit, name)} · ${SUBJECT_NAMES[r.subject]}`,
						},
						...(["got-it", "emerging", "not-yet"] as const).map((status) => ({
							key: status,
							heading: STATUS_LABEL[status],
							numeric: true,
							cell: (r: (typeof checks)[number]) => String(r.counts[status]),
						})),
						{
							key: "marked",
							heading: "Asked",
							numeric: true,
							optional: true,
							cell: (r) => {
								const asked = r.counts["got-it"] + r.counts.emerging + r.counts["not-yet"]
								return r.of === 0 ? String(asked) : `${asked} of ${r.of}`
							},
						},
					],
				}),
			checks.length > 0 &&
				sx(h.p, undefined, ps.small, ps.muted).children(
					"The number of questions, marked at home by the grown-up who teaches. The latest answer this school year counts.",
				),
			sx(h.div, undefined, styles.noPrint).children(
				sx(h.h2, undefined, ps.sectionTitle).children("Add something you did"),
				sx(h.form, undefined, styles.form)
					.on("submit", RecordsPageMessage.SubmittedAdd())
					.children(
						FormField(h, { id: "record-title", label: "What", description: KEEP_OUT }, (attrs) =>
							Input(h)
								.attrs({ ...attrs, maxlength: "120", placeholder: "A trip to the museum" })
								.value(model.title)
								.on("input", ({ value }) => RecordsPageMessage.ChangedTitle({ value })),
						),
						FormField(h, { id: "record-subject", label: "Subject" }, (attrs) =>
							Select(h)
								.attrs(attrs)
								.value(model.subject)
								.on("change", ({ value }) =>
									isSubject(value) ? RecordsPageMessage.PickedSubject({ value }) : undefined,
								)
								.children(
									SUBJECT_IDS.map((s) =>
										h.option.key(s).attr("value", s).children(SUBJECT_NAMES[s]),
									),
								),
						),
						FormField(h, { id: "record-minutes", label: "Minutes" }, (attrs) =>
							Input(h)
								.attrs({ ...attrs, type: "number", min: "1", max: "960" })
								.value(model.minutes)
								.on("input", ({ value }) => RecordsPageMessage.ChangedMinutes({ value })),
						),
						FormField(h, { id: "record-day", label: "Day" }, (attrs) =>
							Input(h)
								.attrs({ ...attrs, type: "date", max: h.props.today })
								.value(model.day)
								.on("input", ({ value }) => RecordsPageMessage.ChangedDay({ value })),
						),
						Button(h, { tone: "primary", type: "submit" }).children("Add"),
					),
				model.problem !== null && Callout(h, { tone: "warning" }, model.problem),
			),
			sx(h.h2, undefined, ps.sectionTitle, styles.newPage).children("Day by day"),
			sx(h.p, undefined, styles.onlyPrint).children(reportTitle),
			canRestore &&
				sx(h.div, undefined, styles.noPrint)
					.key("removed")
					.children(
						Callout(h, { tone: "info" }, [
							`Took ${entryName(removed, name)} off ${when(removed.day)}. `,
							Button(h, { size: "sm" })
								.on("click", RecordsPageMessage.ClickedPutBack())
								.children("Put it back"),
						]),
					),
			daily.size > 0 &&
				sx(h.table, undefined, styles.printDays)
					.attr("aria-label", "Day by day")
					.children(
						h.thead.children(
							h.tr.children(
								["Day", "Activities", "Total minutes"].map((label) =>
									sx(h.th, undefined, styles.printCell)
										.key(label)
										.attr("scope", "col")
										.children(label),
								),
							),
						),
						h.tbody.children(
							[...daily].map(([date, day]) =>
								sx(h.tr, undefined, styles.printDay)
									.key(date)
									.children(
										sx(h.th, undefined, styles.printCell, styles.printDate)
											.attr("scope", "row")
											.children(when(date)),
										sx(h.td, undefined, styles.printCell, styles.printList).children(
											day.lines.join("\n"),
										),
										sx(h.td, undefined, styles.printCell).children(String(day.minutes)),
									),
							),
						),
					),
			sx(h.div, undefined, daily.size > 0 && styles.noPrint).children(
				Table(h, {
					label: "Day by day",
					empty: "Nothing yet.",
					density: "compact",
					rows: [...mine].reverse(),
					rowKey: (e) => `${e.day} ${e.key}`,
					columns: [
						{ key: "day", heading: "Day", nowrap: true, cell: (e) => when(e.day) },
						{ key: "what", heading: "What", rowHeader: true, cell: (e) => entryName(e, name) },
						{
							key: "subject",
							heading: "Subject",
							optional: true,
							cell: (e) => SUBJECT_NAMES[subjectOf(e, strandOfId)],
						},
						{ key: "minutes", heading: "Minutes", numeric: true, cell: (e) => String(e.minutes) },
						{
							key: "remove",
							heading: "",
							style: styles.noPrint,
							cell: (e) =>
								Button(h, { tone: "neutral", emphasis: "ghost", size: "sm" })
									.attr("aria-label", `Remove ${entryName(e, name)}, ${when(e.day)}`)
									.on("click", RecordsPageMessage.ClickedRemove({ day: e.day, key: e.key }))
									.children("Remove"),
						},
					],
				}),
			),
		)
	},
})

export const RecordsPage = RecordsPageNoDeps.pipe(Component.provide(PrintPage.layer))
