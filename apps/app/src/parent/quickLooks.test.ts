import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import type { LevelId, LogEntry } from "@playhouse/curriculum"
import { courseLevel } from "../course/data"
import { NORMS } from "../engine/fluency"
import { emptyProgress, recordCheck, type Progress, type Status } from "../engine/progress"
import { DEFAULT_SETTINGS } from "../engine/settings"
import { sectionId } from "../islands/course/parts"
import { withCatchUp, withSetup, withSubject } from "../state/setup"
import {
	lookCheck,
	lookOf,
	LOOKS,
	LOOKS_HEADING,
	looksUp,
	lookStatus,
	lowLook,
	skipLooks,
} from "./quickLooks"
import { SLOW_MATH_HEADING } from "./slowReading"
import { levelTracks, reachedBefore } from "./year"

const LEVELS = ["k3", "g1", "g2"] as const
const TODAY = "2026-12-16"
const YESTERDAY = "2026-12-15"

const mark = (p: Progress, id: string, status: Status, day = YESTERDAY): Progress => {
	const { place, item } = lookCheck(lookOf(id)!)
	return recordCheck(p, place, item, status, day)
}

/** The first `n` steps of a track, done yesterday. */
const did = (level: LevelId, track: string, n: number, day = YESTERDAY): LogEntry[] =>
	levelTracks(level)
		.find((t) => t.id === track)!
		.steps.slice(0, n)
		.map((s) => ({ day, key: s.key, minutes: 10 }))

const up = (
	level: LevelId,
	log: LogEntry[],
	progress = emptyProgress(level),
	settings = withSetup(DEFAULT_SETTINGS, { level }),
) =>
	looksUp(
		reachedBefore({ settings, attempts: [], played: {}, log }, levelTracks(level, settings), TODAY),
		{ progress, settings },
		TODAY,
	).map((l) => l.id)

/** Steps up to and with a unit's check. */
const through = (level: LevelId, track: string, unit: string) =>
	levelTracks(level)
		.find((t) => t.id === track)!
		.steps.findIndex((s) => s.key === `${unit}:check`) + 1

describe("when a look comes up", () => {
	for (const level of LEVELS)
		test(`${level}: the fall look comes in week 1, after the first day, and goes by week 5`, () => {
			const fall = [`${level}-look-fall-reading`, `${level}-look-fall-math`]
			expect(up(level, [])).toEqual([])
			expect(up(level, did(level, "math", 1, TODAY))).toEqual([])
			expect(up(level, did(level, "math", 1))).toEqual(fall)
			const english = level === "k3" ? "phonics" : "english"
			expect(up(level, [...did(level, "math", 16), ...did(level, english, 16)])).toEqual([])
		})

	for (const look of LOOKS.filter((l) => l.season !== "fall"))
		test(`${look.id}: the day after its unit check, for three weeks`, () => {
			const track = levelTracks(look.level).find((t) =>
				t.steps.some((s) => s.unitId === look.unitId),
			)!
			const n = through(look.level, track.id, look.unitId)
			expect(n).toBeGreaterThan(0)
			const at = (steps: number) => up(look.level, did(look.level, track.id, steps))
			expect(at(n - 1)).not.toContain(look.id)
			expect(at(n)).toContain(look.id)
			const after = n + 3 * track.perWeek
			if (after < track.steps.length) expect(at(after)).not.toContain(look.id)
		})

	test("later math work leaves the fall check available in the current catch-up grade", () => {
		const settings = withCatchUp(
			withSubject(withSetup(DEFAULT_SETTINGS, { level: "g6" }), "math", "g1"),
			{ math: true },
		)
		const log = [...did("g1", "math", 1), ...did("g6", "math", 1)]
		expect(up("g6", log, emptyProgress("g6"), settings)).toContain("g1-look-fall-math")
	})

	test("a combined track introduces each grade's fall checks as the child reaches it", () => {
		const settings = withCatchUp(
			withSubject(withSetup(DEFAULT_SETTINGS, { level: "g6" }), "math", "k3"),
			{ math: "every", reading: "k3" },
		)
		const tracks = levelTracks("g6", settings).filter((t) => t.catchUp)
		expect(tracks).toHaveLength(2)
		for (const level of LEVELS) {
			const reached = tracks.map((track) => ({
				track,
				begun: true,
				position: track.steps.findIndex((s) => s.unitId.startsWith(level + "-")) + 1,
			}))
			expect(
				looksUp(reached, { settings, progress: emptyProgress("g6") }, TODAY).map((l) => l.id),
			).toEqual([`${level}-look-fall-reading`, `${level}-look-fall-math`])
		}
	})
	test("a missed look never waits behind the next one", () => {
		for (const level of LEVELS)
			for (const track of levelTracks(level))
				for (let n = 1; n <= track.steps.length; n += 3)
					expect(
						up(level, did(level, track.id, n)).filter((id) =>
							track.steps.some((s) => s.unitId === lookOf(id)!.unitId),
						).length,
					).toBeLessThanOrEqual(1)
	})

	test("it goes once the year is done, when it is skipped, and the day after it is marked", () => {
		const all = levelTracks("k3").flatMap((t) => did("k3", t.id, t.steps.length))
		expect(up("k3", all)).toEqual([])
		const log = did("g1", "math", 1)
		const settings = skipLooks(withSetup(DEFAULT_SETTINGS, { level: "g1" }), [
			"g1-look-fall-reading",
		])
		expect(up("g1", log, emptyProgress("g1"), settings)).toEqual(["g1-look-fall-math"])
		const id = "g1-look-fall-math"
		expect(up("g1", log, mark(emptyProgress("g1"), id, "got-it", TODAY))).toContain(id)
		expect(up("g1", log, mark(emptyProgress("g1"), id, "got-it"))).not.toContain(id)
	})

	test("each subject's look is of the grade the child does it in", () => {
		const settings = withSubject(withSetup(DEFAULT_SETTINGS, { level: "g3" }), "english", "g2")
		const log = did("g3", "world", 1)
		expect(up("g3", log, emptyProgress("g3"), settings)).toEqual(["g2-look-fall-reading"])
	})

	test("Grade 3 and Pre-K have none", () => {
		expect(up("g3", did("g3", "math", 1))).toEqual([])
		expect(up("k2", did("k2", "lessons", 1))).toEqual([])
	})
})

