/**
 * K3 math (units m01 to m10): every lesson's teacher's edition has a Socratic "Questions to ask"
 * section, every lesson has 3+ scored screens with narrower-question hints in its source, and the
 * computing sprinkles (PK.CS) import as playable screens.
 */
import { describe, expect, test } from "bun:test"
import { robotTurns, type CourseLesson, type Screen } from "@playhouse/curriculum"
import { MIN_SCORED_SCREENS, scoredScreens, socraticPrompts } from "../src/coverage"
import { screenProblems } from "../src/lib/screens"
import { k3 as level } from "./k3-level"

const math: CourseLesson[] = level.units
	.filter((u) => /^k3-m(0\d|10)$/.test(u.id))
	.flatMap((u) => u.lessons)

const LABELS = [
	"Warm-up",
	"Ask, don't tell",
	"If your child is stuck",
	"When they get it right",
	"Come back to it",
]
const COMPUTING = new Set(["program", "debug", "teach-robot", "next-word"])
/** Screens that ask nothing of the child, so carry no hints. */
const UNSCORED = new Set<Screen["type"]>([
	"show",
	"listen",
	"say-aloud",
	"story",
	"draw",
	"done",
	"trace",
])

const questions = (l: CourseLesson) =>
	l.teacherEdition.find((s) => s.heading === "Questions to ask")?.markdown ?? ""
const screens = (l: CourseLesson): Screen[] => l.interactive?.screens ?? []

describe("K3 math lessons (m01 to m10)", () => {
	test("all 62 lessons import", () => {
		expect(math.length).toBe(62)
	})

	test("every teacher's edition has Questions to ask with the five prompts", () => {
		const bad: string[] = []
		for (const l of math) {
			const md = questions(l)
			const missing = LABELS.filter((x) => !md.includes(`**${x}:**`))
			if (missing.length) bad.push(`${l.id}: missing ${missing.join(", ") || "section"}`)
			if (!/Teddy says[^"]*Is Teddy right\?|Teddy [^"]*Is Teddy right\?/.test(md))
				bad.push(`${l.id}: no Teddy mistake`)
			if (!/What do you think|How do you know|Why/.test(md))
				bad.push(`${l.id}: no predict or explain question`)
			if (!md.includes("Show them, then let them do the next one themselves."))
				bad.push(`${l.id}: stuck prompt has no hand-back`)
			if (!/your child/.test(md)) bad.push(`${l.id}: does not say "your child"`)
			if (/—/.test(md)) bad.push(`${l.id}: em dash`)
			const words = md
				.replace(/\*\*[^*]+:\*\*/g, "")
				.split(/\s+/)
				.filter(Boolean).length
			if (words < 120 || words > 200) bad.push(`${l.id}: ${words} words`)
		}
		expect(bad).toEqual([])
	})

	test("every teacher's edition counts as a Socratic script", () => {
		expect(math.filter((l) => socraticPrompts(l.teacherEdition) < 2).map((l) => l.id)).toEqual([])
	})

	test("Questions to ask is unique to each lesson", () => {
		const seen = new Map<string, string>()
		for (const l of math) {
			const ask = questions(l)
				.split("\n")
				.find((x) => x.includes("**Ask, don't tell:**"))!
			expect(seen.get(ask)).toBeUndefined()
			seen.set(ask, l.id)
		}
	})

	test(`every lesson has ${MIN_SCORED_SCREENS}+ scored screens`, () => {
		expect(math.filter((l) => scoredScreens(l) < MIN_SCORED_SCREENS).map((l) => l.id)).toEqual([])
	})

	test("every scored screen has two hints: the first asks, the last asks or shows the way", () => {
		const bad: string[] = []
		for (const l of math)
			screens(l).forEach((s, i) => {
				if (UNSCORED.has(s.type)) return
				const h = s.hints ?? []
				const spoken =
					h.every((x) => /^[^.?]+[.?]$/.test(x)) && !(h.at(-1) ?? "").startsWith("Can you")
				if (h.length < 2 || !h[0]!.endsWith("?") || !spoken) bad.push(`${l.id} screen ${i + 1}`)
			})
		expect(bad).toEqual([])
	})
})

describe("K3 math computing sprinkles (PK.CS)", () => {
	const cs = math.filter((l) => l.standards.includes("PK.CS"))

	test("about one lesson in six carries PK.CS, each with computing screens", () => {
		expect(cs.length).toBeGreaterThanOrEqual(9)
		for (const l of cs) expect(screens(l).some((s) => COMPUTING.has(s.type))).toBe(true)
	})

	test("lessons without PK.CS have no computing screens", () => {
		for (const l of math.filter((x) => !x.standards.includes("PK.CS")))
			expect(screens(l).filter((s) => COMPUTING.has(s.type))).toEqual([])
	})

	test("every computing screen is playable", () => {
		for (const l of cs)
			for (const s of screens(l))
				if (COMPUTING.has(s.type)) expect([l.id, screenProblems(s)]).toEqual([l.id, []])
	})

	test("every computing screen keeps its hints", () => {
		for (const l of cs)
			for (const s of screens(l))
				if (COMPUTING.has(s.type)) expect(s.hints?.length ?? 0).toBeGreaterThanOrEqual(2)
	})

	test("each teach-robot screen makes exactly one mistake that one more example fixes", () => {
		const robots = cs
			.flatMap(screens)
			.filter((s): s is Extract<Screen, { type: "teach-robot" }> => s.type === "teach-robot")
		expect(robots.length).toBeGreaterThanOrEqual(2)
		for (const s of robots) {
			const wrong = robotTurns(s.examples, s.tests).filter((t) => !t.right)
			expect(wrong.length).toBe(1)
			expect(wrong[0]!.after).toBe(s.tests[wrong[0]!.test]!.group)
		}
	})

	test("each PK.CS lesson has a computing check item and keeps its math checks", () => {
		for (const l of cs) {
			expect(l.checks.some((c) => c.standards?.includes("PK.CS"))).toBe(true)
			expect(l.checks.some((c) => c.standards && !c.standards.includes("PK.CS"))).toBe(true)
		}
	})
})
