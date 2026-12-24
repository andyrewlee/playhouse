/**
 * The skill map in Effect UI: one area (strand) of one level as a chain of lessons, each with what
 * it builds on and what it leads to, and where your child is with it from the progress kept on
 * this device. Ready next is the list to pick from: everything those lessons build on is going well.
 *
 * The level and area come from the address (props); the child's name and attempts are the app's
 * atoms, read through UiAtom (../atoms.ts). The Model is only which unit cards the grown-up opened
 * or closed. A level or area button asks the host for that map's address, so the address stays the
 * one place the choice lives.
 */
import {
	LEVEL_NAMES,
	LEVEL_IDS,
	type CourseLesson,
	type LevelId,
	type Strand,
} from "@playhouse/curriculum"
import { ToggleGroup } from "@playhouse/uicontext/ToggleGroup"
import type { Tone } from "@playhouse/uicontext/variants"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseLevelIds } from "../../course/data"
import { masteryMap } from "../../parent/plan"
import {
	byUnit,
	countStatus,
	isStrand,
	lessonsToRate,
	SKILL_STATUS_LABEL,
	skillChain,
	skillMapPath,
	strandsOf,
	STRAND_LABEL,
	type SkillNode,
	type SkillStatus,
} from "../../parent/skillmap"
import { Attempts, Settings } from "../atoms"
import { Crumbs } from "../shared/Crumbs"
import { Fold, isOpen, LessonLink, StatusBadge } from "../shared/Records"
import { sx } from "../sx"

/** How many ready lessons the "Ready next" card lists. */
const READY_SHOWN = 5

/** Each status as a badge tone, the same colours as the standards and mastery badges. */
const STATUS_TONE: Record<SkillStatus, Tone> = {
	secure: "success",
	review: "danger",
	"on-the-way": "warning",
	ready: "info",
	"to-come": "neutral",
}

export const SkillMapPageMessage = UiSchema.TaggedEnum({
	ClickedLevel: { level: Schema.String },
	ClickedStrand: { strand: Schema.String },
	ToggledFold: { key: Schema.String, open: Schema.Boolean },
})

type SkillMapPageMessage = typeof SkillMapPageMessage.Type
type H = Html.H<SkillMapPageMessage>

/** Events for the host: open another page of the app. */
export const SkillMapPageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

const styles = stylex.create({
	group: { flexWrap: "wrap", marginBottom: 14 },
})

const levelName = (id: LevelId) => LEVEL_NAMES[id]

const isLevel = (value: string | undefined): value is LevelId =>
	(LEVEL_IDS as ReadonlyArray<string>).includes(value ?? "")

/** The area shown: the one asked for when the level teaches it, else the level's first. */
export const shownStrand = (level: LevelId, strand: Strand): Strand => {
	const strands = strandsOf(level)
	return strands.includes(strand) ? strand : (strands[0] ?? strand)
}

