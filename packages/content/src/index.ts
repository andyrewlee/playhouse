import { join } from "node:path"
import {
	isPrekLevel,
	LEVEL_IDS,
	prekFor,
	type Course,
	type CourseLesson,
	type CourseLevel,
} from "@playhouse/curriculum"
import { diskFiles, type ContentFiles } from "./lib/files"
import { ImportReport } from "./lib/util"
import { importCanonical, isCanonicalLevel } from "./import/canonical"
import { applySkillMap, parseSkillMap, SKILL_MAP_FILE } from "./skill-map"

export { ImportReport } from "./lib/util"
export {
	applySkillMap,
	coursePositions,
	findCycle,
	OUT_OF_ORDER,
	parseSkillMap,
	SKILL_MAP_FILE,
	type SkillMap,
} from "./skill-map"
export * from "./lib/markdown"
export { diskFiles, snapshotFiles, walkFiles, type ContentFiles, type Snapshot } from "./lib/files"

export const REPO_ROOT = join(import.meta.dir, "..", "..", "..")

/**
 * Import every level in LEVEL_IDS whose content/<id>/level.json exists into one course, in level order. A level with
 * no folder (the grade levels until they are written) is skipped without a warning; finding no level at all warns. Synchronous and pure over `files`; the build runs it through
 * buildCourseEffect (pipeline.ts), which loads the files with Effect and checks the result against the schema.
 */
export function buildCourse(
	repoRoot = REPO_ROOT,
	report = new ImportReport(),
	files: ContentFiles = diskFiles,
	generatedAt = new Date().toISOString(),
): Course {
	const levels: CourseLevel[] = LEVEL_IDS.map((id) => join(repoRoot, "content", id))
		.filter((dir) => isCanonicalLevel(dir, files))
		.map((dir) => importCanonical(dir, repoRoot, report, files))
		.filter((level) => level !== undefined)
	if (!levels.length)
		report.warn(
			`no levels found: none of ${LEVEL_IDS.map((id) => `content/${id}/level.json`).join(", ")} exists`,
		)
	for (const level of levels)
		for (const unit of level.units)
			for (const lesson of unit.lessons) {
				fillOffscreen(lesson)
				if (isPrekLevel(level.id)) tagPrek(lesson)
			}
	const mapPath = join(repoRoot, "content", SKILL_MAP_FILE)
	if (files.exists(mapPath))
		applySkillMap(levels, parseSkillMap(files.readText(mapPath), report), report)
	return { generatedAt, levels }
}

/** K1 and K2 are the pre-K years, so their lessons also carry the New York pre-K standards they work on. */
function tagPrek(lesson: CourseLesson): void {
	const prek = prekFor(lesson.standards, lesson.skills ?? [])
	if (prek.length) lesson.prek = prek
}

/** Off-screen minutes are the lesson's minutes less its screen minutes, when the source gives both. */
function fillOffscreen(lesson: CourseLesson): void {
	const i = lesson.interactive
	if (
		!i ||
		i.offscreenMin !== undefined ||
		i.screenMin === undefined ||
		!(lesson.durationMin > i.screenMin)
	)
		return
	i.offscreenMin = lesson.durationMin - i.screenMin
}
