// The optional K3 computing unit (C01, "Thinking like a computer"): its pattern and computing screens, the
// "Questions to ask" section, and the computing strand.
import { describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { robotTurns, type CourseLesson, type Screen } from "@playhouse/curriculum"
import { screenProblems } from "../src/lib/screens"
import { REPO_ROOT } from "../src"
import { k3 as level, k3Report as report } from "./k3-level"

const unit = level.units.find((u) => u.id === "k3-c01")
const lessons: CourseLesson[] = unit?.lessons ?? []

const UNSCORED = new Set<Screen["type"]>([
	"show",
	"listen",
	"say-aloud",
	"story",
	"draw",
	"done",
	"trace",
])
const COMPUTING = new Set<Screen["type"]>(["program", "debug", "teach-robot", "next-word"])
const scored = (l: CourseLesson) =>
	(l.interactive?.screens ?? []).filter((s) => !UNSCORED.has(s.type))
/** The five labelled parts of each lesson's "Questions to ask" section, in order. */
const LABELS = [
	"Warm-up",
	"Ask, don't tell",
	"If your child is stuck",
	"When they get it right",
	"Come back to it",
]

describe("K3 C01: Thinking like a computer", () => {
	test("is one unit of 8 lessons, after the fall, on the world strand", () => {
		expect(unit).toBeDefined()
		expect(lessons.map((l) => l.id)).toEqual(
			Array.from({ length: 8 }, (_, i) => `k3-c01-l0${i + 1}`),
		)
		for (const l of lessons) {
			expect(l.strand).toBe("world")
			expect(l.week).toBeGreaterThanOrEqual(17)
			expect(l.standards).toContain("PK.CS")
			// Every lesson also practises a Common Core K standard.
			expect(l.standards.some((s) => s !== "PK.CS")).toBe(true)
		}
		expect(unit!.guide.find((g) => g.heading === "Overview")?.markdown).toMatch(/optional/i)
	})

	test("every lesson has Questions to ask with all five parts, in order", () => {
		for (const l of lessons) {
			const q = l.teacherEdition.find((s) => s.heading === "Questions to ask")
			expect(q, l.id).toBeDefined()
			const at = LABELS.map((label) => q!.markdown.indexOf(`**${label}:**`))
			expect(
				at.every((i) => i >= 0),
				`${l.id}: ${LABELS.filter((_, i) => at[i]! < 0).join(", ")}`,
			).toBe(true)
			expect([...at].sort((a, b) => a - b)).toEqual(at)
		}
	})

	test("every lesson has 3 or more scored screens, a hands-on activity and check items", () => {
		for (const l of lessons) {
			expect(scored(l).length, l.id).toBeGreaterThanOrEqual(3)
			expect(
				l.teacherEdition.some((s) => /hands-on/i.test(s.heading)),
				l.id,
			).toBe(true)
			expect(l.checks.length, l.id).toBeGreaterThan(0)
			expect(l.printablePdfs.length, l.id).toBe(1)
			expect(existsSync(join(REPO_ROOT, l.printablePdfs[0]!))).toBe(true)
		}
	})

	test("every computing screen is playable", () => {
		const computing = lessons.flatMap((l) =>
			(l.interactive?.screens ?? [])
				.filter((s) => COMPUTING.has(s.type))
				.map((s) => [l.id, s] as const),
		)
		expect(new Set(computing.map(([, s]) => s.type))).toEqual(COMPUTING)
		for (const [id, s] of computing) expect(screenProblems(s), `${id} ${s.type}`).toEqual([])
		for (const l of lessons)
			for (const s of l.interactive?.screens ?? [])
				expect(screenProblems(s), `${l.id} ${s.type}`).toEqual([])
	})

	test("each teach-robot screen makes exactly one mistake, and one more example fixes it", () => {
		const robots = lessons.flatMap((l) =>
			(l.interactive?.screens ?? []).filter((s) => s.type === "teach-robot"),
		)
		expect(robots.length).toBeGreaterThanOrEqual(2)
		for (const s of robots) {
			if (s.type !== "teach-robot") continue
			const turns = robotTurns(s.examples, s.tests)
			const wrong = turns.filter((t) => !t.right)
			expect(wrong.length).toBe(1)
			expect(wrong[0]!.after).toBe(s.tests[wrong[0]!.test]!.group)
		}
	})

	test("scored screens carry the item's hints", () => {
		for (const l of lessons) {
			const withHints = scored(l).filter((s) => s.hints?.length)
			expect(withHints.length, l.id).toBeGreaterThanOrEqual(3)
		}
	})

	test("the unit check covers PK.CS and each Common Core standard taught, and the guide has the script", () => {
		const checked = new Set(unit!.checks.flatMap((c) => c.standards))
		const taught = new Set(lessons.flatMap((l) => l.standards))
		expect(checked).toEqual(taught)
		for (const s of taught)
			expect(unit!.checks.filter((c) => c.standards.includes(s)).length, s).toBeGreaterThanOrEqual(
				2,
			)
		expect(unit!.guide.some((g) => g.heading.startsWith("Unit check:"))).toBe(true)
	})

	test("the unit has 7 or more unplugged activities, each naming a Common Core standard", () => {
		const acts = unit!.activities.filter((a) => a.heading !== "About these activities")
		expect(acts.length).toBeGreaterThanOrEqual(7)
		for (const a of acts) {
			expect(a.markdown).toMatch(/\b(?:RL|RI|RF|W|SL|L)\.K\.\d|\bK\.(?:CC|OA|NBT|MD|G)\./)
			expect(a.markdown).toContain("PK.CS")
		}
		expect(acts.map((a) => a.heading)).toContain("Robot Grown-Up")
		expect(unit!.activities[0]!.markdown).toMatch(/optional/i)
	})

	test("imports with no warnings about the unit", () => {
		expect(report.warnings.filter((w) => /c01|computing|PK\.CS/i.test(w))).toEqual([])
	})

	test("never tells the child the computer is alive or thinks", () => {
		const say = lessons.flatMap((l) =>
			(l.interactive?.screens ?? []).map((s) =>
				[s.say, "robot" in s ? (s.robot ?? "") : ""].join(" "),
			),
		)
		for (const line of say)
			expect(line).not.toMatch(
				/\b(?:computer|robot|machine)s? (?:thinks?|knows?|feels?|wants?|is alive)\b/i,
			)
	})
})
