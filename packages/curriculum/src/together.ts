/**
 * What a family does together beside the lessons: a week's art, music and moving ideas, and the books to read.
 * Written in content/weekly/<band>.json (a band's three years, or two before Kindergarten) and
 * content/books/<level>.json; the build gives each level its own year of ideas with its books.
 */
import * as Schema from "effect/Schema"
import { YEAR_WEEKS, weekReached, type Track } from "./year"
import type { LevelId } from "./types"

const text = Schema.String.check(Schema.isMinLength(2))

export const IdeaSchema = Schema.Struct({
	title: text,
	/** What to do, said to the parent. */
	do: text,
	need: Schema.Array(text),
	minutes: Schema.Finite,
	/** What it builds, in a sentence. */
	learn: text,
	/** A real work to look at or listen to, with its maker. */
	look: Schema.optionalKey(text),
})
export type Idea = typeof IdeaSchema.Type

export const IDEA_KINDS = ["art", "music", "body"] as const
export type IdeaKind = (typeof IDEA_KINDS)[number]
export const IDEA_NAMES: Readonly<Record<IdeaKind, string>> = {
	art: "Art",
	music: "Music",
	body: "Moving and health",
}

export const WeekSchema = Schema.Struct({ art: IdeaSchema, music: IdeaSchema, body: IdeaSchema })
export type Week = typeof WeekSchema.Type

export const BANDS = ["prek", "k2", "g3-5", "g6-8"] as const
export type Band = (typeof BANDS)[number]
export const BandSchema = Schema.Struct({
	band: Schema.Literals(BANDS),
	years: Schema.Array(Schema.Struct({ weeks: Schema.Array(WeekSchema) })),
})

export const BookSchema = Schema.Struct({
	title: text,
	by: text,
	year: Schema.Finite,
	kind: Schema.Literals(["story", "true", "poems", "folktale", "comic"]),
	/** Why a child or a parent would want it. */
	why: text,
	/** A good one to start with. */
	easy: Schema.optionalKey(Schema.Boolean),
	/** What a parent should know before opening it: a death, a war, a frightening part. */
	care: Schema.optionalKey(text),
})
export type Book = typeof BookSchema.Type

export const BooksSchema = Schema.Struct({
	level: Schema.String,
	/** To read aloud together. */
	together: Schema.Array(BookSchema),
	/** For the child to read on their own. */
	alone: Schema.Array(BookSchema),
	/** Two that go with a science or history unit. */
	units: Schema.Array(Schema.Struct({ unit: Schema.String, books: Schema.Array(BookSchema) })),
})
export type Books = typeof BooksSchema.Type

const StorySchema = Schema.Struct({ title: text, text })

/** A week of word work: one spelling to read, build, write and read again, ten minutes a day. */
export const WordWeekSchema = Schema.Struct({
	focus: text,
	/** What to tell the child about it. *Stars* mark an example. */
	say: text,
	read: Schema.Array(text),
	/** What the words mean, for the grades past spelling. */
	means: Schema.optionalKey(Schema.Array(Schema.Struct({ word: text, means: text }))),
	/** Words that turn into one another, a part at a time. */
	chain: Schema.optionalKey(Schema.Array(text)),
	spell: Schema.Array(text),
	/** Common words that don't sound the way they look, or not yet. */
	tricky: Schema.Array(text),
	/** To say slowly for the child to write. */
	sentences: Schema.Array(text),
	/** To read aloud: in Grade 1, only spellings taught so far. */
	story: Schema.optionalKey(StorySchema),
	/** More to read of the same kind, for a child who needs more practice than one story. */
	more: Schema.optionalKey(Schema.Array(StorySchema)),
})
export type WordWeek = typeof WordWeekSchema.Type

export const WordsSchema = Schema.Struct({
	level: Schema.String,
	weeks: Schema.Array(WordWeekSchema),
})

/** A problem of the weekly mix, with its answer and the lesson to go back to. */
export const MixProblemSchema = Schema.Struct({
	ask: text,
	answer: Schema.String.check(Schema.isMinLength(1)),
	/** The lesson that teaches it. */
	from: text,
	/** How to do it, for a parent who has forgotten. */
	how: Schema.optionalKey(text),
	/** Sums that prove the answer, like "3*24+5 = 77". The tests work them out; no page shows them. */
	check: Schema.optionalKey(text),
})
/** A week of mixed math: old and new problems out of order, so a child has to decide what each one is. */
export const MixWeekSchema = Schema.Struct({
	/** Minutes on the clock, in the weeks that are practice for a timed test. */
	timed: Schema.optionalKey(
		Schema.Finite.annotate({
			description: "Minutes on the clock, in a few weeks only. Leave it out for no clock.",
		}),
	),
	problems: Schema.Array(MixProblemSchema),
})
export type MixWeek = typeof MixWeekSchema.Type
export const MixSchema = Schema.Struct({ level: Schema.String, weeks: Schema.Array(MixWeekSchema) })

