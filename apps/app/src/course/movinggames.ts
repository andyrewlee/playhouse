/**
 * The moving games a lesson can be played as: the family's own first (their agent's `set_games`), then
 * the ready games for its skill and its unit's words, then every ready style, when the lesson has
 * questions to ask. Each has an id for its address: `own-0`, `coins`, `slice`.
 */
import {
	gradeOfLevel,
	isPrekLevel,
	MATH_GAMES,
	PLAY_STYLES,
	SKILL_GAMES,
	WORD_GAMES,
	type CourseLesson,
	type CourseUnit,
	type LevelId,
	type PlaySpec,
	type SkillGame,
	type UnitWord,
} from "@playhouse/curriculum"
import { isMoving } from "../engine/gradegames"
import { personalize } from "./personalize"
import { gamesForLesson, ofLesson } from "./practice"
import type { Pace } from "../engine/types"
import {
	fromScreens,
	questionsFor,
	ROUNDS_PER_GAME,
	wordsToAsk,
	type AskContext,
} from "../play/questions"
import { COURSE, courseLesson, courseUnit } from "./data"
import { smallRounds } from "./small"

export interface MovingGame {
	readonly id: string
	readonly spec: PlaySpec
	readonly about: string
	/** Made by the family's agent. */
	readonly own: boolean
}

function allGames(lesson: CourseLesson): MovingGame[] {
	const own = (lesson.games ?? []).flatMap((spec, i) =>
		isMoving(spec)
			? [
					{
						id: `own-${i}`,
						spec: ofLesson(spec, lesson) as PlaySpec,
						about: "Made for you.",
						own: true,
					},
				]
			: [],
	)
	const made = (ids: readonly Ready[]): MovingGame[] =>
		ids.map(({ id, about, spec }) => ({
			id,
			about,
			own: false,
			spec: ofLesson(spec, lesson) as PlaySpec,
		}))
	return [
		...own,
		...made([...skillGames(lesson), ...mathGames(lesson), ...wordGames(lesson)]),
		...(hasQuestions(lesson) ? made(isOlder(lesson) ? OLDER_STYLES : STYLES) : []),
		...made(raceBeside(lesson)),
	]
}

type Ready = Pick<MovingGame, "id" | "about" | "spec">

const STYLES: readonly Ready[] = PLAY_STYLES.map(({ id, about, spec }) => ({
	id,
	about,
	spec: { ...spec, ask: { from: "lesson" } },
}))

/** From here on nobody is a bear with a balloon: the same ten ways to play, in space and by night. */
const OLDER = 4
const isOlder = (lesson: CourseLesson): boolean => (gradeOfLevel(lesson.level) ?? 0) >= OLDER
const OLDER_LOOKS: Readonly<Record<string, Partial<PlaySpec>>> = {
	pop: { title: "Quick pop", look: { on: "bubble", place: "night" } },
	catch: { look: { hero: "robot", on: "star", place: "space" } },
	hop: { title: "Star jump", look: { hero: "robot", on: "star", place: "night" } },
	hold: { title: "Hold steady", look: { on: "card", place: "paper" } },
	peek: { title: "Near and far", look: { on: "ball", place: "space" } },
	orbit: { title: "In orbit", look: { on: "ball", place: "space" } },
}
const OLDER_STYLES: readonly Ready[] = STYLES.map((style) => ({
	...style,
	spec: { ...style.spec, ...OLDER_LOOKS[style.id] },
}))

/** Before Kindergarten children add within five. */
const WITHIN_FIVE: PlaySpec["ask"] = { from: "sums", values: [1, 2], upTo: 5 }

/** And count a little further each time, always from one. */
const COUNT_TO: Partial<Record<LevelId, readonly number[]>> = { k1: [5, 8, 10], k2: [8, 10, 12] }
/** A Kindergarten lesson says how far it counts; until the ones about a hundred that is to twenty. */
const FAR = /\b(?:to|than|past) (?:about )?(\d{2,3})\b/g

/** The counting march, as far as the lesson counts. */
function countFor(lesson: CourseLesson, ask: PlaySpec["ask"]): PlaySpec["ask"] {
	const ends = COUNT_TO[lesson.level]
	if (ends)
		return {
			from: "mine",
			rounds: ends.map((times) => ({ aim: "do", say: `March and count to ${times}.`, times })),
		}
	if (ask.from !== "count" || lesson.level !== "k3") return ask
	const says = `${lesson.title}. ${lesson.objective}`
	const upTo = Math.max(20, ...[...says.matchAll(FAR)].map((m) => Number(m[1])))
	return upTo < 100 && !/\bhundred\b/.test(says) ? { ...ask, by: [1], upTo } : ask
}

