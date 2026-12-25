/**
 * Step back when stuck (after Math Academy).
 *
 * A lesson is "hard twice" when its last two sittings were both below the mastery bar: in each,
 * half or more of its scored screens were missed or finished only after the answer was shown, or
 * fewer than half were right on the first try, as when a child taps choices until one is right
 * (engine/mastery.ts `sittings`). Review game rows don't count, since one review item is not a
 * sitting of the lesson. Then the parent sees a suggestion, never a block: try the lesson it
 * builds on first, and come back to this one a few days later.
 *
 * The lesson it builds on is the weakest of its `prerequisites` that is in the course; when it
 * lists none, the lesson before it in its unit. The suggestion goes away as soon as a later
 * sitting goes well, and is dropped two weeks after its come-back day if nothing happened.
 */
import {
	standing,
	type CourseLesson,
	type LogEntry,
	type Touched,
	type Track,
} from "@playhouse/curriculum"
import { COURSE, type CourseIndex } from "../course/data"
import { fillText } from "../course/personalize"
import {
	addDays,
	reviewState,
	sittings,
	type Attempt,
	type MasteryState,
	type Sitting,
} from "../engine/mastery"
import { REVIEW_NOTE } from "./plan"

/** Days to rest a hard lesson before coming back to it. */
export const STEP_BACK_DAYS = 3

/** Days after the come-back day that the "try it again" note stays up. */
export const STEP_BACK_KEEP_DAYS = 14

export interface StepBack {
	/** The lesson that was hard twice. */
	lesson: CourseLesson
	/** The lesson it builds on, to practise first (none when there is nothing before it). */
	target?: CourseLesson
	via: "prerequisite" | "previous" | null
	/** The days of the two hard sittings, oldest first. */
	hardDays: [string, string]
	/** The day to come back to the hard lesson (YYYY-MM-DD). */
	comeBack: string
	/** Today is the come-back day or later: the parent can try it again. */
	ready: boolean
}

/** The lesson's own sittings, oldest first, without Review game rows. */
export function lessonSittings(attempts: Attempt[], id: string): Sitting[] {
	return sittings(
		attempts.filter((a) => a.skill_id === id && !a.note.startsWith(REVIEW_NOTE)),
		id,
	)
}

const hard = (s: Sitting | undefined): s is Sitting => s !== undefined && !(s.correct && s.firstTry)

/** Days after a hard sitting that doing the lesson again is offered. */
export const OFFER_AGAIN_DAYS = 7

/**
 * The day a lesson went badly, when the plan is about to go on from it all the same: its last sitting was
 * hard, once, within a week. Hard twice is a step back instead.
 */
export function wentBadly(
	lessonId: string,
	{
		tracks,
		attempts,
		log,
		touched,
	}: {
		readonly tracks: readonly Track[]
		readonly attempts: Attempt[]
		readonly log: readonly LogEntry[]
		readonly touched: Touched
	},
	today: string,
): string | null {
	const last = lessonSittings(attempts, lessonId).at(-1)
	if (!hard(last) || last.day < addDays(today, -OFFER_AGAIN_DAYS)) return null
	if (hardTwice(attempts, lessonId)) return null
	return standing(tracks, lessonId, log, touched)?.is === "done" ? last.day : null
}

/** "today", "yesterday" or the date. */
export const dayAgo = (day: string, today: string): string =>
	day === today ? "today" : day === addDays(today, -1) ? "yesterday" : `on ${dayName(day, today)}`

/** The last two sittings when both were below the mastery bar, else null. */
export function hardTwice(attempts: Attempt[], id: string): [Sitting, Sitting] | null {
	const list = lessonSittings(attempts, id)
	const [a, b] = list.slice(-2)
	if (!a || !b || !hard(a) || !hard(b)) return null
	return [a, b]
}

/** Weakest first: a lesson not yet met or only begun is the best place to step back to. */
const WEAK: Record<MasteryState, number> = {
	"not-started": 0,
	emerging: 1,
	slipping: 2,
	developing: 3,
	secure: 4,
}

