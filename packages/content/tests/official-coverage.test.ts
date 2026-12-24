/**
 * The course against the official Common Core text (packages/curriculum/src/official.ts):
 * every code a lesson, check or activity names must be a real Common Core code (or one of the program's
 * own codes), and every official code in the program's scope must be taught by at least one lesson of
 * its own grade. See docs/standards-sources.md.
 */
import { describe, expect, test } from "bun:test"
import {
	MATH_PRACTICES,
	PROGRAM_CODES,
	SCIENCE_STANDARDS,
	SOCIAL_STANDARDS,
	gradeOfLevel,
	type CourseLevel,
} from "@playhouse/curriculum"
import { OFFICIAL_LEAVES, isOfficialLeaf, officialStandard } from "@playhouse/curriculum/official"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"

const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
const PROGRAM = new Set(
	[...PROGRAM_CODES, ...MATH_PRACTICES, ...SCIENCE_STANDARDS, ...SOCIAL_STANDARDS].map(
		(s) => s.code,
	),
)

/** "K" for the pre-K and Kindergarten levels, "1" to "8" for the grades. */
const gradeName = (level: CourseLevel) => {
	const g = gradeOfLevel(level.id)
	return g !== null && g >= 1 ? String(g) : "K"
}

/** Every (where, code) pair the course names: lessons, lesson checks, unit checks and readiness checks. */
function namedCodes(): Array<{ where: string; code: string; level: CourseLevel }> {
	const out: Array<{ where: string; code: string; level: CourseLevel }> = []
	for (const level of course.levels) {
		for (const c of level.readiness)
			for (const code of c.standards) out.push({ where: c.id, code, level })
		for (const u of level.units) {
			for (const c of u.checks)
				for (const code of c.standards) out.push({ where: c.id, code, level })
			for (const l of u.lessons) {
				for (const code of l.standards) out.push({ where: l.id, code, level })
				for (const c of l.checks)
					for (const code of c.standards) out.push({ where: c.id, code, level })
			}
		}
	}
	return out
}

describe("the course against the official Common Core text", () => {
	test("every code a lesson or check names is an official code a lesson can name, or a program code", () => {
		const wrong = namedCodes()
			.filter(({ code }) => !PROGRAM.has(code) && !isOfficialLeaf(code))
			.map(({ where, code }) => `${where}: ${code}`)
		expect([...new Set(wrong)]).toEqual([])
	})

	test("a lesson names Common Core codes of its own grade (pre-K levels build toward Kindergarten)", () => {
		const off = namedCodes()
			.filter(({ code }) => isOfficialLeaf(code))
			.filter(({ code, level }) => {
				const grade = officialStandard(code)!.grade
				const own = gradeName(level)
				return grade === "6-8" ? !["6", "7", "8"].includes(own) : grade !== own
			})
			.map(({ where, code }) => `${where}: ${code}`)
		expect([...new Set(off)]).toEqual([])
	})

	test("every official code is taught by a lesson of its grade", () => {
		const taught = new Map<string, Set<string>>()
		for (const level of course.levels)
			for (const u of level.units)
				for (const l of u.lessons)
					for (const code of l.standards) {
						const set = taught.get(code) ?? new Set<string>()
						set.add(gradeName(level))
						taught.set(code, set)
					}
		// A grades 6 to 8 literacy code (RH, RST, WHST) counts when a lesson in any of those grades teaches it.
		const taughtIn = (code: string, grade: string) =>
			grade === "6-8"
				? ["6", "7", "8"].some((g) => taught.get(code)?.has(g))
				: taught.get(code)?.has(grade)
		const missing = OFFICIAL_LEAVES.filter((s) => !taughtIn(s.code, s.grade)).map((s) => s.code)
		expect(missing).toEqual([])
	})
})
