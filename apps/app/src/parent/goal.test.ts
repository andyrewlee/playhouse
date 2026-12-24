import { describe, expect, test } from "bun:test"
import { addDays, parentAttempt, type Attempt } from "../engine/mastery"
import { goalText, mondayOf, practiceDays, toggleHoliday, weekGoal } from "./goal"

const at = (day: string, hour = 10): Attempt =>
	parentAttempt({ skill: "x", standard: null, mark: "own", now: new Date(`${day}T${hour}:00:00`) })

// Monday 7 December 2026 to Sunday 13 December.
const MON = "2026-12-07"

describe("the weekly practice goal", () => {
	test("weeks run Monday to Sunday", () => {
		expect(mondayOf("2026-12-07")).toBe(MON)
		expect(mondayOf("2026-12-10")).toBe(MON)
		expect(mondayOf("2026-12-13")).toBe(MON)
		expect(mondayOf("2026-12-14")).toBe("2026-12-14")
	})

	test("a practice day is any day with something logged or a lesson played, counted once", () => {
		const log = [
			at("2026-12-06"),
			at("2026-12-07"),
			at("2026-12-07", 15),
			at("2026-12-09"),
			at("2026-12-14"),
		]
		const played = { a: { times: 1, last: "2026-12-11" }, b: { times: 2, last: "2026-12-01" } }
		expect(practiceDays(log, played, MON)).toEqual(["2026-12-07", "2026-12-09", "2026-12-11"])
	})

	test("counts toward the goal the parent picked, or nothing when it is off", () => {
		const log = [at("2026-12-07"), at("2026-12-08")]
		expect(weekGoal({ weeklyGoal: 0, holidayWeeks: [] }, log, {}, "2026-12-08")).toBeNull()
		const g = weekGoal({ weeklyGoal: 4, holidayWeeks: [] }, log, {}, "2026-12-08")!
		expect(g).toMatchObject({
			monday: MON,
			target: 4,
			done: 2,
			met: false,
			holiday: false,
			daysLeft: 5,
		})
		expect(goalText(g)).toBe(
			"2 of 4 practice days this week. A few minutes counts, on screen or off.",
		)
		const met = weekGoal({ weeklyGoal: 2, holidayWeeks: [] }, log, {}, "2026-12-08")!
		expect(goalText(met)).toContain("You reached your goal")
	})

	test("no catching up and no pressure late in the week", () => {
		const g = weekGoal({ weeklyGoal: 5, holidayWeeks: [] }, [at("2026-12-07")], {}, "2026-12-12")!
		expect(goalText(g)).toContain("No catching up needed")
	})

	test("a holiday week doesn't count", () => {
		const weeks = toggleHoliday([], MON)
		expect(weeks).toEqual([MON])
		const g = weekGoal({ weeklyGoal: 4, holidayWeeks: weeks }, [], {}, "2026-12-09")!
		expect(g.holiday).toBe(true)
		expect(goalText(g)).toBe("This week is a holiday, so it doesn't count. Enjoy the break.")
		expect(toggleHoliday(weeks, MON)).toEqual([])
	})

	test("words for the grown-up only: no streaks, points or em dashes", () => {
		const texts = [0, 1, 4].map((n) =>
			goalText(
				weekGoal(
					{ weeklyGoal: 4, holidayWeeks: [] },
					Array.from({ length: n }, (_, i) => at(addDays(MON, i))),
					{},
					"2026-12-09",
				)!,
			),
		)
		for (const t of texts) expect(t).not.toMatch(/streak|point|—|behind/i)
	})
})
