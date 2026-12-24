/**
 * Guards on what the build makes from content/: the real course imports with no warnings (a warning means
 * a lesson, screen or check was dropped), and the generated standards and coverage docs match the content.
 * When the docs test fails, run `bun run --cwd packages/content build && bun run --cwd packages/content standards-map`.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"
import { coverage, coverageMarkdown, parsePracticeGames } from "../src/coverage"
import { csMap } from "../src/cs-map"
import { elementaryStandardsMap, prekStandardsMap, standardsMap } from "../src/standards-map"

const report = new ImportReport()
const course = buildCourse(REPO_ROOT, report, undefined, "t")
const doc = (name: string) => readFileSync(join(REPO_ROOT, "docs", name), "utf8")

describe("the build from content/", () => {
	test("imports with no warnings", () => {
		expect(report.warnings).toEqual([])
	})

	test("the generated standards maps and coverage matrix are up to date", () => {
		const games = parsePracticeGames(
			readFileSync(join(REPO_ROOT, "apps", "app", "src", "engine", "meta.ts"), "utf8"),
		)
		expect(standardsMap(course).markdown).toBe(doc("standards-map.md"))
		expect(prekStandardsMap(course).markdown).toBe(doc("prek-standards-map.md"))
		expect(elementaryStandardsMap(course).markdown).toBe(doc("elementary-standards-map.md"))
		expect(coverageMarkdown(coverage(course, games))).toBe(doc("coverage-matrix.md"))
		expect(csMap(course).markdown).toBe(doc("cs-map.md"))
	})
})
