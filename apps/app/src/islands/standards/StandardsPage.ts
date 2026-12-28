/**
 * Standards progress in Effect UI: every Common Core standard of the level's grade (Kindergarten
 * for K1 to K3, the grade's own from Grade 1; and for K1 and K2 every New York pre-K standard), and the
 * science and social studies standards the level teaches, each with
 * its status from the progress kept on this device, the lessons that teach it and a "Practise this"
 * button, then the program's own "Thinking like a computer" lessons.
 *
 * The report level is local to this view. Only the child's actual teaching level belongs in settings.
 */
import { LEVEL_NAMES, isPrekLevel, LEVEL_IDS, type CourseLesson } from "@playhouse/curriculum"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button } from "@playhouse/uicontext/Button"
import { ToggleGroup } from "@playhouse/uicontext/ToggleGroup"
import type { Tone } from "@playhouse/uicontext/variants"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseLevelIds } from "../../course/data"
import { fillText } from "../../course/personalize"
import type { MasteryState } from "../../engine/mastery"
import { STATUS_LABEL } from "../../engine/progress"
import {
	COMPUTING_CODE,
	COMPUTING_QUERY,
	COMPUTING_TITLE,
	isComputing,
	isExtra,
} from "../../parent/extras"
import { masteryMap, planOrder } from "../../parent/plan"
import { skillMapPath, strandsOf } from "../../parent/skillmap"
import {
	byDomain,
	commonCoreRows,
	countStates,
	gradeName,
	knowledgeRows,
	prekRows,
	STATE_LABEL,
	type StandardRow,
	type StandardState,
} from "../../parent/standards"
import { Attempts, ProgressNotes, Settings } from "../atoms"
import { Crumbs } from "../shared/Crumbs"
import { ExtraBadge, Fold, isOpen, LessonLink, lessonPath, StatusBadge } from "../shared/Records"
import { sx } from "../sx"

/** How many lessons a standard lists before "and N more". */
const SHOWN = 4

export const StandardsPageMessage = UiSchema.TaggedEnum({
	ClickedLevel: { level: Schema.Literals(LEVEL_IDS) },
	ClickedPage: { path: Schema.String },
	ToggledFold: { key: Schema.String, open: Schema.Boolean },
})

type StandardsPageMessage = typeof StandardsPageMessage.Type
type H = Html.H<StandardsPageMessage>

/** Events for the host: open another page of the app. */
export const StandardsPageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

/** Each standard's state as a badge tone, the same as the Progress page's mastery badges. */
const STATE_TONE: Record<StandardState, Tone> = {
	none: "neutral",
	"not-started": "neutral",
	emerging: "info",
	developing: "warning",
	secure: "success",
	slipping: "danger",
}

const styles = stylex.create({
	levels: { flexWrap: "wrap", marginTop: 14, marginBottom: 14 },
	code: { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: "0.82rem" },
})

const isLevel = (value: string | undefined): value is (typeof LEVEL_IDS)[number] =>
	(LEVEL_IDS as ReadonlyArray<string>).includes(value ?? "")

