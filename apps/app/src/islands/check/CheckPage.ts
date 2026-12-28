/**
 * A check for understanding in Effect UI (`#/check/<level>[/<unit>[/<week>]]`): a week's checks, a
 * unit's end-of-unit check or a level's readiness check. For each item the grown-up taps Not yet,
 * Getting there or Got it; what they tap is saved in the shared check notes (this device only),
 * and the next step or the stretch shows under it.
 *
 * The check notes come through the shared atom, and a tap writes them back through it
 * (state/atoms.ts recordCheckAtom). The page itself only remembers which days were marked on it.
 */
import { LEVEL_IDS, type CheckItem } from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import { ToggleGroup } from "@playhouse/uicontext/ToggleGroup"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseLevel, SINGLE_FILE } from "../../course/data"
import { personalize } from "../../course/personalize"
import { findLevel, findUnit } from "../../data"
import {
	checkKey,
	STATUS_LABEL,
	STATUS_ORDER,
	type CheckPlace,
	type Status,
} from "../../engine/progress"
import { checkAnchor } from "../../parent/checkPractice"
import { checkDays, itemNumber, scheduledDay } from "../../parent/checkDays"
import { ProgressNotes, RecordCheck, Settings } from "../atoms"
import { NotFoundView } from "../course/NotFoundPage"
import { Crumbs } from "../shared/Crumbs"
import { Inline, inWords } from "../shared/Markdown"
import { SlowNotes } from "../shared/SlowNotes"
import { CheckGuide, Codes } from "../shared/TeachersEdition"
import { sx } from "../sx"

export const CheckPageProps = Schema.Struct({
	level: Schema.Literals(LEVEL_IDS),
	/** The unit's number, or null for the level's readiness check. */
	unit: Schema.NullOr(Schema.Finite),
	/** The week in the unit, or null for the unit's own check. */
	week: Schema.NullOr(Schema.Finite),
	sitting: Schema.optionalKey(Schema.String),
	at: Schema.optionalKey(Schema.String),
})

type CheckPageProps = typeof CheckPageProps.Type

function daySummary(marks: readonly (Status | undefined)[], independent: boolean) {
	const counts = { "not-yet": 0, emerging: 0, "got-it": 0 }
	let left = 0
	for (const mark of marks) {
		if (mark === undefined) left++
		else counts[mark]++
	}
	const mode = independent ? "Independent" : "Together"
	const remaining = left === 0 ? "All marked" : `${left} of ${marks.length} unmarked`
	return [
		mode,
		remaining,
		...STATUS_ORDER.filter((status) => counts[status] > 0).map(
			(status) => `${STATUS_LABEL[status]} ${counts[status]}`,
		),
	].join(" · ")
}

const StatusSchema = Schema.Literals(STATUS_ORDER)

export const CheckPageMessage = UiSchema.TaggedEnum({
	ClickedPage: { path: Schema.String },
	ChoseStatus: { item: Schema.String, status: StatusSchema },
})

type CheckPageMessage = typeof CheckPageMessage.Type

/** Events for the host: open another page of the app. */
export const CheckPageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

const styles = stylex.create({
	head: { marginBottom: 14 },
	list: { display: "grid", gap: 10, listStyle: "none", padding: 0, margin: 0 },
	/** A check item: a card with a thick left edge in the colour of its answer. */
	item: { borderLeftWidth: 6 },
	"not-yet": { borderLeftColor: "#f2c48d" },
	emerging: { borderLeftColor: "#a9d6f5" },
	"got-it": { borderLeftColor: "#8fd1a4" },
	guide: { marginBottom: 14 },
	day: { cursor: "pointer", fontWeight: 700, paddingBlock: 8 },
	answers: { marginTop: 10, marginInline: 0, marginBottom: 6 },
	nextStep: {
		whiteSpace: "pre-line",
		backgroundColor: "var(--secondary)",
		borderRadius: 12,
		paddingBlock: 8,
		paddingInline: 12,
		marginBlock: 6,
		marginInline: 0,
	},
})

