import { describe, expect, test } from "bun:test"
import { changeDaysOff, stampSettings } from "@playhouse/curriculum"
import { mergeWork } from "../src/work"

type Kept = Record<string, unknown> & { readonly daysOff?: object; readonly setup?: any }
const merged = (there: object, here: object) => mergeWork("settings", there, here) as Kept
const LAKE = { "2026-12-15": "Lake", "2026-12-16": "Lake" }

describe("two copies of a child's settings", () => {
	const start: Kept = { rate: 1, timers: true, daysOff: {}, setup: { done: true, starts: {} } }
	const agent = stampSettings(
		start,
		{
			...start,
			timers: false,
			daysOff: LAKE,
			setup: { ...start.setup, subjects: { english: "g5" } },
		},
		100,
	)

	test("what an agent changed stays when a device sends settings that don't know of it", () => {
		const device = stampSettings(
			start,
			{
				...start,
				rate: 0.7,
				setup: { done: true, starts: { g4: "g4-m02" }, subjects: { math: "g3" } },
			},
			200,
		)
		for (const out of [merged(agent, device), merged(device, agent)]) {
			expect(out).toMatchObject({ rate: 0.7, timers: false, daysOff: LAKE })
			expect(out.setup).toEqual({
				done: true,
				starts: { g4: "g4-m02" },
				subjects: { english: "g5", math: "g3" },
			})
		}
		// a device from before there were times
		expect(merged(agent, { ...start, rate: 2 })).toMatchObject({ rate: 2, timers: false })
	})

	test("the later change wins, whichever copy comes last and whatever the clocks say", () => {
		// this device's clock is behind, but it knew of the agent's change
		const back = stampSettings(agent, { ...agent, timers: true, setup: start.setup }, 50)
		for (const out of [merged(agent, back), merged(back, agent)]) {
			expect(out.timers).toBe(true)
			expect(out.setup.subjects).toBeUndefined()
			expect(out.daysOff).toEqual(LAKE)
		}
	})

	test("days off are kept day by day, those from before there were times too", () => {
		const old = { daysOff: LAKE, daysOffAt: { "2026-12-15": 10 } }
		const back = stampSettings(old, { daysOff: changeDaysOff(old, ["2026-12-15"], null) }, 5)
		for (const out of [merged(old, back), merged(back, old)])
			expect(out.daysOff).toEqual({ "2026-12-16": "Lake" })
		expect(merged(old, { daysOff: { "2026-12-21": "Visitors" } }).daysOff).toEqual({
			...LAKE,
			"2026-12-21": "Visitors",
		})
	})

	test("joining twice changes nothing, and what didn't change is left as it is", () => {
		const here = { rate: 2, daysOff: {} }
		const once = merged(agent, here)
		expect(merged(once, once)).toBe(once)
		expect(merged(agent, once)).toBe(once)
		expect(merged({ rate: 1 }, here)).toBe(here)
		expect(stampSettings(start, { ...start }, 9)).toEqual(start)
	})
})

describe("milestones after a check correction", () => {
	const notes = (date: string, hour: string, status: string) => ({
		entries: [
			{
				source: "check:x",
				date,
				at: date + "T" + hour + ":00:00.000Z",
				status,
				milestones: ["count"],
			},
		],
		checks: { x: status },
		milestones: { count: status, unrelated: "got-it" },
	})
	const early = notes("2026-11-30", "09", "got-it")
	const later = notes("2026-11-30", "10", "not-yet")

	test("an old tablet cannot bring back a corrected same-day rating", () => {
		for (const result of [
			mergeWork("progress", early, later),
			mergeWork("progress", later, early),
		]) {
			expect(result).toEqual(later)
			expect(mergeWork("progress", result, early)).toEqual(later)
		}
	})

	test("a retained success on a prior day still counts", () => {
		const prior = notes("2026-11-29", "08", "got-it")
		const result = mergeWork("progress", mergeWork("progress", prior, early), later)
		expect(result).toMatchObject({ milestones: { count: "got-it" }, checks: { x: "not-yet" } })
	})

	test("a newer rating wins between two incomplete attempts", () => {
		const partial = notes("2026-11-30", "09", "emerging")
		expect(mergeWork("progress", later, partial)).toEqual(later)
	})
})
