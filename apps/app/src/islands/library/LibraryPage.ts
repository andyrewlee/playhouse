/**
 * The Library: everything in Playhouse, from pre-K to Grade 8. Pick a grade, a subject and a kind
 * (lessons, games, activities, worksheets, checks), or look for words or a Common Core code. The
 * choices are the address, so a parent can go back to them, keep them or send them.
 */
import {
	LEVEL_IDS,
	normalizeStandard,
	prekStandard,
	type CourseLesson,
	type LevelId,
} from "@playhouse/curriculum"
import type { LibraryIndex } from "@playhouse/content/library"
import { LEVEL_NAMES } from "@playhouse/family/api"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button, ButtonLink } from "@playhouse/uicontext/Button"
import { EmptyState } from "@playhouse/uicontext/EmptyState"
import { Input, Select } from "@playhouse/uicontext/FormControls"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { SkeletonList } from "@playhouse/uicontext/Skeleton"
import { color, corner, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Data, Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { EXTRA_LABEL, isExtra } from "../../parent/extras"
import { COURSE } from "../../course/data"
import { FAMILY } from "../../course/family"
import {
	countOf,
	KIND_LABEL,
	KINDS,
	listing,
	loadLibrary,
	SUBJECT_LABEL,
	SUBJECTS,
	type Ask,
	type Group,
	type Item,
	type Kind,
	type Subject,
} from "../../course/library"
import { fillText } from "../../course/personalize"
import { standardInfo } from "../../engine/standards"
import { daysOf, lessonProgress } from "../../parent/year"
import { isCodeQuery } from "../../parent/search"
import { Attempts, Log, Played, Settings } from "../atoms"
import { PrintNote } from "../course/parts"
import { ChoiceRow } from "../shared/ChoiceRow"
import { sx } from "../sx"

const Grade = Schema.Literals(LEVEL_IDS)

export const LibraryProps = Schema.Struct({
	q: Schema.String,
	grade: Schema.NullOr(Grade),
	subject: Schema.NullOr(Schema.Literals(SUBJECTS)),
	kind: Schema.Literals(KINDS),
})

const oneOf = <A extends string>(all: ReadonlyArray<A>, value: string | undefined): A | null =>
	all.find((a) => a === value) ?? null

/**
 * The page's props from the address. With nothing chosen, a kid's own grade; "all" asks for every
 * grade, and so do words to look for.
 */
export const libraryProps = (
	search: {
		readonly q?: string | undefined
		readonly grade?: string | undefined
		readonly subject?: string | undefined
		readonly kind?: string | undefined
	},
	own: LevelId | null,
): Ask => ({
	q: search.q?.trim() ?? "",
	grade: search.grade === undefined && !search.q ? own : oneOf(LEVEL_IDS, search.grade),
	subject: oneOf(SUBJECTS, search.subject),
	kind: oneOf(KINDS, search.kind) ?? "lessons",
})

/** The address that shows this. */
export const libraryPath = (ask: Ask): string => {
	const search = new URLSearchParams()
	if (ask.q) search.set("q", ask.q)
	search.set("grade", ask.grade ?? "all")
	if (ask.subject) search.set("subject", ask.subject)
	if (ask.kind !== "lessons") search.set("kind", ask.kind)
	return `library?${search.toString()}`
}

/** How many units show before "Show more". */
const PAGE = 12

const NARROW = "@container (max-width: 560px)"

const styles = stylex.create({
	page: { containerType: "inline-size" },
	bar: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		gap: space.md,
		marginBlockStart: space.xl,
		marginBlockEnd: space.lg,
	},
	grade: { inlineSize: "auto", minInlineSize: 176 },
	search: { inlineSize: "auto", minInlineSize: 250 },
	said: { margin: 0, marginBlockEnd: space.lg, fontSize: font.sm, color: color.muted },
	grades: {
		display: "grid",
		gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
		gap: space.lg,
	},
	gradeCard: {
		display: "grid",
		gap: space.xs,
		alignContent: "start",
		padding: space.xl,
		borderRadius: corner.card,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: color.line,
		backgroundColor: {
			default: color.panel,
			":hover": { default: null, "@media (hover: hover)": color.hover },
		},
		color: color.fg,
		textDecorationLine: "none",
	},
	gradeName: { fontSize: font.lg, fontWeight: weight.semibold },
	gradeNote: { fontSize: font.sm, color: color.muted, lineHeight: 1.45 },
	stage: { marginBlockStart: space.xxl, marginBlockEnd: space.md, fontSize: font.sm },
	unit: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "baseline",
		columnGap: space.md,
		marginBlockStart: space.xxl,
		marginBlockEnd: space.md,
	},
	unitTitle: { margin: 0, fontSize: font.base, fontWeight: weight.semibold },
	unitLink: {
		color: color.fg,
		textDecorationLine: { default: "none", ":hover": "underline" },
		textUnderlineOffset: "0.2em",
	},
	unitNote: { fontSize: font.meta, color: color.muted },
	list: {
		listStyle: "none",
		margin: 0,
		padding: 0,
		borderRadius: corner.card,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: color.line,
		backgroundColor: color.panel,
		overflow: "hidden",
	},
	row: {
		borderBlockStartWidth: { default: 1, ":first-child": 0 },
		borderBlockStartStyle: "solid",
		borderBlockStartColor: color.line,
	},
	link: {
		display: "grid",
		gridTemplateColumns: {
			default: "minmax(0, 1fr) auto fit-content(35%)",
			[NARROW]: "minmax(0, 1fr)",
		},
		alignItems: "center",
		columnGap: space.lg,
		rowGap: space.xxs,
		minBlockSize: 40,
		paddingBlock: space.md,
		paddingInline: space.xl,
		color: color.fg,
		textDecorationLine: "none",
		outlineOffset: -2,
		backgroundColor: {
			default: "transparent",
			":hover": { default: null, "@media (hover: hover)": color.hover },
		},
	},
	title: { fontSize: font.base, overflowWrap: "anywhere" },
	marks: { display: "inline-flex", gap: space.sm, marginInlineStart: space.md },
	codes: {
		display: "flex",
		gap: space.xs,
		flexWrap: "wrap",
		justifyContent: { default: "flex-end", [NARROW]: "flex-start" },
		gridColumn: { default: null, [NARROW]: "1 / -1" },
		gridRow: { default: null, [NARROW]: 2 },
	},
	note: {
		fontSize: font.meta,
		color: color.muted,
		textAlign: { default: "end", [NARROW]: "start" },
		minInlineSize: { default: 64, [NARROW]: 0 },
		overflowWrap: "anywhere",
	},
	more: { display: "flex", justifyContent: "center", marginBlockStart: space.xl },
})

