import { describe, expect, test } from "bun:test"
import { changeDaysOff } from "@playhouse/curriculum"
import { mergeWork } from "../src/work"

const LAKE = { "2026-12-15": "Lake", "2026-12-16": "Lake" }
const merged = (there: object, here: object) =>
	mergeWork("settings", there, here) as { rate?: number; daysOff: object; daysOffAt: object }

describe("days off in two copies of a child's settings", () => {
	const trip = { rate: 1, ...changeDaysOff({}, Object.keys(LAKE), "Lake", 100) }

	test("a trip stays when a device sends settings that don't know of it", () => {
		const out = merged(trip, { rate: 0.7, daysOff: { "2026-12-21": "Visitors" } })
		expect(out.rate).toBe(0.7)
		expect(out.daysOff).toEqual({ ...LAKE, "2026-12-21": "Visitors" })
	})

	test("a day made a school day again stays one, whichever copy comes last", () => {
		// the device's clock is behind: it knew of the trip, so its word is still the later one
		const back = { rate: 1, ...changeDaysOff(trip, ["2026-12-16"], null, 50) }
		expect(merged(trip, back).daysOff).toEqual({ "2026-12-15": "Lake" })
		expect(merged(back, trip).daysOff).toEqual({ "2026-12-15": "Lake" })
		const again = { rate: 1, ...changeDaysOff(back, ["2026-12-16"], "Zoo", 60) }
		expect(merged(again, back).daysOff).toEqual({ "2026-12-15": "Lake", "2026-12-16": "Zoo" })
	})

	test("days kept before there were times can be taken off and stay off", () => {
		const back = changeDaysOff({ daysOff: LAKE }, ["2026-12-15"], null, 5)
		expect(merged({ daysOff: LAKE }, back).daysOff).toEqual({ "2026-12-16": "Lake" })
		expect(merged(back, { daysOff: LAKE }).daysOff).toEqual({ "2026-12-16": "Lake" })
	})

	test("joining twice changes nothing, and settings without days off are left as they are", () => {
		const here = { rate: 2, daysOff: {} }
		const once = merged(trip, here)
		expect(merged(once, once)).toEqual(once)
		expect(merged(trip, once)).toEqual(once)
		expect(merged({ rate: 1 }, here)).toEqual(here as never)
	})
})
