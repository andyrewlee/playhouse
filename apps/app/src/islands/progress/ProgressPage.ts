/**
 * Progress at a glance for the chosen level, in Effect UI:
 * lessons done, how secure the skills are, the one-minute read and its growth chart, the unit by
 * unit picture, and links to the standards page, the check notes and the export.
 *
 * The report level is local to this view. Only the child's actual teaching level belongs in settings.
 */
import * as stylex from "@stylexjs/stylex"
import { LEVEL_NAMES, isPrekLevel, LEVEL_IDS, type LevelId } from "@playhouse/curriculum"
import { colors, radii } from "@playhouse/ui/tokens.stylex"
import { Effect, Schema } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { courseLevel, courseLevelIds } from "../../course/data"
import {
	doneThisWeek,
	growth,
	latestRead,
	meaningOf,
	readsOf,
	type FluencyRead,
} from "../../engine/fluency"
import { MASTERY_LABEL, type MasteryState } from "../../engine/mastery"
import { gradeFor } from "../../engine/compare"
import { hasFacts } from "../../engine/facts"
import { downloadProgress } from "../../engine/progress"
import { glance, masteryMap, planOrder } from "../../parent/plan"
import { commonCoreRows, countStates, prekRows } from "../../parent/standards"
import { lessonProgress, minuteReadLevel } from "../../parent/year"
import { attemptsAtom, progressAtom } from "../../state/atoms"
import { Attempts, Log, Played, ProgressNotes, Reads, Settings } from "../atoms"
import { MeaningLine } from "../shared/MeaningLine"
import { sx } from "../sx"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button } from "@playhouse/uicontext/Button"
import { Progress } from "@playhouse/uicontext/Progress"
import { ToggleGroup } from "@playhouse/uicontext/ToggleGroup"
import type { Tone } from "@playhouse/uicontext/variants"
import { GrowthChart } from "./GrowthChart"

const MASTERY_ORDER = ["secure", "developing", "emerging", "slipping", "not-started"] as const
const enc = encodeURIComponent

export const ProgressPageMessage = UiSchema.TaggedEnum({
	ClickedLevel: { level: Schema.Literals(LEVEL_IDS) },
	ClickedPage: { path: Schema.String },
	ClickedExport: {},
})

type ProgressPageMessage = typeof ProgressPageMessage.Type

/** Events for the host: open another page of the app. */
export const ProgressPageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

/** Saves progress.local.json, from the same atoms the page shows. */
export class ExportProgress extends Command.Service<ExportProgress>()("progress/ExportProgress") {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const registry = yield* AtomRegistry.AtomRegistry
			return () =>
				Effect.sync(() => downloadProgress(registry.get(progressAtom), registry.get(attemptsAtom)))
		}),
	)
}

const styles = stylex.create({
	page: {
		maxWidth: 900,
		marginInline: "auto",
		padding: "20px 18px 48px",
		overflowWrap: "anywhere",
	},
	muted: { color: colors["--muted-foreground"] },
	small: { fontSize: "0.875rem" },
	levels: { flexWrap: "wrap", marginTop: 14, marginBottom: 14 },
	columns: {
		display: "grid",
		gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
		gap: 10,
		margin: "12px 0",
	},
	card: {
		backgroundColor: colors["--card"],
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: colors["--border"],
		borderRadius: radii["--radius"],
		padding: "16px 18px",
		boxShadow: "var(--shadow-card)",
	},
	stat: { display: "flex", flexDirection: "column", gap: 2 },
	num: {
		fontSize: "1.5rem",
		fontWeight: 600,
		lineHeight: 1.1,
	},
	counts: {
		listStyle: "none",
		padding: 0,
		margin: "6px 0 12px",
		display: "flex",
		flexWrap: "wrap",
		gap: "8px 16px",
	},
	actions: { display: "flex", flexWrap: "wrap", gap: 10 },
	sectionTitle: { marginTop: 28 },
	read: { margin: "16px 0", display: "grid", gap: 10, justifyItems: "start" },
	units: { listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 },
	unit: { display: "grid", gap: 4 },
	// A 44px-high target for a thumb without changing how the line looks.
	unitLink: { display: "inline-block", paddingBlock: 10 },
})

