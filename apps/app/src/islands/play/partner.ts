/**
 * The second player of a moving game: a grown-up, or another kid of the family at their own level.
 *
 * One kid's work and version of the course are on this device at a time (account/Device.ts), and they
 * are the first player's. The other kid's are asked of the server when they are picked, used for this
 * one game and never stored here; what is kept for them goes straight back to the server.
 */
import { editLesson, parseFamily, type CourseLesson, type PlaySpec } from "@playhouse/curriculum"
import type { Kid, StateKey } from "@playhouse/family/api"
import { DateTime, Effect, Schedule } from "effect"
import { FamilyClient } from "../../account/Client"
import { courseLesson } from "../../course/data"
import { FAMILY } from "../../course/family"
import { askFrom } from "../../course/movinggames"
import { lessonForPlayer } from "../../course/nameCards"
import { PARTS } from "../../course/parts"
import { dayOf, type Attempt } from "../../engine/mastery"
import { DEFAULT_SETTINGS, type Settings } from "../../engine/settings"
import type { Pace } from "../../engine/types"
import { planOrder } from "../../parent/plan"
import { nextOnScreen, schoolDay } from "../../parent/year"
import { questionsFor, ROUNDS_PER_GAME, type Question } from "../../play/questions"
import { setupOf } from "../../state/setup"

export interface Partner {
	/** Which of the family's kids, or null for a grown-up. */
	readonly kid: string | null
	readonly name: string
	/** The kid's own lesson, as it is for them. With none, the two share the first player's questions. */
	readonly lesson: CourseLesson | null
	readonly pace: Pace
}

export const GROWN_UP: Partner = { kid: null, name: "", lesson: null, pace: "steady" }

type State = Readonly<Partial<Record<StateKey, unknown>>>
const recordOf = (value: unknown): object =>
	typeof value === "object" && value !== null && !Array.isArray(value) ? value : {}
const listOf = <A>(value: unknown): A[] => (Array.isArray(value) ? (value as A[]) : [])

/** The other kid's settings, over the usual ones, at the level the family has them at. */
export const settingsOf = (kid: Pick<Kid, "name" | "level">, state: State): Settings => ({
	...DEFAULT_SETTINGS,
	...recordOf(state.settings),
	name: kid.name,
	current: { level: kid.level, unit: 1, week: 1 },
})

const asks = (lesson: CourseLesson): PlaySpec => ({
	kind: "play",
	title: "",
	you: "hands",
	ask: { from: "lesson", lesson: lesson.id },
})
const questionsOf = (spec: PlaySpec, lesson: CourseLesson, seed: number, pace: Pace, name = "") =>
	questionsFor(
		{ ...spec, ask: { from: "lesson", lesson: lesson.id } },
		{ ...askFrom(seed, pace, name), lesson: () => lessonForPlayer(lesson, name) },
	)

/**
 * The lesson another kid is on: their next one with something on screen, or the nearest before it
 * that a game can ask from. The course here has the first player's changes laid over it, so a lesson
 * changed for them is passed over; the other kid's own changes are laid over theirs.
 */
export function lessonFor(
	settings: Settings,
	state: State,
	edits: unknown,
	day: string,
): CourseLesson | null {
	const read = parseFamily(JSON.stringify(edits ?? null))
	const theirs = read.ok ? read.edits.lessons : {}
	const step = nextOnScreen(
		schoolDay(
			{
				settings,
				attempts: listOf(state.attempts),
				played: recordOf(state.played) as Record<string, never>,
				log: listOf(state.log),
			},
			day,
		),
	)
	const next = step?.lessonId ? courseLesson(step.lessonId) : undefined
	const plan = planOrder(next?.level ?? settings.current.level)
	const at = next ? plan.findIndex((lesson) => lesson.id === next.id) : 0
	for (const lesson of [...plan.slice(0, at + 1).toReversed(), ...plan.slice(at + 1)]) {
		if (FAMILY?.lessons[lesson.id]) continue
		const own = editLesson(lesson, theirs[lesson.id])
		if (questionsOf(asks(own), own, 1, "steady", settings.name).length > 0) return own
	}
	return null
}

/** Asks the server for another kid's work and version of the course, for one game. */
export const findPartner = (kid: Pick<Kid, "id" | "name" | "level">) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		const params = { kid: kid.id }
		const [state, version] = yield* Effect.all(
			[client.state({ params }), client.version({ params })],
			{ concurrency: 2 },
		)
		const now = yield* DateTime.now
		const settings = settingsOf(kid, state)
		const levels = [kid.level, ...Object.values(setupOf(settings).subjects ?? {})]
		yield* Effect.promise(() => PARTS.load(levels))
		if (!levels.every((level) => PARTS.isReady(level))) return yield* Effect.fail("no lessons")
		const lesson = lessonFor(settings, state, version.edits, dayOf(DateTime.formatIso(now)))
		return { kid: kid.id, name: kid.name, lesson, pace: settings.pace } satisfies Partner
	})

/** Keeps a row for another kid, with the server: answers are added there one by one. */
export const keepFor = (kid: string, row: Attempt) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		yield* client
			.putState({
				params: { kid, key: "attempts" },
				payload: { value: [JSON.parse(JSON.stringify(row))] },
			})
			.pipe(Effect.retry({ schedule: Schedule.spaced("3 seconds"), times: 3 }))
	})

export interface Pair {
	readonly first: readonly Question[]
	readonly second: readonly Question[]
}

/**
 * Both players' questions, about as many together as in one player's game. A kid with a lesson of
 * their own is asked from it; otherwise the two share the first player's questions, turn by turn.
 */
export function pairOf(
	spec: PlaySpec,
	{ lesson, pace, name }: Partner,
	seed: number,
	firstPace: Pace,
	firstName = "",
): Pair {
	// a race is one question for both, and they take their turns within it
	if (spec.ask.from === "race")
		return { first: questionsFor(spec, askFrom(seed, firstPace, firstName)), second: [] }
	const usual = spec.ask.from === "mine" ? spec.ask.rounds.length : ROUNDS_PER_GAME
	const each = Math.ceil((spec.rounds ?? Math.min(12, usual)) / 2)
	if (lesson !== null) {
		const second = questionsOf({ ...spec, rounds: each }, lesson, seed + 1, pace, name)
		const first = questionsFor({ ...spec, rounds: each }, askFrom(seed, firstPace, firstName))
		return { first, second }
	}
	const all = questionsFor({ ...spec, rounds: each * 2 }, askFrom(seed, firstPace, firstName))
	const first = all.filter((_, i) => i % 2 === 0)
	const second = all.filter((_, i) => i % 2 === 1)
	return { first, second: second.length > 0 ? second : first }
}
