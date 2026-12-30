/**
 * A unit's course page in Effect UI (`#/unit/<id>`): the warm-up check and what it last showed, the
 * unit's lessons with how secure each is, the unit guide, activities, a crossword, the unit check and the
 * manipulatives to print.
 *
 * It keeps no state of its own: the attempt log, the played lessons, the warm-up results and the
 * settings come through the shared atoms, and a press asks the host for another page.
 */
import { hasCrossword, ticked } from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import type { View } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseLevel, courseUnit } from "../../course/data"
import { activityAnchor } from "../../course/paths"
import { missedInGame, reviewState } from "../../engine/mastery"
import { warmupGame, warmupSummary, type WarmupMark, type WarmupRecord } from "../../engine/warmup"
import { isExtra, isExtraUnit } from "../../parent/extras"
import { levelSeeds } from "../../parent/plan"
import { unitCheckPath } from "../../parent/year"
import { Attempts, Log, Played, Settings, Warmups } from "../atoms"
import { Crumbs } from "../shared/Crumbs"
import { FamilyNote } from "../shared/FamilyNote"
import { TimerNote } from "../shared/TimerNote"
import { sx } from "../sx"
import { CoursePageEvents, CoursePageMessage } from "./LevelPage"
import {
	Checks,
	enc,
	ExtraChip,
	FamilyPages,
	FileLinks,
	PrintNote,
	lessonPath,
	MasteryChip,
	Missing,
	SampleNote,
	Sections,
} from "./parts"

type Unit = NonNullable<ReturnType<typeof courseUnit>>

const styles = stylex.create({
	row: { paddingBlock: 12 },
	key: { marginBlock: "0 12px" },
	rowMain: { display: "flex", alignItems: "center", gap: 14, minWidth: 0 },
	/** The lesson's place in the unit, in a small round badge. */
	num: {
		flexShrink: 0,
		width: 34,
		height: 34,
		borderRadius: 999,
		display: "grid",
		placeItems: "center",
		fontSize: "0.9rem",
		fontWeight: 700,
		color: "var(--primary)",
		backgroundColor: "var(--primary-wash)",
	},
	rowLink: { display: "inline-flex", alignItems: "center", fontWeight: 600, minHeight: 44 },
})

/**
 * The unit warm-up (docs/socratic-teaching.md section 1): a button that plays 3 to 5 quick items,
 * with the last check’s coverage. Advice appears beside each lesson below.
 */
function WarmupCard(h: Html.H<CoursePageMessage>, unit: Unit, record: WarmupRecord | undefined) {
	const items = warmupGame(unit.lessons)
	if (items.length === 0) return null
	const sum = record ? warmupSummary(unit.lessons, record.marks) : null
	return sx(h.section, undefined, ps.card, ps.cta)
		.attr("aria-labelledby", "warmup-title")
		.children(
			h.div.children(
				h.b.id("warmup-title").children("Warm-up check"),
				sx(h.span, undefined, ps.block, ps.small, ps.muted).children(
					`${items.length} quick ${items.length === 1 ? "task" : "tasks"}. Let your child try without help. Choosing “Not sure” is fine. This check doesn’t count toward progress.`,
				),
				sum &&
					record &&
					sx(h.div, undefined, ps.small)
						.attr("aria-live", "polite")
						.children(
							sx(h.p, undefined, ps.ctaText).children(
								`On ${record.day}, the warm-up covered ${unit.lessons.length - sum.unchecked.length} of ${unit.lessons.length} lessons.`,
							),
							sx(h.p, undefined, ps.ctaText).children(
								"See the suggestions below. Check what your child can do in each lesson before moving on.",
							),
						),
			),
			Button(h, { tone: record ? "neutral" : "primary" })
				.on("click", CoursePageMessage.ClickedPage({ path: `warmup/${enc(unit.id)}` }))
				.children(record ? "Warm up again" : "Warm-up check"),
		)
}

/** A new lesson can use a suggestion. For one already begun, let its progress speak. */
function warmupNote(mark: WarmupMark | undefined, started: boolean): string {
	const note = (result: string, suggestion: string) =>
		started ? result : result + " " + suggestion
	if (mark === "care") return note("Missed or unsure in the warm-up.", "Practice together.")
	if (mark === "skim") return note("Correct in the warm-up.", "Review briefly.")
	return note("Not in the last warm-up.", "Teach as planned.")
}

type CoursePageMessage = typeof CoursePageMessage.Type