export const LibraryMessage = UiSchema.TaggedEnum({
	Loaded: { index: Schema.Unknown },
	FailedLoad: {},
	ClickedRetry: {},
	PickedGrade: { grade: Schema.NullOr(Grade) },
	PickedSubject: { subject: Schema.NullOr(Schema.Literals(SUBJECTS)) },
	PickedKind: { kind: Schema.Literals(KINDS) },
	ClickedMore: {},
	ChangedQuery: { text: Schema.String },
	SubmittedSearch: {},
})
type LibraryMessage = typeof LibraryMessage.Type
type H = Html.H<LibraryMessage>

export const LibraryEvents = UiSchema.TaggedEnum({ RequestedPage: { path: Schema.String } })

class NotLoaded extends Data.TaggedError("NotLoaded") {}

/** Loads the index of games, activities, worksheets and checks. */
export class LoadLibrary extends Command.Service<LoadLibrary>()("library/Load", {
	success: LibraryMessage,
}) {
	static readonly layer = this.toLayer(() =>
		Effect.tryPromise({ try: loadLibrary, catch: () => new NotLoaded() }).pipe(
			Effect.map((index) => LibraryMessage.Loaded({ index })),
			Effect.orElseSucceed(() => LibraryMessage.FailedLoad()),
		),
	)
}