const suits = (lesson: CourseLesson, { codes, levels, says }: SkillGame): boolean =>
	lesson.standards.some((s) => codes.some((code) => s === code || s.startsWith(`${code}.`))) &&
	(levels === undefined || levels.includes(lesson.level)) &&
	(says === undefined || says.test(`${lesson.title}. ${lesson.objective}`))

/** From here on what to go for comes first: a race, or the fewest. */
const GOES_FOR = 6
const hasGoal = ({ spec: { ask } }: Ready): boolean =>
	ask.from === "race" || ask.from === "equations" || (ask.from === "sums" && (ask.fewest ?? false))

const skillGames = (lesson: CourseLesson): readonly Ready[] => {
	const all = readyFor(lesson)
	return (gradeOfLevel(lesson.level) ?? 0) < GOES_FOR
		? all
		: [...all.filter(hasGoal), ...all.filter((game) => !hasGoal(game))]
}

const readyFor = (lesson: CourseLesson): readonly Ready[] =>
	SKILL_GAMES.filter((game) => suits(lesson, game)).map((game) =>
		game.id === "add-up" && isPrekLevel(lesson.level)
			? { ...game, spec: { ...game.spec, ask: WITHIN_FIVE } }
			: game.id === "count-march"
				? { ...game, spec: { ...game.spec, ask: countFor(lesson, game.spec.ask) } }
				: game,
	)

const isRace = ({ spec }: Ready) => spec.ask.from === "race"
/**
 * The race for each grade, for its math lessons that have none of their own: something to play with a
 * grown-up, with numbers the grade before has taught.
 */
const RACES = [
	"race-21",
	"race-21",
	"race-100",
	"race-100",
	"race-fractions",
	"race-decimals",
	"race-past-zero",
] as const
const LAST_RACE = "race-powers"

function raceBeside(lesson: CourseLesson): readonly Ready[] {
	const grade = gradeOfLevel(lesson.level) ?? 0
	if (grade < 1 || lesson.strand !== "math" || skillGames(lesson).some(isRace)) return []
	const id = RACES[grade - 1] ?? LAST_RACE
	return SKILL_GAMES.filter((game) => game.id === id)
}

const formed = new WeakMap<CourseLesson, readonly Ready[]>()
/** The games in which a math lesson's answers are made and not picked, where it has enough to ask. */
function mathGames(lesson: CourseLesson): readonly Ready[] {
	if (lesson.strand !== "math") return []
	const known = formed.get(lesson)
	if (known !== undefined) return known
	const context = askFrom(1, "steady")
	const games = MATH_GAMES.filter(({ spec }) => {
		const asked = questionsFor(ofLesson(spec, lesson) as PlaySpec, context)
		return asked.length >= (spec.rounds ?? ROUNDS_PER_GAME)
	})
	// its screens come with its level's part of the course; before that nothing is known
	if (lesson.interactive?.screens) formed.set(lesson, games)
	return games
}

const WORD_IDS: ReadonlySet<string> = new Set(WORD_GAMES.map(({ id }) => id))
const wordGames = (lesson: CourseLesson): readonly Ready[] =>
	wordsToAsk(wordsBy(lesson)) < ROUNDS_PER_GAME ? [] : WORD_GAMES

/** `list` starting `by` places on, and round to its start. */
const turned = <T>(list: readonly T[], by: number): readonly T[] =>
	list.map((_, i) => list[(i + by) % list.length]!)

/**
 * The order a unit's lessons offer the ready games in, by id. Lessons of one unit share their skills, so
 * without this the same game would come first in all of them: each is led by the one that has led the
 * unit least, and has one of the word games, in turn. After it come the skill's own, the words, and the
 * styles from a new place each time. The words lead every fourth lesson, and never one of math, where a
 * game is for doing the math.
 */
function turnsOf(unit: CourseUnit): ReadonlyMap<string, readonly string[]> {
	const led = new Map<string, number>()
	const all = new Map<string, readonly string[]>()
	unit.lessons
		.toSorted((a, b) => a.order - b.order)
		.forEach((lesson, i) => {
			const ids = [
				...skillGames(lesson),
				...turned(mathGames(lesson), i),
				...turned(wordGames(lesson), i + Math.floor(i / 4)).slice(0, 1),
				...turned(STYLES, i + 3 * unit.number),
			].map(({ id }) => id)
			const beside = raceBeside(lesson).map(({ id }) => id)
			const early = (gradeOfLevel(lesson.level) ?? 0) >= GOES_FOR
			const words = ids.find((id) => WORD_IDS.has(id))
			const others = ids.filter((id) => !WORD_IDS.has(id))
			const wordy = words !== undefined && lesson.strand !== "math" && i % 4 === 3
			const least = Math.min(...others.map((id) => led.get(id) ?? 0))
			const lead = wordy ? words : others.find((id) => (led.get(id) ?? 0) === least)!
			led.set(lead, least + 1)
			const rest = ids.filter((id) => id !== lead)
			all.set(lesson.id, early ? [lead, ...beside, ...rest] : [lead, ...rest, ...beside])
		})
	return all
}

