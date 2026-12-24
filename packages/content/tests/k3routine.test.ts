import { describe, expect, test } from "bun:test"
import type { CourseLesson } from "@playhouse/curriculum"
import { k3Lessons } from "./k3-level"

// Every K3 phonics lesson (f01 to f10) runs the same six-part routine, named the same way in every lesson's
// Day 1 script in its teacher's edition. The app screens were written in the same order when the lessons moved
// to the shared format.
const PARTS = ["Review sounds", "New today", "Blend", "Build or spell", "Read", "Quick check"]

const lessons: CourseLesson[] = k3Lessons.filter((l) => /^k3-f\d\d-l\d\d$/.test(l.id))

interface Step {
	part: string
	rest: string
	minutes: number
	body: string
}

/** The Day 1 steps: `### Step N. <part>: <what> (M min)`, each followed by its Do and Say lines. */
function steps(l: CourseLesson): Step[] {
	const day1 = l.teacherEdition.find((s) => s.heading.startsWith("Day 1"))?.markdown ?? ""
	return day1
		.split(/^### /m)
		.slice(1)
		.map((block) => {
			const [head = "", ...body] = block.split("\n")
			const m = /^Step \d+\. ([^:]+):\s*(.*?)\s*\((\d+) min\)$/.exec(head.trim())
			return {
				part: m?.[1] ?? head,
				rest: m?.[2] ?? "",
				minutes: Number(m?.[3] ?? 0),
				body: body.join("\n"),
			}
		})
}

describe("K3 phonics lessons share one six-part routine", () => {
	test("all 60 phonics lessons are checked", () => {
		expect(lessons).toHaveLength(60)
	})

	test("every Day 1 script has the six parts, in order, each one short, with what to do and say", () => {
		for (const l of lessons) {
			const s = steps(l)
			expect(
				s.map((x) => x.part),
				l.id,
			).toEqual(PARTS)
			for (const x of s) {
				expect(x.rest.length, `${l.id} ${x.part}`).toBeGreaterThan(0)
				expect(x.minutes, `${l.id} ${x.part}`).toBeGreaterThanOrEqual(1)
				expect(x.minutes, `${l.id} ${x.part}`).toBeLessThanOrEqual(6)
				expect(x.body, `${l.id} ${x.part}`).toContain("**Do:**")
				expect(x.body, `${l.id} ${x.part}`).toContain("**Say:**")
			}
			const total = s.reduce((n, x) => n + x.minutes, 0)
			expect(total, l.id).toBeGreaterThanOrEqual(13)
			expect(total, l.id).toBeLessThanOrEqual(16)
		}
	})

	test("the app screens end with the closing screen", () => {
		for (const l of lessons) {
			const screens = l.interactive?.screens ?? []
			expect(screens.at(-1)?.type, l.id).toBe("done")
			expect(screens.length, l.id).toBeGreaterThan(3)
		}
	})
})
