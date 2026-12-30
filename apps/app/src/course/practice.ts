/**
 * Practice games from the real course. Each course unit's lessons are grouped into weeks, and each
 * week's practice games come from what those lessons teach: their Common Core codes say which kind
 * of game fits, and their screens say which letters, words and numbers to use. A game is listed only
 * when a lesson of that week teaches its skill, so the games always match the course at that level.
 *
 * A grade level (G1 to G5) has no weeks: its unit's lessons are one group, and its games carry the
 * unit's own facts, number lines, words and questions from the lessons' screens (engine/gradegames.ts).
 */
import { equationResult, isElementary, isPrekLevel } from "@playhouse/curriculum"
import type {
	CheckItem,
	Color,
	CourseLesson,
	CourseLevel,
	CourseUnit,
	LessonSpec,
	LevelId,
	Mood,
	PatternKind,
	Screen,
	Shape,
	Visual,
} from "@playhouse/curriculum"
import { WORDS, type PictureName } from "@playhouse/art"
import { standaloneScreen, standsAlone } from "./alone"
import { ALPHABET, COMMON_SIGHT_WORDS } from "../engine/phonics"
import {
	gradeGameSize,
	isGradeSpec,
	isMoving,
	mergeGrade,
	type GameKind,
	type GameSpec,
	type GradeGameSpec,
	type Question,
} from "../engine/gradegames"

/** One practice game and the course lessons it comes from. */
export interface PracticeGame {
	spec: GameSpec
	/** The lessons whose skills this game practises, in teaching order. */
	from: { id: string; title: string }[]
	/** The lessons' own codes that matched this kind of game. */
	standards: string[]
}

export interface PracticeWeek {
	/** Week inside the unit, from 1. */
	inUnit: number
	focus: string
	/** The course lessons of this week, in teaching order. */
	lessonIds: string[]
	games: (PracticeGame & { index: number })[]
	/** Letters the week's lessons work on, for the grown-up. */
	letters: string[]
	standards: string[]
	/** The week's lesson checks for understanding. */
	checks: CheckItem[]
}

export interface PracticeUnit {
	/** The course unit's id, for a link to its page. */
	id: string
	level: LevelId
	number: number
	title: string
	theme: string
	weeks: PracticeWeek[]
	/** The course unit's end-of-unit check. */
	assessment: CheckItem[]
}

export interface PracticeLevel {
	id: LevelId
	name: string
	ages: string
	summary: string
	readiness: CheckItem[]
	units: PracticeUnit[]
}

const COLORS: Color[] = [
	"red",
	"blue",
	"yellow",
	"green",
	"orange",
	"purple",
	"pink",
	"brown",
	"black",
	"white",
]
const SHAPES: Shape[] = [
	"circle",
	"square",
	"triangle",
	"rectangle",
	"oval",
	"star",
	"heart",
	"diamond",
	"hexagon",
	"sphere",
	"cube",
	"cylinder",
	"cone",
]
const MOODS: Mood[] = ["happy", "sad", "angry", "scared", "calm", "surprised"]
const CVC = /^[bcdfghjklmnpqrstvwxyz][aeiou][bcdfghjklmnpqrstvwxyz]$/

/** The biggest number a counting game should use at each level when the lessons don't say. */
const COUNT_MAX: Record<LevelId, number> = {
	k1: 5,
	k2: 10,
	k3: 20,
	g1: 20,
	g2: 20,
	g3: 20,
	g4: 20,
	g5: 20,
	g6: 20,
	g7: 20,
	g8: 20,
}

/** Lessons of a unit in teaching order (the same order as course/data.ts). */
export function unitLessons(unit: CourseUnit): CourseLesson[] {
	return [...unit.lessons].sort((a, b) => (a.week ?? 0) - (b.week ?? 0) || a.order - b.order)
}

// ---------------------------------------------------------------- what a lesson's screens hold

interface Found {
	letters: string[]
	words: string[]
	numbers: number[]
	shapes: Shape[]
	pictures: PictureName[]
	addWithin: number
	takeWithin: number
	flashMax: number
	patterns: PatternKind[]
	text: string
}

const isPicture = (p: string | undefined): p is PictureName => !!p && p in WORDS
const letterOf = (s: string | undefined): string | undefined =>
	s && /^[a-z]$/i.test(s.trim()) ? s.trim().toLowerCase() : undefined
