/**
 * Letter knowledge carried from one level to the next.
 *
 * K2 meets again the letters K1 introduced (M, S, A, T, P, I), and K3 opens by reviewing every
 * letter K2 taught. A child who met those letters before is neither unknown nor secure on them in
 * the new level: she starts at "developing" (spacing-retrieval-mastery.md), in review box 3, so
 * the first sitting is a quick spaced check rather than a first introduction, and the secure rule
 * still needs fresh evidence in this level.
 *
 * The parent can also list letters the child already knows (LearnerProfile.knownLetters). Those
 * are seeded the same way: at "developing", never straight to secure.
 *
 * Pure functions only.
 */
import {
	LEVEL_IDS,
	type CourseLesson,
	type LevelId,
	type Screen,
	type Visual,
} from "@playhouse/curriculum"
import { dayOf, type Attempt, type Seed } from "./mastery"

/** The single letters a visual shows ("M m" is the letter m). */
function visualLetters(v: Visual | undefined): string[] {
	const text = v?.letter?.trim().toLowerCase()
	if (!text) return []
	const parts = [...new Set(text.split(/\s+/))]
	return parts.length === 1 && /^[a-z]$/.test(parts[0]!) ? parts : []
}

/**
 * The letters one screen works on: the answer of a letter choice, the letters sorted or sorted
 * into, or a letter shown or traced. Distractor letters are not counted, and neither is a sound
 * the screen only models (a first-sound picture task is phonological, not letter knowledge).
 */
export function screenLetters(s: Screen): string[] {
	switch (s.type) {
		case "choose": {
			const answers = Array.isArray(s.answer) ? s.answer : [s.answer]
			return answers.flatMap((i) => visualLetters(s.options[i]))
		}
		case "sort":
			return [
				...s.items.flatMap((it) => visualLetters(it)),
				...s.bins.flatMap((b) => visualLetters(b)),
			]
		case "show":
			return (Array.isArray(s.show) ? s.show : [s.show]).flatMap(visualLetters)
		case "trace":
			return /^[a-z]$/i.test(s.glyph.trim()) ? [s.glyph.trim().toLowerCase()] : []
		default:
			return []
	}
}

/** Screen types the child answers (the rest are shown, heard or made). */
const ANSWERED = new Set<Screen["type"]>([
	"choose",
	"count",
	"flash",
	"sort",
	"build",
	"order",
	"pattern",
	"blend",
	"build-word",
	"read-word",
	"equation",
	"number-line",
])

/** Skill ids (docs/research/standards-map.md) for knowing letters by name, case and sound. */
export const LETTER_SKILLS: readonly string[] = [
	"abc-letter-names-upper",
	"abc-letter-names-lower",
	"abc-letter-case-match",
	"ph-consonant-sounds",
	"ph-short-vowels",
]

/**
 * The letters a lesson teaches, or none if it is not a letter lesson. A lesson tagged with skill
 * ids is a letter lesson when one of them is a letter skill (so word building and first-sound
 * games are not). An untagged lesson (K3 lists none) is one when at least half of the screens the
 * child answers are about letters: finding a letter, matching cases, sorting by letter.
 */
export function lessonLetters(lesson: Pick<CourseLesson, "interactive" | "skills">): string[] {
	const screens = lesson.interactive?.screens ?? []
	const skills = lesson.skills ?? []
	if (skills.length > 0) {
		if (!skills.some((s) => LETTER_SKILLS.includes(s))) return []
	} else {
		const answered = screens.filter((s) => ANSWERED.has(s.type))
		if (answered.length === 0) return []
		const aboutLetters = answered.filter((s) => screenLetters(s).length > 0).length
		if (aboutLetters * 2 < answered.length) return []
	}
	return [...new Set(screens.flatMap(screenLetters))].sort()
}

/** A level and its lessons in teaching order (a CourseLevel's units flattened). */
export interface LevelLessons {
	level: LevelId
	lessons: Pick<CourseLesson, "id" | "interactive" | "skills">[]
}

/**
 * Letters the child has met before `level`: every letter of a letter lesson in an earlier level
 * that she has at least one logged row on (practice counts: meeting a letter is exposure), plus
 * the letters the parent says she knows.
 */
export function lettersMetBefore(
	levels: LevelLessons[],
	level: LevelId,
	attempts: Attempt[],
	knownLetters: readonly string[] = [],
): Set<string> {
	const before = new Set(LEVEL_IDS.slice(0, LEVEL_IDS.indexOf(level)))
	const tried = new Set(attempts.map((a) => a.skill_id))
	const met = new Set(
		knownLetters.map((l) => l.trim().toLowerCase()).filter((l) => /^[a-z]$/.test(l)),
	)
	for (const lv of levels) {
		if (!before.has(lv.level)) continue
		for (const lesson of lv.lessons) {
			if (!tried.has(lesson.id)) continue
			for (const l of lessonLetters(lesson)) met.add(l)
		}
	}
	return met
}

const upper = (ls: readonly string[]) => ls.map((l) => l.toUpperCase())

function listWords(ls: string[]): string {
	if (ls.length <= 1) return ls.join("")
	if (ls.length > 6) return `${ls.length} letters`
	return `${ls.slice(0, -1).join(", ")} and ${ls.at(-1)}`
}

/**
 * Seeds for the letter lessons of `level` whose letters the child has all met before: each starts
 * at "developing", due on the day she started this level (her first logged row in it), or on
 * `day` if she has not started it yet.
 */
export function letterSeeds(
	levels: LevelLessons[],
	level: LevelId,
	attempts: Attempt[],
	opts: { day: string; knownLetters?: readonly string[] },
): Record<string, Seed> {
	const met = lettersMetBefore(levels, level, attempts, opts.knownLetters)
	const here = levels.filter((l) => l.level === level).flatMap((l) => l.lessons)
	if (met.size === 0 || here.length === 0) return {}
	const ids = new Set(here.map((l) => l.id))
	const firstHere = attempts
		.filter((a) => ids.has(a.skill_id))
		.map((a) => dayOf(a.timestamp))
		.sort()[0]
	const day = firstHere && firstHere < opts.day ? firstHere : opts.day
	const out: Record<string, Seed> = {}
	for (const lesson of here) {
		const letters = lessonLetters(lesson)
		if (letters.length === 0 || !letters.every((l) => met.has(l))) continue
		out[lesson.id] = {
			state: "developing",
			day,
			why: `Your child met ${listWords(upper(letters))} before this level.`,
		}
	}
	return out
}