export const UnitPage = Html.component({
	name: "UnitPage",
	props: Schema.Struct({ id: Schema.String }),
	model: Schema.Null,
	message: CoursePageMessage,
	events: CoursePageEvents,
	reads: { attempts: Attempts, played: Played, warmups: Warmups, settings: Settings, log: Log },
}).make({
	init: () => null,
	update: {
		ClickedPage: ($, { path }) => $.emit(CoursePageEvents.RequestedPage({ path })),
	},
	view: (h) => {
		const { attempts, played, warmups, settings, log } = h.reads
		const unit = courseUnit(h.props.id)
		if (!unit) return Missing(h, "unit", CoursePageMessage.ClickedPage({ path: "library" }))
		const level = courseLevel(unit.level)!
		const seeds = levelSeeds(unit.level, attempts)
		const name = settings.name
		const marked = new Set(ticked(log).map((e) => e.key.split(":")[0]))
		const titled = (title: string, body: View.Input<CoursePageMessage>, key: string) => [
			sx(h.h2, undefined, ps.sectionTitle)
				.key(`${key}-title`)
				.attrs({ id: `${key}-title`, tabindex: "-1" })
				.children(title),
			h.div.key(key).children(body),
		]
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, [
				["All lessons", "#/library"],
				[level.name, `#/level/${level.id}`],
				[`Unit ${unit.number}`, `#/unit/${enc(unit.id)}`],
			]),
			h.h1.children(`Unit ${unit.number}: ${unit.title}`),
			unit.theme && sx(h.p, undefined, ps.muted).children(unit.theme),
			FamilyNote(h, { unitId: unit.id }),
			isExtraUnit(unit) &&
				sx(h.p, "extra-note", ps.extraNote).children(
					ExtraChip(h, true),
					" An optional unit. Do these lessons whenever your child is keen, in any order. Skipping them never puts you behind.",
				),
			SampleNote(h, unit.level),
			TimerNote(h, settings, [unit.guide, unit.activities, unit.checks]),
			WarmupCard(h, unit, warmups[unit.id]),
			sx(h.h2, undefined, ps.sectionTitle).children("Lessons"),
			sx(h.p, undefined, ps.small, ps.muted, styles.key).children(
				"Emerging: just begun. Developing: gets it with some help. Secure: gets it alone, on different days. Slipping: was secure, needs a refresher.",
			),
			sx(h.ul, undefined, ps.stack).children(
				// Where reading and math take turns, week by week, as the plan does.
				unit.lessons
					.toSorted((a, b) => (a.week ?? 0) - (b.week ?? 0))
					.map((l, i) => {
						const st = reviewState(attempts, l.id, l.level, seeds[l.id])
						const mark = warmups[unit.id]?.marks[l.id]
						const started = !!played[l.id] || marked.has(l.id) || st.mastery !== "not-started"
						// Review mixes in a question from lessons ahead: that isn't having been taught.
						const onlyMet =
							!played[l.id] &&
							!marked.has(l.id) &&
							attempts.some((a) => a.skill_id === l.id && !missedInGame(a)) &&
							attempts.every((a) => a.skill_id !== l.id || a.source === "app")
						return sx(h.li, "lesson-link", ps.card, ps.lessonRow, styles.row)
							.key(l.id)
							.children(
								sx(h.span, undefined, styles.rowMain).children(
									sx(h.span, undefined, styles.num)
										.attr("aria-hidden", "true")
										.children(String(i + 1)),
									h.span.children(
										sx(h.a, undefined, styles.rowLink)
											.attr("href", `#/${lessonPath(l.id)}`)
											.children(l.title),
										l.week
											? sx(h.span, undefined, ps.block, ps.small, ps.muted).children(
													`Week ${l.week}`,
												)
											: null,
										warmups[unit.id] &&
											sx(h.span, undefined, ps.block, ps.small).children(warmupNote(mark, started)),
									),
								),
								sx(h.span, undefined, ps.small).children(
									isExtra(l) && !isExtraUnit(unit) && ExtraChip(h),
									played[l.id] ? sx(h.span, undefined, ps.muted).children("Played · ") : null,
									onlyMet ? sx(h.span, undefined, ps.muted).children("Met in review") : null,
									onlyMet
										? null
										: MasteryChip(
												h,
												st.mastery,
												attempts.some((a) => a.skill_id === l.id && !missedInGame(a)),
											),
								),
							)
					}),
			),
			unit.guide.length > 0 && titled("Unit guide", Sections(h, unit.guide, name), "guide"),
			unit.activities.length > 0 &&
				titled(
					"Activities",
					Sections(h, unit.activities, name, { anchor: activityAnchor }),
					"activities",
				),
			hasCrossword(unit) &&
				titled(
					"Words",
					h.p.children(
						h.a
							.attr("href", `#/unit/${enc(unit.id)}/crossword`)
							.children("A crossword from this unit's words, to print"),
					),
					"words",
				),
			unit.checks.length > 0 &&
				titled(
					"Unit check",
					[
						h.p
							.key("mark")
							.children(
								h.a.attr("href", `#/${unitCheckPath(unit.id)}`).children("Give it and mark it"),
								": each question has a place to note what your child did.",
							),
						Checks(h, unit.checks, name),
					],
					"checks",
				),
			unit.manipulativePdfs.length > 0 &&
				titled(
					"Manipulatives to print",
					[PrintNote(h), ...(FileLinks(h, unit.manipulativePdfs, "Manipulative PDFs") ?? [])],
					"pdfs",
				),
			FamilyPages(
				h,
				unit.pages,
				"Your family's manipulatives",
				"section",
				unit.id,
				unit.manipulativePdfs.length > 0,
			),
		)
	},
})