/** A week with a whole book: what to read, what to ask, and the next step of a long piece of writing. */
export const BookWeekSchema = Schema.Struct({
	/** "Chapters 1 to 4". */
	read: text,
	talk: Schema.Array(Schema.Struct({ ask: text, listen: text })),
	words: Schema.Array(Schema.Struct({ word: text, means: text })),
	write: text,
	/** Another book the family reads this week in place of the course's. */
	instead: Schema.optionalKey(Schema.Struct({ title: text, by: text })),
})
export type BookWeek = typeof BookWeekSchema.Type
export const SharedBookSchema = Schema.Struct({
	title: text,
	by: text,
	year: Schema.Finite,
	why: text,
	/** Where the whole text is free, when it is. */
	free: Schema.optionalKey(text),
	care: Schema.optionalKey(text),
	/** The long piece of writing that grows beside it, and what a good one has. */
	piece: Schema.Struct({ ask: text, good: Schema.Array(text) }),
	weeks: Schema.Array(BookWeekSchema),
})
export type SharedBook = typeof SharedBookSchema.Type
export const ReadingSchema = Schema.Struct({
	level: Schema.String,
	books: Schema.Array(SharedBookSchema),
})

export const ReadAloudSchema = Schema.Struct({
	title: text,
	story: text,
	act: text,
	recall: text,
	think: text,
})
export type ReadAloud = typeof ReadAloudSchema.Type

/** One level's own part: `together-<level>.json`. */
export interface Together {
	readonly readAloud?: readonly ReadAloud[] | undefined
	readonly weeks: readonly Week[]
	readonly books: Books
	/** Its weeks of word work, for the grades that have it. */
	readonly words?: readonly WordWeek[] | undefined
	/** Its weeks of mixed math. */
	readonly mix?: readonly MixWeek[] | undefined
	/** The whole books of the year, 36 weeks in all. */
	readonly reading?: readonly SharedBook[] | undefined
}

/** Days of word work in a week. */
export const WORD_DAYS = 5

/**
 * The week and day of word work a child is on, both from 1. It goes by the days they have done, not the
 * calendar, so a week off is only a week off.
 */
export function wordDay(daysDone: number, weeks: number): { week: number; day: number } {
	const last = Math.max(0, weeks * WORD_DAYS - 1)
	const at = Math.min(daysDone, last)
	return { week: Math.floor(at / WORD_DAYS) + 1, day: (at % WORD_DAYS) + 1 }
}

/** The week, from 1, of something done once a week: the one after the weeks done. */
export const weekAfter = (daysDone: number, weeks: number): number =>
	Math.max(1, Math.min(daysDone + 1, weeks))

/** A week of the year's whole books with the book it belongs to, and which of the book's weeks it is. */
export interface ReadingWeek {
	readonly book: SharedBook
	readonly part: number
	readonly week: BookWeek
}
export const readingWeeks = (books: readonly SharedBook[]): readonly ReadingWeek[] =>
	books.flatMap((book) => book.weeks.map((week, i) => ({ book, part: i + 1, week })))

const YEARS: Readonly<Record<Band, readonly LevelId[]>> = {
	prek: ["k1", "k2"],
	k2: ["k3", "g1", "g2"],
	"g3-5": ["g3", "g4", "g5"],
	"g6-8": ["g6", "g7", "g8"],
}

/** The band a level is in, and which of its years it takes. */
export function bandOf(level: LevelId): { readonly band: Band; readonly year: number } {
	for (const band of BANDS) {
		const year = YEARS[band].indexOf(level)
		if (year >= 0) return { band, year }
	}
	throw new Error(`No band for ${level}`)
}

/** The week of ideas a family is on: as far as the subject furthest along. 1 at the start. */
export const ideaWeek = (tracks: readonly Track[], done: ReadonlySet<string>): number =>
	Math.min(YEAR_WEEKS, Math.max(1, ...tracks.map((t) => weekReached(t, done))))
