/**
 * The adaptive placement check (parent/placement.ts) and the per-strand plan it feeds
 * (parent/strands.ts): items from real lessons, easy to hard; up and down by answer; a stop at the
 * child's limit; one start per strand; the plan and the review seeds that follow from it.
 */
import { describe, expect, test } from "bun:test"
import { LEVEL_IDS, type LevelId } from "@playhouse/curriculum"
import { COURSE } from "./course/data"
import { dayOf, reviewState } from "./engine/mastery"
import { corePlan } from "./parent/extras"
import {
	entryIndex,
	MAX_ALL_EASY,
	MAX_PER_STRAND,
	nextIndex,
	nextItem,
	PLACEMENT,
	placedUnit,
	strandItems,
	strandLessons,
	strandResult,
	suggestPlacement,
	type Answer,
	type Given,
} from "./parent/placement"
import { levelSeeds, pickNext, planOrder } from "./parent/plan"
import {
	behindStrands,
	compareLevels,
	placedFrom,
	placementSeeds,
	STRANDS,
	strandOf,
	type PlacementStrand,
} from "./parent/strands"
import { DEFAULT_SETTINGS } from "./engine/settings"
import { placementOf, setupOf, withSetup } from "./state/setup"

/** Runs the check with a child who does everything up to `ability` (an index per strand) easily. */
function run(
	level: LevelId,
	ability: Partial<Record<PlacementStrand, number>>,
	answerFor: (pass: boolean) => Answer = (pass) => (pass ? "easily" : "not-yet"),
): Given[] {
	const given: Given[] = []
	for (let guard = 0; guard < 100; guard++) {
		const item = nextItem(given, level)
		if (!item) return given
		const list = strandItems(item.strand)
		const at = list.findIndex((i) => i.id === item.id)
		given.push({ itemId: item.id, answer: answerFor(at <= (ability[item.strand] ?? -1)) })
	}
	throw new Error("the check did not stop")
}

describe("the items", () => {
	test("every item comes from a lesson with a check, in its own strand", () => {
		for (const item of PLACEMENT) {
			const lesson = COURSE.lessons.get(item.lessonId)
			expect(lesson, item.id).toBeDefined()
			expect(lesson!.checks.length).toBeGreaterThan(0)
			expect(strandOf(lesson!), item.id).toBe(item.strand)
		}
		expect(new Set(PLACEMENT.map((i) => i.id)).size).toBe(PLACEMENT.length)
	})

	test("each strand runs easy to hard, from Pre-K 3 to the last grade before the end", () => {
		for (const { id } of STRANDS) {
			const lessons = strandLessons(id).map((l) => l.id)
			const at = strandItems(id).map((i) => lessons.indexOf(i.lessonId))
			expect(at.every((n) => n >= 0)).toBe(true)
			expect([...at].sort((a, b) => a - b)).toEqual(at)
			const levels = new Set(strandItems(id).map((i) => COURSE.lessons.get(i.lessonId)!.level))
			// Phonics is taught up to Grade 5. A Grade 8 item would have nowhere further to send a child.
			expect([...levels]).toEqual(LEVEL_IDS.slice(0, id === "phonics" ? 8 : 10))
			for (const lv of LEVEL_IDS.slice(3, id === "phonics" ? 8 : 10))
				expect(strandItems(id).filter((i) => i.lessonId.startsWith(lv)).length).toBe(1)
		}
	})

	test("the wording is plain: no em dashes", () => {
		for (const item of PLACEMENT)
			for (const text of [item.ask, item.lookFor, item.can]) expect(text).not.toMatch(/—/)
	})

	test("every lesson in math, phonics or language belongs to one strand", () => {
		for (const lesson of COURSE.lessons.values()) {
			const s = strandOf(lesson)
			if (lesson.strand === "math" && lesson.domain !== "computing") expect(s).toBe("math")
			if (lesson.domain === "computing") expect(s).toBeNull()
		}
		expect(strandLessons("phonics").some((l) => l.id === "k3-f03-l01")).toBe(true)
		expect(strandLessons("language").some((l) => l.id === "k3-r01-l01")).toBe(true)
	})
})

