/**
 * A grade level works end to end without real content: a tiny content/g1 in memory imports with no warnings, gets
 * level "g1", passes the course schema, keeps its times and divided-by screens, and is counted in the Grade 1 band.
 */
import { describe, expect, test } from "bun:test"
import { GRADE_STANDARDS, type Screen } from "@playhouse/curriculum"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { buildCourse, ImportReport } from "../src"
import { COMPLETE_GRADES, coverage, coverageMarkdown } from "../src/coverage"
import { screenProblems } from "../src/lib/screens"
import { checkCourse } from "../src/pipeline"
import { elementaryStandardsMap } from "../src/standards-map"
import { G1_SCREENS, gradeFiles, MEM_ROOT, memFiles } from "./grade-fixture"

const build = (files: Record<string, string>) => {
	const report = new ImportReport()
	const course = buildCourse(MEM_ROOT, report, memFiles(files), "t")
	return { course, report }
}

describe("a grade level", () => {
	const { course, report } = build(gradeFiles())

	test("imports with no warnings and gets level g1", () => {
		expect(report.warnings).toEqual([])
		expect(course.levels.map((l) => l.id)).toEqual(["g1"])
		const level = course.levels[0]!
		expect(level).toMatchObject({ name: "Grade 1", ages: "6 to 7" })
		expect(level.readiness.map((c) => c.id)).toEqual(["g1-exit-01"])
		const unit = level.units[0]!
		expect(unit).toMatchObject({ id: "g1-m01", level: "g1" })
		expect(unit.checks.map((c) => c.id)).toEqual(["g1-m01-check-01"])
		const lesson = unit.lessons[0]!
		expect(lesson).toMatchObject({
			id: "g1-m01-l01",
			level: "g1",
			unitId: "g1-m01",
			standards: ["1.OA.A.1", "1.OA.C.6"],
		})
		// Grade levels are not pre-K, so no New York pre-K tags.
		expect(lesson.prek).toBeUndefined()
		expect(lesson.interactive?.screens.length).toBe(G1_SCREENS.length)
		expect(
			lesson.interactive?.screens
				.filter((s) => s.type === "equation")
				.map((s) => (s as { op: string }).op),
		).toEqual(["×", "÷", "+"])
	})

	test("passes the course schema", async () => {
		const exit = await Effect.runPromiseExit(checkCourse(course))
		expect(Exit.isSuccess(exit)).toBe(true)
	})

	test("sits after the K levels when both are present", () => {
		const k1 = {
			[`${MEM_ROOT}/content/k1/level.json`]: JSON.stringify({
				id: "k1",
				name: "K1",
				ages: "3 to 4",
				summary: "",
				guide: [],
			}),
		}
		const both = build({ ...gradeFiles(), ...k1 })
		// The stub K1 has no units, which is its only warning.
		expect(both.report.warnings).toEqual(["k1: content/k1/units has no units"])
		expect(both.course.levels.map((l) => l.id)).toEqual(["k1", "g1"])
	})

	test("a division with a remainder or by zero is dropped with a warning", () => {
		const bad = [
			...G1_SCREENS.slice(0, 3),
			{
				type: "equation",
				say: "Share 13 into 4 groups.",
				a: 13,
				b: 4,
				op: "÷",
				options: [3, 4],
				answer: 3,
			},
			{
				type: "equation",
				say: "Share 5 into 0 groups.",
				a: 5,
				b: 0,
				op: "÷",
				options: [0, 5],
				answer: 0,
			},
		]
		const { course: c, report: r } = build(gradeFiles(bad))
		expect(r.warnings.length).toBe(2)
		expect(r.warnings.join("\n")).toContain("has a remainder")
		expect(r.warnings.join("\n")).toContain("divides by zero")
		expect(c.levels[0]!.units[0]!.lessons[0]!.interactive?.screens.length).toBe(3)
	})

	test("is counted in its grade's coverage band and standards map", () => {
		const matrix = coverage(course)
		expect(matrix.bands.map((b) => b.id)).toEqual([
			"k",
			"prek",
			"g1",
			"g2",
			"g3",
			"g4",
			"g5",
			"g6",
			"g7",
			"g8",
		])
		const g1 = matrix.bands.find((b) => b.id === "g1")!
		expect(g1.rows.map((r) => r.code)).toEqual(GRADE_STANDARDS[1].map((s) => s.code))
		const row = g1.rows.find((r) => r.code === "1.OA.A.1")!
		expect(row).toMatchObject({
			lessons: 1,
			interactiveLessons: 1,
			handsOnLessons: 1,
			unitChecks: 1,
			socraticLessons: 1,
			fullyCovered: true,
		})
		expect(g1.rows.find((r) => r.code === "1.OA.C.6")).toMatchObject({
			lessonChecks: 1,
			fullyCovered: true,
		})
		expect(g1.fullyCovered).toBe(2)
		// The K band still lists every K code, with nothing counted from a grade level.
		expect(matrix.bands[0]!.fullyCovered).toBe(0)
		expect(coverageMarkdown(matrix)).toContain("## Grade 1 (G1): Common Core Grade 1")
		const map = elementaryStandardsMap(course)
		expect(map.covered[1]).toBe(2)
		expect(map.markdown).toContain("| 1.OA.A.1 |")
		expect(map.markdown).toContain("Groups of Apples (`g1-m01-l01`)")
		expect(map.markdown).toContain("Level G2 has no lessons yet.")
		expect(map.markdown).not.toMatch(/\u2014/)
	})

	test("COMPLETE_GRADES names real grades", () => {
		for (const g of COMPLETE_GRADES) expect([1, 2, 3, 4, 5, 6, 7, 8]).toContain(g)
	})
})

describe("equation screens with times and divided by", () => {
	const eq = (over: object) =>
		({
			type: "equation",
			say: "What is it?",
			a: 12,
			b: 3,
			op: "÷",
			options: [3, 4, 5],
			answer: 4,
			...over,
		}) as Screen
	test("an exact division and a product pass", () => {
		expect(screenProblems(eq({}))).toEqual([])
		expect(screenProblems(eq({ op: "×", options: [15, 36], answer: 36 }))).toEqual([])
		expect(screenProblems(eq({ op: "×", unknown: "b", options: [3, 4], answer: 3 }))).toEqual([])
	})
	test("a remainder, a zero divisor or a wrong answer is a problem", () => {
		expect(screenProblems(eq({ a: 13 }))).toEqual(["equation 13 ÷ 3 has a remainder"])
		expect(screenProblems(eq({ b: 0, options: [0], answer: 0 }))).toEqual([
			"equation 12 ÷ 0 divides by zero",
		])
		expect(screenProblems(eq({ answer: 5 }))).toEqual(["equation answer is not the missing number"])
	})
})
