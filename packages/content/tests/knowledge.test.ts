/**
 * Science and history (docs/science-history-format.md and the lessons in docs/science-history-plan.md), and the
 * parent guide every unit of the course opens with. Failures name the lesson or unit and say what to fix;
 * `bun packages/content/src/knowledge.ts <unit id>` says the same for one unit.
 */
import { describe, expect, test } from "bun:test"
import { SCIENCE_STANDARDS, SOCIAL_STANDARDS } from "@playhouse/curriculum"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"
import {
	isKnowledge,
	lessonProblems,
	parentGuideProblems,
	plannedLessons,
	unitProblems,
} from "../src/knowledge"

const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
const units = course.levels.flatMap((l) => l.units)
const mine = units.filter((u) => isKnowledge(u.id))
const plan = plannedLessons()
const planned = new Map(plan.map((p) => [p.id, p]))

describe("science and history", () => {
	test("every unit in the plan is in the course", () => {
		const have = new Set(mine.map((u) => u.id))
		expect([...new Set(plan.map((p) => p.unitId))].filter((id) => !have.has(id))).toEqual([])
	})

	test("the plan teaches every science and social studies standard the course follows", () => {
		const taught = new Set(plan.flatMap((p) => p.codes))
		const all = [...SCIENCE_STANDARDS, ...SOCIAL_STANDARDS].map((s) => s.code)
		expect(all.filter((c) => !taught.has(c))).toEqual([])
	})

	test("parents can find quoted reading stops and paragraph openings in the passage", () => {
		const plain = (text: string) => text.replace(/[*_]/g, "").replace(/\s+/g, " ").trim()
		const missing: string[] = []
		for (const lesson of mine.flatMap((unit) => unit.lessons)) {
			const section = (heading: string) =>
				lesson.teacherEdition.find((s) => s.heading === heading)?.markdown ?? ""
			const paragraphs = section("Reading passage")
				.split(/\n\s*\n/)
				.map(plain)
			const directions = section("Day 2: Read and explain")
				.split("\n")
				.filter((line) => line.startsWith("**Do:**"))
				.join("\n")
			const cue =
				/(paragraph (?:that )?(?:begins|starts)(?: with)?|stop (?:just |right )?(?:before|after|at)) ["“]([^"”]+)["”]/gi
			for (const match of directions.matchAll(cue)) {
				const quote = plain(match[2]!).replace(/[.!?]$/, "")
				const opening = /^paragraph/i.test(match[1]!)
				if (!paragraphs.some((p) => (opening ? p.startsWith(quote) : p.includes(quote))))
					missing.push(lesson.id + ": " + match[0])
			}
		}
		expect(missing).toEqual([])
	})

	for (const u of mine)
		test(`${u.id}: ${u.title}`, () => {
			expect([
				...unitProblems(u, plan),
				...u.lessons.flatMap((l) =>
					lessonProblems(l, planned.get(l.id)).map((p) => `${l.id}: ${p}`),
				),
			]).toEqual([])
		})
})

describe("the parent guide", () => {
	test("every unit has one, with all its parts", () => {
		expect(units.flatMap((u) => parentGuideProblems(u).map((p) => `${u.id}: ${p}`))).toEqual([])
	})
})
