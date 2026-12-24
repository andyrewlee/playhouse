/**
 * The parent's navigation: Today's next lesson, the week strip, the review game, lesson search,
 * the placement suggestion and the standards rows, as pure functions over the real course.
 */
import { describe, expect, test } from "bun:test"
import {
	GRADE_STANDARDS,
	gradeOfLevel,
	isElementary,
	LEVEL_IDS,
	type Course,
	type CourseLevel,
	type LevelId,
} from "@playhouse/curriculum"
import { buildIndex, COURSE, courseLevelIds } from "./course/data"
import { dayOf, parentAttempt, type Attempt } from "./engine/mastery"
import { reviewScreen } from "./engine/review"
import { emptyProgress, recordLessonCheck } from "./engine/progress"
import {
	glance,
	levelSeeds,
	masteryMap,
	needsFor,
	offscreenFor,
	pickNext,
	planOrder,
	touchedSet,
	weekAtGlance,
} from "./parent/plan"
import { firstUnit, levelForAge, PLACEMENT, setupAges } from "./parent/placement"
import { reviewGame, splitReviewRows } from "./parent/review"
import { codeMatches, looseCode, searchLessons } from "./parent/search"
import { commonCoreRows, gradeName, levelStandards, prekRows, stateOf } from "./parent/standards"
import { DEFAULT_SETTINGS } from "./engine/settings"
import { setupOf, skipSetup, withSetup } from "./state/setup"

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000)

function appRow(skill: string, when = new Date()): Attempt {
	return {
		...parentAttempt({ skill, standard: null, mark: "own", now: when }),
		source: "app",
		scored_by: "app_auto",
		note: "screen 2 (choose)",
	}
}

