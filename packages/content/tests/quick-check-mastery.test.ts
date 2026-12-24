/**
 * A K3 quick check's mastery rule ("4 of 5 correct...") has to count the same items the check
 * lists, or a parent can't tell whether their child is ready to move on. An item that starts with "Bonus"
 * (as in "Bonus, not counted in the mastery rule") is left out of the count.
 */
import { describe, expect, test } from "bun:test"
import type { CourseLesson } from "@playhouse/curriculum"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"

const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
// K3 and the grade levels write a "Quick check" with a **Mastery:** rule.
const lessons: CourseLesson[] = course.levels
	.filter((l) => l.id === "k3" || l.id.startsWith("g"))
	.flatMap((l) => l.units.flatMap((u) => u.lessons))
const BONUS = /^\d+\. Bonus\b/i

describe("quick check mastery rules (K3 and grades 1 to 5)", () => {
	test("the rule's item count matches the numbered items", () => {
		const wrong: string[] = []
		let checked = 0
		for (const lesson of lessons) {
			const section = lesson.teacherEdition.find((s) => s.heading === "Quick check")
			if (!section) continue
			const items = section.markdown.split("\n").filter((line) => /^\d+\. /.test(line))
			const counted = items.filter((line) => !BONUS.test(line)).length
			const rule = section.markdown.match(/\*\*Mastery:\*\*\s*(\d+) of (\d+)/)
			if (!rule) continue
			// "page read ... 2 of 3 questions" style rules count part of the check, not all of it.
			if (/\*\*Mastery:\*\*[^\n]*\bquestions\b/.test(section.markdown)) continue
			checked++
			if (Number(rule[2]) !== counted)
				wrong.push(`${lesson.id}: ${counted} items, rule says of ${rule[2]}`)
		}
		expect(checked).toBeGreaterThan(50)
		expect(wrong).toEqual([])
	})
})