/** Each mastery state as a badge tone. */
const TONE: Record<MasteryState, Tone> = {
	secure: "success",
	developing: "warning",
	emerging: "info",
	slipping: "danger",
	"not-started": "neutral",
}

const isLevel = (value: string | undefined): value is (typeof LEVEL_IDS)[number] =>
	(LEVEL_IDS as ReadonlyArray<string>).includes(value ?? "")

export const ProgressPageNoDeps = Html.component({
	name: "ProgressPage",
	props: Schema.Struct({
		today: Schema.String,
		level: Schema.optionalKey(Schema.Literals(LEVEL_IDS)),
	}),
	model: Schema.Struct({ level: Schema.optionalKey(Schema.Literals(LEVEL_IDS)) }),
	message: ProgressPageMessage,
	events: ProgressPageEvents,
	reads: {
		settings: Settings,
		attempts: Attempts,
		played: Played,
		progress: ProgressNotes,
		reads: Reads,
		log: Log,
	},
}).make({
	init: () => ({}),
	update: {
		ClickedLevel: ($, { level }) => $.evolve({ level }),
		ClickedPage: ($, { path }) => $.emit(ProgressPageEvents.RequestedPage({ path })),
		ClickedExport: ($) => $.run(ExportProgress.make()),
	},
	view: (h, model) => {
		const { settings, attempts, played, progress, reads, log } = h.reads
		const current = settings.current.level
		const level = model.level ?? h.props.level ?? current
		const readLevel = minuteReadLevel({ settings, attempts, played, log }, h.props.today)
		const lv = courseLevel(level)
		const plan = planOrder(level)
		const { done } = lessonProgress({ settings, attempts, played, log })
		const g = glance(plan, attempts, played, undefined, done)
		const mastery = masteryMap(plan, attempts)
		const std = countStates(
			isPrekLevel(level)
				? prekRows(plan, mastery, level)
				: commonCoreRows(plan, mastery, progress, level),
		)
		const stdTotal = std.secure + std.developing + std.emerging + std["not-started"] + std.slipping
		const stat = (num: string, text: string) =>
			sx(h.div, "progress-stat", styles.card, styles.stat).children(
				sx(h.span, undefined, styles.num).children(num),
				h.span(text),
			)
		const button = (text: string, message: ProgressPageMessage, soft = false) =>
			Button(h, { tone: soft ? "neutral" : "primary" })
				.on("click", message)
				.children(text)
		return sx(h.div, "progress-page", styles.page).children(
			h.h1("Progress"),
			sx(h.p, undefined, styles.muted).children(
				"Children grow unevenly; this helps you plan, it isn't a grade.",
			),
			level !== current &&
				sx(h.p, undefined, styles.muted)
					.attr("role", "status")
					.children(
						"Viewing " +
							LEVEL_NAMES[level] +
							". Today’s lessons stay in " +
							LEVEL_NAMES[current] +
							".",
					),
			h.div.class("progress-levels").children(
				ToggleGroup(h, {
					label: "Level",
					items: courseLevelIds().map((id) => ({
						value: id,
						label: LEVEL_NAMES[id],
					})),
					value: [level],
					// pressing the level that is already on keeps it on
					onChange: (value) =>
						ProgressPageMessage.ClickedLevel({ level: isLevel(value[0]) ? value[0] : level }),
					style: styles.levels,
				}),
			),
			sx(h.div, "progress-glance", styles.columns).children(
				stat(`${g.done}/${g.total}`, "lessons done"),
				stat(String(g.mastery.secure), "lessons secure"),
				stat(
					`${std.secure}/${stdTotal}`,
					`${isPrekLevel(level) ? "pre-K" : "Common Core"} standards secure`,
				),
			),
			sx(h.ul, "progress-counts", styles.counts).children(
				MASTERY_ORDER.map((s) =>
					h.li
						.key(s)
						.children(
							Badge(h, { tone: TONE[s], pill: true })
								.class(`progress-mastery-${s}`)
								.children(MASTERY_LABEL[s]),
							` ${g.mastery[s]}`,
						),
				),
			),
			sx(h.div, undefined, styles.actions).children(
				...(level !== current || gradeFor(level) === null
					? []
					: [
							button(
								"Compare with public school",
								ProgressPageMessage.ClickedPage({ path: "compare" }),
							),
						]),
				level === current &&
					hasFacts(level) &&
					button("Math facts", ProgressPageMessage.ClickedPage({ path: "facts" })),
				button(
					"Standards progress",
					ProgressPageMessage.ClickedPage({
						path: level === current ? "standards" : "standards?level=" + level,
					}),
				),
				button("Check notes", ProgressPageMessage.ClickedPage({ path: `progress/${level}` }), true),
				button("Export progress (JSON)", ProgressPageMessage.ClickedExport(), true),
			),
			level === current &&
				(!isPrekLevel(level) || reads.length > 0) &&
				ReadSection(h, readsOf(reads, readLevel), readLevel, h.props.today),
			sx(h.h2, undefined, styles.sectionTitle).children(`${lv?.name ?? ""} by unit`),
			sx(h.ul, "progress-units", styles.units).children(
				(lv?.units ?? []).map((u) => {
					const n = u.lessons.filter((l) => done.has(l.id)).length
					const secure = u.lessons.filter((l) => mastery.get(l.id) === "secure").length
					const pct = u.lessons.length ? Math.round((n / u.lessons.length) * 100) : 0
					return sx(h.li, "progress-unit", styles.card, styles.unit)
						.key(u.id)
						.children(
							sx(h.a, undefined, styles.unitLink)
								.attr("href", `#/unit/${enc(u.id)}`)
								.children(`Unit ${u.number}: ${u.title}`),
							sx(h.span, undefined, styles.small, styles.muted).children(
								`${n} of ${u.lessons.length} done · ${secure} secure`,
							),
							Progress(h, {
								key: u.id,
								label: `Unit ${u.number} lessons done`,
								hideLabel: true,
								showValue: false,
								value: pct,
								tone: "success",
								size: "sm",
							}),
						)
				}),
			),
		)
	},
})

