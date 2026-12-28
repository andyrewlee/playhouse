/**
 * A level's course page in Effect UI (`#/level/<id>`): its guide, its units (with how many lessons
 * have been started) and the readiness check for the next level.
 *
 * The page keeps no state of its own: it reads the attempt log and the settings (for the child's
 * name in the guide) through the shared atoms, and a press asks the host for another page.
 */
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseLevel } from "../../course/data"
import { personalize } from "../../course/personalize"
import { isExtraUnit } from "../../parent/extras"
import { Attempts, Settings } from "../atoms"
import { Crumbs } from "../shared/Crumbs"
import { FamilyNote } from "../shared/FamilyNote"
import { sx } from "../sx"
import { Checks, enc, ExtraChip, Missing, SampleNote, Sections, styles } from "./parts"

const levelSummary = stylex.create({
	text: { fontSize: "1.075rem", maxWidth: "62ch", marginTop: 8, marginBottom: 0 },
})

export const CoursePageMessage = UiSchema.TaggedEnum({
	ClickedPage: { path: Schema.String },
})

/** Events for the host: open another page of the app. */
export const CoursePageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

export const LevelPage = Html.component({
	name: "LevelPage",
	props: Schema.Struct({ id: Schema.String }),
	model: Schema.Null,
	message: CoursePageMessage,
	events: CoursePageEvents,
	reads: { attempts: Attempts, settings: Settings },
}).make({
	init: () => null,
	update: {
		ClickedPage: ($, { path }) => $.emit(CoursePageEvents.RequestedPage({ path })),
	},
	view: (h) => {
		const { attempts, settings } = h.reads
		const level = courseLevel(h.props.id)
		if (!level) return Missing(h, "level", CoursePageMessage.ClickedPage({ path: "library" }))
		const name = settings.name
		const check = `#/check/${enc(level.id)}`
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, [
				["All lessons", "#/library"],
				[level.name, `#/level/${level.id}`],
			]),
			sx(h.header, undefined, styles.levelHead).children(
				level.ages && sx(h.p, undefined, ps.eyebrow).children(`Ages ${level.ages}`),
				sx(h.h1, undefined, ps.m0).children(level.name),
				sx(h.p, undefined, levelSummary.text).children(personalize(level.summary, name, "parent")),
				level.readiness.length > 0 &&
					h.p.children(h.a.attr("href", check).children("Year-end check")),
			),
			FamilyNote(h, { levelId: level.id }),
			SampleNote(h, level.id),
			Sections(h, level.guide, name, { level: 2 }),
			sx(h.h2, undefined, ps.sectionTitle).children("Units"),
			sx(h.div, undefined, ps.stack).children(
				level.units.map((u) => {
					const started = u.lessons.filter((l) => attempts.some((a) => a.skill_id === l.id)).length
					return sx(h.button, undefined, ps.card, ps.unitButton)
						.key(u.id)
						.attr("type", "button")
						.on("click", CoursePageMessage.ClickedPage({ path: `unit/${enc(u.id)}` }))
						.children(
							sx(h.span, undefined, ps.unitNum).children(String(u.number)),
							h.span.children(
								h.b.children(u.title),
								isExtraUnit(u) && ExtraChip(h),
								sx(h.span, undefined, ps.block, ps.muted, ps.smaller).children(
									`${u.lessons.length} lessons${started ? ` · ${started} started` : ""}${u.theme ? ` · ${u.theme}` : ""}`,
								),
							),
						)
				}),
			),
			level.readiness.length > 0 && [
				sx(h.h2, undefined, ps.sectionTitle)
					.key("ready-title")
					.children("Ready for the next level?"),
				h.p
					.key("record")
					.children(h.a.attr("href", check).children("Record marks for these questions")),
				h.div.key("ready").children(Checks(h, level.readiness, name)),
			],
		)
	},
})
