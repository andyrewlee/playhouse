import { expect, test } from "bun:test"
import { habitsOf, subjectOf } from "../src/year"
import { LEVEL_IDS } from "../src/levels"

const strandOf = () => undefined
const of = (key: string) => subjectOf({ day: "2026-12-14", key, minutes: 10 }, strandOf)

test("each habit of a day counts in the record toward the subject the day gives it", () => {
	for (const level of LEVEL_IDS)
		for (let weekday = 0; weekday < 5; weekday++)
			for (const { id, subject } of habitsOf(level, weekday, level, level, true))
				expect([level, id, of(id)]).toEqual([level, id, subject])
})

test("the year-end check in math counts as math, and the one in English as English", () => {
	expect(of("g3-ready-math:1")).toBe("math")
	expect(of("k3-ready-english:2")).toBe("english")
})
