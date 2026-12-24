/**
 * The grade 1 to 8 levels follow docs/elementary-format.md and the unit plans in docs/elementary-plan.md and
 * docs/middle-school-plan.md: every
 * grade code has a unit, lessons have the sections in order, the grade's own codes, a twist, prerequisites and
 * checks, and each unit checks every standard it teaches. Failures name the lesson or unit. Science and history
 * have their own format and test (knowledge.test.ts).
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
	GRADE_STANDARDS,
	gradeOf,
	type CheckItem,
	type GradeNumber,
	type CourseLesson,
	type CourseUnit,
} from "@playhouse/curriculum"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"
import { isKnowledge } from "../src/knowledge"
import { COMPLETE_GRADES } from "../src/coverage"

const report = new ImportReport()
const course = buildCourse(REPO_ROOT, report, undefined, "t")
const grades = course.levels.filter((l) => /^g[1-8]$/.test(l.id))
const units: CourseUnit[] = grades.flatMap((l) => l.units).filter((u) => !isKnowledge(u.id))
const lessons: CourseLesson[] = units.flatMap((u) => u.lessons)
const gradeNumber = (id: string) => Number(id.slice(1, 2))
const plan = ["elementary-plan.md", "middle-school-plan.md"]
	.map((f) => readFileSync(join(REPO_ROOT, "docs", f), "utf8"))
	.join("\n")

const SECTIONS = [
	"Purpose",
	"Why it matters",
	"Prep",
	"Questions to ask",
	"Reading passage",
	"Day 1: Teach",
	"Day 2: Practice",
	"If your child needs more support",
	"If your child is ready for more",
	"Computer science twist",
	"Common mistakes and fixes",
	"Quick check",
	"Hands-on activities",
	"Connect to life",
]
const OPTIONAL = new Set(["Reading passage"])

describe("the grade 1 to 8 plan", () => {
	test("every grade code is in one unit of the plans", () => {
		for (const [g, list] of Object.entries(GRADE_STANDARDS))
			for (const s of list) {
				const rows = plan.split("\n").filter(
					(line) =>
						line.startsWith(`| \`g${g}-`) &&
						line
							.split("|")[5]!
							.split(", ")
							.map((c) => c.trim())
							.includes(s.code),
				)
				expect(rows.length, s.code).toBe(1)
			}
	})

	test("the grade levels build with no warnings", () => {
		expect(
			report.warnings.filter((w) => /^g[1-8]\b/.test(w) || /content\/g[1-8]\//.test(w)),
		).toEqual([])
	})

	test("each unit matches its row in the plan and teaches every code the plan gives it", () => {
		const bad: string[] = []
		for (const u of units) {
			const row = plan.split("\n").find((line) => line.startsWith(`| \`${u.id}\` |`))
			if (!row) {
				bad.push(`${u.id} is not in the plan`)
				continue
			}
			const codes = row
				.split("|")[5]!
				.split(",")
				.map((c) => c.trim())
			const taught = new Set(u.lessons.flatMap((l) => l.standards))
			for (const c of codes) if (!taught.has(c)) bad.push(`${u.id} has no lesson for ${c}`)
		}
		expect(bad).toEqual([])
	})
})

describe("grade 1 to 8 lessons", () => {
	test("sections are all there, in order", () => {
		const bad: string[] = []
		for (const l of lessons) {
			const headings = l.teacherEdition.map((s) => s.heading)
			const want = SECTIONS.filter((h) => !OPTIONAL.has(h) || headings.includes(h))
			if (JSON.stringify(headings) !== JSON.stringify(want))
				bad.push(`${l.id}: ${headings.join(" / ")}`)
		}
		expect(bad).toEqual([])
	})

	test("reading lessons have a reading passage", () => {
		const bad = lessons.filter(
			(l) => /-r\d\d-/.test(l.id) && !l.teacherEdition.some((s) => s.heading === "Reading passage"),
		)
		expect(bad.map((l) => l.id)).toEqual([])
	})

	test("standards are the grade's own codes or math practices", () => {
		const bad: string[] = []
		for (const l of lessons)
			for (const c of l.standards)
				if (!/^MP[1-8]$/.test(c) && gradeOf(c) !== gradeNumber(l.level)) bad.push(`${l.id}: ${c}`)
		expect(bad).toEqual([])
	})

	test("two sessions, an I can line, prerequisites, vocabulary and 2 or 3 checks", () => {
		const bad: string[] = []
		for (const l of lessons) {
			if (l.sessions !== 2) bad.push(`${l.id}: sessions ${l.sessions}`)
			if (!l.objectiveChild?.startsWith("I can ")) bad.push(`${l.id}: objectiveChild`)
			if (!l.prerequisites.length) bad.push(`${l.id}: no prerequisites`)
			if (!l.vocabulary.length) bad.push(`${l.id}: no vocabulary`)
			if (l.checks.length < 2 || l.checks.length > 3) bad.push(`${l.id}: ${l.checks.length} checks`)
			const g = gradeNumber(l.level)
			const [lo, hi] = g <= 2 ? [15, 25] : g <= 5 ? [25, 40] : [30, 50]
			if (l.durationMin < lo || l.durationMin > hi)
				bad.push(`${l.id}: ${l.durationMin} min a session`)
		}
		expect(bad).toEqual([])
	})

	test("Questions to ask, Day 1 steps and the practice answer key", () => {
		const bad: string[] = []
		for (const l of lessons) {
			const day1 = l.teacherEdition.find((s) => s.heading === "Day 1: Teach")?.markdown ?? ""
			const steps = day1.match(/^### Step \d+\. .+\(\d+ min\)$/gm) ?? []
			if (steps.length < 4 || steps.length > 6) bad.push(`${l.id}: ${steps.length} day 1 steps`)
			const day2 = l.teacherEdition.find((s) => s.heading === "Day 2: Practice")?.markdown ?? ""
			if (!day2.includes("**Answer key:**")) bad.push(`${l.id}: no answer key`)
		}
		expect(bad).toEqual([])
	})

	test("the learner is your child, and nothing has an em dash", () => {
		const bad: string[] = []
		for (const l of lessons) {
			const text = l.teacherEdition
				.filter((s) => s.heading !== "Reading passage")
				.map((s) => s.markdown)
				.join("\n")
			if (/\bIf she\b|\bShe says\b|\bher own\b|\bhis own\b/.test(text))
				bad.push(`${l.id}: she or he for the learner`)
			if (/—/.test(JSON.stringify(l))) bad.push(`${l.id}: em dash`)
		}
		expect(bad).toEqual([])
	})

	test("an interactive game of 5 to 10 minutes with a show, 4 scored screens and a done", () => {
		const bad: string[] = []
		for (const l of lessons) {
			const i = l.interactive
			const screens = i?.screens ?? []
			const scored = screens.filter(
				(s) => !["show", "listen", "say-aloud", "trace", "story", "draw", "done"].includes(s.type),
			)
			if (!i || (i.screenMin ?? 0) < 5 || (i.screenMin ?? 0) > 10) bad.push(`${l.id}: screenMin`)
			if (screens[0]?.type !== "show" || screens.at(-1)?.type !== "done")
				bad.push(`${l.id}: starts with show, ends with done`)
			if (scored.length < 4) bad.push(`${l.id}: ${scored.length} scored screens`)
		}
		expect(bad).toEqual([])
	})
})

describe("grade 1 to 8 units", () => {
	test("each unit checks every standard it teaches at least twice", () => {
		const bad: string[] = []
		for (const u of units) {
			const taught = new Set(
				u.lessons.flatMap((l) => l.standards).filter((c) => !c.startsWith("MP")),
			)
			for (const c of taught) {
				const n = u.checks.filter((k) => k.standards.includes(c)).length
				if (n < 2) bad.push(`${u.id}: ${c} checked ${n} times`)
			}
		}
		expect(bad).toEqual([])
	})

	test("each unit has an overview, a check page and 2 to 4 activities", () => {
		const bad: string[] = []
		for (const u of units) {
			const headings = u.guide.map((s) => s.heading)
			for (const h of [
				"What this unit is about",
				"Lessons at a glance",
				"How to run the check",
				"Record sheet",
			])
				if (!headings.includes(h)) bad.push(`${u.id}: no ${h}`)
			const acts = u.activities.filter((a) => !/^about these activities$/i.test(a.heading))
			if (acts.length < 2 || acts.length > 4) bad.push(`${u.id}: ${acts.length} activities`)
		}
		expect(bad).toEqual([])
	})
})

describe("a finished grade's readiness check", () => {
	/** As in mixed-checks.test.ts: the item's standards touch two of the level's lessons and no one lesson teaches them all. */
	const isMixed = (item: CheckItem, ls: CourseLesson[]) => {
		const taught = new Set(ls.flatMap((l) => l.standards))
		const mine = item.standards.filter((s) => taught.has(s))
		if (new Set(mine).size < 2) return false
		const touched = ls.filter((l) => l.standards.some((s) => mine.includes(s)))
		return touched.length >= 2 && !ls.some((l) => mine.every((s) => l.standards.includes(s)))
	}

	test("every grade in COMPLETE_GRADES has a level", () => {
		for (const g of COMPLETE_GRADES) expect(grades.map((l) => l.id as string)).toContain(`g${g}`)
	})

	test("covers every code of the grade, with only codes the grade teaches", () => {
		for (const g of COMPLETE_GRADES) {
			const level = grades.find((l) => l.id === `g${g}`)!
			const have = new Set(level.readiness.flatMap((c) => c.standards))
			const missing = GRADE_STANDARDS[g as GradeNumber]
				.map((s) => s.code)
				.filter((c) => !have.has(c as never))
			expect(missing, `g${g}`).toEqual([])
			const world = level.units.filter((u) => /-[sh]\d+$/.test(u.id))
			const codesOf = (u: (typeof world)[number]) => [
				...u.lessons.flatMap((l) => l.standards),
				...u.checks.flatMap((c) => c.standards),
			]
			const taught = new Set<string>(world.flatMap(codesOf))
			const other = [...have].filter(
				(c) => !/^MP[1-8]$/.test(c) && gradeOf(c) !== g && !taught.has(c),
			)
			expect(other, `g${g}`).toEqual([])
			// The look back at science and history leaves no unit out.
			const back = world.filter((u) => !codesOf(u).some((c) => have.has(c))).map((u) => u.id)
			expect(back, `g${g}`).toEqual([])
		}
	})

	test("has at least 8 mixed items, unique ids and the learner as your child", () => {
		for (const g of COMPLETE_GRADES) {
			const level = grades.find((l) => l.id === `g${g}`)!
			const ls = level.units.flatMap((u) => u.lessons)
			expect(level.readiness.filter((c) => isMixed(c, ls)).length, `g${g}`).toBeGreaterThanOrEqual(
				8,
			)
			const ids = level.readiness.map((c) => c.id)
			expect(new Set(ids).size).toBe(ids.length)
			expect(ids.every((id) => id.startsWith(`g${g}-ready-`))).toBe(true)
			const text = JSON.stringify(level.readiness)
			expect(text).not.toContain("—")
			expect(level.guide.some((s) => /readiness/i.test(s.heading))).toBe(true)
		}
	})
})
