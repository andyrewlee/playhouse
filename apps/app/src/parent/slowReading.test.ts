import { describe, expect, test } from "bun:test"
import { LEVEL_IDS, type LevelId } from "@playhouse/curriculum"
import { courseLevel } from "../course/data"
import { findLevel } from "../data"
import { emptyProgress, recordCheck, type Progress, type Status } from "../engine/progress"
import { readingIsSlow, SLOW_READING_HEADING } from "./slowReading"

/** The level's units with at least five word-reading items in their check, in order. */
const phonics = (level: LevelId) =>
	findLevel(level)!
		.units.map((unit) => ({
			unit,
			items: unit.assessment.filter((i) => i.standards.some((s) => s.startsWith("RF."))),
		}))
		.filter((u) => u.items.length >= 5)
		.sort((a, b) => a.unit.number - b.unit.number)

const answer = (p: Progress, level: LevelId, at: number, status: Status): Progress => {
	const { unit, items } = phonics(level)[at]!
	return items.reduce(
		(all, item) => recordCheck(all, { level, unit: unit.number, week: 0 }, item, status),
		p,
	)
}

describe("when reading is slow", () => {
	test('Kindergarten: two units in a row of "Not yet" say so, and one doesn\'t', () => {
		const one = answer(emptyProgress("k3"), "k3", 0, "not-yet")
		expect(readingIsSlow(one, "k3")).toBe(false)
		expect(readingIsSlow(answer(one, "k3", 1, "not-yet"), "k3")).toBe(true)
		expect(readingIsSlow(answer(one, "k3", 1, "emerging"), "k3")).toBe(false)
	})

	for (const level of ["g1", "g2", "g3", "g4", "g5"] as const)
		test(`${level}: one long check of "Not yet" is enough`, () => {
			expect(readingIsSlow(answer(emptyProgress(level), level, 0, "not-yet"), level)).toBe(true)
			expect(readingIsSlow(answer(emptyProgress(level), level, 0, "emerging"), level)).toBe(false)
		})

	for (const level of ["k3", "g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"] as const)
		test(`${level} has the guide it points to`, () => {
			expect(courseLevel(level)!.guide.map((s) => s.heading)).toContain(SLOW_READING_HEADING)
		})

	test("it goes away once a later unit goes well", () => {
		const two = answer(answer(emptyProgress("k3"), "k3", 0, "not-yet"), "k3", 1, "not-yet")
		expect(readingIsSlow(answer(two, "k3", 2, "got-it"), "k3")).toBe(false)
	})

	test("other levels never say it, and nor does an empty record", () => {
		for (const level of LEVEL_IDS) expect(readingIsSlow(emptyProgress(level), level)).toBe(false)
	})
})