describe("Today's next lesson", () => {
	const plan = planOrder("k1")

	test("a new family starts at the first lesson", () => {
		expect(plan.length).toBeGreaterThan(10)
		expect(pickNext(plan, [], {})).toEqual({ lesson: plan[0]!, why: "start" })
	})

	test("it moves on after the lessons played", () => {
		const played = {
			[plan[0]!.id]: { times: 1, last: "2026-12-01" },
			[plan[1]!.id]: { times: 1, last: "2026-12-02" },
		}
		expect(pickNext(plan, [], played)).toEqual({ lesson: plan[2]!, why: "next" })
	})

	test("it carries on from the furthest lesson done, and a parent's tap counts as done", () => {
		const attempts = [parentAttempt({ skill: plan[5]!.id, standard: null, mark: "help" })]
		expect(pickNext(plan, attempts, {})?.lesson.id).toBe(plan[6]!.id)
	})

	test("a screen part left halfway is picked up first", () => {
		const played = { [plan[0]!.id]: { times: 1, last: "2026-12-01" } }
		const attempts = [appRow(plan[3]!.id)]
		expect(pickNext(plan, attempts, played)).toEqual({ lesson: plan[3]!, why: "resume" })
	})

	test("review game rows never read as a lesson left halfway, or as the lesson done", () => {
		const attempts = [{ ...appRow(plan[3]!.id), note: "review: screen 1 (choose)" }]
		expect(pickNext(plan, attempts, {})).toEqual({ lesson: plan[0]!, why: "start" })
		const done = [appRow(plan[2]!.id, daysAgo(2)), ...attempts]
		expect(pickNext(plan, done, { [plan[2]!.id]: { times: 1, last: "2026-12-01" } })).toEqual({
			lesson: plan[3]!,
			why: "next",
		})
	})

	test("the chosen starting unit is where a new family begins, and gaps are filled once the rest is done", () => {
		const start = pickNext(plan, [], {}, "k1-u03")
		expect(start?.lesson.unitId).toBe("k1-u03")
		expect(start?.lesson.id).toBe(plan.find((l) => l.unitId === "k1-u03")!.id)
		const played = Object.fromEntries(
			plan.filter((_, i) => i !== 1).map((l) => [l.id, { times: 1, last: "2026-12-01" }]),
		)
		expect(pickNext(plan, [], played)?.lesson.id).toBe(plan[1]!.id)
		const all = Object.fromEntries(plan.map((l) => [l.id, { times: 1, last: "2026-12-01" }]))
		expect(pickNext(plan, [], all)).toBeNull()
	})

	test("K3 takes turns between its math, phonics and reading units", () => {
		const k3 = planOrder("k3")
		const firstWeek = k3.filter((l) => l.week === k3[0]!.week).map((l) => l.unitId)
		expect(new Set(firstWeek).size).toBeGreaterThan(1)
		expect(k3.length).toBe(COURSE.ordered.get("k3")!.length)
	})

	test("what you need drops file paths, and the off-screen part comes from the lesson", () => {
		const lesson = COURSE.lessons.get("k1-u01-l1") ?? plan[0]!
		for (const m of needsFor(lesson)) expect(m).not.toContain(".pdf")
		expect(offscreenFor(lesson).length).toBeGreaterThan(5)
		for (const l of COURSE.lessons.values()) expect(offscreenFor(l)).not.toMatch(/\*\*|^- /)
	})

	test("the week strip shows what was done each day and plans the rest", () => {
		const wed = new Date(2026, 11, 9, 10)
		const played = { [plan[0]!.id]: { times: 1, last: "2026-12-07" } }
		const next = pickNext(plan, [], played)!.lesson
		const week = weekAtGlance(plan, [], played, next, wed)
		expect(week.map((d) => d.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri"])
		expect(week[0]!.done.map((l) => l.id)).toEqual([plan[0]!.id])
		expect(week[2]!.isToday).toBe(true)
		expect(week[2]!.planned?.id).toBe(next.id)
		expect(week[3]!.planned?.id).toBe(plan[2]!.id)
		expect(week[1]!.planned).toBeUndefined()
		// On a weekend it shows the coming week.
		const sat = weekAtGlance(plan, [], {}, plan[0], new Date(2026, 11, 12, 10))
		expect(sat[0]!.day).toBe("2026-12-14")
		expect(sat[0]!.planned?.id).toBe(plan[0]!.id)
	})

	test("progress at a glance counts done lessons", () => {
		const g = glance(plan, [parentAttempt({ skill: plan[0]!.id, standard: null, mark: "own" })], {
			[plan[1]!.id]: { times: 1, last: "2026-12-01" },
		})
		expect(g.total).toBe(plan.length)
		expect(g.done).toBe(2)
		expect(g.mastery.emerging).toBe(1)
	})
})

describe("Review game", () => {
	const today = dayOf(new Date().toISOString())
	const k2 = planOrder("k2")
	const playable = k2.filter((l) => (l.interactive?.screens ?? []).some(reviewScreen))

	test("plays the due lessons and one or two new ones, and puts each answer back on its lesson", () => {
		const met = playable.slice(0, 3).map((l) => l.id)
		const attempts = met.map((id) => appRow(id, daysAgo(3)))
		const game = reviewGame(attempts, "k2", today)!
		expect(game).not.toBeNull()
		expect(game.plan.due.length).toBeGreaterThan(0)
		for (const id of game.plan.due) expect(met).toContain(id)
		expect(game.plan.fresh.length).toBeGreaterThanOrEqual(1)
		expect(game.plan.fresh.length).toBeLessThanOrEqual(2)
		for (const id of game.plan.fresh) expect(met).not.toContain(id)
		const screens = game.lesson.interactive!.screens
		expect(screens.at(-1)!.type).toBe("done")
		// One screen per item, plus the show or listen screen that introduces each new item.
		const intros = game.plan.items.filter((i) => i.intro).length
		expect(screens.length - 1).toBe(game.plan.items.length + intros)
		expect(game.origins.length).toBe(screens.length - 1)
		expect(new Set(game.origins)).toEqual(new Set(game.plan.items.map((i) => i.skill_id)))
		const rows = game.origins.map((_, i) => ({
			...appRow(game.lesson.id),
			note: `screen ${i + 1} (choose)`,
		}))
		const split = splitReviewRows(rows, game)
		for (const [skill, list] of split) {
			expect(game.origins).toContain(skill)
			for (const r of list) {
				expect(r.skill_id).toBe(skill)
				expect(r.note.startsWith("review")).toBe(true)
			}
		}
		expect([...split.values()].flat().length).toBe(rows.length)
	})

	test("a first try in the Review game does not count as doing the lesson", () => {
		const attempts = playable.slice(0, 3).map((l) => appRow(l.id, daysAgo(3)))
		const game = reviewGame(attempts, "k2", today)!
		const fresh = game.plan.fresh[0]!
		const at = game.origins.indexOf(fresh)
		const rows = [{ ...appRow(game.lesson.id), note: `screen ${at + 1} (choose)` }]
		const logged = [...attempts, ...(splitReviewRows(rows, game).get(fresh) ?? [])]
		expect(logged.some((a) => a.skill_id === fresh)).toBe(true)
		expect(touchedSet(logged, {}).has(fresh)).toBe(false)
	})

	test("nothing due gives no game", () => {
		expect(reviewGame([], "k2", today)).toBeNull()
		const playedToday = playable.slice(0, 2).map((l) => appRow(l.id))
		expect(reviewGame(playedToday, "k2", today)).toBeNull()
	})

	test("letters met in K1 make their K2 lessons due, start at developing and show in the game", () => {
		const k1 = planOrder("k1").map((l) => appRow(l.id, daysAgo(30)))
		const seeds = levelSeeds("k2", k1, today)
		const seeded = Object.keys(seeds)
		expect(seeded.length).toBeGreaterThan(0)
		const game = reviewGame(k1, "k2", today)
		const withScreens = seeded.filter((id) => playable.some((l) => l.id === id))
		if (withScreens.length > 0) {
			expect(game).not.toBeNull()
			for (const id of game!.plan.due) expect(seeds[id]).toBeDefined()
		}
		const mastery = masteryMap(k2, k1)
		for (const id of seeded) expect(mastery.get(id)).toBe("developing")
		expect(glance(k2, k1, {}).mastery.developing).toBe(seeded.length)
	})
})

describe("lesson search", () => {
	test("finds lessons by title words", () => {
		const hits = searchLessons("rhyme")
		expect(hits.length).toBeGreaterThan(3)
		expect(hits[0]!.lesson.title.toLowerCase()).toContain("rhyme")
	})

	test("finds lessons by Common Core code in any common spelling", () => {
		for (const q of ["K.CC.4", "k.cc.b.4", "K.CC.B.4.b", "K.CC.4b"]) {
			const hits = searchLessons(q)
			expect(hits.length).toBeGreaterThan(0)
			for (const h of hits) expect(h.codes.some((c) => c.startsWith("K.CC.B.4"))).toBe(true)
		}
		const rf = searchLessons("RF.K.2a")
		expect(rf.length).toBeGreaterThan(0)
		for (const h of rf) expect(h.lesson.standards).toContain("RF.K.2.a")
		expect(searchLessons("K.CC").length).toBeGreaterThan(searchLessons("K.CC.4").length)
	})

	test("finds K1 and K2 lessons by New York pre-K code", () => {
		const hits = searchLessons("PK.MATH.3")
		expect(hits.length).toBeGreaterThan(0)
		for (const h of hits) {
			expect(h.lesson.prek).toContain("PK.MATH.3")
			expect(h.lesson.level).not.toBe("k3")
		}
		expect(codeMatches("PK.MATH.10", "PK.MATH.1")).toBe(false)
		expect(codeMatches("PK.MATH.4a", "PK.MATH.4")).toBe(true)
		expect(looseCode("K.CC.B.4.a")).toBe(looseCode("K.CC.4a"))
	})

	test("finds lessons by skill and keyword, and needs every word to match", () => {
		expect(
			searchLessons("blend").some(
				(h) => h.lesson.skills?.some((s) => s.includes("blend")) || /blend/i.test(h.lesson.title),
			),
		).toBe(true)
		const both = searchLessons("count animals")
		expect(both.length).toBeGreaterThan(0)
		expect(both.map((h) => h.lesson.id)).toContain("k1-u03-m4")
		expect(searchLessons("zzzzqqq")).toEqual([])
		expect(searchLessons("   ")).toEqual([])
		expect(searchLessons("k1-u03-m4")[0]!.lesson.id).toBe("k1-u03-m4")
	})
})

describe("placement", () => {
	test("every placement item comes from a lesson in the course", () => {
		for (const item of PLACEMENT) {
			const lesson = COURSE.lessons.get(item.lessonId)
			expect(lesson).toBeDefined()
			expect(lesson!.checks.length).toBeGreaterThan(0)
		}
	})

	test("age picks a level", () => {
		expect([3, 4, 5].map((a) => levelForAge(a))).toEqual(["k1", "k2", "k3"])
		// 6 is Grade 1 once the course has Grade 1 lessons, else K3 still.
		expect(levelForAge(6)).toBe(courseLevelIds().includes("g1") ? "g1" : "k3")
		expect(firstUnit("k3")).toBe("k3-m01")
		for (const l of ["k1", "k2", "k3"] as const) expect(COURSE.units.has(firstUnit(l))).toBe(true)
	})

	test("grade levels are offered only when the course has lessons for them", () => {
		// The real build: K1 to K3, then the grade levels that have lessons so far, in order.
		const have = courseLevelIds()
		expect(have.slice(0, 3)).toEqual(["k1", "k2", "k3"])
		expect(have).toEqual(LEVEL_IDS.filter((id) => have.includes(id)))
		for (const id of have.slice(3)) {
			expect(isElementary(id)).toBe(true)
			expect(COURSE.ordered.get(id)!.length).toBeGreaterThan(0)
		}
		// One more age for each grade the course has, up to the highest.
		const top = Math.max(0, ...have.map((l) => gradeOfLevel(l) ?? 0))
		expect(setupAges()).toEqual(Array.from({ length: 4 + top }, (_, i) => i + 3))
		// An age gets its own grade when that level has lessons, else the closest level below that does.
		for (const age of [6, 7, 8, 9, 10, 11, 12]) {
			const ideal = LEVEL_IDS[Math.min(age - 3, LEVEL_IDS.length - 1)]!
			const want = LEVEL_IDS.slice(0, LEVEL_IDS.indexOf(ideal) + 1)
				.filter((l): l is LevelId => have.includes(l))
				.at(-1)
			expect(levelForAge(age)).toBe(want!)
			expect(gradeOfLevel(levelForAge(age)) ?? 0).toBeLessThanOrEqual(age - 5)
		}

		// A course of K1 to K3 alone, plus a G1 level that has one unit and one lesson, and an empty G2 level.
		const kLevels = COURSE.course.levels.filter((l) => !isElementary(l.id))
		expect(courseLevelIds(buildIndex({ ...COURSE.course, levels: kLevels }))).toEqual([
			"k1",
			"k2",
			"k3",
		])
		expect(
			[6, 7, 10].map((a) => levelForAge(a, buildIndex({ ...COURSE.course, levels: kLevels }))),
		).toEqual(["k3", "k3", "k3"])
		expect(setupAges(buildIndex({ ...COURSE.course, levels: kLevels }))).toEqual([3, 4, 5, 6])
		const k3 = COURSE.course.levels.find((l) => l.id === "k3")!
		const lesson = {
			...k3.units[0]!.lessons[0]!,
			id: "g1-m02-l01",
			level: "g1" as const,
			standards: ["1.OA.A.1"],
		}
		const g1: CourseLevel = {
			...k3,
			id: "g1",
			name: "Grade 1",
			ages: "6 to 7",
			units: [{ ...k3.units[0]!, id: "g1-m02", number: 2, lessons: [lesson] }],
		}
		const g2: CourseLevel = { ...k3, id: "g2", name: "Grade 2", ages: "7 to 8", units: [] }
		const source: Course = { ...COURSE.course, levels: [...kLevels, g1, g2] }
		const index = buildIndex(source)
		expect(courseLevelIds(index)).toEqual(["k1", "k2", "k3", "g1"])
		expect(index.samples.has("g1")).toBe(false)
		expect(setupAges(index)).toEqual([3, 4, 5, 6, 7])
		expect([5, 6, 7, 9].map((a) => levelForAge(a, index))).toEqual(["k3", "g1", "g1", "g1"])
		expect(firstUnit("g1", index)).toBe("g1-m02")
		expect(firstUnit("g2", index)).toBe("g2-m01")
	})

	test("a grade level's Standards page lists that grade's Common Core standards", () => {
		expect(gradeName("k1")).toBe("Kindergarten")
		expect(gradeName("g3")).toBe("Grade 3")
		const g1 = levelStandards("g1").map((s) => s.code)
		expect(g1).toEqual(GRADE_STANDARDS[1].filter((s) => s.subject !== "Program").map((s) => s.code))
		expect(
			g1.every(
				(c) =>
					c.startsWith("1.") ||
					c.startsWith("RL.1") ||
					c.startsWith("RI.1") ||
					c.startsWith("RF.1") ||
					c.startsWith("W.1") ||
					c.startsWith("SL.1") ||
					c.startsWith("L.1"),
			),
		).toBe(true)
		const rows = commonCoreRows([], new Map(), emptyProgress("g1"), "g1")
		expect(rows).toHaveLength(g1.length)
		expect(rows.every((r) => r.state === "none" && r.lessons.length === 0)).toBe(true)
	})

	test("the choice is kept in the settings object", () => {
		expect(setupOf(DEFAULT_SETTINGS).done).toBe(false)
		const s = withSetup(DEFAULT_SETTINGS, { level: "k2", age: 4, unitId: "k2-u03" })
		expect(s.current.level).toBe("k2")
		expect(setupOf(s)).toEqual({ done: true, age: 4, starts: { k2: "k2-u03" } })
		expect(setupOf(JSON.parse(JSON.stringify(s)))).toEqual(setupOf(s))
		expect(setupOf(skipSetup(DEFAULT_SETTINGS)).done).toBe(true)
	})
})

describe("standards rows", () => {
	test("a standard is secure only when every lesson for it is", () => {
		const [a, b] = planOrder("k3")
		const m = new Map([
			[a!.id, "secure" as const],
			[b!.id, "emerging" as const],
		])
		expect(stateOf([], m)).toBe("none")
		expect(stateOf([a!], m)).toBe("secure")
		expect(stateOf([a!, b!], m)).toBe("developing")
		expect(stateOf([b!], m)).toBe("emerging")
		expect(stateOf([a!], new Map([[a!.id, "slipping" as const]]))).toBe("slipping")
	})

	test("Common Core rows list the level's lessons, the check status and a lesson to practise", () => {
		const plan = planOrder("k3")
		const lesson = plan.find((l) => l.standards.includes("K.CC.A.1"))!
		const attempts = [
			parentAttempt({ skill: lesson.id, standard: "K.CC.A.1", mark: "own", now: daysAgo(3) }),
		]
		const progress = recordLessonCheck(
			emptyProgress("k3"),
			{ level: "k3", unit: 1, week: 1 },
			{ key: "x", title: "x", standards: ["K.CC.1"] },
			3,
			3,
		)
		const rows = commonCoreRows(plan, masteryMap(plan, attempts), progress, "k3")
		const row = rows.find((r) => r.code === "K.CC.A.1")!
		expect(row.lessons.map((l) => l.id)).toContain(lesson.id)
		expect(row.state).toBe("emerging")
		expect(row.check).toBe("got-it")
		expect(row.practise).toBeDefined()
		expect(rows.every((r) => r.lessons.every((l) => l.level === "k3"))).toBe(true)
		expect(rows.filter((r) => r.state === "none")).toHaveLength(0)
	})

	test("pre-K rows use the lessons' pre-K tags, with routines and an everyday idea where no lesson teaches it", () => {
		const plan = planOrder("k1")
		const rows = prekRows(plan, masteryMap(plan, []), "k1")
		const counting = rows.find((r) => r.code === "PK.MATH.3")!
		expect(counting.lessons.length).toBeGreaterThan(0)
		expect(counting.lessons.every((l) => l.prek?.includes("PK.MATH.3"))).toBe(true)
		const gap = rows.find((r) => r.lessons.length === 0 && r.everyday)
		expect(gap).toBeDefined()
		expect(rows.some((r) => (r.routines?.length ?? 0) > 0)).toBe(true)
	})
})
