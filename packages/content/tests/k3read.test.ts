import { describe, expect, test } from "bun:test"
import type { CourseLesson, Screen } from "@playhouse/curriculum"
import { MIN_SCORED_SCREENS, isSocratic, scoredScreens } from "../src/coverage"
import { screenProblems } from "../src/lib/screens"
import { k3 as level, k3Sources } from "./k3-level"

const UNITS = ["k3-r01", "k3-r02", "k3-r03", "k3-r04", "k3-r05", "k3-r06", "k3-r07", "k3-r08"]
const lessons: CourseLesson[] = level.units
	.filter((u) => UNITS.includes(u.id))
	.flatMap((u) => u.lessons)

const LABELS = [
	"Warm-up",
	"Ask, don't tell",
	"If your child is stuck",
	"When they get it right",
	"Come back to it",
]
const COMPUTING = new Set(["program", "debug", "teach-robot", "next-word"])
const COMPUTING_LESSONS = [
	"k3-r01-l03",
	"k3-r02-l03",
	"k3-r05-l01",
	"k3-r06-l01",
	"k3-r07-l04",
	"k3-r07-l05",
	"k3-r08-l01",
]
/** Screens that are not scored and carry no hints of their own. */
const UNHINTED = new Set<Screen["type"]>([
	"trace",
	"listen",
	"show",
	"say-aloud",
	"draw",
	"story",
	"done",
])

describe("K3 reading units r01 to r08", () => {
	test("has all 43 lessons", () => {
		expect(lessons.length).toBe(43)
		const files = [...k3Sources.keys()].filter((id) => UNITS.includes(id.slice(0, 6)))
		expect(files.length).toBe(43)
	})

	for (const l of lessons) {
		describe(l.id, () => {
			test("teacher's edition has Questions to ask with all five labels", () => {
				const s = l.teacherEdition.find((x) => x.heading === "Questions to ask")
				expect(s).toBeDefined()
				for (const label of LABELS) expect(s!.markdown).toContain(`**${label}:**`)
			})

			test("is Socratic", () => {
				expect(isSocratic(l)).toBe(true)
			})

			test(`has at least ${MIN_SCORED_SCREENS} scored screens and nothing unsupported`, () => {
				expect(scoredScreens(l)).toBeGreaterThanOrEqual(MIN_SCORED_SCREENS)
				expect(l.interactive?.unsupported).toBeUndefined()
			})

			test("computing screens play", () => {
				for (const s of l.interactive?.screens ?? []) {
					if (COMPUTING.has(s.type))
						expect({ id: l.id, problems: screenProblems(s) }).toEqual({ id: l.id, problems: [] })
				}
			})

			test("at least 3 scored screens carry narrower-question hints", () => {
				const scored = (l.interactive?.screens ?? []).filter((s) => !UNHINTED.has(s.type))
				const hinted = scored.filter((s) => (s.hints?.length ?? 0) >= 2)
				expect(hinted.length).toBeGreaterThanOrEqual(3)
				for (const s of hinted) for (const h of s.hints!) expect(h).toMatch(/\?/)
			})
		})
	}

	test("computing lessons are tagged PK.CS and have a computing screen", () => {
		for (const id of COMPUTING_LESSONS) {
			const l = lessons.find((x) => x.id === id)!
			expect(l.standards).toContain("PK.CS")
			expect((l.interactive?.screens ?? []).some((s) => COMPUTING.has(s.type))).toBe(true)
		}
	})

	test("about one lesson in six has computing work", () => {
		const n = lessons.filter((l) =>
			(l.interactive?.screens ?? []).some((s) => COMPUTING.has(s.type)),
		).length
		expect(n).toBeGreaterThanOrEqual(Math.floor(lessons.length / 6))
	})
})