/** Where the check is, its items, its title and the page to go back to; null when the place isn't there. */
export function checkOf(props: CheckPageProps) {
	const level = findLevel(props.level)
	if (!level) return null
	const unit = props.unit ? findUnit(props.level, props.unit) : undefined
	if (props.unit && !unit) return null
	const week = unit && props.week ? unit.weeks.find((w) => w.inUnit === props.week) : undefined
	if (props.week && !week) return null
	const place: CheckPlace = { level: level.id, unit: unit?.number ?? 0, week: week?.inUnit ?? 0 }
	const items: CheckItem[] = week ? week.checks : unit ? unit.assessment : level.readiness
	const title = week
		? `Week ${week.inUnit} check: Unit ${unit!.number}`
		: unit
			? `Unit ${unit.number} check: ${unit.title}`
			: `${level.name}: the year-end check`
	const back = week
		? `practice/level/${level.id}/unit/${unit!.number}/week/${week.inUnit}`
		: unit
			? `unit/${encodeURIComponent(unit.id)}`
			: `practice/level/${level.id}`
	return { level, unit, place, items, title, back }
}

/** The days a year-end check is spread over; none for a week's or a unit's. */
function daysOf({ level, unit, items }: NonNullable<ReturnType<typeof checkOf>>) {
	const course = courseLevel(level.id)
	return unit || !course ? [] : checkDays(course.guide, items)
}

const isStatus = (value: string | undefined): value is Status =>
	(STATUS_ORDER as ReadonlyArray<string>).includes(value ?? "")

