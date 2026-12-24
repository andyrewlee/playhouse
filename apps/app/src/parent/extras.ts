/**
 * "Thinking like a computer": the computing lessons (tagged PK.CS: K1's "c" lessons, K2 unit 9 and
 * K3 unit C01) are optional extras. They sit outside the day-by-day plan, so skipping them never
 * puts a family behind, and the parent finds them from Today, the course pages, search and the
 * standards page. Core lessons that only borrow a computing idea (also tagged PK.CS) stay in the
 * plan. Pure functions only.
 */
import {
	COMPUTING_CODE,
	isExtraLesson,
	type CourseLesson,
	type CourseUnit,
	type LevelId,
} from "@playhouse/curriculum"
import { COURSE, type CourseIndex } from "../course/data"
import { planOrder, touchedSet } from "./plan"
import type { Attempt } from "../engine/mastery"
import type { Played } from "../engine/played"

export { COMPUTING_CODE }
export const COMPUTING_TITLE = "Thinking like a computer"
/** The label shown wherever an extra appears. */
export const EXTRA_LABEL = "Extra: any time"
/** Search words that find every computing lesson. */
export const COMPUTING_QUERY = "thinking like a computer"

/** Any lesson that teaches a computing idea, core or extra. */
export function isComputing(lesson: Pick<CourseLesson, "standards">): boolean {
	return lesson.standards.includes(COMPUTING_CODE)
}

/**
 * An optional computing extra: tagged PK.CS, and either a computing lesson in its own right (its
 * domain names computing or computer science) or part of a "Thinking Like a Computer" unit.
 */
export function isExtra(
	lesson: Pick<CourseLesson, "standards" | "domain" | "unitId">,
	index: CourseIndex = COURSE,
): boolean {
	return isExtraLesson(lesson, index.units.get(lesson.unitId)?.title)
}

/** A unit made only of extras (K2 unit 9, K3 unit C01). */
export function isExtraUnit(unit: CourseUnit, index: CourseIndex = COURSE): boolean {
	return unit.lessons.length > 0 && unit.lessons.every((l) => isExtra(l, index))
}

/** The level's lessons in plan order without the extras: what Today and Hand to child schedule. */
export function corePlan(level: LevelId, index: CourseIndex = COURSE): CourseLesson[] {
	return planOrder(level, index).filter((l) => !isExtra(l, index))
}

/** The level's extras in plan order. */
export function extrasFor(level: LevelId, index: CourseIndex = COURSE): CourseLesson[] {
	return planOrder(level, index).filter((l) => isExtra(l, index))
}

export interface ExtrasSummary {
	lessons: CourseLesson[]
	tried: number
	/** The first extra not yet tried, in plan order (none when all are tried). */
	next?: CourseLesson | undefined
}

export function extrasSummary(
	level: LevelId,
	attempts: Attempt[],
	played: Played,
	index: CourseIndex = COURSE,
): ExtrasSummary {
	const lessons = extrasFor(level, index)
	const done = touchedSet(attempts, played)
	return {
		lessons,
		tried: lessons.filter((l) => done.has(l.id)).length,
		next: lessons.find((l) => !done.has(l.id)),
	}
}
