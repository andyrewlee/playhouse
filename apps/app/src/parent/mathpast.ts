/** How far the child's math has come, whatever grade it is from: what opens each set of math facts. */
import {
	behindStrands,
	childOf,
	childStarts,
	childTracks,
	doneKeys,
	pastLesson,
	ticked,
	type LevelId,
} from "@playhouse/curriculum"
import { courseLevel } from "../course/data"
import { addDays, dayOf } from "../engine/mastery"
import type { Settings } from "../engine/settings"
import { setupOf } from "../state/setup"
import { subjectsApart, type Family } from "./year"

/** The grade the child does math in. */
export const mathLevel = (settings: Settings): LevelId =>
	setupOf(settings).subjects?.math ?? settings.current.level

/**
 * Whether the child's math is past a lesson by the end of `today`: done, skipped, or before where a
 * placement or the family started.
 */
export function pastInMath(
	{ settings, attempts, played, log }: Family,
	today: string,
): (lessonId: string) => boolean {
	const own = courseLevel(settings.current.level)
	if (!own) return () => true
	const child = {
		...childOf(own.id, { settings: { setup: setupOf(settings) }, attempts, played, log }, dayOf),
		apart: subjectsApart(settings),
	}
	const tracks = childTracks(own, child)
	const math = tracks.find((t) => t.id === "math")
	const from = childStarts(child, tracks).math
	const done = doneKeys(
		tracks,
		ticked(log).filter((e) => e.day <= today),
		child.touchedBefore(addDays(today, 1)),
	)
	const lessons = (child.apart?.math ?? own).units.flatMap((u) => u.lessons)
	const behind = behindStrands(lessons, child.strands)
	return (id) => behind.has(id) || pastLesson(math, done, id, from)
}
