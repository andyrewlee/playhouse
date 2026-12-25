/**
 * What a child reads aloud for the one-minute read (engine/fluency.ts) from Grade 1: the Word work
 * stories in Grade 1, and after that the first page of the lessons' reading passages, when it is about as
 * hard as the pages the published speeds were counted on.
 */
import {
	gradeOfLevel,
	wordDay,
	type CourseLesson,
	type LevelId,
	type WordWeek,
} from "@playhouse/curriculum"
import type { Passage } from "../engine/fluency"
import { readingOf } from "./reading"

/** Markdown as it is read aloud. */
const spoken = (text: string) =>
	text
		.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/[*_\\]/g, "")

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

/** Vowel groups, less a silent e or -ed: close enough for an average over a page. */
const syllables = (word: string): number => {
	const w = word.toLowerCase().replace(/[^a-z]/g, "")
	const silent = (w.endsWith("e") && !/[ley]e$/.test(w)) || (w.endsWith("ed") && !/[td]ed$/.test(w))
	return Math.max(1, (w.match(/[aeiouy]+/g)?.length ?? 0) - (silent ? 1 : 0))
}

/** The Flesch-Kincaid grade of a page: longer sentences and longer words make it higher. */
export const pageGrade = (words: readonly string[]): number => {
	const sentences = Math.max(1, words.filter((w) => /[.!?]["”’)]*$/.test(w)).length)
	const spokenParts = words.reduce((n, w) => n + syllables(w), 0)
	return 0.39 * (words.length / sentences) + 11.8 * (spokenParts / words.length) - 15.59
}

/** How far from its grade a page may be: a harder one makes a good reader look slow, an easier one fast. */
const NEAR = 1.5
/** One for each week of the year, so the nearest are kept even when fewer are near. */
const YEAR_OF_PAGES = 36

/** The pages about as hard as the speeds they are held to, in the order given. Those stop at Grade 6. */
function nearGrade(pages: readonly Passage[], level: LevelId): Passage[] {
	const grade = Math.min(gradeOfLevel(level) ?? 0, 6)
	const off = new Map(pages.map((p) => [p, Math.abs(pageGrade(p.words) - grade)]))
	const nearest = [...pages].sort((a, b) => off.get(a)! - off.get(b)!).slice(0, YEAR_OF_PAGES)
	const kept = new Set(nearest)
	return pages.filter((p) => kept.has(p) || off.get(p)! <= NEAR)
}

/**
 * The first page of each lesson's reading passage, in the lessons' order, without those far harder or easier
 * than the grade. Only plain paragraphs count: a poem,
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
	return lessons[0] ? nearGrade(out, lessons[0].level) : out
}
