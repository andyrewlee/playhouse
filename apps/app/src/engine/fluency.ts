/**
 * The weekly one-minute read (after Once's weekly oral reading
 * checks). Once a week the child reads a short decodable passage aloud for one minute while the
 * grown-up taps any word read wrong (a skipped word counts as wrong; a word fixed straight away
 * counts as right). The score is words read right in one minute. It is scored by the grown-up and
 * kept in this browser's localStorage only: no recording, no speech recognition.
 *
 * The passages are the K3 decodable books already in the course (each book lesson's story pages),
 * so the text always matches what the child has been taught. Pure functions, plus load and save.
 */
import type { CourseLesson } from "@playhouse/curriculum"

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
