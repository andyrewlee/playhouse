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
import { LEVEL_IDS, type LevelId, type PlacementStrand } from "@playhouse/curriculum"
import { STRANDS } from "@playhouse/curriculum/reviews"

export { placementSeeds, STRANDS } from "@playhouse/curriculum/reviews"
export { behindStrands, placedFrom, strandOf } from "@playhouse/curriculum"
export type { PlacementStrand, StrandStarts } from "@playhouse/curriculum"

/** -1, 0 or 1: whether level a comes before, is, or comes after level b. */
export const compareLevels = (a: LevelId, b: LevelId): number =>
	Math.sign(LEVEL_IDS.indexOf(a) - LEVEL_IDS.indexOf(b))

export function strandLabel(id: PlacementStrand): string {
	return STRANDS.find((s) => s.id === id)?.label ?? id
}
