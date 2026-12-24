/**
 * The whole course meets docs/socratic-teaching.md: every lesson has a "Questions to ask" section with
 * the five parts of the Socratic routine and at least 3 scored screens, and every standard in both
 * bands is taught four ways (lesson, interactive game, hands-on activity, check) with questioning.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"
import { isKnowledge } from "../src/knowledge"
import {
	COMPLETE_GRADES,
	coverage,
	isSocratic,
	parsePracticeGames,
	scoredScreens,
} from "../src/coverage"

const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
const lessons = course.levels.flatMap((l) => l.units.flatMap((u) => u.lessons))
const LABELS = [
	"Warm-up:",
	"Ask, don't tell:",
	"If your child is stuck:",
	"When they get it right:",
	"Come back to it:",
]

describe("every lesson meets the Socratic bar", () => {
	test("a Questions to ask section with all five parts", () => {
		const missing = lessons.filter((l) => {
			const q = l.teacherEdition.find((s) => /questions to ask/i.test(s.heading))
			return !q || LABELS.some((label) => !q.markdown.includes(label))
		})
		expect(missing.map((l) => l.id)).toEqual([])
	})

	test("questioning prompts and at least 3 scored screens", () => {
		expect(lessons.filter((l) => !isSocratic(l)).map((l) => l.id)).toEqual([])
		expect(lessons.filter((l) => scoredScreens(l) < 3).map((l) => l.id)).toEqual([])
	})

	test("computer science and AI appear at every level", () => {
		for (const level of course.levels) {
			const all = level.units.flatMap((u) => u.lessons)
			if (level.id.startsWith("g")) {
				// The grades carry computer science in every math and English lesson's twist instead of a PK.CS tag.
				const without = all.filter(
					(l) =>
						!isKnowledge(l.unitId) &&
						!l.teacherEdition.some((s) => s.heading === "Computer science twist"),
				)
				expect(without.map((l) => l.id)).toEqual([])
			} else {
				const cs = all.filter((l) => l.standards.includes("PK.CS"))
				expect(cs.length).toBeGreaterThanOrEqual(4)
			}
		}
	})
})

describe("every standard is covered four ways", () => {
	const games = parsePracticeGames(
		readFileSync(join(REPO_ROOT, "apps", "app", "src", "engine", "meta.ts"), "utf8"),
	)
	// Kindergarten and pre-K always; a grade only once it is listed in COMPLETE_GRADES (its rows still show progress
	// in the generated docs before then).
	const required = coverage(course, games).bands.filter(
		(b) => b.id === "k" || b.id === "prek" || COMPLETE_GRADES.includes(Number(b.id.slice(1))),
	)
	for (const band of required) {
		test(`${band.name}: all ${band.expected} expected standards fully covered`, () => {
			expect(
				band.rows
					.filter((r) => r.expected && !r.fullyCovered)
					.map((r) => `${r.code} missing ${r.missing.join(", ")}`),
			).toEqual([])
		})
	}
})