const add = <T>(list: T[], x: T | undefined) => {
	if (x !== undefined && !list.includes(x)) list.push(x)
}

function patternKind(sequence: string[]): PatternKind {
	const ids: number[] = []
	const seen: string[] = []
	for (const s of sequence) {
		if (!seen.includes(s)) seen.push(s)
		ids.push(seen.indexOf(s))
	}
	for (const k of ["AB", "AAB", "ABB", "ABC"] as PatternKind[]) {
		const unit = k.split("").map((c) => c.charCodeAt(0) - 65)
		if (ids.every((v, i) => v === unit[i % unit.length])) return k
	}
	return "AB"
}

function scan(lesson: CourseLesson): Found {
	const f: Found = {
		letters: [],
		words: [],
		numbers: [],
		shapes: [],
		pictures: [],
		addWithin: 0,
		takeWithin: 0,
		flashMax: 0,
		patterns: [],
		text: [lesson.title, lesson.objective, ...lesson.vocabulary].join(" ").toLowerCase(),
	}
	const visual = (v: Visual | undefined) => {
		if (!v) return
		add(f.letters, letterOf(v.letter))
		if (typeof v.numeral === "number") add(f.numbers, v.numeral)
		if (v.dots) add(f.numbers, v.dots)
		if (v.shape && (SHAPES as string[]).includes(v.shape)) add(f.shapes, v.shape as Shape)
		if (isPicture(v.picture)) add(f.pictures, v.picture)
	}
	const screens: Screen[] = lesson.interactive?.screens ?? []
	for (const s of screens) {
		f.text += ` ${s.say.toLowerCase()}`
		add(f.letters, letterOf(s.phoneme))
		switch (s.type) {
			case "show":
				;(Array.isArray(s.show) ? s.show : [s.show]).forEach(visual)
				break
			case "choose":
			case "next-word":
				s.options.forEach(visual)
				break
			case "sort":
				s.bins.forEach(visual)
				s.items.forEach(visual)
				break
			case "order":
				s.items.forEach(visual)
				break
			case "place":
				s.items.forEach(visual)
				s.spots.forEach(visual)
				break
			case "count":
				add(f.numbers, s.count)
				if (isPicture(s.picture)) add(f.pictures, s.picture)
				break
			case "flash":
				add(f.numbers, s.dots)
				f.flashMax = Math.max(f.flashMax, s.dots)
				break
			case "build":
				add(f.numbers, s.target)
				break
			case "trace":
				add(f.letters, letterOf(s.glyph))
				if (/^\d+$/.test(s.glyph)) add(f.numbers, Number(s.glyph))
				break
			case "pattern":
				f.patterns.push(patternKind(s.sequence))
				break
			case "blend":
				add(f.words, blended(s))
				s.options.forEach(visual)
				break
			case "build-word":
			case "read-word":
				add(f.words, s.word.toLowerCase())
				break
			case "equation": {
				const result = equationResult(s)
				// Times and divided by feed no adding or taking-away game; their numbers still count.
				if (s.op === "+") f.addWithin = Math.max(f.addWithin, result)
				else if (s.op === "-") f.takeWithin = Math.max(f.takeWithin, s.a)
				;[s.a, s.b, result].forEach((n) => add(f.numbers, n))
				break
			}
			case "number-line":
				add(f.numbers, Math.max(s.from, s.to))
				break
			default:
				break
		}
	}
	return f
}

/** The word a blend makes, spelled as its picture is: its parts are sounds, and "k" and "at" make "cat". */
function blended(s: { parts: readonly string[]; options?: readonly Visual[]; answer?: number }) {
	const drawn = s.options?.[s.answer ?? -1]?.picture
	return drawn && isPicture(drawn) ? WORDS[drawn].word : s.parts.join("").toLowerCase()
}

// ---------------------------------------------------------------- grade games from a lesson's screens

