/**
 * Books, art and music: what a family does together beside the lessons. This week's three ideas, and the
 * books to read aloud and alone (packages/curriculum together.ts).
 */
import {
	doneKeys,
	IDEA_KINDS,
	IDEA_NAMES,
	ideaWeek,
	LEVEL_IDS,
	LEVEL_NAMES,
	nextSteps,
	unitWeeks,
	type Book,
	type Idea,
	type LevelId,
	type Together,
} from "@playhouse/curriculum"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { SkeletonList } from "@playhouse/uicontext/Skeleton"
import { color, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Data, Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseUnit } from "../../course/data"
import { fillText } from "../../course/personalize"
import { loadTogether } from "../../course/together"
import { addDays } from "../../engine/mastery"
import type { Settings as SettingsValue } from "../../engine/settings"
import { levelTracks, startsOf, touchedBefore } from "../../parent/year"
import { Attempts, Log, Played, Settings } from "../atoms"
import { ReadTogether } from "../weekly/ReadTogether"
import { TimerNote } from "../shared/TimerNote"
import { sx } from "../sx"

const Level = Schema.Literals(LEVEL_IDS)
/** The child's level, for the ideas, and the grades their books come from. */
const Levels = { level: Level, english: Level, world: Level }
interface FromLevels {
	readonly level: LevelId
	readonly english: LevelId
	readonly world: LevelId
}
const levelsOf = ({ level, english, world }: FromLevels): FromLevels => ({ level, english, world })

/** The level's weeks, with the books to read from `english` and those beside units from `world`. */
const loadFrom = async ({ level, english, world }: FromLevels): Promise<Together> => {
	const [own, reads, beside] = await Promise.all([
		loadTogether(level),
		loadTogether(english),
		loadTogether(world),
	])
	return {
		...own,
		readAloud: reads.readAloud,
		books: { ...reads.books, units: beside.books.units },
	}
}

export const TogetherMessage = UiSchema.TaggedEnum({
	Loaded: { together: Schema.Any },
	Failed: {},
	ClickedRetry: {},
	PickedWeek: { week: Schema.Finite },
})
type H = Html.H<typeof TogetherMessage.Type>

class NotLoaded extends Data.TaggedError("NotLoaded") {}

export class LoadTogether extends Command.Service<LoadTogether>()("together/Load", {
	args: Levels,
	success: TogetherMessage,
}) {
	static readonly layer = this.toLayer((levels) =>
		Effect.tryPromise({ try: () => loadFrom(levels), catch: () => new NotLoaded() }).pipe(
			Effect.map((together) => TogetherMessage.Loaded({ together })),
			Effect.orElseSucceed(() => TogetherMessage.Failed()),
		),
	)
}

const styles = stylex.create({
	weekHead: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		justifyContent: "space-between",
		gap: space.md,
	},
	turn: { display: "flex", gap: space.sm },
	ideas: { display: "grid", marginBlockEnd: space.xl },
	idea: {
		paddingBlock: space.xl,
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: color.line,
		maxWidth: "68ch",
	},
	kind: { fontSize: font.sm, color: color.muted, margin: 0 },
	title: { fontSize: font.lg, fontWeight: weight.semibold, marginBlock: space.xs },
	text: { marginBlock: space.sm, lineHeight: 1.5 },
	books: { listStyle: "none", padding: 0, margin: 0, display: "grid", maxWidth: "68ch" },
	book: {
		paddingBlock: space.lg,
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: color.line,
	},
	bookHead: { display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: space.md },
	name: { fontWeight: weight.semibold },
})

function IdeaPart(h: H, kind: (typeof IDEA_KINDS)[number], idea: Idea, settings: SettingsValue) {
	const name = settings.name.trim()
	const words = (text: string) => fillText(text, name)
	return sx(h.article, undefined, styles.idea)
		.key(kind)
		.children(
			sx(h.p, undefined, styles.kind).children(`${IDEA_NAMES[kind]} · about ${idea.minutes} min`),
			sx(h.h3, undefined, styles.title).children(words(idea.title)),
			sx(h.p, undefined, styles.text).children(words(idea.do)),
			idea.look
				? sx(h.p, undefined, styles.text)
						.key("look")
						.children(h.b(kind === "music" ? "Listen to: " : "Look at: "), words(idea.look))
				: null,
			idea.need.length > 0
				? sx(h.p, undefined, styles.text)
						.key("need")
						.children(h.b("You need: "), `${idea.need.join(", ")}.`)
				: null,
			TimerNote(h, settings, idea),
			sx(h.p, undefined, ps.small, ps.muted).children(words(idea.learn)),
		)
}

const BookList = (h: H, books: ReadonlyArray<Book>) =>
	sx(h.ul, undefined, styles.books).children(
		books.map((b) =>
			sx(h.li, undefined, styles.book)
				.key(`${b.title} ${b.by}`)
				.children(
					sx(h.div, undefined, styles.bookHead).children(
						sx(h.span, undefined, styles.name).children(b.title),
						sx(h.span, undefined, ps.small, ps.muted).children(b.by),
						b.easy ? Badge(h, { tone: "info", pill: true }).children("Start here") : null,
					),
					sx(h.p, undefined, styles.text).children(b.why),
					b.care
						? sx(h.p, undefined, ps.small).key("care").children(h.b("Good to know: "), b.care)
						: null,
				),
		),
	)