/** The wording of a code looked for, when the app knows it. */
export const codeText = (q: string): string | undefined => {
	const code = normalizeStandard(q)
	if (code) return standardInfo(code)?.text
	try {
		return prekStandard(q.trim().toUpperCase()).text
	} catch {
		return undefined
	}
}

export const LibraryPageNoDeps = Html.component({
	name: "LibraryPage",
	props: LibraryProps,
	model: Schema.Struct({
		index: Schema.NullOr(Schema.Unknown),
		failed: Schema.Boolean,
		shown: Schema.Finite,
		/** The search box's text, started from the address's search. */
		q: Schema.String,
	}),
	message: LibraryMessage,
	events: LibraryEvents,
	reads: { settings: Settings, attempts: Attempts, played: Played, log: Log },
}).make({
	init: ($) =>
		$.set({ index: null, failed: false, shown: PAGE, q: $.props.q }).run(LoadLibrary.make({})),
	update: {
		ChangedQuery: ($, { text }) => ({ ...$.model, q: text }),
		// Words to look for ask every grade, unless a grade was picked on purpose (libraryProps).
		SubmittedSearch: ($) => {
			const { grade, subject, kind, q } = $.props
			const own = $.reads.settings.current.level
			const search = new URLSearchParams()
			const text = $.model.q.trim()
			if (text) search.set("q", text)
			if (grade !== null && (grade !== own || q)) search.set("grade", grade)
			if (subject) search.set("subject", subject)
			if (kind !== "lessons") search.set("kind", kind)
			return $.emit(
				LibraryEvents.RequestedPage({ path: search.size ? `library?${search}` : "library" }),
			)
		},
		Loaded: ($, { index }) => ({ ...$.model, index, failed: false }),
		FailedLoad: ($) => ({ ...$.model, failed: true }),
		ClickedRetry: ($) => $.set({ ...$.model, failed: false }).run(LoadLibrary.make({})),
		PickedGrade: ($, { grade }) =>
			$.emit(LibraryEvents.RequestedPage({ path: libraryPath({ ...$.props, grade }) })),
		PickedSubject: ($, { subject }) =>
			$.emit(LibraryEvents.RequestedPage({ path: libraryPath({ ...$.props, subject }) })),
		PickedKind: ($, { kind }) =>
			$.emit(LibraryEvents.RequestedPage({ path: libraryPath({ ...$.props, kind }) })),
		ClickedMore: ($) => ({ ...$.model, shown: $.model.shown + PAGE }),
	},
	view: (h, model) => {
		const ask = h.props
		const { settings, attempts, played, log } = h.reads
		return sx(h.div, undefined, ps.page, styles.page).children(
			PageHeader(h, {
				title: ask.q ? `Results for “${ask.q}”` : "All lessons",
				description: ask.q
					? isCodeQuery(ask.q)
						? codeText(ask.q)
						: undefined
					: "Pre-K 3 to Grade 8. Math and English follow the Common Core: the list, used in most US states, of what a child should be able to do by the end of each grade.",
			}),
			Filters(h, ask, model.q),
			model.failed
				? EmptyState(h, {
						title: "The lessons didn't load",
						hint: "Check your connection and try again.",
						actions: Button(h, {}).on("click", LibraryMessage.ClickedRetry()).children("Try again"),
					})
				: model.index === null
					? SkeletonList(h, { label: "Loading the library", shape: "rows", count: 8 })
					: Results(h, ask, model.index as LibraryIndex, model.shown, {
							...lessonProgress({ settings, attempts, played, log }),
							name: settings.name.trim(),
						}),
		)
	},
})

