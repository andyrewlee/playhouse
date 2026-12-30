/**
 * Catching up, from the starting check on: a Grade 6 child two years behind in math, and a Grade 4 child who
 * can't read words smoothly yet.
 */
import { describe, expect, test } from "bun:test"
import {
	nextSchoolDay,
	standsUnder,
	type LevelId,
	type LogEntry,
	type SchoolDay,
	type Step,
} from "@playhouse/curriculum"
import { courseLesson, courseLevel } from "../course/data"
import { DEFAULT_SETTINGS, type Settings } from "../engine/settings"
import { openSets } from "../engine/facts"
import { mathNow } from "./mathpast"
import { onTheirOwn } from "./everyone"
import { catchUpFor, setupOf, withCatchUp, withSetup, withSubject } from "../state/setup"
import {
	childLessons,
	gradeReached,
	leftOutBefore,
	levelTracks,
	mathWays,
	minuteReadLevel,
	schoolDay,
	schoolWeek,
	wordDaysDone,
} from "./year"

const START = "2027-01-04"
const at = (level: LevelId): Settings => ({
	...DEFAULT_SETTINGS,
	weeklyGoal: 5,
	current: { ...DEFAULT_SETTINGS.current, level },
})
const behindInMath = (extra = false) =>
	withCatchUp(withSubject(at("g6"), "math", "g4"), {
		math: true,
		...(extra ? { extraMath: true as const } : {}),
	})

const dayOn = (settings: Settings, log: LogEntry[], day: string) =>
	schoolDay({ settings, attempts: [], played: {}, log }, day)
const stepsIn = (day: SchoolDay, track: string): Step[] =>
	day.plan.blocks.flatMap((b) => (b.kind === "step" && b.step.track === track ? [b.step] : []))

/** Every list done, day after day: the day `stop` is true. */
function live(settings: Settings, stop: (day: SchoolDay) => boolean): string {
	const log: LogEntry[] = []
	for (let day = START, n = 0; n < 200; day = nextSchoolDay(day), n++) {
		const today = dayOn(settings, log, day)
		if (stop(today)) return day
		for (const b of today.plan.blocks) log.push({ day, key: b.key, minutes: 1 })
	}
	throw new Error("It never got there.")
}

