/**
 * The skill map (content/skill-map.json): every lesson but the very first ones builds on something, every id is real,
 * the graph has no cycles, and a prerequisite never comes later in the course unless its reason says why.
 */
import { describe, expect, test } from "bun:test"
import { LEVEL_IDS, type CourseLesson, type CourseLevel } from "@playhouse/curriculum"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { isKnowledge } from "../src/knowledge"
import {
	applySkillMap,
	buildCourse,
	coursePositions,
	findCycle,
	ImportReport,
	OUT_OF_ORDER,
	parseSkillMap,
	REPO_ROOT,
	SKILL_MAP_FILE,
} from "../src"

const report = new ImportReport()
const course = buildCourse(REPO_ROOT, report, undefined, "t")
const map = parseSkillMap(
	readFileSync(join(REPO_ROOT, "content", SKILL_MAP_FILE), "utf8"),
	new ImportReport(),
)
const lessons = course.levels.flatMap((l) => l.units.flatMap((u) => u.lessons))
const byId = new Map(lessons.map((l) => [l.id, l]))
const position = coursePositions(course.levels)
const LEVELS: readonly string[] = LEVEL_IDS

describe("the skill map in content/", () => {
	test("merges with no warnings", () => {
		expect(report.warnings.filter((w) => w.includes(SKILL_MAP_FILE))).toEqual([])
	})

	test("every lesson except the very first ones has at least one prerequisite", () => {
		const bare = lessons.filter((l) => l.prerequisites.length === 0).map((l) => l.id)
		expect(bare.sort()).toEqual(Object.keys(map.roots).sort())
		const firstUnit = course.levels[0]!.units[0]!.id
		for (const id of Object.keys(map.roots)) expect(byId.get(id)?.unitId).toBe(firstUnit)
	})

	test("every lesson and prerequisite id exists, and none lists itself", () => {
		for (const [id, prereqs] of Object.entries(map.lessons)) {
			expect(byId.has(id)).toBe(true)
			for (const p of Object.keys(prereqs)) {
				expect(byId.has(p)).toBe(true)
				expect(p).not.toBe(id)
			}
		}
		for (const l of lessons) for (const p of l.prerequisites) expect(byId.has(p)).toBe(true)
	})

	test("each map entry names one to three lessons, each with a one-line reason", () => {
		for (const [id, prereqs] of Object.entries(map.lessons)) {
			const n = Object.keys(prereqs).length
			expect({ id, n }).toEqual({ id, n: Math.min(3, Math.max(1, n)) })
			for (const why of Object.values(prereqs)) {
				expect(why.trim().length).toBeGreaterThan(10)
				expect(why).not.toMatch(/[\n—]/)
			}
		}
	})

	test("a prerequisite is in the same or an earlier level", () => {
		for (const l of lessons)
			for (const p of l.prerequisites)
				expect(LEVELS.indexOf(byId.get(p)!.level)).toBeLessThanOrEqual(LEVELS.indexOf(l.level))
	})

	test("there are no cycles", () => {
		expect(findCycle(new Map(lessons.map((l) => [l.id, l.prerequisites])))).toBeNull()
	})

	test("a prerequisite never comes later in the course unless its reason says why", () => {
		const late: string[] = []
		for (const l of lessons)
			for (const p of l.prerequisites) {
				if (position.get(p)! < position.get(l.id)!) continue
				const why = map.lessons[l.id]?.[p] ?? ""
				if (!why.startsWith(OUT_OF_ORDER)) late.push(`${l.id} -> ${p}`)
			}
		expect(late).toEqual([])
	})

	test("the map covers K2 and K3 in full, and every K1 lesson the K1 source left bare", () => {
		for (const l of lessons) {
			if (map.roots[l.id] !== undefined) continue
			// Grade, science and history lessons list their prerequisites in their own JSON.
			if (l.level.startsWith("g") || isKnowledge(l.unitId)) continue
			if (l.level !== "k1")
				expect({ id: l.id, mapped: l.id in map.lessons }).toEqual({ id: l.id, mapped: true })
		}
	})
})

// ---------------------------------------------------------------------------------------------- the merge itself

function lesson(
	id: string,
	unitId: string,
	order: number,
	extra: Partial<CourseLesson> = {},
): CourseLesson {
	return {
		id,
		level: "k1",
		unitId,
		order,
		title: id,
		strand: "math",
		standards: [],
		foundations: [],
		objective: "",
		durationMin: 10,
		materials: [],
		manipulatives: [],
		vocabulary: [],
		review: [],
		prerequisites: [],
		teacherEdition: [],
		printablePdfs: [],
		checks: [],
		source: "x",
		...extra,
	}
}

function level(lessons: CourseLesson[]): CourseLevel {
	return {
		id: "k1",
		name: "K1",
		ages: "",
		summary: "",
		guide: [],
		readiness: [],
		units: [
			{
				id: "u1",
				level: "k1",
				number: 1,
				title: "",
				guide: [],
				activities: [],
				checks: [],
				manipulativePdfs: [],
				lessons,
			},
		],
	}
}

describe("applySkillMap", () => {
	test("adds prerequisites after the source's own, without repeats", () => {
		const a = lesson("a", "u1", 1)
		const b = lesson("b", "u1", 2)
		const c = lesson("c", "u1", 3, { prerequisites: ["a"] })
		const r = new ImportReport()
		applySkillMap([level([a, b, c])], { roots: {}, lessons: { c: { a: "again", b: "new" } } }, r)
		expect(c.prerequisites).toEqual(["a", "b"])
		expect(r.warnings).toEqual([])
	})

	test("warns on and skips unknown ids and self links", () => {
		const a = lesson("a", "u1", 1)
		const r = new ImportReport()
		applySkillMap(
			[level([a])],
			{ roots: { zz: "x" }, lessons: { a: { a: "self", nope: "typo" }, ghost: { a: "x" } } },
			r,
		)
		expect(a.prerequisites).toEqual([])
		expect(r.warnings.length).toBe(4)
	})

	test("parseSkillMap warns on bad JSON and on entries without a reason", () => {
		const r = new ImportReport()
		expect(parseSkillMap("{", r).lessons).toEqual({})
		const m = parseSkillMap(JSON.stringify({ lessons: { a: { b: "", c: "fine reason" } } }), r)
		expect(m.lessons).toEqual({ a: { c: "fine reason" } })
		expect(r.warnings.length).toBe(2)
	})

	test("coursePositions goes week by week when every lesson has one, and findCycle finds a loop", () => {
		const x = lesson("x", "u1", 1, { week: 2 })
		const y = lesson("y", "u1", 2, { week: 1 })
		const pos = coursePositions([level([x, y])])
		expect(pos.get("y")).toBeLessThan(pos.get("x")!)
		expect(
			findCycle(
				new Map([
					["p", ["q"]],
					["q", ["p"]],
				]),
			),
		).toEqual(["p", "q", "p"])
		expect(
			findCycle(
				new Map([
					["p", ["q"]],
					["q", []],
				]),
			),
		).toBeNull()
	})
})
