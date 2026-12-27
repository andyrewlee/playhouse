/**
 * Families who don't begin in September at lesson 1, from the starting check on: out of school in January, two
 * years behind in one subject, a reader well ahead, back after five weeks away, and four days a week.
 */
import { describe, expect, test } from "bun:test"
import {
	nextSchoolDay,
	startsFrom,
	weekdayOf,
	weeksLeft,
	type LevelId,
	type LogEntry,
	type PlacementStrand,
} from "@playhouse/curriculum"
import { courseLesson } from "../course/data"
import { DEFAULT_SETTINGS, type Settings } from "../engine/settings"
import { strandLine } from "../islands/setup/SetupPage"
import { setupOf, withSetup, withSubject } from "../state/setup"
import { nextItem, suggestPlacement, type Given } from "./placement"
import { compareLevels } from "./strands"
import { childLessons, levelTracks, mathToGoOn, schoolDay } from "./year"

const LEVEL = /^[a-z]\d/

/** The starting check, for a child who has each strand whole up to a level. */
function check(usual: LevelId, has: Record<PlacementStrand, LevelId>) {
	const given: Given[] = []
	for (let item = nextItem(given, usual); item; item = nextItem(given, usual)) {
		const at = LEVEL.exec(item.lessonId)![0] as LevelId
		given.push({
			itemId: item.id,
			answer: compareLevels(at, has[item.strand]) <= 0 ? "easily" : "not-yet",
		})
	}
	return suggestPlacement(given, usual)
}
const placed = (usual: LevelId, has: Record<PlacementStrand, LevelId>, day: string) => {
	const result = check(usual, has)
	const settings = withSetup(DEFAULT_SETTINGS, { ...result, placedOn: day })
	const english = setupOf(settings).subjects?.english
	const line = (strand: PlacementStrand) =>
		strandLine(
			result.results.find((r) => r.strand === strand)!,
			result.level,
			english,
		)
	return { settings, line }
}

/** Every list done, on the days the family has school. */
function live(
	settings: Settings,
	from: string,
	to: string,
	at: (day: string) => boolean = () => true,
	log: LogEntry[] = [],
) {
	const days: { day: string; keys: string[]; minutes: number }[] = []
	for (let day = from; day <= to; day = nextSchoolDay(day)) {
		if (!at(day)) continue
		const { plan } = schoolDay({ settings, attempts: [], played: {}, log: [...log] }, day)
		const keys = plan.blocks.map((b) => b.key)
		days.push({ day, keys, minutes: plan.minutes })
		log.push(...keys.map((key) => ({ day, key, minutes: 10 })))
	}
	return { days, log }
}
const lessonsOf = (keys: readonly string[]) => keys.filter((k) => courseLesson(k.split(":")[0]!))
const weekly = (days: readonly { keys: string[] }[], kind: string) =>
	days.filter((d) => d.keys.some((k) => k.startsWith(kind))).length

describe("out of school in January, in Grade 3", () => {
	const settings = withSetup(DEFAULT_SETTINGS, {
		level: "g3",
		age: 8,
		unitId: "g3-m06",
		from: startsFrom(levelTracks("g3"), "g3-m06"),
	})

	test("every subject starts as far into the year as the math unit they had reached", () => {
		const { days } = live(settings, "2027-01-11", "2027-01-22")
		expect(days[0]!.keys).toContain("g3-m06-l01:1")
		const tracks = levelTracks("g3", settings)
		for (const id of ["english", "world"] as const) {
			const { steps } = tracks.find((t) => t.id === id)!
			const at = steps.findIndex((s) => days[0]!.keys.includes(s.key)) / steps.length
			expect(at).toBeGreaterThan(0.4)
			expect(at).toBeLessThan(0.6)
			if (id === "world") expect(steps.find((s) => days[0]!.keys.includes(s.key))!.session).toBe(1)
		}
	})

	test("the year ends about when a school's does, and says so", () => {
		const math = levelTracks("g3", settings).find((t) => t.id === "math")!
		const from = setupOf(settings).from!.math
		expect(weeksLeft(math, new Set(), 5, from)).toBeLessThan(20)
		expect(weeksLeft(math, new Set(), 5)).toBeGreaterThan(30)
		expect(weeksLeft(math, new Set(), 3)).toBeGreaterThan(weeksLeft(math, new Set(), 4))
	})

	test("the first unit moves nothing", () => {
		expect(startsFrom(levelTracks("g3"), "g3-m01")).toEqual({})
	})
})