describe("moving up and down", () => {
	const list = strandItems("math")

	test("each strand starts one item below the age level, so the first try usually goes well", () => {
		expect(entryIndex(list, "k1")).toBe(0)
		const firstK2 = list.findIndex((i) => i.lessonId.startsWith("k2"))
		const firstK3 = list.findIndex((i) => i.lessonId.startsWith("k3"))
		expect(entryIndex(list, "k2")).toBe(firstK2 - 1)
		expect(entryIndex(list, "k3")).toBe(firstK3 - 1)
	})

	test("up after Easily, down two after a miss with nothing easy yet, and a stop at the limit", () => {
		expect(nextIndex(list, [], 4)).toBe(4)
		expect(nextIndex(list, [{ at: 4, pass: true }], 4)).toBe(5)
		expect(nextIndex(list, [{ at: 4, pass: false }], 4)).toBe(2)
		expect(nextIndex(list, [{ at: 0, pass: false }], 0)).toBeNull()
		// A miss above firm ground may be a slip: one more try higher.
		expect(
			nextIndex(
				list,
				[
					{ at: 4, pass: true },
					{ at: 5, pass: false },
				],
				4,
			),
		).toBe(6)
		// Two misses in a row is the limit.
		expect(
			nextIndex(
				list,
				[
					{ at: 4, pass: true },
					{ at: 5, pass: false },
					{ at: 6, pass: false },
				],
				4,
			),
		).toBeNull()
		// Down to firm ground, then up to the item already missed: stop.
		expect(
			nextIndex(
				list,
				[
					{ at: 4, pass: false },
					{ at: 2, pass: true },
					{ at: 3, pass: true },
				],
				4,
			),
		).toBeNull()
		// The top of the list.
		expect(nextIndex(list, [{ at: list.length - 1, pass: true }], list.length - 1)).toBeNull()
	})

	test("a strand never asks more than a few items", () => {
		const steps = (n: number, slip = -1) =>
			Array.from({ length: n }, (_, k) => ({ at: k, pass: k !== slip }))
		expect(nextIndex(list, steps(MAX_PER_STRAND, 1), 0)).toBeNull()
		expect(nextIndex(list, steps(MAX_PER_STRAND), 0)).not.toBeNull()
		expect(nextIndex(list, steps(MAX_ALL_EASY), 0)).toBeNull()
	})

	test("two in a row done easily skip one, a miss comes back for it, and the end of a level is never skipped", () => {
		const at = (id: string) => list.findIndex((i) => i.id === id)
		const pass = (id: string) => ({ at: at(id), pass: true })
		const miss = (id: string) => ({ at: at(id), pass: false })
		const up = [pass("story-5"), pass("compare-numerals")]
		expect(nextIndex(list, up, at("story-5"))).toBe(at("take-away"))
		expect(nextIndex(list, [...up, miss("take-away")], at("story-5"))).toBe(at("make-10"))
		expect(nextIndex(list, [...up, miss("take-away"), pass("make-10")], at("story-5"))).toBeNull()
		expect(nextIndex(list, [pass("take-away"), pass("tens")], at("take-away"))).toBe(at("teen"))
	})

	test("a grade that is not in hand is never leapt over", () => {
		const at = (id: string) => list.findIndex((i) => i.id === id)
		const steps = [
			{ at: at("grade-2-math"), pass: true },
			{ at: at("grade-3-math"), pass: false },
		]
		expect(nextIndex(list, steps, at("grade-2-math"))).toBeNull()
	})

	test("the strands take turns, and the whole check stays short", () => {
		const given = run("k2", { math: 99, phonics: 99, language: 99 })
		const strands = given.map((g) => PLACEMENT.find((i) => i.id === g.itemId)!.strand)
		expect(strands.slice(0, 3)).toEqual(["math", "phonics", "language"])
		expect(given.length).toBeLessThanOrEqual(MAX_ALL_EASY * STRANDS.length)
	})

	test("a skip ends that strand and the others go on", () => {
		const first = nextItem([], "k2")!
		expect(first.strand).toBe("math")
		const given: Given[] = [{ itemId: first.id, answer: "skip" }]
		for (let k = 0; k < 20; k++) {
			const item = nextItem(given, "k2")
			if (!item) break
			expect(item.strand).not.toBe("math")
			given.push({ itemId: item.id, answer: "easily" })
		}
		expect(strandResult("math", given).checked).toBe(false)
	})
})

