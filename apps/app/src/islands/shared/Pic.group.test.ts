import { expect, test } from "bun:test"
import { groupOf } from "./Pic"

test("a picture with a number above one is a group to draw", () => {
	expect(groupOf({ picture: "apple", dots: 16 })).toBe(16)
	expect(groupOf({ picture: "apple" })).toBeUndefined()
	expect(groupOf({ dots: 5 })).toBeUndefined()
})
