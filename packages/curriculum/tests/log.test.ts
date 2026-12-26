import { describe, expect, test } from "bun:test"
import { againKey, cleanLog, isDay, counting, mergeLogs, ticked, toggled } from "../src/log"

const a = { day: "2026-09-08", key: "g3-m01-l01:1", minutes: 30 }
const b = { day: "2026-09-07", key: "read-aloud", minutes: 20 }

describe("the school log", () => {
	test("an eleven-year record with extra activities keeps its earliest days when two devices merge", () => {
		const history = Array.from({ length: 1980 * 11 }, (_, i) => ({
			day: new Date(Date.UTC(2026, 8, 1 + Math.floor(i / 11) * 2)).toISOString().slice(0, 10),
			key: `other:${i % 11}`,
			minutes: 15,
		}))
		const joined = mergeLogs(history.slice(0, 12000), history.slice(11000))
		expect(joined).toHaveLength(history.length)
		expect(joined[0]).toEqual(history[0])
		expect(joined.at(-1)).toEqual(history.at(-1))
	})
	test("a tick goes on, comes off and goes on again", () => {
		const on = toggled([], a, "2026-09-08T10:00:00Z")
		expect(ticked(on)).toEqual([{ ...a, at: "2026-09-08T10:00:00Z" }])
		const off = toggled(on, a, "2026-09-08T10:01:00Z")
		expect(ticked(off)).toEqual([])
		expect(ticked(toggled(off, a, "2026-09-08T10:02:00Z"))).toHaveLength(1)
	})
	test("a tick made by a clock that is ahead still comes off, and goes on again", () => {
		const on = toggled([], a, "2026-09-08T10:10:00.000Z")
		const off = toggled(on, a, "2026-09-08T10:00:00.000Z")
		expect(ticked(off)).toEqual([])
		expect(ticked(mergeLogs(on, off))).toEqual([])
		expect(ticked(toggled(off, a, "2026-09-08T10:01:00.000Z"))).toHaveLength(1)
	})
	test("a lesson done after a note to do it again counts, though the note's clock was ahead", () => {
		const note = { day: a.day, key: againKey("g3-m01-l01"), minutes: 0 }
		const noted = toggled([], note, "2026-09-08T10:10:00.000Z")
		const done = toggled(noted, a, "2026-09-08T10:05:00.000Z")
		expect(counting(done).some((e) => e.key === a.key)).toBe(true)
	})
	test("two copies keep what either has, once each, oldest first", () => {
		expect(mergeLogs([a], [b, a])).toEqual([b, a])
	})
	test("a tick taken off on one device is not brought back by the other, whichever comes first", () => {
		const on = toggled([b], a, "2026-09-08T10:00:00Z")
		const off = toggled(on, a, "2026-09-08T10:01:00Z")
		expect(ticked(mergeLogs(on, off))).toEqual([b])
		expect(ticked(mergeLogs(off, on))).toEqual([b])
	})
	test("a calendar date cannot roll into another month", () => {
		expect(isDay("2028-02-29")).toBe(true)
		for (const day of ["2027-02-29", "2028-02-30", "2026-04-31", "2026-13-01", "2026-12-00"]) {
			expect(isDay(day)).toBe(false)
			expect(cleanLog([{ ...a, day }])).toEqual([])
		}
	})
	test("what can't be read is left out", () => {
		expect(cleanLog("no")).toEqual([])
		expect(
			cleanLog([
				null,
				{ day: "soon", key: "x" },
				{ day: "2026-13-45", key: "x" },
				{ day: a.day },
				a,
			]),
		).toEqual([a])
		expect(
			cleanLog([
				{ ...a, minutes: 99999 },
				{ ...b, minutes: "5" },
			]),
		).toEqual([
			{ ...b, minutes: 0 },
			{ ...a, minutes: 960 },
		])
	})
})