describe("what a look says", () => {
	test("one low look is enough, and a better one later clears it", () => {
		const fall = mark(emptyProgress("g1"), "g1-look-fall-math", "not-yet")
		expect(lowLook(fall, "g1", "math")).toMatchObject({ look: { season: "fall" }, again: false })
		expect(lowLook(fall, "g1", "reading")).toBeUndefined()
		const winter = mark(fall, "g1-look-winter-math", "not-yet")
		expect(lowLook(winter, "g1", "math")).toMatchObject({ look: { season: "winter" }, again: true })
		expect(lowLook(mark(winter, "g1-look-winter-math", "emerging"), "g1", "math")).toBeUndefined()
	})

	test("Kindergarten's one answer on the unit check counts for both, but a low one leaves numbers open", () => {
		const unit = courseLevel("k3")!.units.find((u) => u.id === "k3-f05")!
		const item = { id: "k3-f05-check-look", prompt: "", lookFor: "", ifNotYet: "", standards: [] }
		const seen = (status: Status) =>
			recordCheck(emptyProgress("k3"), { level: "k3", unit: unit.number, week: 0 }, item, status)
		const [reading, math] = ["reading", "math"].map((p) => lookOf(`k3-look-winter-${p}`)!)
		expect(lookStatus(seen("got-it"), math!)).toBe("got-it")
		expect(lookStatus(seen("not-yet"), reading!)).toBe("not-yet")
		expect(lookStatus(seen("not-yet"), math!)).toBeUndefined()
	})
})

describe("what the card points to", () => {
	for (const level of LEVELS)
		test(`${level} has the lists, the math guide and the looks on its unit checks`, () => {
			const headings = courseLevel(level)!.guide.map((s) => s.heading)
			expect(headings).toContain(LOOKS_HEADING)
			expect(headings).toContain(SLOW_MATH_HEADING)
			expect(sectionId(LOOKS_HEADING)).toBe("quick-looks")
			expect(sectionId(SLOW_MATH_HEADING)).toBe("slow-math")
			for (const look of LOOKS.filter((l) => l.level === level && l.season !== "fall"))
				if (level !== "k3" || look.part === "reading") {
					const unit = courseLevel(level)!.units.find((u) => u.id === look.unitId)!
					expect(unit.checks.map((i) => i.id)).toContain(`${look.unitId}-check-look`)
				}
		})

	test("the page's typical words a minute are the ones the one-minute read gives", () => {
		const page = (level: string) =>
			[
				...readFileSync(
					new URL(`../../../../content/${level}/quick-looks.md`, import.meta.url),
					"utf8",
				).matchAll(/typical is about (\d+)/g),
			].map((m) => Number(m[1]))
		const middle = (grade: number) =>
			(["fall", "winter", "spring"] as const).flatMap((s) => NORMS[grade]?.[s]?.[0] ?? [])
		expect(page("g1")).toEqual(middle(1))
		expect(page("g2")).toEqual(middle(2))
	})
})
