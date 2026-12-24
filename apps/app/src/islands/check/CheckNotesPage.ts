/**
 * A level's check notes in Effect UI (`#/progress/<level>`): the milestones marked on its checks,
 * the Common Core standards seen and how far each got, the latest notes, the JSON export and a way
 * to clear the level's notes (asked twice).
 *
 * Elm style: the Model holds only whether the clear is being confirmed; the notes come through the
 * shared atom. The export is a Command, and the clear writes through the shared atom.
 */
import { LEVEL_IDS } from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { findLevel } from "../../data"
import { standardsStatus } from "../../engine/progress"
import { sortCodes, standardInfo } from "../../engine/standards"
import { ClearProgress, ProgressNotes } from "../atoms"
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

export const CheckNotesPageNoDeps = Html.component({
	name: "CheckNotesPage",
	props: Schema.Struct({ level: Schema.Literals(LEVEL_IDS) }),
	model: Schema.Struct({ confirming: Schema.Boolean }),
	message: CheckNotesMessage,
	events: CheckNotesEvents,
	reads: { progress: ProgressNotes },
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
		const std = standardsStatus(progress, level.id)
		const codes = sortCodes(Object.keys(std))
		// Milestones are the skills named on this level's check items; list the ones marked.
		const named = new Set(
			[
				...level.readiness,
				...level.units.flatMap((u) => [...u.assessment, ...u.weeks.flatMap((w) => w.checks)]),
			].flatMap((c) => (c.milestone ? [c.milestone] : [])),
		)
		const marked = Object.keys(progress.milestones).filter((m) => named.has(m))
		const got = marked.filter((m) => progress.milestones[m] === "got-it").length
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
					`${got} of ${marked.length} milestones you checked are marked Got it. Children grow unevenly; these notes help you plan, they aren't grades.`,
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
				h.h2.children("Common Core standards seen"),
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
										`${e.date} · Unit ${e.unit || "-"} · Week ${e.week || "-"}`,
									),
									sx(h.span, undefined, ps.block).children(e.note),
								),
						),
					),
				),
			card("save").children(
				h.h2.children("Save a copy"),
				sx(h.p, undefined, ps.small, ps.muted).children(
					"Downloads your notes and results as one file, progress.local.json.",
				),
				sx(h.div, undefined, ps.actions).children(
					Button(h, { tone: "primary" })
						.key("export")
						.on("click", CheckNotesMessage.ClickedExport())
						.children("Export progress (JSON)"),
					...(model.confirming
						? [
								Button(h, { tone: "danger" })
									.key("yes")
									.on("click", CheckNotesMessage.ConfirmedClear())
									.children("Yes, clear everything"),
								Button(h)
									.key("keep")
									.on("click", CheckNotesMessage.ClickedKeep())
									.children("Keep it"),
							]
						: [
								Button(h)
									.key("clear")
									.on("click", CheckNotesMessage.ClickedClear())
									.children("Clear progress"),
							]),
				),
			),
		)
	},
})

/** The page with its Command's Layer; the host provides the AtomRegistry. */
export const CheckNotesPage = CheckNotesPageNoDeps.pipe(Component.provide(ExportProgress.layer))
