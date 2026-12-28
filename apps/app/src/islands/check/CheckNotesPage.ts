/**
 * A level's check notes in Effect UI (`#/progress/<level>`): the milestones marked on its checks,
 * the standards seen and how far each got, the latest notes, the JSON export and a way
 * to clear the child's notes for all levels (asked twice).
 *
 * Elm style: the Model holds only whether the clear is being confirmed; the notes come through the
 * shared atom. The export is a Command, and the clear writes through the shared atom.
 */
import { LEVEL_IDS, SUBJECT_LEVELS } from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import type { PracticeLevel } from "../../course/practice"
import { fillText } from "../../course/personalize"
import { checkPractice } from "../../parent/checkPractice"
import { clip } from "../../parent/plan"
import { Inline, inWords } from "../shared/Markdown"
import { findLevel } from "../../data"
import { standardsStatus } from "../../engine/progress"
import { sortCodes, standardInfo } from "../../engine/standards"
import { ClearProgress, ProgressNotes, Settings } from "../atoms"
import { NotFoundView } from "../course/NotFoundPage"
import { ExportProgress } from "../progress/ProgressPage"
import { Crumbs } from "../shared/Crumbs"
import { CodeChip, StatusChip } from "../shared/TeachersEdition"
import { sx } from "../sx"

export const CheckNotesMessage = UiSchema.TaggedEnum({
	ClickedPage: { path: Schema.String },
	ClickedExport: {},
	ClickedClear: {},
	ClickedKeep: {},
	ConfirmedClear: {},
})

/** Events for the host: open another page of the app. */
export const CheckNotesEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

const styles = stylex.create({
	head: { marginBottom: 14 },
	section: { marginBottom: 12 },
	rows: { listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 },
	row: {
		display: "flex",
		flexWrap: "wrap",
		gap: 8,
		alignItems: "center",
		justifyContent: "space-between",
		backgroundColor: "var(--card)",
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: "var(--border)",
		borderRadius: 14,
		paddingBlock: 10,
		paddingInline: 12,
	},
	entries: { listStyle: "none", padding: 0, display: "grid", gap: 6 },
	entry: {
		backgroundColor: "var(--card)",
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: "var(--border)",
		borderRadius: 12,
		paddingBlock: 8,
		paddingInline: 12,
		fontSize: "0.95rem",
	},
})

/**
 * The skills a level's checks name as milestones. From Kindergarten on many "milestones" are how to score
 * a set of checks instead ("Secure: 2 of 2 items ...", "Both checks right on one day"), the same words on
 * each of them: not a skill, and one "Got it" would mark them all. Those are left out.
 */
export function skillMilestones(level: PracticeLevel): Set<string> {
	const all = [
		...level.readiness,
		...level.units.flatMap((u) => [...u.assessment, ...u.weeks.flatMap((w) => w.checks)]),
	].flatMap((c) => (c.milestone ? [c.milestone] : []))
	if (!SUBJECT_LEVELS.includes(level.id)) return new Set(all)
	const times = new Map<string, number>()
	for (const m of all) times.set(m, (times.get(m) ?? 0) + 1)
	return new Set(all.filter((m) => times.get(m) === 1 && !/^\s*(secure\b|mastered\b|\d)/i.test(m)))
}

