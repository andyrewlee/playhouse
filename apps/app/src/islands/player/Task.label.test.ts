import { expect, test } from "bun:test"
import { itemLabel, numberItems, tokenItems } from "./Task"

test("a choice is named as it reads: minus signs and commas stay, a picture's name gets spaces", () => {
	expect(tokenItems(["14 - 6 = 8", "-4", "wound-up toy", "red-circle"]).map(itemLabel)).toEqual([
		"14 - 6 = 8",
		"-4",
		"wound-up toy",
		"red circle",
	])
	expect(numberItems([7, 582342]).map(itemLabel)).toEqual(["7", "582,342"])
})
