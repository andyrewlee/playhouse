/**
 * The moving games a lesson can be played as: the family's own first (their agent's `set_games`), then
 * the ready games for its skill and its unit's words, then every ready style, when the lesson has
 * questions to ask. Each has an id for its address: `own-0`, `coins`, `slice`.
 */
import {
	gradeOfLevel,
	PLAY_STYLES,
	SKILL_GAMES,
	WORD_GAMES,
	type CourseLesson,
	type PlaySpec,
	type UnitWord,
} from "@playhouse/curriculum"
import { isMoving } from "../engine/gradegames"
import { personalize } from "./personalize"
import { gamesForLesson, ofLesson } from "./practice"
import type { Pace } from "../engine/types"
import { fromScreens, questionsFor, type AskContext } from "../play/questions"
import { courseLesson, courseUnit } from "./data"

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
	const ready = PLAY_STYLES.map(({ id, about, spec }) => ({
		id,
		about,
		own: false,
		spec: { ...spec, ask: { from: "lesson" as const, lesson: lesson.id } },
	}))
	const skill = SKILL_GAMES.filter(({ codes }) =>
		lesson.standards.some((s) => codes.some((code) => s === code || s.startsWith(`${code}.`))),
	)
	const words = wordsBy(lesson).length < FEWEST_WORDS ? [] : WORD_GAMES
	const made = [...skill, ...words].map(({ id, about, spec }) => ({
		id,
		about,
		own: false,
		spec: ofLesson(spec, lesson) as PlaySpec,
	}))
	return [...own, ...made, ...(hasQuestions(lesson) ? ready : [])]
}

export const movingGames = allGames

/** With fewer words than this there is nothing to choose between. */
const FEWEST_WORDS = 4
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

/** The lessons before this one in its unit, the nearest first. */
function lessonsBefore(lesson: CourseLesson): readonly CourseLesson[] {
	const all = courseUnit(lesson.unitId)?.lessons ?? []
	return all.filter((each) => each.order < lesson.order).toSorted((a, b) => b.order - a.order)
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
	games: (lesson) => {
		const made = { ...lesson }
		delete made.games
		return gamesForLesson(made).map((game) => game.spec)
	},
})

/** Whether the lesson has questions of its own a moving game can ask. */
const hasQuestions = (lesson: CourseLesson): boolean =>
	fromScreens(lesson).length > 0 ||
	questionsFor(
		{
			kind: "play",
			title: "",
			you: "hands",
			rounds: 1,
			ask: { from: "lesson", lesson: lesson.id },
		},
		askFrom(1, "steady"),
	).length > 0

/** Whether there is any moving game to play for a lesson. */
export const canMove = (lesson: CourseLesson): boolean =>
	(lesson.games ?? []).some(isMoving) || hasQuestions(lesson) || movingGames(lesson).length > 0