describe("math, two grades behind", () => {
	test("fact practice moves up from the starting grade and finishes at the child's grade", () => {
		const settings = behindInMath()
		const steps = levelTracks("g6", settings).find((t) => t.id === "math")!.steps
		const atStep = (n: number) =>
			mathNow(
				{
					settings,
					attempts: [],
					played: {},
					log: steps.slice(0, n).map((s) => ({ key: s.key, day: START, minutes: 5 })),
				},
				START,
			).level
		expect(atStep(0)).toBe("g4")
		expect(atStep(steps.findIndex((s) => s.unitId.startsWith("g5-")))).toBe("g5")
		expect(atStep(steps.length)).toBe("g6")
	})
	test("takes the units later grades stand on, in order, then all of the child's own grade", () => {
		const units = [
			...new Set(
				levelTracks("g6", behindInMath())
					.find((t) => t.id === "math")!
					.steps.map((s) => s.unitId),
			),
		]
		const below = units.filter((id) => !id.startsWith("g6-"))
		expect(below).toEqual(
			(["g4", "g5"] as const).flatMap((l) =>
				courseLevel(l)!
					.units.filter((u) => /-m\d/.test(u.id) && standsUnder(u))
					.map((u) => u.id),
			),
		)
		expect(below).toContain("g4-m03")
		// shapes, and the coordinate plane
		expect(below).not.toContain("g4-m13")
		expect(below).not.toContain("g5-m10")
		expect(units.filter((id) => id.startsWith("g6-"))).toHaveLength(
			courseLevel("g6")!.units.filter((u) => /-m\d/.test(u.id)).length,
		)
	})

	test("with a second lesson, reaches Grade 6 by the day it says, and the math mix waits until then", () => {
		const settings = behindInMath(true)
		const reached = (extra: boolean) =>
			Date.parse(
				gradeReached(
					{ settings: behindInMath(extra), attempts: [], played: {}, log: [] },
					"math",
					START,
				)!,
			)
		let mixes = 0
		const there = live(settings, (d) => {
			const next = stepsIn(d, "math")[0]
			if (next?.unitId.startsWith("g6-")) return true
			mixes += d.plan.blocks.filter((b) => b.key.startsWith("mix")).length
			return false
		})
		const days = (reached(true) - Date.parse(there)) / 86_400_000
		expect(days).toBeGreaterThan(-2)
		expect(days).toBeLessThan(8)
		expect(mixes).toBe(0)
		// one lesson a day takes most of a year
		const alone = (reached(false) - Date.parse(START)) / 86_400_000 / 7
		expect(alone).toBeGreaterThan(38)
		expect(alone).toBeLessThan(46)
	}, 30_000)

	test("a unit is passed over by its check, the same day, and its lessons don't come back", () => {
		const settings = behindInMath()
		const first = dayOn(settings, [], START)
		const [step] = stepsIn(first, "math")
		expect(step?.unitId).toBe("g4-m01")
		const checks = levelTracks("g6", settings)
			.find((t) => t.id === "math")!
			.steps.filter((s) => s.unitId === "g4-m01" && !s.lessonId)
		const log = checks.map((s): LogEntry => ({ day: START, key: s.key, minutes: 20 }))
		expect(stepsIn(dayOn(settings, log, START), "math")[0]?.unitId).toBe("g4-m03")
		const next = nextSchoolDay(START)
		expect(stepsIn(dayOn(settings, log, next), "math")[0]?.unitId).toBe("g4-m03")
	})

	test("every unit, for a parent who chooses that, and each way says its weeks", () => {
		const every = withCatchUp(withSubject(at("g6"), "math", "g4"), { math: "every" })
		const math = levelTracks("g6", every).find((t) => t.id === "math")!.steps
		for (const id of ["g4-m02", "g4-m13", "g5-m10"])
			expect(math.some((s) => s.unitId === id)).toBe(true)
		const family = { settings: every, attempts: [], played: {}, log: [] }
		expect(mathWays(family, START).map((w) => w.label)).toEqual([
			"Catch up faster: only the units Grade 6 is built on, about 42 weeks",
			"Every unit of Grades 4 and 5, about 61 weeks",
		])
	})

	test("a lesson names what the quick way left out before it, until that is done", () => {
		const lesson = courseLesson("g6-m10-l01")!
		const family = { settings: behindInMath(), attempts: [], played: {}, log: [] as LogEntry[] }
		const first = leftOutBefore(lesson, family)
		expect(first.length).toBeGreaterThan(0)
		expect(first.every((l) => /^g[45]-m/.test(l.id))).toBe(true)
		const log = first.flatMap((l) =>
			Array.from({ length: l.sessions ?? 1 }, (_, i) => ({
				day: START,
				key: `${l.id}:${i + 1}`,
				minutes: 1,
			})),
		)
		expect(leftOutBefore(lesson, { ...family, log })).toEqual([])
		// nothing for a family that isn't on the quick way
		const usual = withSubject(at("g6"), "math", "g4")
		expect(leftOutBefore(lesson, { ...family, settings: usual })).toEqual([])
	})

	test("a check ticked early in the child's own grade takes no lesson off the plan", () => {
		const settings = behindInMath()
		const math = levelTracks("g6", settings).find((t) => t.id === "math")!.steps
		// everything below Grade 6 is done, and so is the check of its first unit, but none of its lessons
		const log = math
			.filter((s) => !s.unitId.startsWith("g6-") || (s.unitId === "g6-m01" && !s.lessonId))
			.map((s): LogEntry => ({ day: START, key: s.key, minutes: 1 }))
		const next = dayOn(settings, log, nextSchoolDay(START))
		expect(stepsIn(next, "math")[0]?.key).toBe("g6-m01-l01:1")
	})

	test("later work does not open facts before the catch-up lessons that teach them", () => {
		const settings = withCatchUp(withSubject(at("g6"), "math", "g3"), { math: true })
		const log = [{ day: START, key: "g6-m01-l01:1", minutes: 40 }]
		const now = mathNow({ settings, attempts: [], played: {}, log }, nextSchoolDay(START))
		expect(now.level).toBe("g3")
		expect(openSets(now.level, {}, now.past)).toEqual([])
	})

	test("work already done in Grade 6 doesn't jump over the lower grades", () => {
		const log: LogEntry[] = [{ day: START, key: "g6-m01-l01:1", minutes: 40 }]
		const day = dayOn(behindInMath(), log, nextSchoolDay(START))
		expect(stepsIn(day, "math")[0]?.unitId).toBe("g4-m01")
	})
})