/** A grade lesson's facts, number lines, words and questions, each as a game (engine/gradegames.ts). */
export function gradeGamesForLesson(
	lesson: CourseLesson,
): { spec: GradeGameSpec; standards: string[] }[] {
	const facts: Extract<GradeGameSpec, { kind: "math-facts" }>["facts"] = []
	const lines: Extract<GradeGameSpec, { kind: "number-line" }>["lines"] = []
	const read: Extract<GradeGameSpec, { kind: "read-words" }>["words"] = []
	const spell: Extract<GradeGameSpec, { kind: "spell-words" }>["words"] = []
	const questions: Question[] = []
	const pictureChoices = (options: Visual[] | undefined, answer: number | undefined) =>
		options &&
		typeof answer === "number" &&
		answer >= 0 &&
		answer < options.length &&
		options.length >= 2
	// a question about a picture above it, or a story read before, can't be asked without them
	const alone = (s: { say: string; look?: Visual }) => !s.look && standsAlone(lesson, s.say)
	for (const original of lesson.interactive?.screens ?? []) {
		const s = standaloneScreen(original)
		if (!s) continue
		switch (s.type) {
			case "equation":
				if (s.op === "÷" && (s.b === 0 || s.a % s.b !== 0)) break
				facts.push({
					a: s.a,
					b: s.b,
					op: s.op,
					unknown: s.unknown ?? "result",
					...(s.resultFirst ? { resultFirst: true } : {}),
					options: s.options,
				})
				break
			case "number-line":
				lines.push({ from: s.from, to: s.to, step: s.step ?? 1, missing: s.missing })
				break
			case "read-word":
				if (pictureChoices(s.options, s.answer))
					read.push({ word: s.word, options: s.options!, answer: s.answer! })
				break
			case "blend":
				if (pictureChoices(s.options, s.answer))
					read.push({ word: blended(s), options: s.options, answer: s.answer })
				break
			case "build-word":
				spell.push({ word: s.word, tiles: s.letters })
				break
			case "choose":
				if (alone(s) && typeof s.answer === "number" && pictureChoices(s.options, s.answer))
					questions.push({ type: "choose", say: s.say, options: s.options, answer: s.answer })
				break
			case "sort":
				if (alone(s) && s.bins.length >= 2 && s.items.length)
					questions.push({ type: "sort", say: s.say, bins: s.bins, items: s.items })
				break
			case "order":
				if (alone(s) && s.items.length >= 2)
					questions.push({ type: "first", say: s.say, items: s.items })
				break
			default:
				break
		}
	}
	// A fact or word game practises the lesson's skill codes; questions go with every code it has.
	const skills = lesson.standards.filter((c) => !/^MP\d/.test(c))
	const codes = skills.length ? skills : lesson.standards
	const out: { spec: GradeGameSpec; standards: string[] }[] = []
	if (facts.length) out.push({ spec: { kind: "math-facts", facts }, standards: codes })
	if (lines.length) out.push({ spec: { kind: "number-line", lines }, standards: codes })
	if (read.length) out.push({ spec: { kind: "read-words", words: read }, standards: codes })
	if (spell.length) out.push({ spec: { kind: "spell-words", words: spell }, standards: codes })
	if (questions.length)
		out.push({ spec: { kind: "lesson-questions", questions }, standards: [...lesson.standards] })
	return out.filter((g) => g.standards.length)
}

// ---------------------------------------------------------------- which games fit a lesson

const has = (lesson: CourseLesson, ...prefixes: string[]) =>
	lesson.standards.filter((c) => prefixes.some((p) => c === p || c.startsWith(`${p}.`)))

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** A moving game that asks "the lesson's own" questions or words, with the lesson named, so it plays anywhere. */
export const ofLesson = (spec: GameSpec, lesson: CourseLesson): GameSpec =>
	isMoving(spec) &&
	(spec.ask.from === "lesson" || spec.ask.from === "words") &&
	spec.ask.lesson === undefined
		? { ...spec, ask: { ...spec.ask, lesson: lesson.id } }
		: spec