export const SkillMapPage = Html.component({
	name: "SkillMapPage",
	props: Schema.Struct({
		level: Schema.Literals(LEVEL_IDS),
		strand: Schema.String,
	}),
	model: Schema.Struct({ folds: Schema.Record(Schema.String, Schema.Boolean) }),
	message: SkillMapPageMessage,
	events: SkillMapPageEvents,
	reads: { settings: Settings, attempts: Attempts },
}).make({
	init: () => ({ folds: {} }),
	update: {
		// Another level keeps the area when that level teaches it; the level that is on stays put.
		ClickedLevel: ($, { level }) => {
			const shown = shownStrand(
				$.props.level,
				isStrand($.props.strand) ? $.props.strand : "literacy",
			)
			return !isLevel(level) || level === $.props.level
				? $.model
				: $.emit(
						SkillMapPageEvents.RequestedPage({
							path: skillMapPath(level, shownStrand(level, shown)),
						}),
					)
		},
		ClickedStrand: ($, { strand }) => {
			const shown = shownStrand(
				$.props.level,
				isStrand($.props.strand) ? $.props.strand : "literacy",
			)
			return !isStrand(strand) || strand === shown
				? $.model
				: $.emit(SkillMapPageEvents.RequestedPage({ path: skillMapPath($.props.level, strand) }))
		},
		ToggledFold: ($, { key, open }) => $.evolve({ folds: { ...$.model.folds, [key]: open } }),
	},
	view: (h, model) => {
		const { level } = h.props
		const name = h.reads.settings.name.trim()
		const strands = strandsOf(level)
		const shown = shownStrand(level, isStrand(h.props.strand) ? h.props.strand : "literacy")
		const mastery = masteryMap(lessonsToRate(level, shown), h.reads.attempts)
		const chain = skillChain(level, shown, mastery)
		const counts = countStatus(chain)
		const ready = chain.filter((n) => n.status === "ready")
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, [["Progress", "#/progress"], ["Standards", "#/standards"], ["Skill map"]]),
			h.h1("Skill map"),
			sx(h.p, undefined, ps.muted).children(
				"Each lesson builds on skills from earlier ones. Here is the chain for one area, with where your child is from the work done so far. A lesson is ready next when everything it builds on is going well. If a lesson feels hard, look at what it builds on and practise that first.",
			),
			// Each group on its own line: the toggle groups themselves are inline.
			h.div.children(
				ToggleGroup(h, {
					key: "level",
					label: "Level",
					items: courseLevelIds().map((id) => ({ value: id, label: levelName(id) })),
					value: [level],
					onChange: (value) => SkillMapPageMessage.ClickedLevel({ level: value[0] ?? level }),
					style: styles.group,
				}),
			),
			h.div.children(
				ToggleGroup(h, {
					key: "area",
					label: "Area",
					items: strands.map((s) => ({ value: s, label: STRAND_LABEL[s] })),
					value: [shown],
					onChange: (value) => SkillMapPageMessage.ClickedStrand({ strand: value[0] ?? shown }),
					style: styles.group,
				}),
			),

			sx(h.section, "std-section", ps.stdSection)
				.attr("aria-label", "Where your child is")
				.children(
					sx(h.h2, undefined, ps.sectionTitle).children(STRAND_LABEL[shown]),
					h.p.children(
						h.b(String(counts.secure)),
						" secure, ",
						h.b(String(counts["on-the-way"])),
						" on the way, ",
						h.b(String(counts.ready)),
						" ready next, ",
						h.b(String(counts["to-come"])),
						" still to come",
						counts.review > 0 && ", ",
						counts.review > 0 && h.b(String(counts.review)),
						counts.review > 0 && " need review",
						`, of ${chain.length} lessons.`,
					),
					sx(h.p, undefined, ps.small, ps.muted).children(
						"Lessons from an earlier level count as done unless your child has worked on them here.",
					),
				),

			sx(h.section, "std-section", ps.card, ps.stdSection)
				.attr("aria-labelledby", "ready-next")
				.children(
					sx(h.h2, undefined, ps.subTitle).id("ready-next").children("Ready next"),
					ready.length > 0
						? sx(h.ul, undefined, ps.stdRows).children(
								ready.slice(0, READY_SHOWN).map((n) => Node(h, n, name)),
							)
						: h.p(
								"Nothing is ready next yet. Keep going with the lessons on the way: the next ones open up as they get steadier.",
							),
					ready.length > READY_SHOWN &&
						sx(h.p, undefined, ps.small, ps.muted).children(
							`And ${ready.length - READY_SHOWN} more below.`,
						),
				),

			sx(h.section, "std-section", ps.stdSection)
				.attr("aria-labelledby", "the-chain")
				.children(
					sx(h.h2, undefined, ps.sectionTitle).id("the-chain").children("The chain, step by step"),
					byUnit(chain).map((group) => {
						const c = countStatus(group.nodes)
						const key = `${level}/${shown}/${group.id}`
						return Fold(h, {
							key,
							// A unit starts open while a lesson in it is under way or ready.
							open: isOpen(
								model.folds,
								key,
								group.nodes.some((n) => n.status !== "secure" && n.status !== "to-come"),
							),
							onToggle: (open) => SkillMapPageMessage.ToggledFold({ key, open }),
							title: group.title,
							count: `${c.secure} of ${group.nodes.length} secure`,
							children: sx(h.ol, undefined, ps.stdRows).children(
								group.nodes.map((n) => Node(h, n, name)),
							),
						})
					}),
				),
		)
	},
})

/** "Builds on" or "Leads to": the lessons, each marked with its level when it is another one. */
function Links(h: H, label: string, lessons: CourseLesson[], from: LevelId, name: string) {
	if (lessons.length === 0) return null
	return sx(h.p, undefined, ps.small).children(
		sx(h.span, undefined, ps.muted).children(`${label}: `),
		lessons.map((l, i) =>
			h.span
				.key(l.id)
				.children(
					i > 0 && ", ",
					LessonLink(h, l, name),
					l.level !== from && sx(h.span, undefined, ps.muted).children(` (${levelName(l.level)})`),
				),
		),
	)
}

/** One lesson in the chain: its status, its link, and the lessons either side of it. */
function Node(h: H, node: SkillNode, name: string) {
	const { lesson } = node
	return sx(h.li, undefined, ps.stdRow)
		.key(lesson.id)
		.attrs({ "data-lesson": lesson.id, "data-status": node.status })
		.children(
			sx(h.div, undefined, ps.stdRowHead).children(
				StatusBadge(h, STATUS_TONE[node.status], SKILL_STATUS_LABEL[node.status]),
				LessonLink(h, lesson, name),
			),
			Links(h, "Builds on", node.buildsOn, lesson.level, name),
			Links(h, "Leads to", node.leadsTo, lesson.level, name),
		)
}