describe("reading words, in Grade 4", () => {
	const settings = withCatchUp(at("g4"), { reading: "g1" })

	test("a word lesson a day from Grade 1, beside Grade 4's English", () => {
		const tracks = levelTracks("g4", settings)
		const words = tracks.find((t) => t.id === "phonics")!
		expect([...new Set(words.steps.map((s) => s.unitId))]).toEqual([
			"g1-f01",
			"g1-f02",
			"g1-f03",
			"g2-f01",
			"g2-f02",
			"g2-f03",
			"g3-f01",
			"g4-f01",
		])
		const english = tracks.find((t) => t.id === "english")!
		expect(english.steps.every((s) => s.unitId.startsWith("g4-") && !/-f\d/.test(s.unitId))).toBe(
			true,
		)
		const day = dayOn(settings, [], START)
		expect(stepsIn(day, "phonics").map((s) => s.unitId)).toEqual(["g1-f01"])
		expect(day.plan.blocks.some((b) => b.key.startsWith("words"))).toBe(false)
		expect(day.plan.minutes).toBeLessThan(dayOn(at("g4"), [], START).plan.minutes + 20)
	})

	test("normal word work resumes the day after the last catch-up session", () => {
		const s = withCatchUp(at("g6"), { reading: "g5" })
		const steps = levelTracks("g6", s).find((t) => t.id === "phonics")!.steps
		const log = steps.map((step, i) => ({
			day: i === steps.length - 1 ? START : "2027-01-01",
			key: step.key,
			minutes: 10,
		}))
		const words = (day: string) => dayOn(s, log, day).plan.blocks.some((b) => b.key === "words:g6")
		expect(words(START)).toBe(false)
		expect(words(nextSchoolDay(START))).toBe(true)
	})
	test("the one-minute read follows the word lessons up, then goes back to their English", () => {
		const words = levelTracks("g4", settings).find((t) => t.id === "phonics")!.steps
		const read = (until: string) =>
			minuteReadLevel(
				{
					settings,
					attempts: [],
					played: {},
					log: words
						.slice(
							0,
							words.findIndex((s) => s.unitId === until),
						)
						.map((s) => ({ day: START, key: s.key, minutes: 1 })),
				},
				START,
			)
		expect(["g1-f01", "g2-f01", "g3-f01", "g4-f01"].map(read)).toEqual(["g1", "g2", "g3", "g4"])
	})

	test("the Grade 1 stories move on with the word lessons", () => {
		const words = levelTracks("g4", settings).find((t) => t.id === "phonics")!.steps
		const g1 = words.filter((s) => s.unitId.startsWith("g1-"))
		const after = (n: number) =>
			wordDaysDone(
				{
					settings,
					attempts: [],
					played: {},
					log: g1.slice(0, n).map((s) => ({ day: START, key: s.key, minutes: 1 })),
				},
				"g1",
			)
		expect([after(0), after(g1.length)]).toEqual([0, 180])
		const half = after(Math.floor(g1.length / 2))
		expect(half).toBeGreaterThan(80)
		expect(half).toBeLessThanOrEqual(90)
	})

	test("lower-grade lessons written for a grown-up to teach aren't left to the child", () => {
		const alone = (from: "g1" | "g4", level: "g3" | "g6") => {
			const math = withCatchUp(withSubject(at(level), "math", from), {
				math: true,
				extraMath: true,
			})
			const last = dayOn(math, [], "2027-01-05").plan.blocks.filter(
				(b) => b.kind === "step" && b.step.track === "math" && b.step.session === b.step.sessions,
			)
			expect(last.length).toBe(1)
			return onTheirOwn(level, last[0]!)
		}
		expect(alone("g1", "g3")).toBe(false)
		expect(alone("g4", "g6")).toBe(true)
		const words = withCatchUp(at("g5"), { reading: "g3" })
		const lastDays = dayOn(words, [], START).plan.blocks.flatMap((b) =>
			b.kind === "step" && b.track.id === "phonics"
				? [{ ...b, step: { ...b.step, session: 2, sessions: 2 } }]
				: [],
		)
		expect(lastDays.map((b) => onTheirOwn("g5", b))).toEqual([false])
	})

	test("a start picked by hand in their own grade doesn't hold back word or math lessons chosen since", () => {
		const words = withCatchUp(withSetup(DEFAULT_SETTINGS, { level: "g4", unitId: "g4-f01" }), {
			reading: "g1",
		})
		expect(stepsIn(dayOn(words, [], START), "phonics")[0]?.key).toBe("g1-f01-l01:1")
		const math = withCatchUp(
			withSubject(withSetup(DEFAULT_SETTINGS, { level: "g6", unitId: "g6-m03" }), "math", "g4"),
			{ math: true },
		)
		expect(stepsIn(dayOn(math, [], START), "math")[0]?.key).toBe("g4-m01-l01:1")
	})

	test("the reviews draw on both", () => {
		const ids = childLessons(settings).map((l) => l.id)
		expect(ids).toContain("g1-f01-l01")
		expect(ids.some((id) => id.startsWith("g4-r"))).toBe(true)
	})
})

