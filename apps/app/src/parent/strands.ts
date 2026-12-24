/**
 * The three strands the placement check places on their own: math, phonics and reading, and
 * language (books, stories, talk and writing). Children grow unevenly, so each strand gets its own
 * starting lesson, and the plan works from those.
 *
 * A strand's start may be in another level than the one the family is on. In the plan for a level:
 * a start in an earlier level means every lesson of that strand here is still ahead; a start in a
 * later level means every lesson of that strand here is behind. Lessons behind a start are not
 * dropped: they move to the end of the plan, and in the level the family placed into they start at
 * "developing", so the spaced review checks them soon instead of skipping them for good.
 *
 * Pure functions only.
 */
import {
	behindStrands,
	LEVEL_IDS,
	strandOf,
	type CourseLesson,
	type LevelId,
	type PlacementStrand,
	type StrandStarts,
} from "@playhouse/curriculum"
import type { Seed } from "../engine/mastery"

export { behindStrands, placedFrom, strandOf } from "@playhouse/curriculum"
export type { PlacementStrand, StrandStarts } from "@playhouse/curriculum"

export const STRANDS: { id: PlacementStrand; label: string }[] = [
	{ id: "math", label: "Math" },
	{ id: "phonics", label: "Phonics and reading" },
	{ id: "language", label: "Language" },
]

/** -1, 0 or 1: whether level a comes before, is, or comes after level b. */
export const compareLevels = (a: LevelId, b: LevelId): number =>
	Math.sign(LEVEL_IDS.indexOf(a) - LEVEL_IDS.indexOf(b))

export function strandLabel(id: PlacementStrand): string {
	return STRANDS.find((s) => s.id === id)?.label ?? id
}

/** Days between one batch of placed-out lessons coming due and the next. */
const SEEDS_PER_DAY = 3

function addDays(day: string, n: number): string {
	const d = new Date(`${day}T12:00:00Z`)
	d.setUTCDate(d.getUTCDate() + n)
	return d.toISOString().slice(0, 10)
}

/**
 * Seeds for the lessons a placement put behind, in the plan of the level the family placed into:
 * each starts at "developing", so the first review checks it. The ones just below each start come
 * due first (on the placement day), and the rest follow a few a day, so review never piles up.
 */
export function placementSeeds(
	plan: readonly CourseLesson[],
	starts: StrandStarts | undefined,
	day: string,
): Record<string, Seed> {
	const behind = behindStrands(plan, starts)
	const out: Record<string, Seed> = {}
	for (const { id: strand, label } of STRANDS) {
		const mine = plan.filter((l) => behind.has(l.id) && strandOf(l) === strand).reverse()
		mine.forEach((l, k) => {
			out[l.id] = {
				state: "developing",
				day: addDays(day, Math.floor(k / SEEDS_PER_DAY)),
				why: `The placement check started ${label.toLowerCase()} after this lesson, so review checks it.`,
			}
		})
	}
	return out
}
