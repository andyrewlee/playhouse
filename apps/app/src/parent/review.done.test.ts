import { expect, test } from "bun:test"
import { dayOf, practiceAttempt } from "../engine/mastery"
import { reviewedOn } from "./review"

test("a review is told from a lesson played the same day", () => {
	const now = new Date()
	const row = practiceAttempt({
		skill: "g1-m01-l01",
		standard: null,
		session: "s1",
		note: "",
		now,
	})
	const day = dayOf(now.toISOString())
	expect(reviewedOn([row], {}, day)).toBe(true)
	expect(reviewedOn([row], { "g1-m01-l01": { times: 1, last: day } }, day)).toBe(false)
	expect(reviewedOn([], {}, day)).toBe(false)
})
