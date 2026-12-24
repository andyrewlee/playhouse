/**
 * content/k3 for the K3 tests: the level as the canonical importer reads it, and each lesson's JSON file as written
 * (for what stays in source only, such as vocabulary meanings and the student page spec).
 */
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import type { CourseLesson, CourseLevel } from "@playhouse/curriculum"
import type { LessonSource, UnitSource } from "../src/canonical/schema"
import { importCanonical } from "../src/import/canonical"
import { isKnowledge } from "../src/knowledge"
import { ImportReport } from "../src/lib/util"
import { REPO_ROOT } from "../src"

export const K3 = join(REPO_ROOT, "content", "k3")

/** Import content/k3; throws when level.json can't be read. */
export function importK3Level(report = new ImportReport()): CourseLevel {
	const level = importCanonical(K3, REPO_ROOT, report)
	if (!level) throw new Error(`content/k3 did not import: ${report.warnings.join("; ")}`)
	// Science and history have their own format and test (knowledge.test.ts).
	return { ...level, units: level.units.filter((u) => !isKnowledge(u.id)) }
}

export const k3Report = new ImportReport()
export const k3 = importK3Level(k3Report)
export const k3Lessons: CourseLesson[] = k3.units.flatMap((u) => u.lessons)

/** Unit folders under units/, with their unit.json. */
export const k3UnitFolders: { dir: string; unit: UnitSource }[] = readdirSync(join(K3, "units"))
	.filter((name) => !/^[sh]\d\d-/.test(name))
	.sort()
	.map((name) => join(K3, "units", name))
	.map((dir) => ({
		dir,
		unit: JSON.parse(readFileSync(join(dir, "unit.json"), "utf8")) as UnitSource,
	}))

/** Each lesson's JSON file as written, by lesson id. */
export const k3Sources = new Map<string, LessonSource>(
	k3UnitFolders.flatMap(({ dir }) =>
		readdirSync(join(dir, "lessons"))
			.filter((f) => f.endsWith(".json"))
			.map((f) => {
				const src = JSON.parse(readFileSync(join(dir, "lessons", f), "utf8")) as LessonSource
				return [src.id, src] as const
			}),
	),
)