describe("in Grade 6, two years behind in math", () => {
	const has = { math: "g3", phonics: "g5", language: "g5" } as const
	const { settings, line } = placed("g6", has, "2026-09-07")

	test("math comes from Grade 4 and the rest from Grade 6, in a day no longer than another's", () => {
		const { days } = live(settings, "2026-09-07", "2026-09-18")
		expect(lessonsOf(days[0]!.keys)).toEqual(["g4-m01-l01:1", "g6-r01-l01:1", "g6-s01-l01:1"])
		const usual = live(withSetup(DEFAULT_SETTINGS, { level: "g6" }), "2026-09-07", "2026-09-07")
		expect(days[0]!.minutes).toBeLessThanOrEqual(usual.days[0]!.minutes)
		expect(line("math")).toContain("math comes from there")
	})

	test("the reviews are of the math they do, not of Grade 6's", () => {
		const math = childLessons(settings).filter((l) => l.strand === "math")
		expect(new Set(math.map((l) => l.level))).toEqual(new Set(["g4"]))
	})
})

describe("in Grade 1, reading at Grade 3", () => {
	test("English comes from Grade 3, is reviewed from there, and the check says so", () => {
		const has = { math: "k3", phonics: "g2", language: "g2" } as const
		const { settings, line } = placed("g1", has, "2026-09-07")
		const { days } = live(settings, "2026-09-07", "2026-09-07")
		expect(lessonsOf(days[0]!.keys).map((k) => k.slice(0, 4))).toEqual(["g1-m", "g3-r", "g1-s"])
		expect(line("phonics")).toContain("reading and writing come from there")
		expect(line("language")).toContain("reading and writing come from there")
		expect(childLessons(settings).some((l) => /^g1-[frwl]/.test(l.id))).toBe(false)
	})

	test("one who reads the words but not yet the stories isn't taught the words again", () => {
		const has = { math: "k3", phonics: "g2", language: "k3" } as const
		const { settings, line } = placed("g1", has, "2026-09-07")
		const { days } = live(settings, "2026-09-07", "2026-12-18")
		expect(days.flatMap((d) => d.keys).filter((k) => k.startsWith("g1-f"))).toEqual([])
		expect(line("phonics")).toContain("Grade 1 word lessons come last")
	})
})

describe("in Pre-K 4, counting like a first grader", () => {
	const has = { math: "k3", phonics: "k1", language: "k1" } as const
	const { settings, line } = placed("k2", has, "2026-09-07")
	const mathOf = (keys: readonly string[]) =>
		lessonsOf(keys).filter((k) => courseLesson(k.split(":")[0]!)?.strand === "math")

	test("math comes from Grade 1, most days, beside Pre-K 4's letters, and the check says so", () => {
		expect(settings.current.level).toBe("k2")
		expect(line("math")).toContain("math comes from there")
		const { days } = live(settings, "2026-09-07", "2026-12-18")
		const math = mathOf(days.flatMap((d) => d.keys))
		expect(math[0]).toBe("g1-m01-l01:1")
		expect(math.filter((k) => !k.startsWith("g1-m"))).toEqual([])
		expect(days.filter((d) => mathOf(d.keys).length > 0).length / days.length).toBeGreaterThan(0.5)
		expect(days.flatMap((d) => d.keys).filter((k) => /^k2-u\d+-l/.test(k)).length).toBeGreaterThan(
			40,
		)
		// a four-year-old's day stays short, with no drill on a day without a math lesson
		expect(days.flatMap((d) => d.keys)).not.toContain("practice:math")
		const usual = live(withSetup(DEFAULT_SETTINGS, { level: "k2" }), "2026-09-07", "2026-12-18")
		const mean = (list: typeof days) => list.reduce((n, d) => n + d.minutes, 0) / list.length
		expect(mean(days) - mean(usual.days)).toBeLessThan(20)
	})

	test("a family placed before math could stand apart is offered it", () => {
		const old = { ...settings, setup: { ...setupOf(settings), subjects: {} } } as Settings
		const family = { settings: old, attempts: [], played: {}, log: [] }
		expect(mathToGoOn(family, "2026-09-07")).toBe("g1")
		expect(mathToGoOn({ ...family, settings }, "2026-09-07")).toBeUndefined()
	})

	test("when this year's math is all done the next grade's is offered, and not before", () => {
		for (const [own, next] of [
			["k1", "k2"],
			["k2", "k3"],
		] as const) {
			const mine = withSetup(DEFAULT_SETTINGS, { level: own })
			const all = levelTracks(own, mine)
				.flatMap((t) => t.steps)
				.filter((s) => s.lessonId && courseLesson(s.lessonId)?.strand === "math")
				.map((s) => ({ day: "2026-09-07", key: s.key, minutes: 10 }))
			const family = { settings: mine, attempts: [], played: {}, log: all.slice(1) }
			expect(mathToGoOn(family, "2026-09-08")).toBeUndefined()
			expect(mathToGoOn({ ...family, log: all }, "2026-09-08")).toBe(next)
			const { days } = live(withSubject(mine, "math", next), "2026-09-08", "2026-09-18")
			const math = mathOf(days.flatMap((d) => d.keys))
			expect(math.length).toBeGreaterThan(3)
			expect(math.filter((k) => !k.startsWith(next))).toEqual([])
		}
	})
})

