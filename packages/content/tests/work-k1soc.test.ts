import { describe, expect, test } from "bun:test"
import { join } from "node:path"
import { isHandsOn, isSocratic, MIN_SCORED_SCREENS, scoredScreens } from "../src/coverage"
import { importCanonical } from "../src/import/canonical"
import { screenProblems } from "../src/lib/screens"
import { ImportReport } from "../src/lib/util"

// The K1 Socratic pass: every lesson asks before it tells, scores at least 3 screens,
// and the computing work (PK.CS) is well formed.
const REPO = join(import.meta.dir, "..", "..", "..")
const k1 = importCanonical(join(REPO, "content", "k1"), REPO, new ImportReport())!
const lessons = k1.units.flatMap((u) => u.lessons)
const LABELS = [
	"Warm-up:",
	"Ask, don't tell:",
	"If your child is stuck:",
	"When they get it right:",
	"Come back to it:",
]
const COMPUTING = new Set(["program", "debug", "teach-robot", "next-word", "order"])

describe("K1 Socratic pass", () => {
	test("all 71 lessons are here", () => {
		expect(lessons.length).toBe(71)
	})

	test("every lesson has a Questions to ask section with all five labels", () => {
		for (const l of lessons) {
			const qa = l.teacherEdition.find((s) => /^questions to ask$/i.test(s.heading.trim()))
			expect(qa, l.id).toBeDefined()
			for (const label of LABELS) expect(qa!.markdown, `${l.id} ${label}`).toContain(`**${label}**`)
			expect(qa!.markdown, l.id).toContain("Is Teddy right?")
			expect(qa!.markdown, l.id).not.toContain("—")
		}
	})

	test("every lesson scores at least 3 screens and counts as Socratic and hands-on", () => {
		for (const l of lessons) {
			expect(scoredScreens(l), l.id).toBeGreaterThanOrEqual(MIN_SCORED_SCREENS)
			expect(isSocratic(l), l.id).toBe(true)
			expect(isHandsOn(l), l.id).toBe(true)
		}
	})

	test("computing and order screens have no problems", () => {
		let n = 0
		for (const l of lessons) {
			for (const s of l.interactive?.screens ?? []) {
				if (!COMPUTING.has(s.type)) continue
				n++
				expect(screenProblems(s), `${l.id} ${s.type}`).toEqual([])
			}
		}
		expect(n).toBeGreaterThanOrEqual(14)
	})

	test("PK.CS is in roughly one lesson in six, and the robot is never alive", () => {
		const cs = lessons.filter((l) => l.standards.includes("PK.CS"))
		expect(cs.length).toBeGreaterThanOrEqual(10)
		for (const l of cs) {
			expect(
				(l.interactive?.screens ?? []).some((s) => COMPUTING.has(s.type)),
				l.id,
			).toBe(true)
			const text = [
				l.teacherEdition.map((s) => s.markdown).join("\n"),
				JSON.stringify(l.interactive ?? {}),
			].join("\n")
			// "The robot is alive" only ever appears as a child's idea that the parent corrects ("a machine").
			for (const line of text.split("\n").filter((x) => /robot is alive/i.test(x)))
				expect(line, l.id).toMatch(/machine/i)
			expect(text, l.id).not.toMatch(/(robot|computer) is always right/i)
		}
	})
})
