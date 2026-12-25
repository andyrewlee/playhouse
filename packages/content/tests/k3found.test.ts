import { describe, expect, test } from "bun:test"
import { robotTurns, type CourseLesson, type Screen } from "@playhouse/curriculum"
import { scoredScreens } from "../src/coverage"
import { screenProblems } from "../src/lib/screens"
import { k3 as level, k3Report as report, k3Sources } from "./k3-level"

// The K3 foundational skills units, f01 to f10: every lesson meets the Socratic bar.
const found: CourseLesson[] = level.units
	.flatMap((u) => u.lessons)
	.filter((l) => /^k3-f\d\d-l\d\d$/.test(l.id))

const LABELS = [
	"Warm-up:",
	"Ask, don't tell:",
	"If your child is stuck:",
	"When they get it right:",
	"Come back to it:",
]
const COMPUTING: Screen["type"][] = ["program", "debug", "teach-robot", "next-word"]
/** Screens that ask nothing of the child (as the K3 importer put an item's hints only on the others). */
const UNSCORED = new Set<Screen["type"]>([
	"show",
	"listen",
	"say-aloud",
	"story",
	"draw",
	"done",
	"trace",
])
const sources = [...k3Sources.values()].filter((s) => /^k3-f\d\d-l\d\d$/.test(s.id))

describe("K3 foundations meet the Socratic bar", () => {
	test("all 60 foundations lessons are in the course", () => {
		expect(found).toHaveLength(60)
		expect(sources).toHaveLength(60)
	})

	test("every lesson has Questions to ask with all five labels", () => {
		for (const l of found) {
			const s = l.teacherEdition.find((x) => x.heading === "Questions to ask")
			expect(s, l.id).toBeDefined()
			for (const label of LABELS) expect(s!.markdown, `${l.id} ${label}`).toContain(`**${label}**`)
			expect(s!.markdown, l.id).toContain("Is Teddy right?")
			expect(s!.markdown, l.id).toContain("Show them, then let them do the next one themselves.")
			expect(s!.markdown, l.id).toMatch(/what do you think|why|how do you know/i)
			expect(s!.markdown, l.id).not.toMatch(/[–—]/)
		}
	})

	test("Questions to ask comes right after the prep, with its five parts in order", () => {
		for (const l of found) {
			const heads = l.teacherEdition.map((s) => s.heading)
			expect(heads.indexOf("Questions to ask"), l.id).toBe(heads.indexOf("Prep") + 1)
			const md = l.teacherEdition.find((x) => x.heading === "Questions to ask")!.markdown
			const at = LABELS.map((label) => md.indexOf(`**${label}**`))
			expect(
				[...at].sort((a, b) => a - b),
				l.id,
			).toEqual(at)
		}
	})

	test("every lesson has at least 3 scored screens", () => {
		for (const l of found) expect(scoredScreens(l), l.id).toBeGreaterThanOrEqual(3)
	})

	test("every scored screen has two hints: the first asks, the last asks or shows the way", () => {
		for (const l of found)
			for (const s of l.interactive?.screens ?? []) {
				if (UNSCORED.has(s.type)) continue
				expect(s.hints?.length, `${l.id} ${s.type}`).toBeGreaterThanOrEqual(2)
				expect(s.hints![0], l.id).toMatch(/\?$/)
				for (const h of s.hints!) expect(h, l.id).toMatch(/^[^.?]+[.?]$/)
				expect(s.hints!.at(-1), l.id).not.toMatch(/^Can you/)
			}
	})

	test("computing sprinkles: about one lesson in six, tagged PK.CS, all playable", () => {
		const withCs = found.filter((l) =>
			l.interactive?.screens.some((s) => COMPUTING.includes(s.type)),
		)
		expect(withCs.length).toBeGreaterThanOrEqual(10)
		for (const l of withCs) {
			expect(l.standards, l.id).toContain("PK.CS")
			for (const s of l.interactive!.screens.filter((x) => COMPUTING.includes(x.type))) {
				expect(screenProblems(s), `${l.id} ${s.type}`).toEqual([])
				expect(s.hints?.length ?? 0, `${l.id} ${s.type}`).toBeGreaterThanOrEqual(2)
			}
		}
	})

	test("each teach-robot screen makes exactly one wrong guess, fixed by one more example", () => {
		const robots = found.flatMap((l) =>
			(l.interactive?.screens ?? []).filter(
				(s): s is Extract<Screen, { type: "teach-robot" }> => s.type === "teach-robot",
			),
		)
		expect(robots.length).toBeGreaterThanOrEqual(2)
		for (const s of robots) {
			const wrong = robotTurns(s.examples, s.tests).filter((t) => !t.right)
			expect(wrong).toHaveLength(1)
			expect(wrong[0]!.after).toBe(s.tests[wrong[0]!.test]!.group)
		}
	})

	test("no import problems for the foundations lessons", () => {
		const text = report.warnings.join("\n")
		expect(text).not.toMatch(/k3-f\d\d-l\d\d/)
	})
})