/** The weekly one-minute read: this week's status, the button and the growth chart. */
function ReadSection(
	h: Html.H<ProgressPageMessage>,
	/** The reads in the grade the child reads in. */
	reads: readonly FluencyRead[],
	level: LevelId,
	today: string,
) {
	const done = doneThisWeek(reads, today)
	const latest = latestRead(reads)
	const meaning =
		latest &&
		meaningOf(
			latest,
			reads.filter((r) => r !== latest),
		)
	return sx(h.section, "progress-read", styles.card, styles.read)
		.attr("aria-labelledby", "omr-title")
		.children(
			sx(h.h2, undefined, styles.sectionTitle).id("omr-title").children("One-minute read"),
			done && latest
				? h.p(
						`Done this week: ${latest.wcpm} words read right in one minute, from ${latest.title}.`,
					)
				: h.p(
						`Once a week, your child reads ${level === "k3" ? "a short book" : "a page"} aloud for one minute while you tap any word read wrong. It takes about 3 minutes.`,
					),
			meaning && MeaningLine(h, level, meaning),
			Button(h, { tone: done ? "neutral" : "primary" })
				.on("click", ProgressPageMessage.ClickedPage({ path: "one-minute-read" }))
				.children(done ? "Do another read" : "Do this week's one-minute read"),
			GrowthChart(h, growth(reads)),
			reads.length > 1 &&
				!meaning &&
				sx(h.p, undefined, styles.small, styles.muted).children(
					"A line that goes up most weeks is what you hope for. If it stays flat for 3 weeks, slow down and reread the books together.",
				),
		)
}

/** The page with its Command's Layer; the host provides the AtomRegistry. */
export const ProgressPage = ProgressPageNoDeps.pipe(Component.provide(ExportProgress.layer))