/** The lesson to step back to, and how it was found. */
export function stepBackTarget(
	lesson: CourseLesson,
	attempts: Attempt[],
	index: CourseIndex = COURSE,
): Pick<StepBack, "target" | "via"> {
	const prereqs = lesson.prerequisites
		.map((id) => index.lessons.get(id))
		.filter((l): l is CourseLesson => !!l && l.id !== lesson.id)
	if (prereqs.length > 0) {
		const rank = (l: CourseLesson) => WEAK[reviewState(attempts, l.id, l.level).mastery]
		const target = prereqs.reduce((best, l) => (rank(l) < rank(best) ? l : best))
		return { target, via: "prerequisite" }
	}
	const unit = index.units.get(lesson.unitId)
	const inUnit = [...(unit?.lessons ?? [])].sort((a, b) => a.order - b.order)
	const at = inUnit.findIndex((l) => l.id === lesson.id)
	const target = at > 0 ? inUnit[at - 1] : undefined
	return target ? { target, via: "previous" } : { via: null }
}

/** The suggestion for one lesson on `today` (YYYY-MM-DD), or null when it isn't stuck. */
export function stepBack(
	lesson: CourseLesson,
	attempts: Attempt[],
	today: string,
	index: CourseIndex = COURSE,
): StepBack | null {
	const hard = hardTwice(attempts, lesson.id)
	if (!hard) return null
	const comeBack = addDays(hard[1].day, STEP_BACK_DAYS)
	if (addDays(comeBack, STEP_BACK_KEEP_DAYS) < today) return null
	return {
		lesson,
		...stepBackTarget(lesson, attempts, index),
		hardDays: [hard[0].day, hard[1].day],
		comeBack,
		ready: today >= comeBack,
	}
}

/** Every stuck lesson among `lessons`, the most recent first. */
export function stepBacks(
	lessons: CourseLesson[],
	attempts: Attempt[],
	today: string,
	index: CourseIndex = COURSE,
): StepBack[] {
	const ids = new Set(attempts.map((a) => a.skill_id))
	return lessons
		.filter((l) => ids.has(l.id))
		.map((l) => stepBack(l, attempts, today, index))
		.filter((s): s is StepBack => s !== null)
		.sort((a, b) => b.hardDays[1].localeCompare(a.hardDays[1]))
}

/**
 * The note for the parent, in plain words. `when` is the come-back day as the parent reads it
 * ("Thursday"); titles are already filled in for the child's name.
 */
export function stepBackText(
	s: StepBack,
	titles: { lesson: string; target?: string },
	when: string,
): string {
	const first = s.target && titles.target ? `"${titles.target}"` : ""
	if (s.ready) {
		return first
			? `"${titles.lesson}" was hard twice. Today is a good day to try it again, after a quick go at ${first}.`
			: `"${titles.lesson}" was hard twice. Today is a good day to try it again, with help early on.`
	}
	return first
		? `"${titles.lesson}" was hard twice, and that's normal. Practise ${first}, the lesson it builds on, and come back to it on ${when}.`
		: `"${titles.lesson}" was hard twice, and that's normal. Give it a rest and come back to it on ${when}.`
}

/** The come-back day as a weekday name ("Thursday"), or the date when it is a week or more away. */
export function dayName(day: string, today: string): string {
	const d = new Date(`${day}T12:00:00`)
	const soon = day > today && day < addDays(today, 7)
	return d.toLocaleDateString(
		undefined,
		soon ? { weekday: "long" } : { month: "long", day: "numeric" },
	)
}

/** The note with the lesson titles filled in for the child's name, as the parent reads it on `today`. */
export function stepBackWords(s: StepBack, name: string, today: string): string {
	return stepBackText(
		s,
		{
			lesson: fillText(s.lesson.title, name),
			...(s.target ? { target: fillText(s.target.title, name) } : {}),
		},
		dayName(s.comeBack, today),
	)
}