describe("one start per strand", () => {
	test("the start is the lesson after the hardest item done easily", () => {
		const given = run("k2", { math: 4, phonics: 2, language: 5 })
		const math = strandResult("math", given)
		const best = strandItems("math")[4]!
		expect(math.best?.id).toBe(best.id)
		const lessons = strandLessons("math")
		expect(math.start?.id).toBe(lessons[lessons.findIndex((l) => l.id === best.lessonId) + 1]!.id)
	})

	test("Sometimes counts as not yet, so nobody is placed on a lucky try", () => {
		const easy = run("k2", { math: 4 })
		const sometimes = run("k2", { math: 4 }, (pass) => (pass ? "easily" : "sometimes"))
		expect(strandResult("math", sometimes).start?.id).toBe(strandResult("math", easy).start?.id)
	})

	test("a child who finds everything hard starts at the very beginning", () => {
		const given = run("k3", {})
		for (const { id } of STRANDS)
			expect(strandResult(id, given).start?.id).toBe(strandLessons(id)[0]!.id)
		expect(suggestPlacement(given, "k3").level).toBe("k1")
	})

	test("uneven children get uneven starts, and the level is the middle one", () => {
		const given = run("k2", { math: 99, phonics: 3, language: 0 })
		const p = suggestPlacement(given, "k2")
		const levelOf = (s: PlacementStrand) => COURSE.lessons.get(p.strands[s]!)!.level
		expect(levelOf("math")).toBe("g2")
		expect(levelOf("phonics")).toBe("k2")
		expect(levelOf("language")).toBe("k1")
		expect(p.level).toBe("k2")
		expect(COURSE.units.get(p.unitId)?.level).toBe("k2")
	})

	test("an early stop places only what was tried, and two strands pick the lower level", () => {
		const given: Given[] = [
			{ itemId: "count-20", answer: "easily" },
			{ itemId: "read-cvc", answer: "easily" },
		]
		const p = suggestPlacement(given, "k1")
		expect(Object.keys(p.strands).sort()).toEqual(["math", "phonics"])
		expect(p.results.find((r) => r.strand === "language")?.checked).toBe(false)
		expect(p.level).toBe("k2")
		expect(suggestPlacement([], "k3")).toMatchObject({ level: "k3", strands: {} })
	})
})

describe("children in the grades", () => {
	const all = { math: 99, phonics: 99, language: 99 }
	const upTo = (level: LevelId): Partial<Record<PlacementStrand, number>> =>
		Object.fromEntries(
			STRANDS.map(({ id }) => [
				id,
				strandItems(id).findLastIndex(
					(i) => compareLevels(COURSE.lessons.get(i.lessonId)!.level, level) <= 0,
				),
			]),
		)

	test("a child who finds the grade before easy, and their own hard, starts their own", () => {
		for (const level of LEVEL_IDS.slice(3)) {
			const before = LEVEL_IDS[LEVEL_IDS.indexOf(level) - 1]!
			const p = suggestPlacement(run(level, upTo(before)), level)
			expect(p.level, level).toBe(level)
			expect(COURSE.lessons.get(p.strands.math!)!.level, level).toBe(level)
			expect(p.unitId, level).toStartWith(level)
		}
	})

	test("a child who finds everything easy is never sent back", () => {
		for (const level of LEVEL_IDS) {
			const p = suggestPlacement(run(level, all), level)
			expect(LEVEL_IDS.indexOf(p.level), level).toBeGreaterThanOrEqual(LEVEL_IDS.indexOf(level))
		}
		const last = suggestPlacement(run("g8", all), "g8")
		expect(last.level).toBe("g8")
		// Past the last of the phonics there is nothing to start, and it doesn't hold English back.
		expect(last.strands.phonics).toBeUndefined()
		expect(last.results.find((r) => r.strand === "phonics")!.checked).toBe(true)
	})

	test("three children at every grade: right for their age, two years ahead in math, a year behind in reading", () => {
		const placed = (level: LevelId, given: Given[]) => {
			const p = suggestPlacement(given, level)
			const saved = setupOf(withSetup(DEFAULT_SETTINGS, { ...p, placedOn: "2026-09-01" }))
			return { level: p.level, ...saved.subjects }
		}
		for (const [i, level] of LEVEL_IDS.entries()) {
			// Two years of math past the child's own, up to the last grade.
			const before = upTo(LEVEL_IDS[i - 1] ?? "k1")
			if (i > 0) expect(placed(level, run(level, before)), level).toEqual({ level })
			if (i < 2) continue
			const twoYears = LEVEL_IDS[Math.min(i + 2, LEVEL_IDS.length - 1)]!
			const ahead = { ...before, math: upTo(LEVEL_IDS[LEVEL_IDS.indexOf(twoYears) - 1]!).math! }
			expect(placed(level, run(level, ahead)), level).toEqual(
				twoYears === level ? { level } : { level, math: twoYears },
			)
			const year = upTo(LEVEL_IDS[i - 2]!)
			const behind = { ...year, math: before.math! }
			// Kindergarten's reading starts from the first letter, so a year behind it is still Kindergarten.
			expect(placed(level, run(level, behind)), level).toEqual(
				level === "k3" ? { level } : { level, english: LEVEL_IDS[i - 1]! },
			)
		}
	})

	test("one stumble on the last long words doesn't send an older child back years of English", () => {
		const before = upTo("g7")
		const p = suggestPlacement(run("g8", { ...before, phonics: before.phonics! - 1 }), "g8")
		expect(p.level).toBe("g8")
		expect(p.strands.phonics).toBeUndefined()
	})

	test("a Grade 1 child two years behind in reading gets Kindergarten's from the start", () => {
		const p = suggestPlacement(run("g1", { ...upTo("k1"), math: upTo("k3").math! }), "g1")
		expect(p.level).toBe("g1")
		const saved = setupOf(withSetup(DEFAULT_SETTINGS, { ...p, placedOn: "2026-09-01" }))
		expect(saved.subjects).toEqual({ english: "k3" })
	})

	test("a child two grades behind is found, in a few tries", () => {
		const given = run("g6", upTo("g3"))
		expect(suggestPlacement(given, "g6").level).toBe("g4")
		expect(given.length).toBeLessThanOrEqual(MAX_PER_STRAND * STRANDS.length)
	})
})