export const TogetherPageNoDeps = Html.component({
	name: "TogetherPage",
	props: Schema.Struct({ today: Schema.String, ...Levels }),
	model: Schema.Struct({
		together: Schema.NullOr(Schema.Any),
		failed: Schema.Boolean,
		/** The week on show, when the parent has turned to another. */
		week: Schema.NullOr(Schema.Finite),
	}),
	message: TogetherMessage,
	reads: { settings: Settings, attempts: Attempts, played: Played, log: Log },
}).make({
	init: ($) =>
		$.set({ together: null, failed: false, week: null }).run(LoadTogether.make(levelsOf($.props))),
	update: {
		Loaded: ($, { together }) => $.evolve({ together, failed: false }),
		Failed: ($) => $.evolve({ failed: true }),
		ClickedRetry: ($) => $.evolve({ failed: false }).run(LoadTogether.make(levelsOf($.props))),
		PickedWeek: ($, { week }) => $.evolve({ week }),
	},
	view: (h, model) => {
		const { settings, attempts, played, log } = h.reads
		const { today } = h.props
		const { level, english } = h.props
		const name = settings.name.trim()
		const header = PageHeader(h, {
			title: "Books, art and music",
			description: `${LEVEL_NAMES[level]}. Choose a reading here or use a book you have. Pick an activity you can do with what’s at home.`,
		})
		const page = sx(h.div, undefined, ps.page)
		const tracks = levelTracks(level, settings)
		const done = doneKeys(tracks, log, touchedBefore(attempts, played, addDays(today, 1)))
		if (model.failed)
			return page.children(
				header,
				Callout(h, { tone: "warning" }, "These couldn't be loaded. Check your connection."),
				Button(h, { tone: "neutral" })
					.on("click", TogetherMessage.ClickedRetry())
					.children("Try again"),
				ReadTogether(h, english, ideaWeek(tracks, done)),
			)
		if (!model.together)
			return page.children(header, SkeletonList(h, { label: "Loading books and ideas", count: 4 }))

		const { weeks, books, readAloud } = model.together as Together
		const current = Math.min(weeks.length, ideaWeek(tracks, done))
		const week = model.week ?? current
		const story = ReadTogether(h, english, week, readAloud)
		const ideas = weeks[week - 1]
		const turn = (to: number, label: string) =>
			Button(h, { tone: "neutral", emphasis: "soft", size: "sm" })
				.disabled(!weeks[to - 1])
				.attr("aria-label", `${label} week`)
				.on("click", TogetherMessage.PickedWeek({ week: to }))
				.children(label)

		// The units the child is in now come first, then the rest in the year's order.
		const starts = startsOf({ settings, attempts, played, log }, tracks)
		const currentUnits = new Set(tracks.map((t) => nextSteps(t, done, 1, starts[t.id])[0]?.unitId))
		const order = new Map(
			tracks.flatMap((t) =>
				unitWeeks(t, done).map(
					(u, i) =>
						[
							u.unitId,
							currentUnits.has(u.unitId) ? 0 : u.done >= u.steps ? 1000 + i : u.from,
						] as const,
				),
			),
		)
		const units = [...books.units].sort(
			(a, b) => (order.get(a.unit) ?? 999) - (order.get(b.unit) ?? 999),
		)
		return page.children(
			header,
			ideas
				? h.section
						.key("ideas")
						.attr("aria-labelledby", "ideas-title")
						.children(
							sx(h.div, undefined, styles.weekHead).children(
								sx(h.h2, undefined, ps.sectionTitle)
									.id("ideas-title")
									.children(week === current ? "This week" : `Week ${week}`),
								sx(h.div, undefined, styles.turn).children(
									turn(week - 1, "Earlier"),
									turn(week + 1, "Later"),
								),
							),
							sx(h.div, undefined, styles.ideas).children(
								IDEA_KINDS.map((kind) => IdeaPart(h, kind, ideas[kind], settings)),
							),
						)
				: null,
			books.together.length > 0 || story
				? h.section
						.key("together")
						.children(
							sx(h.h2, undefined, ps.sectionTitle).children("Read aloud together"),
							english === level
								? null
								: sx(h.p, undefined, ps.small, ps.muted).children(
										`Books for ${LEVEL_NAMES[english]}, the grade your child does English in.`,
									),
							story,
							BookList(h, books.together),
						)
				: null,
			books.alone.length > 0
				? h.section
						.key("alone")
						.children(
							sx(h.h2, undefined, ps.sectionTitle).children(
								english === "k1" || english === "k2"
									? "To look through on their own"
									: "To read on their own",
							),
							BookList(h, books.alone),
						)
				: null,
			units.length > 0
				? h.section.key("units").children(
						sx(h.h2, undefined, ps.sectionTitle).children("To go with science and history"),
						units.map((u) => {
							const unit = courseUnit(u.unit)
							return unit
								? h.div
										.key(u.unit)
										.children(
											h.h3.children(
												h.a
													.attr("href", `#/unit/${encodeURIComponent(u.unit)}`)
													.children(fillText(unit.title, name)),
											),
											BookList(h, u.books),
										)
								: null
						}),
					)
				: null,
		)
	},
})

export const TogetherPage = TogetherPageNoDeps.pipe(Component.provide(LoadTogether.layer))