describe("back after five weeks away", () => {
	test("the list goes on where it stopped, no longer than before", () => {
		const settings = withSetup(DEFAULT_SETTINGS, { level: "g2", age: 7 })
		const { log, days: before } = live(settings, "2026-09-07", "2026-10-30")
		const next = schoolDay({ settings, attempts: [], played: {}, log }, "2026-11-02").plan
		const back = schoolDay({ settings, attempts: [], played: {}, log }, "2026-12-07").plan
		expect(back.blocks.filter((b) => b.kind === "step").map((b) => b.key)).toEqual(
			next.blocks.filter((b) => b.kind === "step").map((b) => b.key),
		)
		expect(back.minutes).toBeLessThanOrEqual(Math.max(...before.map((d) => d.minutes)))
	})
})

describe("four days a week", () => {
	const settings = withSetup(DEFAULT_SETTINGS, { level: "g3", age: 8 })
	const four = (off: number) =>
		live(settings, "2026-09-07", "2026-10-30", (d) => weekdayOf(d) !== off).days

	test("whichever day is off, the week keeps its math, English, math mix and book talk", () => {
		for (const off of [0, 1, 2, 3, 4]) {
			const days = four(off)
			for (const subject of ["g3-m", "g3-[rwlf]"])
				expect(
					days.flatMap((d) => d.keys).filter((k) => new RegExp(`^${subject}`).test(k)).length,
				).toBeGreaterThanOrEqual(8 * 4 - 1)
			// with Friday off the first mix comes on the second Monday
			expect(weekly(days, "mix:")).toBeGreaterThanOrEqual(7)
			expect(weekly(days, "book:")).toBe(8)
		}
	})

	test("all ten three-day calendars keep book talks and math mixes as lessons permit", () => {
		for (let a = 0; a < 3; a++)
			for (let b = a + 1; b < 4; b++)
				for (let c = b + 1; c < 5; c++) {
					const on = [a, b, c]
					const { days } = live(settings, "2026-09-07", "2026-11-13", (d) =>
						on.includes(weekdayOf(d)),
					)
					expect(weekly(days, "mix:"), String(on)).toBeGreaterThanOrEqual(6)
					expect(weekly(days, "book:"), String(on)).toBeGreaterThanOrEqual(9)
					expect(weekly(days, "book:"), String(on)).toBeLessThanOrEqual(10)
				}
	})
	test("a five-day week is as it was: one mix, one book talk, a practice day on Friday", () => {
		const { days } = live(settings, "2026-09-07", "2026-10-30")
		expect([weekly(days, "mix:"), weekly(days, "book:")]).toEqual([8, 8])
		for (const d of days.filter((x) => weekdayOf(x.day) === 4))
			expect(d.keys.some((k) => k.startsWith("g3-m"))).toBe(false)
	})

	test("a week with a day or two of school in it is not made up", () => {
		const log = [{ day: "2026-09-07", key: "g3-m01-l01:1", minutes: 30 }]
		const keys = live(settings, "2026-09-14", "2026-09-14", undefined, log).days[0]!.keys
		expect(weekly([{ keys }], "mix:")).toBe(0)
	})
})