describe("the plan from the starts", () => {
	const plan = corePlan("k2")
	const phonicsStart = strandLessons("phonics").find((l) => l.id === "k2-u05-l02")!
	const starts = { phonics: phonicsStart.id, math: "k1-u01-m1", language: "k3-r01-l01" }

	test("lessons behind a start in this level, or all of a strand placed in a later level, move behind", () => {
		const behind = behindStrands(plan, starts)
		const phonics = plan.filter((l) => strandOf(l) === "phonics")
		const at = phonics.findIndex((l) => l.id === phonicsStart.id)
		for (const [k, l] of phonics.entries()) expect(behind.has(l.id)).toBe(k < at)
		for (const l of plan.filter((l) => strandOf(l) === "language"))
			expect(behind.has(l.id)).toBe(true)
		for (const l of plan.filter((l) => strandOf(l) === "math")) expect(behind.has(l.id)).toBe(false)
	})

	test("the placed order keeps every lesson, with the ones behind at the end", () => {
		const order = placedFrom(plan, starts)
		expect(order.length).toBe(plan.length)
		expect(new Set(order.map((l) => l.id))).toEqual(new Set(plan.map((l) => l.id)))
		expect(order[0]!.id).toBe(plan.find((l) => strandOf(l) === "math")!.id)
		expect(placedFrom(plan, undefined)).toBe(plan)
		expect(placedFrom(plan, {})).toBe(plan)
	})

	test("Today begins with the first lesson still ahead", () => {
		const s = { phonics: phonicsStart.id, math: "k2-u05-l05", language: "k2-u05-l04" }
		const next = pickNext(placedFrom(plan, s), [], {})!
		expect(next.lesson.unitId).toBe("k2-u05")
		expect(placedUnit("k2", s)).toBe("k2-u05")
	})

	test("lessons behind a start begin at developing, the nearest due first, a few a day", () => {
		const seeds = placementSeeds(plan, { phonics: phonicsStart.id }, "2026-09-01")
		const phonics = plan.filter((l) => strandOf(l) === "phonics")
		const at = phonics.findIndex((l) => l.id === phonicsStart.id)
		expect(Object.keys(seeds).length).toBe(at)
		expect(seeds[phonics[at - 1]!.id]?.day).toBe("2026-09-01")
		expect(seeds[phonics[0]!.id]!.day > "2026-09-01").toBe(true)
		const days = Object.values(seeds).map((s) => s.day)
		for (const d of new Set(days)) expect(days.filter((x) => x === d).length).toBeLessThanOrEqual(3)
		const r = reviewState([], phonics[0]!.id, "k2", seeds[phonics[0]!.id])
		expect(r.mastery).toBe("developing")
	})

	test("the saved placement seeds only the level it placed into", () => {
		const placement = {
			strands: { phonics: phonicsStart.id },
			level: "k2" as const,
			day: "2026-09-01",
		}
		const k2 = levelSeeds("k2", [], "2026-09-01", COURSE, placement)
		expect(Object.keys(k2).length).toBeGreaterThan(0)
		expect(Object.keys(levelSeeds("k3", [], "2026-09-01", COURSE, placement)).length).toBe(0)
		expect(Object.keys(levelSeeds("k2", [], "2026-09-01", COURSE, undefined)).length).toBe(0)
	})
})

describe("saving", () => {
	test("the placement is kept in the settings, and a unit chosen by hand clears it", () => {
		const day = dayOf(new Date().toISOString())
		const s = withSetup(DEFAULT_SETTINGS, {
			level: "k2",
			age: 4,
			unitId: "k2-u03",
			strands: { math: "k2-u03-l05" },
			placedOn: day,
		})
		expect(placementOf(s)).toEqual({ strands: { math: "k2-u03-l05" }, level: "k2", day })
		expect(setupOf(JSON.parse(JSON.stringify(s)))).toEqual(setupOf(s))
		// Picking a level by age keeps it; choosing a unit by hand drops it.
		expect(placementOf(withSetup(s, { level: "k2", age: 4 }))).toBeDefined()
		expect(placementOf(withSetup(s, { level: "k2", unitId: "k2-u01" }))).toBeUndefined()
		expect(planOrder("k2").length).toBeGreaterThan(0)
	})
})