export const StandardsPage = Html.component({
	name: "StandardsPage",
	props: Schema.Struct({ level: Schema.optionalKey(Schema.Literals(LEVEL_IDS)) }),
	model: Schema.Struct({
		level: Schema.optionalKey(Schema.Literals(LEVEL_IDS)),
		folds: Schema.Record(Schema.String, Schema.Boolean),
	}),
	message: StandardsPageMessage,
	events: StandardsPageEvents,
	reads: { settings: Settings, attempts: Attempts, progress: ProgressNotes },
}).make({
	init: () => ({ folds: {} }),
	update: {
		ClickedLevel: ($, { level }) => $.evolve({ level }),
		ClickedPage: ($, { path }) => $.emit(StandardsPageEvents.RequestedPage({ path })),
		ToggledFold: ($, { key, open }) => $.evolve({ folds: { ...$.model.folds, [key]: open } }),
	},
	view: (h, model) => {
		const { settings, attempts, progress } = h.reads
		const current = settings.current.level
		const level = model.level ?? h.props.level ?? current
		const name = settings.name.trim()
		const plan = planOrder(level)
		const mastery = masteryMap(plan, attempts)
		const levelName = LEVEL_NAMES[level]
		const fold = (key: string) => ({
			key,
			open: isOpen(model.folds, key),
			onToggle: (open: boolean) => StandardsPageMessage.ToggledFold({ key, open }),
		})
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, [
				["Progress", level === current ? "#/progress" : "#/progress?level=" + level],
				["Standards"],
			]),
			h.h1("Standards"),
			level !== current &&
				sx(h.p, undefined, ps.muted)
					.attr("role", "status")
					.children(
						"Viewing " +
							LEVEL_NAMES[level] +
							". Today’s lessons stay in " +
							LEVEL_NAMES[current] +
							".",
					),
			sx(h.p, undefined, ps.muted).children(
				"What each standard asks, how far your child has got with it and which lessons teach it. A standard is secure when every lesson for it is secure: right on their own, on different days, in more than one way.",
			),
			sx(h.p, undefined, ps.next).children(
				h.a
					.attr("href", `#/${skillMapPath(level, strandsOf(level)[0] ?? "literacy")}`)
					.children("See the skill map: what each lesson builds on, and what is ready next"),
			),
			ToggleGroup(h, {
				label: "Level",
				items: courseLevelIds().map((id) => ({
					value: id,
					label: LEVEL_NAMES[id],
				})),
				value: [level],
				// pressing the level that is already on keeps it on
				onChange: (value) =>
					StandardsPageMessage.ClickedLevel({ level: isLevel(value[0]) ? value[0] : level }),
				style: styles.levels,
			}),
			isPrekLevel(level) &&
				Section(h, {
					title: "New York pre-K standards",
					intro: `Common Core has no pre-K standards, so ${levelName} follows New York State's, which lead straight into Kindergarten.`,
					rows: prekRows(plan, mastery, level),
					name,
					fold,
				}),
			Section(h, {
				title: `Common Core ${gradeName(level)}`,
				intro: isPrekLevel(level)
					? `${levelName} builds toward these. Kindergarten finishes them.`
					: `${levelName} teaches these to the ${gradeName(level)} bar.`,
				rows: commonCoreRows(plan, mastery, progress, level),
				name,
				fold,
			}),
			KNOWLEDGE.map(({ subject, title, intro }) => {
				const rows = knowledgeRows(subject, plan, mastery, progress, level)
				return rows.length > 0 ? Section(h, { title, intro, rows, name, fold }) : null
			}),
			ComputingSection(h, { plan, mastery, name, fold }),
		)
	},
})

/** The two subjects Common Core doesn't cover, and whose standards each follows. */
const KNOWLEDGE = [
	{
		subject: "science",
		title: "Science",
		intro:
			"Common Core covers math and English only. Science follows the codes of the Next Generation Science Standards, which most states use or start from. The wording here is Playhouse's own.",
	},
	{
		subject: "social",
		title: "History and social studies",
		intro:
			"These come from the C3 Framework, which states use to write their own social studies standards. Each covers three grades, so this shows the ones taught this year.",
	},
] as const

type FoldOf = (key: string) => {
	key: string
	open: boolean
	onToggle: (open: boolean) => StandardsPageMessage
}

/** One standard: its code, state and check, what it asks, the lessons that teach it, and practice. */
function Row(h: H, row: StandardRow, name: string) {
	const more = row.lessons.length - SHOWN
	return sx(h.li, undefined, ps.stdRow)
		.key(row.code)
		.attr("data-code", row.code)
		.children(
			sx(h.div, undefined, ps.stdRowHead).children(
				Badge(h, {
					tone: row.code.startsWith("PK.") ? "success" : "info",
					emphasis: "outline",
					pill: true,
					style: styles.code,
				}).children(row.code),
				StatusBadge(h, STATE_TONE[row.state], STATE_LABEL[row.state]),
				row.check &&
					sx(h.span, undefined, ps.small, ps.muted).children(`Check: ${STATUS_LABEL[row.check]}`),
			),
			sx(h.p, undefined, ps.stdText).children(row.text),
			row.lessons.length > 0 &&
				sx(h.p, undefined, ps.small).children(
					sx(h.span, undefined, ps.muted).children("Taught in: "),
					row.lessons
						.slice(0, SHOWN)
						.map((l, i) => h.span.key(l.id).children(i > 0 && ", ", LessonLink(h, l, name))),
					more > 0 && sx(h.span, undefined, ps.muted).children(` and ${more} more`),
				),
			row.routines &&
				row.routines.length > 0 &&
				sx(h.p, undefined, ps.small, ps.muted).children(
					`Daily routine: ${row.routines.join("; ")}`,
				),
			row.everyday && sx(h.p, undefined, ps.small).children(`Everyday idea: ${row.everyday}`),
			row.practise &&
				Button(h, { tone: "primary", emphasis: "soft", size: "sm" })
					.attr("aria-label", `Practise ${row.code}: ${fillText(row.practise.title, name)}`)
					.on("click", StandardsPageMessage.ClickedPage({ path: lessonPath(row.practise.id) }))
					.children("Practise this"),
		)
}

