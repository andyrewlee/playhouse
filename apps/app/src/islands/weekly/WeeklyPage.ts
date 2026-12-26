/**
 * The parts of a week that build all year: Word work (ten minutes a day), the math mix and the talk about a whole
 * book (once a week). Each opens on the child's own week: it goes by the days ticked on Today, so a sick week
 * holds its place.
 */
import {
	bookKey,
	LEVEL_IDS,
	YEAR_WEEKS,
	LEVEL_NAMES,
	mixKey,
	readingWeeks,
	weekAfter,
	wordDay,
	wordKey,
	type LevelId,
	type Together,
} from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { SkeletonList } from "@playhouse/uicontext/Skeleton"
import { Data, Effect, Schema } from "effect"
import { Command, Component, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { loadTogether } from "../../course/together"
import { Log, Settings } from "../atoms"
import { sx } from "../sx"
import { BookPart, bookTitle } from "./book"
import { ReadTogether } from "./ReadTogether"
import { MixPart } from "./mix"
import { styles } from "./styles"
import { WordsWeek } from "./words"

const Level = Schema.Literals(LEVEL_IDS)
export const WEEKLY_KINDS = ["words", "mix", "book"] as const
export type WeeklyKind = (typeof WEEKLY_KINDS)[number]

export const WeeklyMessage = UiSchema.TaggedEnum({
	Loaded: { together: Schema.Any },
	Failed: {},
	ClickedRetry: {},
	PickedWeek: { week: Schema.Finite },
})
type H = Html.H<typeof WeeklyMessage.Type>

class NotLoaded extends Data.TaggedError("NotLoaded") {}

export class LoadWeekly extends Command.Service<LoadWeekly>()("weekly/Load", {
	args: { level: Level },
	success: WeeklyMessage,
}) {
	static readonly layer = this.toLayer(({ level }) =>
		Effect.tryPromise({ try: () => loadTogether(level), catch: () => new NotLoaded() }).pipe(
			Effect.map((together: Together) => WeeklyMessage.Loaded({ together })),
			Effect.orElseSucceed(() => WeeklyMessage.Failed()),
		),
	)
}

interface Part {
	readonly title: string
	readonly about: string
	readonly key: (level: LevelId) => string
	/** How many weeks there are, the child's own, and a week's title and body. */
	readonly at: (
		together: Together,
		days: number,
	) => {
		readonly weeks: number
		readonly now: number
		readonly show: (
			h: H,
			week: number,
			timers: boolean,
		) => { title: string; body: ReadonlyArray<View.Content<typeof WeeklyMessage.Type> | null> }
	}
}

const PARTS: Readonly<Record<WeeklyKind, Part>> = {
	words: {
		title: "Word work",
		about: "About ten minutes a day.",
		key: wordKey,
		at: ({ words = [] }, days) => {
			const now = wordDay(days, words.length)
			return {
				weeks: words.length,
				now: now.week,
				show: (h, week) => ({
					title: words[week - 1]!.focus,
					body: WordsWeek(h, words[week - 1]!, week === now.week ? now.day : undefined, week === 1),
				}),
			}
		},
	},
	mix: {
		title: "Weekly math mix",
		about: "Once a week, about half an hour: old and new problems in any order.",
		key: mixKey,
		at: ({ mix = [] }, days) => ({
			weeks: mix.length,
			now: weekAfter(days, mix.length),
			show: (h, week, timers) => ({
				title: mix[week - 1]!.timed && timers ? "against the clock" : "a bit of everything",
				body: MixPart(h, mix[week - 1]!, timers),
			}),
		}),
	},
	book: {
		title: "Talk about the book",
		about:
			"Read a whole book over several weeks or open “Read here” for a short reading and writing activity.",
		key: bookKey,
		at: ({ reading = [] }, days) => {
			const all = readingWeeks(reading)
			return {
				weeks: all.length,
				now: weekAfter(days, all.length),
				show: (h, week) => ({
					title: bookTitle(all[week - 1]!),
					body: BookPart(h, all[week - 1]!),
				}),
			}
		},
	},
}

export const WeeklyPageNoDeps = Html.component({
	name: "WeeklyPage",
	props: Schema.Struct({
		today: Schema.String,
		level: Level,
		kind: Schema.Literals(WEEKLY_KINDS),
	}),
	model: Schema.Struct({
		together: Schema.NullOr(Schema.Any),
		failed: Schema.Boolean,
		/** The week on show, when the parent has turned to another. */
		week: Schema.NullOr(Schema.Finite),
	}),
	message: WeeklyMessage,
	reads: { log: Log, settings: Settings },
}).make({
	init: ($) =>
		$.set({ together: null, failed: false, week: null }).run(
			LoadWeekly.make({ level: $.props.level }),
		),
	update: {
		Loaded: ($, { together }) => $.evolve({ together, failed: false }),
		Failed: ($) => $.evolve({ failed: true }),
		ClickedRetry: ($) => $.evolve({ failed: false }).run(LoadWeekly.make({ level: $.props.level })),
		PickedWeek: ($, { week }) => $.evolve({ week }),
	},
	view: (h, model) => {
		const { today, level, kind } = h.props
		const part = PARTS[kind]
		const header = PageHeader(h, {
			title: part.title,
			description: `${LEVEL_NAMES[level]}. ${part.about}`,
		})
		const page = sx(h.div, undefined, ps.page)
		const key = part.key(level)
		const days = new Set(
			h.reads.log.filter((e) => e.key === key && e.day < today).map((e) => e.day),
		).size
		if (model.failed)
			return page.children(
				header,
				Callout(h, { tone: "warning" }, "This couldn't be loaded. Check your connection."),
				Button(h, { tone: "neutral" })
					.on("click", WeeklyMessage.ClickedRetry())
					.children("Try again"),
				kind === "book" ? ReadTogether(h, level, weekAfter(days, YEAR_WEEKS)) : null,
			)
		if (!model.together)
			return page.children(header, SkeletonList(h, { label: "Loading this week", count: 5 }))

		const { weeks, now, show } = part.at(model.together as Together, days)
		if (weeks === 0)
			return page.children(
				header,
				Callout(h, { tone: "info" }, `${LEVEL_NAMES[level]} doesn't have this.`),
			)
		const week = model.week ?? now
		const { title, body } = show(h, week, h.reads.settings.timers !== false)
		const turn = (to: number, label: string) =>
			Button(h, { tone: "neutral", emphasis: "soft", size: "sm" })
				.disabled(to < 1 || to > weeks)
				.attr("aria-label", `${label} week`)
				.on("click", WeeklyMessage.PickedWeek({ week: to }))
				.children(label)
		return page.children(
			header,
			sx(h.div, undefined, styles.head).children(
				sx(h.h2, undefined, ps.sectionTitle).children(`Week ${week}: ${title}`),
				sx(h.div, undefined, styles.turn).children(
					turn(week - 1, "Earlier"),
					turn(week + 1, "Later"),
				),
			),
			sx(h.div, undefined, styles.column)
				.key(`${kind} ${week}`)
				.children(kind === "book" ? ReadTogether(h, level, week) : null, ...body),
		)
	},
})

export const WeeklyPage = WeeklyPageNoDeps.pipe(Component.provide(LoadWeekly.layer))
