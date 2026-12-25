/**
 * The weekly one-minute read (after Once's weekly oral reading
 * checks). Once a week the child reads a short decodable passage aloud for one minute while the
 * grown-up taps any word read wrong (a skipped word counts as wrong; a word fixed straight away
 * counts as right). The score is words read right in one minute. It is scored by the grown-up and
 * kept in this browser's localStorage only: no recording, no speech recognition.
 *
 * Up to Kindergarten the passages are the decodable books already in the course (each book lesson's
 * story pages), so the text always matches what the child has been taught. In Grade 1 they are
 * the stories of its Word work, which use only spellings taught so far, and after that the reading
 * passages of the grade the child does English in. From Grade 1 a read is held to the published norms
 * (`NORMS`). Pure functions, plus load and save.
 */
import {
	gradeOfLevel,
	isPrekLevel,
	wordDay,
	type CourseLesson,
	type LevelId,
	type WordWeek,
} from "@playhouse/curriculum"
import { readingOf } from "../course/reading"

export interface Passage {
	/** The book lesson the passage comes from. */
	lessonId: string
	title: string
	/** The words as written, punctuation kept ("Tap,"). */
	words: string[]
}

/** One saved read. */
export interface FluencyRead {
	id: string
	/** The day it was done (YYYY-MM-DD). */
	day: string
	/** The Monday of that week (YYYY-MM-DD). */
	week: string
	passageId: string
	title: string
	/** Words read, up to the last one the child reached. */
	read: number
	/** Words read wrong or skipped. */
	errors: number
	/** Seconds the child read for (60, or less when the passage ran out first). */
	seconds: number
	/** Words read right in one minute. */
	wcpm: number
	/** The words read wrong, to practice. */
	missed: string[]
	/** The grade the passage is from; missing on reads saved before there was more than Kindergarten. */
	level?: LevelId
	/** How far through that grade the child was, from Grade 1. */
	season?: Season
}

export const READ_SECONDS = 60

const BOOK_TITLE = /^read the book:\s*/i

/**
 * The decodable passages in the course, in plan order, one per book: each lesson's story pages
 * with written text, joined. A book read again later (a reread or a celebration) is not repeated.
 */
export function passages(lessons: readonly CourseLesson[]): Passage[] {
	const out: Passage[] = []
	const seen = new Set<string>()
	for (const lesson of lessons) {
		for (const s of lesson.interactive?.screens ?? []) {
			if (s.type !== "story") continue
			const text = s.pages
				.map((p) => p.text ?? "")
				.join(" ")
				.trim()
			if (!text || seen.has(text)) continue
			seen.add(text)
			const words = text.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w))
			if (words.length < 20) continue
			out.push({ lessonId: lesson.id, title: lesson.title.replace(BOOK_TITLE, ""), words })
		}
	}
	return out
}

/**
 * The passage to suggest: the latest book the child has met (played or logged), which is at their
 * level and familiar, as Once does with last week's book; the first book before any.
 */
export function suggestPassage(
	list: readonly Passage[],
	met: ReadonlySet<string>,
): Passage | undefined {
	return [...list].reverse().find((p) => met.has(p.lessonId)) ?? list[0]
}

// ---------------------------------------------------------------- from Grade 1

/** The grade of the one-minute read: the one the child does English in, and Kindergarten's books before that. */
export const readLevel = (current: LevelId, english: LevelId | undefined): LevelId => {
	const level = english ?? current
	return isPrekLevel(level) ? "k3" : level
}

/** The reads of one grade. A new grade's passages are harder, so its reads aren't set beside the last one's. */
export const readsOf = (reads: readonly FluencyRead[], level: LevelId): FluencyRead[] =>
	reads.filter((r) => (r.level ?? "k3") === level)

/** In Grade 1 the parent reads most of the lessons' passages aloud, so its passages are the Word work stories. */
export const readsStories = (level: LevelId): boolean => level === "g1"