/** The practice games one lesson's skills call for, each with the codes that called for it. */
export function gamesForLesson(lesson: CourseLesson): { spec: GameSpec; standards: string[] }[] {
	// A family's own games (picked by their agent) take the place of the ones made here.
	if (lesson.games)
		return lesson.games.map((spec) => ({
			spec: ofLesson(spec, lesson),
			standards: [...lesson.standards],
		}))
	if (isElementary(lesson.level)) return gradeGamesForLesson(lesson)
	const f = scan(lesson)
	const out: { spec: LessonSpec; standards: string[] }[] = []
	const push = (spec: LessonSpec, standards: string[]) => {
		if (standards.length) out.push({ spec, standards })
	}
	const level = lesson.level
	const letters = f.letters.filter((l) => ALPHABET.includes(l))
	const maxNumber = Math.max(0, ...f.numbers.filter((n) => n <= 100))
	const sightWords = [
		...new Set([
			...(/^(?:sight|heart|snap) words?:\s*(.+)$/i
				.exec(lesson.title)?.[1]
				?.split(/,|\band\b/)
				.map((w) => w.trim())
				.filter(Boolean) ?? []),
			...f.words.filter((w) => COMMON_SIGHT_WORDS.some((s) => s.toLowerCase() === w)),
		]),
	]

	// Letters and sounds.
	if (letters.length) {
		const kase = level === "k1" ? "upper" : "lower"
		if (letters.length === 1)
			push(
				{ kind: "letter-intro", letter: letters[0]!, case: level === "k1" ? "upper" : "both" },
				has(lesson, "RF.K.1.d", "RF.K.3.a"),
			)
		push({ kind: "find-letter", letters, case: kase }, has(lesson, "RF.K.1.d"))
		push({ kind: "letter-sound", letters }, has(lesson, "RF.K.3.a"))
		push({ kind: "beginning-sound", letters }, has(lesson, "RF.K.2.d"))
	}
	push({ kind: "rhyme", pairs: [] }, has(lesson, "RF.K.2.a"))
	push(
		{ kind: "syllables", pictures: f.pictures.filter((p) => WORDS[p].syllables > 1).slice(0, 8) },
		has(lesson, "RF.K.2.b"),
	)
	const cvc = f.words.filter((w) => CVC.test(w))
	if (cvc.length)
		push({ kind: "cvc-blend", words: cvc }, has(lesson, "RF.K.2.c", "RF.K.2.d", "RF.K.3.b"))
	if (sightWords.length) push({ kind: "sight-word", words: sightWords }, has(lesson, "RF.K.3.c"))

	// Counting and numbers.
	const countMax = clamp(maxNumber || COUNT_MAX[level], 1, 20)
	const includeZero = lesson.interactive?.screens.some(
		(s) =>
			(s.type === "count" && s.count === 0) ||
			(s.type === "choose" &&
				typeof s.answer === "number" &&
				(s.options[s.answer]?.numeral === 0 || s.options[s.answer]?.dots === 0)),
	)
	const countPic = f.pictures.find((p) => WORDS[p].syllables >= 1)
	push(
		{
			kind: "count",
			max: countMax,
			...(includeZero ? { includeZero: true } : {}),
			...(countPic ? { picture: countPic } : {}),
		},
		has(lesson, "K.CC.B.4", "K.CC.B.5"),
	)
	if (f.flashMax)
		push({ kind: "subitize", max: clamp(f.flashMax, 1, 10) }, has(lesson, "K.CC.B.4", "K.CC.B.5"))
	// A wrong choice can be 40 in a lesson that only counts to 20. Use the
	// actual number lines for the range and step of a counting sequence.
	const lines = (lesson.interactive?.screens ?? []).filter((s) => s.type === "number-line")
	const ones = Math.max(0, ...lines.filter((s) => (s.step ?? 1) === 1).map((s) => s.to))
	push(
		{ kind: "number-order", max: clamp(ones || maxNumber || COUNT_MAX[level], 3, 100) },
		has(lesson, "K.CC.A.2", "K.CC.B.4.c", ...(ones >= 3 ? ["K.CC.A.1"] : [])),
	)
	if (lines.some((s) => s.step === 10) || /\bby (?:tens|10s)\b/.test(f.text))
		push({ kind: "count-by-tens" }, has(lesson, "K.CC.A.1"))
	push(
		{ kind: "compare", max: clamp(maxNumber || COUNT_MAX[level], 3, 10) },
		has(lesson, "K.CC.C.6", "K.CC.C.7"),
	)
	const teens = f.numbers.filter((n) => n >= 11 && n <= 19).sort((a, b) => a - b)
	if (teens.length || has(lesson, "K.NBT.A.1").length)
		push({ kind: "teen-numbers", numbers: teens }, has(lesson, "K.NBT.A.1", "K.CC.A.3"))

	// Adding and taking away.
	const oa = has(lesson, "K.OA.A")
	if (f.addWithin || (!f.takeWithin && oa.length))
		push({ kind: "add", within: clamp(f.addWithin || (isPrekLevel(level) ? 5 : 10), 3, 10) }, oa)
	if (f.takeWithin) push({ kind: "subtract", within: clamp(f.takeWithin, 3, 10) }, oa)

	// Shapes, size and patterns.
	push(
		{ kind: "find-shape", shapes: f.shapes.slice(0, 6) },
		has(lesson, "K.G.A.2", "K.G.A.3", "K.G.B.4"),
	)
	push({ kind: "big-small" }, has(lesson, "K.MD.A.1", "K.MD.A.2"))
	if (f.patterns.length) {
		const codes = lesson.standards.filter((c) => c === "MP7" || c.startsWith("K.MD.B.3"))
		push(
			{ kind: "pattern", pattern: f.patterns[0]! },
			codes.length ? codes : lesson.standards.slice(0, 1),
		)
	}

	// Colours and feelings, named in the lesson's own words.
	const colors = COLORS.filter((c) => new RegExp(`\\b${c}\\b`).test(f.text))
	if (/\bcolou?rs?\b/.test(f.text) && colors.length >= 2)
		push({ kind: "find-color", colors }, lesson.standards.slice(0, 2))
	const moods = MOODS.filter((m) => new RegExp(`\\b${m}\\b`).test(f.text))
	if (lesson.strand === "social" && moods.length >= 2)
		push({ kind: "feelings", moods }, lesson.standards.slice(0, 2))
	return out
}

