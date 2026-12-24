/**
 * docs/socratic-teaching.md, section 8: every unit ends with a mixed check, and every level ends with a readiness
 * check across all its skills. A mixed item puts together standards that the unit teaches in different lessons, so
 * it can't be answered from one lesson alone. K3's readiness check covers all 88 Common Core K standards; K1 and K2's
 * readiness checks together cover all 44 pre-K standards.
 */
import { describe, expect, test } from "bun:test"
import {
	normalizeStandard,
	prekFor,
	PREK_STANDARDS,
	STANDARDS,
	type CheckItem,
	type CourseLevel,
	type CourseUnit,
} from "@playhouse/curriculum"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"
import { COMPLETE_GRADES } from "../src/coverage"
import { isKnowledge } from "../src/knowledge"

const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
const level = (id: string): CourseLevel => course.levels.find((l) => l.id === id)!

/** True when the item's standards that the unit teaches touch two lessons and no one lesson teaches them all. */
function isMixed(item: CheckItem, lessons: { standards: readonly string[] }[]): boolean {
	const taught = new Set(lessons.flatMap((l) => l.standards))
	const mine = item.standards.filter((s) => taught.has(s))
	if (new Set(mine).size < 2) return false
	const touched = lessons.filter((l) => l.standards.some((s) => mine.includes(s)))
	return touched.length >= 2 && !lessons.some((l) => mine.every((s) => l.standards.includes(s)))
}
const mixedIn = (u: CourseUnit) => u.checks.filter((c) => isMixed(c, u.lessons))

describe("every unit ends with a mixed check", () => {
	test("the course has K1, K2 and K3 with units", () => {
		expect(course.levels.map((l) => l.id).slice(0, 3)).toEqual(["k1", "k2", "k3"])
		for (const l of course.levels) expect(l.units.length).toBeGreaterThan(0)
	})

	test("every unit has at least 2 items that put standards from different lessons together", () => {
		const short = course.levels
			.flatMap((l) => l.units)
			// A science or history unit is one question looked at four ways, and knowledge.test.ts has its rules.
			.filter((u) => !isKnowledge(u.id) && mixedIn(u).length < 2)
			.map((u) => `${u.id} (${mixedIn(u).length})`)
		expect(short).toEqual([])
	})

	test("the computing units have mixed items too", () => {
		const computing = course.levels
			.flatMap((l) => l.units)
			.filter(
				(u) =>
					u.lessons.some((x) => x.standards.includes("PK.CS" as never)) &&
					u.lessons.every((x) => x.standards.includes("PK.CS" as never)),
			)
		expect(computing.map((u) => u.id)).toContain("k3-c01")
		expect(computing.map((u) => u.id)).toContain("k2-u09")
		for (const u of computing) expect(mixedIn(u).length).toBeGreaterThanOrEqual(2)
		// K1's computing lessons (ids ending -c1) sit inside other units; each such unit has a mixed item that uses PK.CS.
		const k1 = level("k1").units.filter((u) => u.lessons.some((x) => /-c\d+$/.test(x.id)))
		expect(k1.length).toBeGreaterThan(0)
		for (const u of k1)
			expect(mixedIn(u).some((c) => c.standards.includes("PK.CS" as never))).toBe(true)
	})

	test("a K3 unit check is played in its authored mixed order, not one standard at a time", () => {
		for (const u of level("k3").units) {
			const firstFour = u.checks.slice(0, 4).map((c) => c.standards.join(" "))
			expect(new Set(firstFour).size).toBeGreaterThan(1)
		}
		expect(level("k3").units[0]!.checks.map((c) => c.id.replace("k3-m01-check-", ""))).toEqual([
			"01",
			"03",
			"05",
			"06",
			"07",
			"10",
			"02",
			"04",
			"08",
			"11",
			"09",
			"12",
			"m1",
			"m2",
		])
	})
})

describe("every level ends with a readiness check", () => {
	test("K3 readiness covers all 88 Common Core K standards", () => {
		const have = new Set(level("k3").readiness.flatMap((c) => c.standards))
		const missing = STANDARDS.map((s) => normalizeStandard(s.code) ?? s.code).filter(
			(c) => !have.has(c as never),
		)
		expect(STANDARDS.length).toBe(88)
		expect(missing).toEqual([])
	})

	test("K1 and K2 readiness together cover all 44 pre-K standards", () => {
		const have = new Set(
			[...level("k1").readiness, ...level("k2").readiness].flatMap((c) =>
				prekFor(c.standards, c.skills ?? []),
			),
		)
		expect(PREK_STANDARDS.length).toBe(44)
		expect(PREK_STANDARDS.map((s) => s.code).filter((c) => !have.has(c))).toEqual([])
	})

	test("each of K1 and K2 readiness covers every pre-K standard its own lessons work on", () => {
		for (const id of ["k1", "k2"]) {
			const l = level(id)
			const taught = new Set(
				l.units.flatMap((u) => u.lessons.flatMap((x) => prekFor(x.standards, x.skills ?? []))),
			)
			const have = new Set(l.readiness.flatMap((c) => prekFor(c.standards, c.skills ?? [])))
			expect([...taught].filter((c) => !have.has(c)).map((c) => `${id} ${c}`)).toEqual([])
		}
	})

	test("each readiness check has mixed items that put the level's lessons together", () => {
		// A grade level gets its readiness check once it is finished (COMPLETE_GRADES in src/coverage.ts).
		for (const l of course.levels.filter(
			(x) => !x.id.startsWith("g") || COMPLETE_GRADES.includes(Number(x.id.slice(1))),
		)) {
			const lessons = l.units.flatMap((u) => u.lessons)
			expect(l.readiness.filter((c) => isMixed(c, lessons)).length, l.id).toBeGreaterThanOrEqual(8)
		}
	})
})

describe("importers read the mixed items", () => {
	test("K1 reads X headings as mixed items with their own ids", () => {
		const ids = level("k1").units.flatMap((u) => u.checks.map((c) => c.id))
		expect(ids).toContain("k1-u03-check-x1")
		expect(ids).toContain("k1-u08-check-x2")
		expect(level("k1").readiness.map((c) => c.id)).toContain("k1-exit-x10")
	})

	test("K2 readiness takes the end-of-K2 items and the mixed review", () => {
		const ids = level("k2").readiness.map((c) => c.id)
		expect(ids.filter((i) => i.startsWith("k2-mix-")).length).toBe(15)
		expect(ids.some((i) => i.startsWith("k2-exit-"))).toBe(true)
		expect(new Set(ids).size).toBe(ids.length)
	})
})