/** The Word work stories in order, and those of the weeks behind a child who has done `days` of it. */
export function storyPassages(
	level: LevelId,
	weeks: readonly WordWeek[],
	days: number,
): { list: Passage[]; met: ReadonlySet<string> } {
	const now = wordDay(days, weeks.length).week
	const met = new Set<string>()
	const list = weeks.flatMap(({ story, more = [] }, week) =>
		[...(story ? [story] : []), ...more].flatMap(({ title, text }, i) => {
			const words = spoken(text)
				.split(/\s+/)
				.filter((w) => /[A-Za-z0-9]/.test(w))
			if (words.length < 20) return []
			const lessonId = `${level}-words-${week + 1}-${i + 1}`
			if (week + 1 < now) met.add(lessonId)
			return [{ lessonId, title, words }]
		}),
	)
	return { list, met }
}

/** Enough for the fastest reader's minute. */
const PAGE_WORDS = 240
/** Too few words to fill much of a minute, in the first two grades and after. */
const LEAST_WORDS = [80, 140] as const
/** Written with mistakes to fix, or a list of sayings. */
const NOT_PROSE = /\b(?:draft|phrases)\b/i

/** Markdown as it is read aloud. */
const spoken = (text: string) =>
	text
		.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/[*_\\]/g, "")

/**
 * The first page of each lesson's reading passage, in the lessons' order. Only plain paragraphs count: a poem,
 * a play, a table or a list isn't read at a steady pace, so a passage made of those is left out, and
 * so are notes in italics and headings.
 */
export function gradePassages(lessons: readonly CourseLesson[]): Passage[] {
	const out: Passage[] = []
	for (const lesson of lessons) {
		const text = readingOf(lesson)
		if (!text || /^\W*(?:cast of )?characters\b/im.test(text)) continue
		let title: string | undefined
		const words: string[] = []
		let left = 0
		for (const raw of text.split(/\n\s*\n/)) {
			const part = raw.trim()
			const heading = /^#+\s+(.*)$/.exec(part)
			if (heading) {
				// A second text begins: the first is the one to read.
				if (words.length > 0) break
				title = spoken(heading[1]!)
					.replace(/^(?:text|story)(?: \d+)?: /i, "")
					.replace(/\s*\([^)]*\)$/, "")
				continue
			}
			if (/\n/.test(part) || /^(?:[|>\-+]|\d+[.)]\s)/.test(part)) {
				left++
				continue
			}
			// A note in italics, or who wrote it.
			if (/^([*_]+)[^*_]+\1$/.test(part) || /^by \w+( \w+)?$/i.test(spoken(part))) continue
			if (words.length < PAGE_WORDS)
				words.push(
					...spoken(part)
						.split(/\s+/)
						.filter((w) => /[A-Za-z0-9]/.test(w)),
				)
		}
		const least = LEAST_WORDS[(gradeOfLevel(lesson.level) ?? 0) <= 2 ? 0 : 1]
		title ??= lesson.title
		if (words.length < least || left > 2 || NOT_PROSE.test(title)) continue
		out.push({ lessonId: lesson.id, title, words })
	}
	return out
}

/** Lessons just finished were read aloud this week or last, which makes a read faster than it is. */
const TOO_FRESH = 3

/** The passages without the one read last time, and the one to suggest. */
export function choiceOf(
	list: readonly Passage[],
	met: ReadonlySet<string>,
	reads: readonly FluencyRead[],
	from = 0,
): { list: Passage[]; suggestedId: string | null } {
	const last = latestRead(reads)?.passageId
	return {
		list: list.length > 1 ? list.filter((p) => p.lessonId !== last) : [...list],
		suggestedId: nextPassage(list, met, reads, from)?.lessonId ?? null,
	}
}

/**
 * The passage to suggest from Grade 1: one from the lessons behind the child, so its spellings are
 * taught, but not one of the last few, and not one read for a minute before while there are others.
 * Never the one read last time.
 */