/** The games offered for a lesson, the family's own first and then the ready ones in their turn. */
export function movingGames(lesson: CourseLesson): MovingGame[] {
	const all = allGames(lesson)
	const unit = courseUnit(lesson.unitId)
	const order = unit && turnsOf(unit).get(lesson.id)
	if (!order) return all
	const ready = order.flatMap((id) => all.find((game) => !game.own && game.id === id) ?? [])
	return [...all.filter((game) => game.own), ...ready]
}

/** Children read the words themselves from here on. */
const READS_WORDS = 2

/**
 * The words with meanings a unit has taught by the end of a lesson, this lesson's own first. None before
 * Grade 2: the games show the words and only say the meanings.
 */
export function wordsBy(lesson: CourseLesson): readonly UnitWord[] {
	if ((gradeOfLevel(lesson.level) ?? 0) < READS_WORDS) return []
	const unit = courseUnit(lesson.unitId)
	const all = unit?.words ?? []
	const own = new Set(lesson.vocabulary.map((word) => word.toLowerCase()))
	const isOwn = ({ word }: UnitWord) => own.has(word.toLowerCase())
	const taught = all.slice(0, all.findLastIndex(isOwn) + 1)
	return [...taught.filter(isOwn), ...taught.filter((word) => !isOwn(word))]
}

/** How many lessons of the units before are looked through. */
const LOOKS_BACK = 6

/**
 * The lessons of its subject before this one in its unit: those with a skill of this one's first, and
 * the nearest first. A unit for a young child has letters and numbers side by side, and a counting
 * game is no place for rhymes. After them come the last few of its subject in the units before, for a
 * lesson that is the first of its own.
 */
function lessonsBefore(lesson: CourseLesson): readonly CourseLesson[] {
	const all = courseUnit(lesson.unitId)?.lessons ?? []
	const level = COURSE.ordered.get(lesson.level) ?? []
	const earlier = level
		.slice(
			0,
			Math.max(
				0,
				level.findIndex((each) => each.unitId === lesson.unitId),
			),
		)
		.filter((each) => each.strand === lesson.strand && each.domain === lesson.domain)
	const shares = (each: CourseLesson) =>
		each.standards.some((code) => lesson.standards.includes(code)) ? 1 : 0
	return [
		...all
			.filter((each) => each.order < lesson.order && each.strand === lesson.strand)
			.toSorted((a, b) => shares(b) - shares(a) || b.order - a.order),
		...earlier.slice(-LOOKS_BACK).toReversed(),
	]
}

export const movingGame = (id: string, lesson: CourseLesson): PlaySpec | undefined =>
	allGames(lesson).find((game) => game.id === id)?.spec

/**
 * What a moving game asks from: the course, with the child's name in it, and the practice games made
 * for a lesson (not the family's own).
 */
export const askFrom = (seed: number, pace: Pace, name = ""): AskContext => ({
	seed,
	pace,
	lesson: (id) => {
		const lesson = courseLesson(id)
		return lesson && personalize(lesson, name)
	},
	words: wordsBy,
	before: (lesson) => lessonsBefore(lesson).map((each) => personalize(each, name)),
	small: smallRounds,
	games: (lesson) => {
		const made = { ...lesson }
		delete made.games
		return gamesForLesson(made).map((game) => game.spec)
	},
})

const enough = new WeakMap<CourseLesson, boolean>()

/** Whether a moving game has enough to ask from the lesson: one that is over at once only disappoints. */
function hasQuestions(lesson: CourseLesson): boolean {
	if (fromScreens(lesson).length >= ROUNDS_PER_GAME) return true
	const known = enough.get(lesson)
	if (known !== undefined) return known
	const has =
		questionsFor(
			{ kind: "play", title: "", you: "hands", ask: { from: "lesson", lesson: lesson.id } },
			askFrom(1, "steady"),
		).length >= ROUNDS_PER_GAME
	// its screens come with its level's part of the course; before that nothing is known
	if (lesson.interactive?.screens) enough.set(lesson, has)
	return has
}

/** Whether there is any moving game to play for a lesson. */
export const canMove = (lesson: CourseLesson): boolean =>
	(lesson.games ?? []).some(isMoving) || hasQuestions(lesson) || movingGames(lesson).length > 0
