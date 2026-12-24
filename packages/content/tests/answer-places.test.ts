/**
 * The right answer isn't in one favorite place. The player shows choices in the order they are written,
 * so a child who always taps the first one would otherwise look as if they knew.
 */
import { describe, expect, test } from "bun:test"
import { GRADES, screensOf } from "./answer-places"

describe("where the right answer sits", () => {
	for (const grade of GRADES)
		test(`${grade}: no place holds more than 6 in 10 of a unit's answers`, () => {
			const lopsided = [...screensOf(grade)].flatMap(([unit, places]) => {
				const most = Math.max(...places.map((p) => places.filter((x) => x === p).length))
				return places.length >= 10 && most / places.length > 0.6
					? [`${unit}: ${most} of ${places.length}`]
					: []
			})
			expect(lopsided).toEqual([])
		})
})