describe("settings saved before catching up", () => {
	test("a subject in a lower grade keeps every unit of it, and the same day", () => {
		// as an older version of the app wrote them
		const old = {
			...at("g6"),
			setup: { done: true, age: 11, starts: {}, subjects: { math: "g4", english: "g5" } },
		} as Settings
		expect(setupOf(old).catchUp).toBeUndefined()
		const played = { "g4-m05-l01": { times: 1, last: START } }
		const week = schoolWeek({ settings: old, attempts: [], played, log: [] }, nextSchoolDay(START))
		expect(week[0]!.done.map((item) => item.path)).toContain("lesson/g4-m05-l01")
		const tracks = levelTracks("g6", old)
		expect(tracks.map((t) => [t.id, t.catchUp])).toEqual([
			["math", undefined],
			["english", undefined],
			["world", undefined],
		])
		const math = tracks[0]!.steps
		expect(math.every((s) => s.unitId.startsWith("g4-"))).toBe(true)
		expect(math.some((s) => s.unitId === "g4-m13")).toBe(true)
		// something done later in the grade still moves the plan on from there
		const log: LogEntry[] = [{ day: START, key: "g4-m05-l01:1", minutes: 30 }]
		expect(stepsIn(dayOn(old, log, nextSchoolDay(START)), "math")[0]?.key).toBe("g4-m05-l01:2")
	})
})

describe("what the starting check offers", () => {
	test("math is asked about from two grades back, words offered from one, and neither to a child who is there", () => {
		expect(catchUpFor("g6", "g6", { math: "g4-m01-l01" })).toEqual({ level: "g6", math: "g4" })
		expect(catchUpFor("g6", "g6", { math: "g5-m01-l01" })).toBeNull()
		expect(catchUpFor("g4", "g4", { phonics: "g1-f01-l01" })).toEqual({
			level: "g4",
			reading: "g1",
		})
		// math one grade back isn't asked about, and nothing is left out of it unasked
		expect(
			catchUpFor("g4", "g4", { phonics: "g1-f01-l01", math: "g3-m01-l01" })?.math,
		).toBeUndefined()
		expect(catchUpFor("g4", "g4", { math: "g5-m01-l01" })).toBeNull()
		// all of it two grades back: they still aim for their own grade
		expect(catchUpFor("g6", "g4", { math: "g4-m01-l01", language: "g4-w01-l01" })?.level).toBe("g6")
		// all of it one grade back: that grade, whole
		expect(catchUpFor("g4", "g3", { math: "g3-m01-l01", phonics: "g3-f01-l01" })).toBeNull()
	})

	test("is kept, and reading words no longer holds the rest of English back", () => {
		const strands = { phonics: "g1-f01-l01", language: "g4-w01-l01" }
		const choice = { level: "g4" as const, strands, placedOn: START }
		expect(setupOf(withSetup(at("g4"), choice)).subjects?.english).toBe("g1")
		const kept = setupOf(withSetup(at("g4"), { ...choice, catchUp: { reading: "g1" } }))
		expect(kept.subjects?.english).toBeUndefined()
		expect(kept.catchUp).toEqual({ reading: "g1" })
	})

	test("is off once math is back at the child's own grade", () => {
		expect(setupOf(withSubject(behindInMath(), "math", "g6")).catchUp).toBeUndefined()
	})
})
