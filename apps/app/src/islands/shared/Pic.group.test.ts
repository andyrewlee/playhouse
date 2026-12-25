import { expect, test } from "bun:test"
import { captionOf, groupOf } from "./Pic"

test("a picture with a number above one is a group to draw", () => {
	expect(groupOf({ picture: "apple", dots: 16 })).toBe(16)
	expect(groupOf({ picture: "apple" })).toBeUndefined()
	expect(groupOf({ dots: 5 })).toBeUndefined()
})

test("words show under a picture only when they say something it doesn't", () => {
	expect(captionOf({ picture: "egg", text: "Book 1" })).toBe("Book 1")
	expect(captionOf({ picture: "frog", text: "Information" })).toBe("Information")
	expect(captionOf({ shape: "square", text: "Corners" })).toBe("Corners")
	expect(captionOf({ picture: "cat", text: "Cat" })).toBeUndefined()
	expect(captionOf({ picture: "yo-yo", text: "yo-yo" })).toBeUndefined()
	expect(captionOf({ text: "Book 1" })).toBeUndefined()
})
