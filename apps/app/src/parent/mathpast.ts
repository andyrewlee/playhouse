/** How far the child's math has come, whatever grade it is from: what opens each set of math facts. */
import {
	behindStrands,
	childStarts,
	childTracks,
	doneKeys,
	nextSteps,
	levelOfId,
	pastLesson,
	ticked,
	type LevelId,
} from "@playhouse/curriculum"
import { courseLevel } from "../course/data"
import { addDays } from "../engine/mastery"
import type { Settings } from "../engine/settings"
import { setupOf } from "../state/setup"
import { childFor, type Family } from "./year"

/** The grade the child does math in. */
export const mathLevel = (settings: Settings): LevelId =>
	setupOf(settings).subjects?.math ?? settings.current.level

/**
 * Whether the child's math is past a lesson by the end of `today`: done, skipped, or before where a
 * placement or the family started.
 */
export function pastInMath(family: Family, today: string): (lessonId: string) => boolean {
	return mathNow(family, today).past
}

/** Facts and early support follow the next unfinished grade on a catch-up track. */
export function mathNow(family: Family, today: string) {
	const { settings, log } = family
	const own = courseLevel(settings.current.level)
	if (!own) return { level: mathLevel(settings), past: () => true }
	const child = childFor(family)
	const tracks = childTracks(own, child)
	const math = tracks.find((t) => t.id === "math")
	const from = childStarts(child, tracks).math
	const done = doneKeys(
		tracks,
		ticked(log).filter((e) => e.day <= today),
		child.touchedBefore(addDays(today, 1)),
	)
	const next = math?.catchUp ? nextSteps(math, done, 1, from)[0] : undefined
	const level = math?.catchUp ? (next && levelOfId(next.unitId)) || own.id : mathLevel(settings)
	const lessons = (courseLevel(level) ?? own).units.flatMap((u) => u.lessons)
	const behind = behindStrands(lessons, child.strands)
	return { level, past: (id: string) => behind.has(id) || pastLesson(math, done, id, from) }
}
