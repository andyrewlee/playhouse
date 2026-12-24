/**
 * Carry a level through the canonical format in memory: write it with `levelFiles`, import it back with the
 * canonical importer, and compare. A level whose round trip comes back the same (apart from each lesson's source
 * path and the order of keys) can be converted without losing anything; any difference is what its converter or
 * its content has to settle first.
 */
import { join } from "node:path"
import type { CourseLevel } from "@playhouse/curriculum"
import { importCanonical } from "../import/canonical"
import { memoryFiles } from "../lib/files"
import { courseDifferences, type CourseComparison } from "../lib/compare"
import { ImportReport } from "../lib/util"
import { levelFiles } from "./write"

export interface RoundTrip {
	back: CourseLevel | undefined
	warnings: string[]
	comparison: CourseComparison
}

/** `levelDir` is the level's folder as a repo path, where its PDFs are; by default content/<level id>. */
export function roundTrip(level: CourseLevel, levelDir = `content/${level.id}`): RoundTrip {
	const root = "/round-trip"
	const files = new Map<string, string | null>()
	for (const [rel, text] of levelFiles(level, levelDir)) files.set(join(root, levelDir, rel), text)
	// The PDFs the level names exist as far as the importer can tell.
	for (const pdf of [
		...level.units.flatMap((u) => u.manipulativePdfs),
		...level.units.flatMap((u) => u.lessons.flatMap((l) => l.printablePdfs)),
	])
		files.set(join(root, pdf), null)

	const report = new ImportReport()
	const back = importCanonical(join(root, levelDir), root, report, memoryFiles(files))
	const withoutSource = (l: CourseLevel | undefined) =>
		JSON.parse(
			JSON.stringify(l ?? null, (k, v: unknown) => (k === "source" ? undefined : v)),
		) as CourseLevel
	const comparison = courseDifferences(
		{ generatedAt: "", levels: [withoutSource(level)] },
		{ generatedAt: "", levels: [withoutSource(back)] },
		level.id,
	)
	return { back, warnings: report.warnings, comparison }
}
