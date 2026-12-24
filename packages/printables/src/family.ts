/**
 * A family's own changes in the printables (`FamilyEdits` in @playhouse/curriculum, written by the
 * parent's agent through packages/family): the print run lays them over the course, so teacher's
 * editions, guides, checks and checklists show the family's wording, and draws the family's own
 * worksheets and manipulatives (`pages` on a lesson or unit) into the unit's student pages.
 *
 * The family file is `personal/family.local.json` (gitignored), or PLAYHOUSE_FAMILY_FILE, or
 * `--family <file>`. It is read on this computer only.
 */
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { applyFamily, parseFamily, type Course, type FamilyEdits } from "@playhouse/curriculum"
import { REPO_ROOT } from "./course"

export { renderPages } from "./draw-pages"

/** Where the family file is: the env setting, else personal/family.local.json in the repo. */
export function familyFilePath(
	env: Record<string, string | undefined> = process.env,
	repoRoot = REPO_ROOT,
): string {
	const set = env.PLAYHOUSE_FAMILY_FILE
	return set ? resolve(repoRoot, set) : join(repoRoot, "personal", "family.local.json")
}

/** The family's edits from a file, or null when there is no file. A file that can't be read throws with why. */
export function readFamilyFile(path: string): FamilyEdits | null {
	if (!existsSync(path)) return null
	const r = parseFamily(readFileSync(path, "utf8"))
	if (!r.ok) throw new Error(`${path}: ${r.error}`)
	return r.edits
}

/** The course with the family's edits laid over it (the same course when there are none). */
export function withFamily(course: Course, edits: FamilyEdits | null): Course {
	return edits ? applyFamily(course, edits) : course
}