/** Two games of one kind in a week become one, with the letters, words and numbers of both. */
function merge(a: GameSpec, b: GameSpec): GameSpec {
	const union = <T>(x: readonly T[], y: readonly T[]) => [...new Set([...x, ...y])]
	if (a.kind !== b.kind) return a
	if (isGradeSpec(a)) return mergeGrade(a, b as GradeGameSpec)
	switch (a.kind) {
		case "find-letter":
		case "letter-sound":
		case "beginning-sound":
			return { ...a, letters: union(a.letters, (b as typeof a).letters) }
		case "cvc-blend":
		case "sight-word":
			return { ...a, words: union(a.words, (b as typeof a).words) }
		case "syllables":
			return { ...a, pictures: union(a.pictures, (b as typeof a).pictures) }
		case "find-shape":
			return { ...a, shapes: union(a.shapes, (b as typeof a).shapes) }
		case "find-color":
			return { ...a, colors: union(a.colors, (b as typeof a).colors) }
		case "feelings":
			return { ...a, moods: union(a.moods, (b as typeof a).moods) }
		case "teen-numbers":
			return { ...a, numbers: union(a.numbers, (b as typeof a).numbers).sort((x, y) => x - y) }
		case "count": {
			const other = b as typeof a
			return {
				...a,
				max: Math.max(a.max, other.max),
				...(other.includeZero ? { includeZero: true } : {}),
			}
		}
		case "subitize":
		case "number-order":
		case "compare":
			return { ...a, max: Math.max(a.max, (b as typeof a).max) }
		case "add":
		case "subtract":
			return { ...a, within: Math.max(a.within, (b as typeof a).within) }
		default:
			return a
	}
}

/** The order games are listed in a week: letters, then sounds and words, then numbers, then the rest. */
const KIND_ORDER: GameKind[] = [
	"letter-intro",
	"find-letter",
	"letter-sound",
	"beginning-sound",
	"rhyme",
	"syllables",
	"cvc-blend",
	"sight-word",
	"count",
	"subitize",
	"number-order",
	"count-by-tens",
	"teen-numbers",
	"compare",
	"add",
	"subtract",
	"find-shape",
	"big-small",
	"pattern",
	"find-color",
	"feelings",
	"math-facts",
	"number-line",
	"read-words",
	"spell-words",
	"lesson-questions",
	"play",
]

/**
 * The fewest facts, words or questions a grade game needs to be worth playing on its own. A group of
 * grade lessons always keeps at least its biggest game, so every unit with scored screens has one.
 */
const GRADE_GAME_MIN = 3