function Filters(h: H, ask: Ask, q: string) {
	return sx(h.div, undefined, styles.bar)
		.attrs({ role: "group", "aria-label": "Show" })
		.children(
			h.form
				.attr("role", "search")
				.on("submit", LibraryMessage.SubmittedSearch())
				.children(
					sx(h.label, undefined, ps.srOnly)
						.attr("for", "library-search")
						.children("Search the library"),
					Input(h, { style: styles.search })
						.attrs({
							id: "library-search",
							type: "search",
							placeholder: "Search, or a code like 3.NF.1",
							enterkeyhint: "search",
							autocomplete: "off",
						})
						.value(q)
						.on("input", ({ value }) => LibraryMessage.ChangedQuery({ text: value })),
				),
			Select(h, { style: styles.grade })
				.attrs({ "aria-label": "Grade" })
				.value(ask.grade ?? "all")
				.on("change", ({ value }) => LibraryMessage.PickedGrade({ grade: oneOf(LEVEL_IDS, value) }))
				.children(
					h.option.attr("value", "all").children("Every grade"),
					LEVEL_IDS.map((id) => h.option.key(id).attr("value", id).children(LEVEL_NAMES[id])),
				),
			Select(h, { style: styles.grade })
				.attrs({ "aria-label": "Subject" })
				.value(ask.subject ?? "all")
				.on("change", ({ value }) =>
					LibraryMessage.PickedSubject({ subject: oneOf(SUBJECTS, value) }),
				)
				.children(
					h.option.attr("value", "all").children("Every subject"),
					SUBJECTS.map((id: Subject) =>
						h.option.key(id).attr("value", id).children(SUBJECT_LABEL[id]),
					),
				),
			ChoiceRow(h, {
				label: "Kind",
				value: ask.kind,
				options: KINDS.map((kind) => ({ value: kind, label: KIND_LABEL[kind] })),
				onChange: (value) =>
					LibraryMessage.PickedKind({ kind: oneOf<Kind>(KINDS, value) ?? "lessons" }),
			}),
		)
}

interface Reader {
	/** Lessons played or answered. */
	readonly done: ReadonlySet<string>
	/** What was marked done, day by day. */
	readonly marked: ReadonlySet<string>
	readonly name: string
}

const singular: Record<Kind, string> = {
	lessons: "lesson",
	games: "game",
	activities: "activity",
	worksheets: "worksheet",
	checks: "check",
}

function Results(h: H, ask: Ask, index: LibraryIndex, shown: number, reader: Reader) {
	if (ask.grade === null && !ask.q) return h.div.key("grades").children(Grades(h, ask, index))
	const groups = listing(ask, index)
	const total = countOf(groups)
	if (total === 0)
		return EmptyState(h, {
			title: "Nothing here matches",
			hint: "Try another grade or kind, a shorter word like “rhyme”, or a code like 3.NF.1.",
			actions: ButtonLink(
				h,
				`#/${libraryPath({ q: "", grade: ask.grade, subject: null, kind: "lessons" })}`,
			).children("Clear search and filters"),
		})
	return h.div.key("results").children(
		sx(h.p, undefined, styles.said)
			.attr("aria-live", "polite")
			.children(
				`${total.toLocaleString()} ${total === 1 ? singular[ask.kind] : KIND_LABEL[ask.kind].toLowerCase()}`,
			),
		// here a row opens the PDF itself
		ask.kind === "worksheets" && PrintNote(h),
		groups.slice(0, shown).map((group) => UnitGroup(h, group, ask, reader)),
		groups.length > shown &&
			sx(h.div, undefined, styles.more).children(
				Button(h, {}).on("click", LibraryMessage.ClickedMore()).children("Show more units"),
			),
	)
}

