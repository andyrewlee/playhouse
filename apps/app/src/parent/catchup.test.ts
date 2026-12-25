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
import { courseLevel } from "../course/data"
import { DEFAULT_SETTINGS, type Settings } from "../engine/settings"
import { catchUpFor, setupOf, withCatchUp, withSetup, withSubject } from "../state/setup"
import { childLessons, gradeReached, levelTracks, schoolDay } from "./year"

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
	test("math from two grades back, words from one, and nothing for a child who isn't behind", () => {
		expect(catchUpFor("g6", "g6", { math: "g4-m01-l01" })).toEqual({
			level: "g6",
			catchUp: { math: true },
		})
		expect(catchUpFor("g6", "g6", { math: "g5-m01-l01" })).toBeNull()
		expect(catchUpFor("g4", "g4", { phonics: "g1-f01-l01" })?.catchUp).toEqual({ reading: "g1" })
		expect(catchUpFor("g4", "g4", { math: "g5-m01-l01" })).toBeNull()
		// all of it two grades back: they still aim for their own grade
		expect(catchUpFor("g6", "g4", { math: "g4-m01-l01", language: "g4-w01-l01" })?.level).toBe("g6")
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