export const CheckPage = Html.component({
	name: "CheckPage",
	props: CheckPageProps,
	/** The days with something marked on this visit: they stay open, so the next step can be read. */
	model: Schema.Struct({ marked: Schema.Array(Schema.String) }),
	message: CheckPageMessage,
	events: CheckPageEvents,
	reads: { progress: ProgressNotes, settings: Settings },
}).make({
	init: () => ({ marked: [] }),
	update: {
		ClickedPage: ($, { path }) => $.emit(CheckPageEvents.RequestedPage({ path })),
		ChoseStatus: ($, { item: id, status }) => {
			const check = checkOf($.props)
			const item = check?.items.find((i) => i.id === id)
			if (!check || !item) return $
			const day = daysOf(check).find((d) => d.items.includes(item))?.name
			const { marked } = $.model
			return $.set({
				marked: day === undefined || marked.includes(day) ? marked : [...marked, day],
			}).run(RecordCheck.set({ place: check.place, item, status }))
		},
	},
	view: (h, model) => {
		const check = checkOf(h.props)
		if (!check) return NotFoundView(h, CheckPageMessage.ClickedPage({ path: "" }))
		const { level, unit, place, items, title, back } = check
		const progress = h.reads.progress
		// A unit's check is a day of the course; a week's belongs to the practice games.
		const ofUnit = unit !== undefined && place.week === 0
		const crumbs: Array<[string, string]> = ofUnit
			? [
					["All lessons", "library"],
					[level.name, `level/${level.id}`],
				]
			: [
					["Practice games", "practice"],
					[level.name, `practice/level/${level.id}`],
				]
		if (unit)
			crumbs.push([
				`Unit ${unit.number}`,
				ofUnit ? back : `practice/level/${level.id}/unit/${unit.number}`,
			])
		crumbs.push(["Check", ""])
		const course = courseLevel(level.id)
		const days = daysOf(check)
		/** Scheduled links open their sitting even when earlier subjects are unfinished. */
		const next =
			days.find((day) => day.items.some((item) => checkAnchor(item) === h.props.at)) ??
			scheduledDay(days, h.props.sitting) ??
			days.find((d) => d.items.some((i) => progress.checks[checkKey(place, i.id)] === undefined))
		const unitId = course?.units.find((u) => u.number === unit?.number)?.id
		const about = place.week
			? null
			: unit
				? unitId && !["k1", "k2"].includes(level.id)
					? `#/unit/${encodeURIComponent(unitId)}?at=check`
					: null
				: days.length > 0
					? `#/level/${level.id}?at=year-end`
					: null
		const row = (item: CheckItem) => {
			const number = itemNumber(item.id)
			const shown = personalize(item, h.reads.settings.name.trim(), "parent")
			const status = progress.checks[checkKey(place, item.id)]
			return sx(h.article, undefined, ps.card, styles.item, status !== undefined && styles[status])
				.key(item.id)
				.id(checkAnchor(item))
				.children(
					number ? sx(h.p, undefined, ps.muted, ps.m0).children(`Item ${number}`) : null,
					CheckGuide(h, shown, true),
					ToggleGroup<CheckPageMessage>(h, {
						key: item.id,
						label: `Result for: ${inWords(shown.prompt)}`,
						items: STATUS_ORDER.map((s) => ({ value: s, label: STATUS_LABEL[s] })),
						value: status ? [status] : [],
						// Pressing the answer that is already on keeps it.
						onChange: (value) =>
							CheckPageMessage.ChoseStatus({
								item: item.id,
								status: isStatus(value[0]) ? value[0] : (status ?? "not-yet"),
							}),
						style: styles.answers,
					}),
					(status === "not-yet" || status === "emerging") &&
						sx(h.p, undefined, styles.nextStep).children(
							h.strong.children(status === "emerging" ? "Practice together: " : "Next: "),
							...Inline(h, shown.ifNotYet),
						),
					status === "got-it" &&
						shown.ifEasy &&
						sx(h.p, undefined, styles.nextStep).children(
							h.strong.children("Stretch: "),
							...Inline(h, shown.ifEasy),
						),
					Codes(h, item.standards),
				)
		}
		return sx(h.div, undefined, ps.page).children(
			Crumbs(
				h,
				crumbs.map(
					([label, path], i) => [label, `#/${i === crumbs.length - 1 ? back : path}`] as const,
				),
			),
			sx(h.header, undefined, styles.head).children(
				h.h1.children(title),
				sx(h.p, undefined, ps.muted).children(
					days.length > 0
						? `Do one day at a time. When you work together, ask each question as written and give at most one small hint. ${days.some((d) => /\balone\b/.test(d.about)) ? "For independent work, give no hints and use the guide’s scoring rules afterward. " : ""}Leave unfinished items unmarked unless the guide says otherwise. You can change a mark any time. Only your family and the agents you connect can see it.`
						: ofUnit && !["k1", "k2"].includes(level.id)
							? "Ask each question as it is written and give one small hint at most, so you find out what stuck. Tap what you saw. You can change it any time. Only your family and the agents you connect can see it."
							: "Do these in play, a few at a time, never as a test. Tap what you saw today. You can change it any time. Only your family and the agents you connect can see it.",
				),
			),
			items.length === 0 && sx(h.p, undefined, ps.muted).children("No checks here yet."),
			about !== null &&
				sx(h.p, undefined, styles.guide)
					.key("guide")
					.children(
						h.a.attr("href", about).children("What you need, and anything to read or copy out"),
						" is in the guide. Read it first.",
					),
			days.length > 0
				? sx(h.div, undefined, styles.list).children(
						days.map((day) => {
							const independent = /\balone\b/.test(day.about)
							const marks = day.items.map((item) => progress.checks[checkKey(place, item.id)])
							return sx(h.details, undefined, ps.card)
								.key(day.name)
								.attrs({ open: day === next || model.marked.includes(day.name) ? "" : undefined })
								.children(
									sx(h.summary, undefined, styles.day).children(
										`${day.name}: ${day.about}`,
										sx(h.span, undefined, ps.block, ps.muted, ps.smaller).children(
											daySummary(marks, independent),
										),
									),
									day.pacing && h.p.children(day.pacing),
									independent &&
										h.p.children(
											h.strong.children("Independent work. "),
											"Keep this answer guide with you. Give your child the student pages and no hints. Score the work afterward using the guide.",
										),
									day.materials.length > 0 &&
										h.details.children(
											h.summary.children("What to have ready"),
											...day.materials.map((text, i) =>
												h.p
													.key(String(i))
													.children(
														...Inline(
															h,
															SINGLE_FILE
																? text.replace(/\[([^\]]+)\]\(\/printables\/[^)]+\)/g, "$1")
																: text,
														),
													),
											),
										),
									sx(h.div, undefined, styles.list).children(day.items.map(row)),
								)
						}),
					)
				: sx(h.div, undefined, styles.list).children(items.map(row)),
			SlowNotes(h, progress, { reading: level.id, math: level.id }),
			sx(h.div, undefined, ps.homeLinks).children(
				Button(h)
					.on("click", CheckPageMessage.ClickedPage({ path: back }))
					.children("Back"),
				Button(h)
					.on("click", CheckPageMessage.ClickedPage({ path: `progress/${level.id}` }))
					.children("See progress"),
			),
		)
	},
})