/** The practice games for a set of lessons: one per kind, merged across the lessons. */
export function gamesForLessons(lessons: CourseLesson[]): PracticeGame[] {
	const byKind = new Map<string, PracticeGame>()
	for (const lesson of lessons) {
		for (const g of gamesForLesson(lesson)) {
			// each moving game is its own: two of them never become one
			const key = isMoving(g.spec) ? `play ${byKind.size}` : g.spec.kind
			const had = byKind.get(key)
			const from = { id: lesson.id, title: lesson.title }
			if (!had) {
				byKind.set(key, {
					spec: g.spec,
					from: [from],
					standards: [...new Set(g.standards)],
				})
				continue
			}
			had.spec = merge(had.spec, g.spec)
			if (!had.from.some((x) => x.id === lesson.id)) had.from.push(from)
			had.standards = [...new Set([...had.standards, ...g.standards])]
		}
	}
	const games = [...byKind.values()].sort(
		(a, b) => KIND_ORDER.indexOf(a.spec.kind) - KIND_ORDER.indexOf(b.spec.kind),
	)
	const size = (g: PracticeGame) => (isGradeSpec(g.spec) ? gradeGameSize(g.spec) : GRADE_GAME_MIN)
	const kept = games.filter((g) => size(g) >= GRADE_GAME_MIN)
	if (kept.length || !games.length) return kept
	const biggest = games.reduce((a, b) => (size(b) > size(a) ? b : a))
	return size(biggest) > 0 ? [biggest] : []
}

// ---------------------------------------------------------------- weeks, units and levels

/** A unit's lessons in weeks: by the lessons' own weeks when they have them, else spread over the unit's weeks. */
export function unitWeeks(unit: CourseUnit): CourseLesson[][] {
	const lessons = unitLessons(unit)
	if (lessons.length === 0) return []
	if (lessons.some((l) => l.week !== undefined)) {
		const weeks = [...new Set(lessons.map((l) => l.week ?? 0))].sort((a, b) => a - b)
		return weeks.map((w) => lessons.filter((l) => (l.week ?? 0) === w))
	}
	const count = Math.max(1, Math.min(unit.weeks?.length ?? 1, lessons.length))
	const size = Math.ceil(lessons.length / count)
	const out: CourseLesson[][] = []
	for (let i = 0; i < lessons.length; i += size) out.push(lessons.slice(i, i + size))
	return out
}

function focusOf(lessons: CourseLesson[]): string {
	const titles = lessons.map((l) => l.title)
	return titles.length <= 3
		? titles.join("; ")
		: `${titles.slice(0, 3).join("; ")} and ${titles.length - 3} more`
}

// Bookmarks, play counts and progress notes use the published index. When
// a week changes, reserve its old slots, even for games no longer offered.
const publishedGames: Record<string, readonly GameKind[]> = {
	"k1-u07/4": ["count", "count-by-tens"],
	"k2-u01/2": ["count", "subitize", "count-by-tens"],
	"k2-u06/2": ["count", "subitize", "count-by-tens", "add"],
	"k3-m01/1": ["count", "count-by-tens"],
	"k3-m08/1": ["count-by-tens"],
	"k3-m08/2": ["count-by-tens"],
	"k3-m10/3": ["count-by-tens", "add", "subtract"],
}

function weekGames(key: string, lessons: CourseLesson[]): PracticeWeek["games"] {
	const slots = publishedGames[key] ?? []
	let next = slots.length
	return gamesForLessons(lessons)
		.map((game) => {
			const slot = slots.indexOf(game.spec.kind)
			return { ...game, index: slot < 0 ? next++ : slot }
		})
		.sort((a, b) => a.index - b.index)
}

export function practiceUnit(unit: CourseUnit): PracticeUnit {
	const weeks = unitWeeks(unit).map((lessons, i): PracticeWeek => {
		const letters = [...new Set(lessons.flatMap((l) => scan(l).letters))].filter((l) =>
			ALPHABET.includes(l),
		)
		return {
			inUnit: i + 1,
			focus: focusOf(lessons),
			lessonIds: lessons.map((l) => l.id),
			games: weekGames(`${unit.id}/${i + 1}`, lessons),
			letters,
			standards: [...new Set(lessons.flatMap((l) => l.standards))],
			checks: lessons.flatMap((l) => l.checks),
		}
	})
	return {
		id: unit.id,
		level: unit.level,
		number: unit.number,
		title: unit.title,
		theme: unit.theme ?? "",
		weeks,
		assessment: unit.checks,
	}
}

export function practiceLevel(level: CourseLevel): PracticeLevel {
	return {
		id: level.id,
		name: level.name,
		ages: level.ages,
		summary: level.summary,
		readiness: level.readiness,
		units: [...level.units].sort((a, b) => a.number - b.number).map(practiceUnit),
	}
}