export const CheckNotesPageNoDeps = Html.component({
	name: "CheckNotesPage",
	props: Schema.Struct({ level: Schema.Literals(LEVEL_IDS) }),
	model: Schema.Struct({ confirming: Schema.Boolean }),
	message: CheckNotesMessage,
	events: CheckNotesEvents,
	reads: { progress: ProgressNotes, settings: Settings },
}).make({
	init: () => ({ confirming: false }),
	update: {
		ClickedPage: ($, { path }) => $.emit(CheckNotesEvents.RequestedPage({ path })),
		ClickedExport: ($) => $.run(ExportProgress.make()),
		ClickedClear: ($) => $.evolve({ confirming: true }),
		ClickedKeep: ($) => $.evolve({ confirming: false }),
		ConfirmedClear: ($) => $.evolve({ confirming: false }).run(ClearProgress.set($.props.level)),
	},
	view: (h, model) => {
		const level = findLevel(h.props.level)
		if (!level) return NotFoundView(h, CheckNotesMessage.ClickedPage({ path: "" }))
		const progress = h.reads.progress
		const practice = checkPractice(level, progress)
		const name = h.reads.settings.name.trim()
		const practiceRow = ({ key, item, status, title, href }: (typeof practice)[number]) =>
			sx(h.li, undefined, styles.entry)
				.key(key)
				.children(
					sx(h.div, undefined, ps.actions).children(
						h.a.attr("href", href).children(title),
						StatusChip(h, status),
					),
					h.p.children(clip(inWords(fillText(item.prompt, name, "parent")), 150)),
					h.p.children(
						h.strong.children("Try next: "),
						...Inline(h, fillText(item.ifNotYet, name, "parent")),
					),
				)
		const std = standardsStatus(progress, level.id)
		const codes = sortCodes(Object.keys(std))
		const named = skillMilestones(level)
		const marked = Object.keys(progress.milestones).filter((m) => named.has(m))
		const checks = Object.entries(progress.checks).filter(([key]) => key.startsWith(`${level.id}/`))
		const got = checks.filter(([, status]) => status === "got-it").length
		const entries = progress.entries
			.filter((e) => e.level === level.id)
			.slice(-15)
			.reverse()
		const card = (key: string) => sx(h.section, undefined, ps.card, styles.section).key(key)
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, [
				["Practice games", "#/practice"],
				[level.name, `#/practice/level/${level.id}`],
				["Progress", `#/progress/${level.id}`],
			]),
			sx(h.header, undefined, styles.head).children(
				h.h1.children(`${level.name} progress`),
				sx(h.p, undefined, ps.muted).children(
					`${got} of ${checks.length} checks you marked say Got it. Children grow unevenly; these notes help you plan, they aren't grades.`,
				),
			),
			practice.length > 0 &&
				card("practice").children(
					h.h2.children("What to practice next"),
					h.p.children(
						"Pick one question. Try the suggested activity, then open the question to check again on another day. Mark Got it when your child can do it independently.",
					),
					sx(h.ul, undefined, styles.entries).children(practice.slice(0, 3).map(practiceRow)),
					practice.length > 3 &&
						h.details.children(
							h.summary.children("Show " + (practice.length - 3) + " more to practice"),
							sx(h.ul, undefined, styles.entries).children(practice.slice(3).map(practiceRow)),
						),
				),
			marked.length > 0 &&
				card("milestones").children(
					h.h2.children("Milestones"),
					sx(h.ul, undefined, styles.rows).children(
						marked.map((m) =>
							sx(h.li, undefined, styles.row)
								.key(m)
								.children(h.span.children(m), StatusChip(h, progress.milestones[m])),
						),
					),
				),
			card("standards").children(
				h.h2.children("Standards seen"),
				codes.length > 0 &&
					h.p.children(
						"Each standard shows the best result recorded at this level. A later check may still need practice.",
					),
				codes.length === 0
					? sx(h.p, undefined, ps.muted).children(
							"Nothing checked yet. Use a week's check or a lesson's Quick check.",
						)
					: sx(h.ul, undefined, styles.rows).children(
							codes.map((c) =>
								sx(h.li, undefined, styles.row)
									.key(c)
									.children(
										h.span.children(CodeChip(h, c), " ", standardInfo(c)?.text ?? ""),
										StatusChip(h, std[c]),
									),
							),
						),
			),
			entries.length > 0 &&
				card("notes").children(
					h.h2.children("Recent notes"),
					sx(h.ul, undefined, styles.entries).children(
						entries.map((e, i) =>
							sx(h.li, undefined, styles.entry)
								.key(String(i))
								.children(
									sx(h.span, undefined, ps.small, ps.muted).children(
										[
											e.date,
											e.unit ? "Unit " + e.unit : "Level check",
											e.week ? "Week " + e.week : "",
										]
											.filter(Boolean)
											.join(" · "),
									),
									sx(h.span, undefined, ps.block).children(
										inWords(fillText(e.note, name, "parent")),
									),
								),
						),
					),
				),
			card("save").children(
				h.h2.children("Save a copy"),
				sx(h.p, undefined, ps.small, ps.muted).children(
					"Downloads notes and results for this child across all levels in progress.local.json.",
				),
				sx(h.div, undefined, ps.actions).children(
					Button(h, { tone: "primary" })
						.key("export")
						.on("click", CheckNotesMessage.ClickedExport())
						.children("Export progress (JSON)"),
					...(model.confirming
						? [
								h.p
									.key("warning")
									.attr("role", "alert")
									.children(
										"This clears this child’s check notes and milestones across all levels. The school log and game attempts stay. Export a copy first if you want to keep these notes.",
									),
								Button(h, { tone: "danger" })
									.key("yes")
									.on("click", CheckNotesMessage.ConfirmedClear())
									.children("Yes, clear notes for all levels"),
								Button(h)
									.key("keep")
									.on("click", CheckNotesMessage.ClickedKeep())
									.children("Keep it"),
							]
						: [
								Button(h)
									.key("clear")
									.on("click", CheckNotesMessage.ClickedClear())
									.children("Clear check notes"),
							]),
				),
			),
		)
	},
})

/** The page with its Command's Layer; the host provides the AtomRegistry. */
export const CheckNotesPage = CheckNotesPageNoDeps.pipe(Component.provide(ExportProgress.layer))
