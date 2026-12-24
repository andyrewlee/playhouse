/**
 * The moving games a lesson can be played as: the family's own first (their agent's `set_games`), then
 * every ready style, when the lesson has questions to ask. Each has an id for its address: `own-0`, `slice`.
 */
import { PLAY_STYLES, type CourseLesson, type PlaySpec } from "@playhouse/curriculum"
import { isMoving } from "../engine/gradegames"
import { gamesForLesson, ofLesson } from "./practice"
import type { Pace } from "../engine/types"
import { questionsFor, type AskContext } from "../play/questions"
import { courseLesson } from "./data"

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
	return [...own, ...ready]
}

export const movingGames = (lesson: CourseLesson): MovingGame[] =>
	hasQuestions(lesson) ? allGames(lesson) : allGames(lesson).filter((game) => game.own)

export const movingGame = (id: string, lesson: CourseLesson): PlaySpec | undefined =>
	allGames(lesson).find((game) => game.id === id)?.spec

/** What a moving game asks from: the course, and the practice games made for a lesson (not the family's own). */
export const askFrom = (seed: number, pace: Pace): AskContext => ({
	seed,
	pace,
	lesson: courseLesson,
	games: (lesson) => {
		const made = { ...lesson }
		delete made.games
		return gamesForLesson(made).map((game) => game.spec)
	},
})

/** Whether the lesson has questions of its own a moving game can ask. */
const hasQuestions = (lesson: CourseLesson): boolean =>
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
	(lesson.games ?? []).some(isMoving) || hasQuestions(lesson)