/** One set of standards: the counts, then a folding card per domain. */
function Section(
	h: H,
	options: { title: string; intro: string; rows: StandardRow[]; name: string; fold: FoldOf },
) {
	const { title, rows, name } = options
	const counts = countStates(rows)
	const taught = rows.length - counts.none
	return sx(h.section, "std-section", ps.stdSection)
		.key(title)
		.attr("aria-label", title)
		.children(
			sx(h.h2, undefined, ps.sectionTitle).children(title),
			sx(h.p, undefined, ps.muted).children(options.intro),
			h.p.children(
				h.b(String(counts.secure)),
				" secure, ",
				h.b(String(counts.developing + counts.emerging)),
				" on the way, ",
				h.b(String(counts["not-started"])),
				" not started",
				counts.slipping > 0 && ", ",
				counts.slipping > 0 && h.b(String(counts.slipping)),
				counts.slipping > 0 && " need review",
				` of the ${taught} taught at this level.`,
			),
			byDomain(rows).map(([domain, list]) => {
				const c = countStates(list)
				return Fold(h, {
					...options.fold(`${title}/${domain}`),
					title: domain,
					count: `${c.secure} of ${list.length - c.none} secure`,
					children: sx(h.ul, undefined, ps.stdRows).children(list.map((r) => Row(h, r, name))),
				})
			}),
		)
}

/**
 * "Thinking like a computer" (the program's own PK.CS strand, from CSTA K-2 and AI4K12): the
 * optional extra lessons at this level, then the core lessons that borrow a computing idea.
 */
function ComputingSection(
	h: H,
	options: {
		plan: CourseLesson[]
		mastery: Map<string, MasteryState>
		name: string
		fold: FoldOf
	},
) {
	const { mastery, name } = options
	const lessons = options.plan.filter(isComputing)
	const extras = lessons.filter((l) => isExtra(l))
	const core = lessons.filter((l) => !isExtra(l))
	const item = (l: CourseLesson) => {
		const state = mastery.get(l.id) ?? "not-started"
		return h.li
			.key(l.id)
			.children(LessonLink(h, l, name), " ", StatusBadge(h, STATE_TONE[state], STATE_LABEL[state]))
	}
	return sx(h.section, "std-section", ps.stdSection)
		.key("computing")
		.attrs({ id: "thinking-like-a-computer", "aria-label": COMPUTING_TITLE })
		.children(
			sx(h.h2, undefined, ps.sectionTitle).children(COMPUTING_TITLE),
			sx(h.p, undefined, ps.muted).children(
				`The beginnings of computer science and AI, unplugged and through play: step-by-step instructions, finding mistakes, repeats, sorting, and how computers learn from examples. These are this program's own ${COMPUTING_CODE} lessons, not Common Core.`,
			),
			extras.length > 0
				? sx(h.div, undefined, ps.card).children(
						sx(h.p, "extra-note", ps.extraNote).children(
							ExtraBadge(h, true),
							` ${extras.length} optional ${extras.length === 1 ? "lesson" : "lessons"}. Do them whenever your child is keen. They never put you behind.`,
						),
						sx(h.ul, undefined, ps.stdRows).children(extras.map(item)),
					)
				: h.p("No extra computing lessons at this level."),
			core.length > 0 &&
				Fold(h, {
					...options.fold("computing/core"),
					title: "In the main lessons",
					count: `${core.length} ${core.length === 1 ? "lesson borrows" : "lessons borrow"} a computing idea`,
					children: sx(h.ul, undefined, ps.stdRows).children(core.map(item)),
				}),
			h.p.children(
				h.a
					.attr("href", `#/search?q=${encodeURIComponent(COMPUTING_QUERY)}`)
					.children(`Find every "${COMPUTING_TITLE}" lesson, all levels`),
			),
		)
}