export function nextPassage(
	list: readonly Passage[],
	met: ReadonlySet<string>,
	reads: readonly FluencyRead[],
	from = 0,
): Passage | undefined {
	const last = latestRead(reads)?.passageId
	const others = list.filter((p) => p.lessonId !== last)
	const used = new Set(reads.map((r) => r.passageId))
	const behind = others.filter((p) => met.has(p.lessonId))
	const rested = behind.slice(0, -TOO_FRESH)
	const latestNew = (some: readonly Passage[]) => some.findLast((p) => !used.has(p.lessonId))
	const start = list[from]
	return (
		latestNew(rested) ??
		latestNew(behind) ??
		(behind.length > 0
			? // All read before: the one read longest ago.
				[...behind].sort(
					(a, b) =>
						reads.findLastIndex((r) => r.passageId === a.lessonId) -
						reads.findLastIndex((r) => r.passageId === b.lessonId),
				)[0]
			: (others.find((p) => p === start) ?? others[0]))
	)
}

export const latestRead = (reads: readonly FluencyRead[]): FluencyRead | undefined =>
	[...reads].sort((a, b) => a.day.localeCompare(b.day)).at(-1)

// ---------------------------------------------------------------- the norms

export type Season = "fall" | "winter" | "spring"

/**
 * The third of the grade the child is in, by the share of its English behind them: a family may begin a grade in
 * any month, so the calendar would hold a child to words they had no time to learn.
 */
export const seasonAt = (share: number): Season =>
	share < 1 / 3 ? "fall" : share < 2 / 3 ? "winter" : "spring"

/** Words read right in a minute by the reader in the middle (50 in 100), and by the one faster than 75 in 100. */
type Norm = readonly [middle: number, fast: number]

/**
 * Hasbrouck, J. & Tindal, G. (2017), "An update to compiled ORF norms" (Technical Report No. 1702),
 * Behavioral Research and Teaching, University of Oregon: the 50th and 75th percentiles, from
 * https://www.readingrockets.org/topics/fluency/articles/fluency-norms-chart-2017-update
 * There are none for Kindergarten, the start of Grade 1, or after Grade 6.
 */
export const NORMS: Readonly<Record<number, Readonly<Partial<Record<Season, Norm>>>>> = {
	1: { winter: [29, 59], spring: [60, 91] },
	2: { fall: [50, 84], winter: [84, 109], spring: [100, 124] },
	3: { fall: [83, 104], winter: [97, 137], spring: [112, 139] },
	4: { fall: [94, 125], winter: [120, 143], spring: [133, 160] },
	5: { fall: [121, 153], winter: [133, 160], spring: [146, 169] },
	6: { fall: [132, 159], winter: [145, 166], spring: [146, 173] },
}
/** The same authors: 10 or more words under the middle asks for help with fluency, and within 10 is as expected. */
const UNDER = 10
/** Missing more than 1 word in 20 is the thing to work on, however fast the read. */
const MISSED = 1 / 20

const WHEN: Readonly<Record<Season, string>> = {
	fall: "early in",
	winter: "in the middle of",
	spring: "late in",
}

export interface Meaning {
	readonly pace: "slow" | "steady" | "fast" | "unknown"
	/** What the number means and what to do next, in one line for the parent. */
	readonly text: string
	/** Slow twice in a row: time for the grade's guide to slow reading. */
	readonly guide: boolean
}

const paceOf = (read: Pick<FluencyRead, "wcpm" | "level" | "season">): Meaning["pace"] => {
	const norm = normOf(read)
	if (!norm) return "unknown"
	return read.wcpm <= norm[0] - UNDER ? "slow" : read.wcpm > norm[1] ? "fast" : "steady"
}

/** The words a read is held to. After Grade 6 it is the end of Grade 6: nobody has published later ones. */
export function normOf(read: Pick<FluencyRead, "level" | "season">): Norm | undefined {
	const grade = gradeOfLevel(read.level ?? "k3") ?? 0
	return grade > 6 ? NORMS[6]!.spring : NORMS[grade]?.[read.season ?? "fall"]
}

