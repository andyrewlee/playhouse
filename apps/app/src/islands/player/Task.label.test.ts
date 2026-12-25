import { expect, test } from "bun:test"
import { SHAPE_NAMES, shapeArt } from "@playhouse/art"
import { plural } from "../../course/plural"
import { itemLabel, numberItems, sizedLabel, tokenItems, visualItems } from "./Task"

test("a choice is named as it reads: minus signs and commas stay, a picture's name gets spaces", () => {
	expect(tokenItems(["14 - 6 = 8", "-4", "wound-up toy", "red-circle"]).map(itemLabel)).toEqual([
		"14 - 6 = 8",
		"-4",
		"wound-up toy",
		"red circle",
	])
	expect(numberItems([7, 582342]).map(itemLabel)).toEqual(["7", "582,342"])
})

test("a group is named with how many there are, so two groups of apples differ", () => {
	const groups = visualItems([
		{ picture: "apple", dots: 12 },
		{ picture: "mouse", dots: 6 },
		{ picture: "fish", dots: 1 },
	])
	expect(groups.map(itemLabel)).toEqual(["12 apples", "6 mice", "fish"])
	expect(["fire truck", "bus", "puppy", "leaf"].map((word) => plural(word))).toEqual([
		"fire trucks",
		"buses",
		"puppies",
		"leaves",
	])
})

test("choices that differ only in size are named by size", () => {
	const crayons = visualItems([0.8, 0.4, 0.6].map((size) => ({ picture: "crayon", size })))
	expect(crayons.map((_, i) => sizedLabel(crayons, i))).toEqual([
		"the big crayon",
		"the small crayon",
		"the middle crayon",
	])
	const pets = visualItems([{ picture: "dog", size: 0.5 }, { picture: "cat" }])
	expect(sizedLabel(pets, 0)).toBe("dog")
})

test("every shape has its own drawing", () => {
	const drawn = SHAPE_NAMES.map((shape) => JSON.stringify(shapeArt(shape)))
	expect(new Set(drawn).size).toBe(SHAPE_NAMES.length)
})