/** With no grade picked: each grade, and how much of this kind it has. */
function Grades(h: H, ask: Ask, index: LibraryIndex) {
	const stages: ReadonlyArray<readonly [string, ReadonlyArray<LevelId>]> = [
		["Early years", ["k1", "k2", "k3"]],
		["Elementary", ["g1", "g2", "g3", "g4", "g5"]],
		["Middle school", ["g6", "g7", "g8"]],
	]
	return stages.map(([title, ids]) =>
		h.section
			.key(title)
			.attr("aria-label", title)
			.children(
				sx(h.h2, undefined, styles.stage).children(title),
				sx(h.div, undefined, styles.grades).children(
					ids.map((id) => {
						const level = COURSE.levels.get(id)
						const n = countOf(listing({ ...ask, grade: id }, index))
						return sx(h.a, undefined, styles.gradeCard)
							.key(id)
							.attr("href", `#/${libraryPath({ ...ask, grade: id })}`)
							.children(
								sx(h.span, undefined, styles.gradeName).children(LEVEL_NAMES[id]),
								sx(h.span, undefined, styles.gradeNote).children(
									`${level ? `Ages ${level.ages} · ` : ""}${n} ${KIND_LABEL[ask.kind].toLowerCase()}`,
								),
								sx(h.span, undefined, styles.gradeNote).children(
									(level?.units ?? [])
										.filter((u) => !ask.subject || u.lessons.some((l) => l.strand === ask.subject))
										.slice(0, 3)
										.map((u) => u.title)
										.join(" · "),
								),
							)
					}),
				),
			),
	)
}

function UnitGroup(h: H, { unit, items }: Group, ask: Ask, reader: Reader) {
	return h.section
		.key(unit.id)
		.attr("aria-labelledby", `unit-${unit.id}`)
		.children(
			sx(h.div, undefined, styles.unit).children(
				sx(h.h2, undefined, styles.unitTitle)
					.id(`unit-${unit.id}`)
					.children(
						sx(h.a, undefined, styles.unitLink)
							.attr("href", `#/unit/${encodeURIComponent(unit.id)}`)
							.children(unit.title),
					),
				sx(h.span, undefined, styles.unitNote).children(
					ask.grade === null
						? `${LEVEL_NAMES[unit.level]} · Unit ${unit.number}`
						: `Unit ${unit.number}`,
				),
			),
			sx(h.ul, "library-list", styles.list).children(items.map((item) => Row(h, item, reader))),
		)
}

/** "Done" once every day of the lesson is, or how far it is. */
const standingOf = (
	lesson: Pick<CourseLesson, "id" | "sessions">,
	{ done, marked }: Pick<Reader, "done" | "marked">,
): string | null => {
	const days = daysOf(lesson, marked)
	if (days.done === days.of) return "Done"
	if (days.done > 0) return `${days.done} of ${days.of} days done`
	return done.has(lesson.id) ? "Done" : null
}

function Row(h: H, item: Item, reader: Reader) {
	const { name } = reader
	const edit = item.lesson === null ? undefined : FAMILY?.lessons[item.lesson]
	const lesson = item.lesson === null ? undefined : COURSE.lessons.get(item.lesson)
	const extra = lesson !== undefined && isExtra(lesson)
	const standing = lesson === undefined ? null : standingOf(lesson, reader)
	return sx(h.li, undefined, styles.row)
		.key(item.id)
		.children(
			sx(h.a, undefined, styles.link)
				.attrs({
					href: item.href,
					...(item.file ? { target: "_blank", rel: "noopener" } : {}),
				})
				.children(
					sx(h.span, undefined, styles.title).children(
						fillText(item.title, name),
						(edit !== undefined || extra || standing !== null) &&
							sx(h.span, undefined, styles.marks).children(
								edit !== undefined && Badge(h, { tone: "accent" }).children("Personalized"),
								extra && Badge(h, {}).children(EXTRA_LABEL),
								standing !== null &&
									Badge(h, standing === "Done" ? { tone: "success" } : { tone: "info" }).children(
										standing,
									),
							),
					),
					sx(h.span, undefined, styles.codes).children(
						item.standards
							.slice(0, 2)
							.map((code) => Badge(h, { emphasis: "outline" }).key(code).children(code)),
						item.standards.length > 2 &&
							Badge(h, { emphasis: "outline" })
								.key("more")
								.attr("title", item.standards.slice(2).join(", "))
								.children(`+${item.standards.length - 2}`),
					),
					sx(h.span, undefined, styles.note).children(item.note),
				),
		)
}

export const LibraryPage = LibraryPageNoDeps.pipe(Component.provide(LoadLibrary.layer))