/** What a read means. `before` is the grade's reads up to it, without it. Null up to Kindergarten. */
export function meaningOf(
	read: Pick<FluencyRead, "wcpm" | "level" | "season" | "read" | "errors">,
	before: readonly FluencyRead[],
): Meaning | null {
	const grade = gradeOfLevel(read.level ?? "k3") ?? 0
	if (grade < 1) return null
	const pace = paceOf(read)
	const careless = read.read > 0 && read.errors / read.read > MISSED
	const missing =
		"More than 1 word in 20 was wrong, so work on that before speed: ask them to slow down and look at every part of a word."
	const norm = normOf(read)
	if (!norm)
		return {
			pace,
			text: careless
				? missing
				: "Nobody has published a number for the start of Grade 1. Getting each word right is what counts now: keep reading aloud every day.",
			guide: false,
		}
	const middle =
		grade > 6
			? `a reader in the middle at the end of Grade 6 reads about ${norm[0]}, and nobody has published a number for later grades`
			: `a reader in the middle, ${WHEN[read.season ?? "fall"]} Grade ${grade}, reads about ${norm[0]}`
	if (pace === "slow") {
		const last = latestRead(before)
		const guide = last !== undefined && paceOf(last) === "slow"
		return {
			pace,
			text: guide
				? `Slow, two reads in a row: ${middle}. Open the guide to slow reading for what to do.`
				: `Slow: ${middle}. One slow read can be a bad day. Have your child read the same page aloud three times this week, then do the next read.`,
			guide,
		}
	}
	if (careless) return { pace, text: missing, guide: false }
	return {
		pace,
		text:
			pace === "fast"
				? `Fast: ${middle}. More speed won't help now. Ask what the page was about, and offer harder books.`
				: `As expected: ${middle}. Keep reading together every day.`,
		guide: false,
	}
}

/** A word as said, without its punctuation ("Tap," is tap). */
export function bareWord(word: string): string {
	return word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "")
}

/**
 * The score. `end` is the index of the last word the child reached; `missed` are indexes of words
 * read wrong (any after `end` don't count). Words read right are scaled to one minute when the
 * child finished the passage sooner.
 */
export function scoreRead(opts: {
	words: readonly string[]
	missed: readonly number[]
	end: number
	seconds: number
}): { read: number; errors: number; correct: number; wcpm: number } {
	const end = Math.max(-1, Math.min(opts.end, opts.words.length - 1))
	const read = end + 1
	const errors = new Set(opts.missed.filter((i) => i >= 0 && i <= end)).size
	const correct = read - errors
	const seconds = Math.max(1, Math.min(READ_SECONDS, opts.seconds))
	return { read, errors, correct, wcpm: Math.round((correct * READ_SECONDS) / seconds) }
}

/** The Monday of a day's week, so one read a week can be shown per week. */
export function weekOf(day: string): string {
	const d = new Date(`${day}T12:00:00Z`)
	const back = (d.getUTCDay() + 6) % 7
	d.setUTCDate(d.getUTCDate() - back)
	return d.toISOString().slice(0, 10)
}

/** Whether this week's read is done. */
export function doneThisWeek(reads: readonly FluencyRead[], today: string): boolean {
	const week = weekOf(today)
	return reads.some((r) => r.week === week)
}

export interface GrowthPoint {
	week: string
	wcpm: number
}

/** One point a week (that week's last read), oldest first, for the growth chart. */
export function growth(reads: readonly FluencyRead[]): GrowthPoint[] {
	const byWeek = new Map<string, FluencyRead>()
	for (const r of [...reads].sort((a, b) => a.day.localeCompare(b.day))) byWeek.set(r.week, r)
	return [...byWeek.values()]
		.sort((a, b) => a.week.localeCompare(b.week))
		.map((r) => ({ week: r.week, wcpm: r.wcpm }))
}

// ---------------------------------------------------------------- on this device

const KEY = "playhouse-fluency-v1"

function store(): Storage | null {
	try {
		return typeof localStorage !== "undefined" ? localStorage : null
	} catch {
		return null
	}
}

export function loadReads(): FluencyRead[] {
	try {
		const raw = store()?.getItem(KEY)
		const list = raw ? (JSON.parse(raw) as unknown) : []
		return Array.isArray(list) ? (list as FluencyRead[]) : []
	} catch {
		return []
	}
}

export function saveReads(reads: FluencyRead[]): void {
	store()?.setItem(KEY, JSON.stringify(reads))
}
