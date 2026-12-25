/**
 * When early reading keeps not coming. A teacher would notice; a parent teaching alone may not. When
 * the latest unit checks come back mostly "Not yet" in sounding out and reading words, the app points to the
 * level guide's "When reading is slow to come". It never names a cause: only an evaluation can.
 */
import type { LevelId } from "@playhouse/curriculum"
import { findLevel } from "../data"
import { checkKey, type Progress } from "../engine/progress"

/**
 * The levels with that guide, and how many checks in a row it takes. Kindergarten checks phonics every three
 * weeks or so, and one hard unit is ordinary. The grades have one to three long checks in a whole year.
 * Grades 6 to 8 have the guide too, but no word reading in their checks to go by.
 */
const IN_A_ROW: Partial<Record<LevelId, number>> = { k3: 2, g1: 1, g2: 1, g3: 1, g4: 1, g5: 1 }

/** The guide's heading. */
export const SLOW_READING_HEADING = "When reading is slow to come"

/** The same guide for math, in Kindergarten to Grade 2. A quick look points to it (parent/quickLooks.ts). */
export const SLOW_MATH_HEADING = "When math is slow to come"

/** Fewer answers than this in a unit say too little. */
const ENOUGH = 5

const isWordReading = (standards: readonly string[]) => standards.some((s) => s.startsWith("RF."))

/** True when the latest units checked were mostly "Not yet" in word reading. */
export function readingIsSlow(progress: Progress, level: LevelId): boolean {
	const wanted = IN_A_ROW[level]
	if (wanted === undefined) return false
	const checked = [...(findLevel(level)?.units ?? [])]
		.sort((a, b) => a.number - b.number)
		.map((unit) =>
			unit.assessment
				.filter((item) => isWordReading(item.standards))
				.map((item) => progress.checks[checkKey({ level, unit: unit.number, week: 0 }, item.id)])
				.filter((status) => status !== undefined),
		)
		.filter((answers) => answers.length >= ENOUGH)
	const last = checked.slice(-wanted)
	return (
		last.length === wanted &&
		last.every((answers) => answers.filter((s) => s === "not-yet").length * 2 >= answers.length)
	)
}
