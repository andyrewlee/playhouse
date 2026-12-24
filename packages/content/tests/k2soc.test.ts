import { describe, expect, test } from "bun:test"
import { join } from "node:path"
import { PICTURES } from "@playhouse/art"
import { robotTurns, type CourseLesson, type Screen } from "@playhouse/curriculum"
import { MIN_SCORED_SCREENS, isHandsOn, isSocratic, scoredScreens } from "../src/coverage"
import { importCanonical } from "../src/import/canonical"
import { COMPUTING_TYPES, screenProblems } from "../src/lib/screens"
import { ImportReport } from "../src/lib/util"
import { REPO_ROOT } from "../src/index"

/** The K2 Socratic round: every lesson asks, scores and (where tagged) computes. */
describe("K2 Socratic content", () => {
	const report = new ImportReport()
	const level = importCanonical(join(REPO_ROOT, "content", "k2"), REPO_ROOT, report)!
	const lessons: CourseLesson[] = level.units.flatMap((u) => u.lessons)
	const LABELS = [
		"Warm-up",
		"Ask, don't tell",
		"If your child is stuck",
		"When they get it right",
		"Come back to it",
	]
	const isComputing = (s: Screen) => (COMPUTING_TYPES as readonly string[]).includes(s.type)

	test("imports without warnings", () => {
		expect(report.warnings).toEqual([])
		expect(lessons.length).toBeGreaterThanOrEqual(79)
	})

	test("every lesson has Questions to ask with all five labels", () => {
		for (const lesson of lessons) {
			const qa = lesson.teacherEdition.find((s) => s.heading === "Questions to ask")
			expect(qa, lesson.id).toBeDefined()
			for (const label of LABELS)
				expect(qa?.markdown, `${lesson.id}: ${label}`).toContain(`**${label}:**`)
			expect(isSocratic(lesson), lesson.id).toBe(true)
		}
	})

	test(`every lesson has at least ${MIN_SCORED_SCREENS} scored screens and no more than 12 screens`, () => {
		for (const lesson of lessons) {
			expect(scoredScreens(lesson), lesson.id).toBeGreaterThanOrEqual(3)
			expect(lesson.interactive?.screens.length ?? 0, lesson.id).toBeLessThanOrEqual(12)
			expect(lesson.interactive?.unsupported ?? [], lesson.id).toEqual([])
		}
	})

	test("every computing screen is valid, uses drawn pictures and sits in a PK.CS lesson", () => {
		let count = 0
		for (const lesson of lessons) {
			for (const screen of (lesson.interactive?.screens ?? []).filter(isComputing)) {
				count++
				expect(screenProblems(screen), `${lesson.id} ${screen.type}`).toEqual([])
				expect(lesson.standards, lesson.id).toContain("PK.CS")
				const pics: string[] = []
				JSON.stringify(screen, (k, v) =>
					k === "picture" && typeof v === "string" ? (pics.push(v), v) : v,
				)
				for (const p of pics) expect(p in PICTURES, `${lesson.id}: ${p}`).toBe(true)
			}
		}
		expect(count).toBeGreaterThanOrEqual(30)
	})

	test("each teach-robot screen makes exactly one mistake that one more example fixes", () => {
		for (const lesson of lessons) {
			for (const screen of lesson.interactive?.screens ?? []) {
				if (screen.type !== "teach-robot") continue
				const turns = robotTurns(screen.examples, screen.tests)
				const wrong = turns.filter((t) => !t.right)
				expect(wrong.length, lesson.id).toBe(1)
				expect(wrong[0]!.after, lesson.id).toBe(screen.tests[wrong[0]!.test]!.group)
			}
		}
	})

	test("the Thinking Like a Computer unit covers all six computing ideas, hands-on and checked", () => {
		const unit = level.units.find((u) => u.number === 9)
		expect(unit?.title).toBe("Thinking Like a Computer")
		expect(unit?.lessons).toHaveLength(6)
		const types = new Set(
			unit!.lessons.flatMap((l) => (l.interactive?.screens ?? []).map((s) => s.type)),
		)
		for (const t of ["program", "debug", "teach-robot", "next-word"])
			expect(types.has(t as Screen["type"]), t).toBe(true)
		expect(
			unit!.lessons.some((l) =>
				l.interactive?.screens.some((s) => s.type === "program" && s.loops),
			),
		).toBe(true)
		const next = unit!.lessons.flatMap((l) => l.teacherEdition.map((s) => s.markdown)).join("\n")
		expect(next).toMatch(/can be wrong/)
		expect(next).toMatch(/check with a grown-up/)
		expect(next).toMatch(/\bif\b[^.]*\bthen\b/i)
		for (const lesson of unit!.lessons) {
			expect(lesson.standards, lesson.id).toContain("PK.CS")
			expect(isHandsOn(lesson), lesson.id).toBe(true)
			expect(lesson.printablePdfs.length, lesson.id).toBeGreaterThan(0)
		}
		const checked = new Set(unit!.checks.flatMap((c) => c.standards))
		expect(checked.has("PK.CS")).toBe(true)
		expect(unit!.activities.length).toBeGreaterThanOrEqual(8)
	})

	test("about one lesson in six outside the unit has a computing touch", () => {
		const outside = lessons.filter((l) => !l.id.startsWith("k2-u09-"))
		const touched = outside.filter((l) => l.interactive?.screens.some(isComputing))
		expect(touched.length).toBeGreaterThanOrEqual(Math.floor(outside.length / 7))
		for (const l of touched)
			expect(
				l.teacherEdition.find((s) => s.heading.startsWith("If it's easy"))?.markdown,
				l.id,
			).toContain("PK.CS")
	})

	test("no computer is called alive or always right, and no child is given a gender", () => {
		for (const lesson of lessons) {
			const text =
				lesson.teacherEdition.map((s) => s.markdown).join("\n") +
				JSON.stringify(lesson.interactive ?? {})
			expect(text, lesson.id).not.toMatch(/(robot|computer)s? (is|are) (alive|always right)/i)
			expect(text, lesson.id).not.toMatch(/(robot|computer) (thinks|wants|feels)\b/i)
			expect(text, lesson.id).not.toMatch(/You do: her turn/)
		}
	})
})
