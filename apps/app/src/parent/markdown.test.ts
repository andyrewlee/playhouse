import { describe, expect, test } from "bun:test"
import { inlineTokens, parseBlocks } from "./markdown"

describe("a verse keeps its lines", () => {
	test("in a paragraph, with or without two spaces at the end", () => {
		expect(parseBlocks("Tip, tap,  \nrain on the roof.\n\nAfter.")).toEqual([
			{ kind: "p", text: "Tip, tap,\nrain on the roof." },
			{ kind: "p", text: "After." },
		])
	})
	test("in a quote, with its gaps between verses", () => {
		expect(parseBlocks("> One pot,\n> half full.\n>\n> Two old people.")).toEqual([
			{ kind: "quote", text: "One pot,\nhalf full.\n\nTwo old people." },
		])
	})
	test("in a list, only where a line ends in two spaces", () => {
		expect(parseBlocks("- Dear Nia,  \n  thank you\n- a long line\n  wrapped")).toEqual([
			{ kind: "ul", items: ["Dear Nia,\nthank you", "a long line wrapped"] },
		])
	})
})

describe("blanks to write on", () => {
	test("stay blanks, however many a line has", () => {
		for (const line of [
			"3 × (−1) = ___, 3 × (−2) = ___, 3 × (−3) = ___.",
			'the text says, "___" (paragraph ___). This shows _____',
			"__at and c__",
			"c _ t, _ + _ = 5, snake_case_name",
		])
			expect(inlineTokens(line)).toEqual([line])
		expect(inlineTokens("3, 4, \\_\\_ (answer 5)")).toEqual(["3, 4, __ (answer 5)"])
		expect(inlineTokens("**Write:** _____ and _____")).toEqual([
			{ kind: "strong", children: ["Write:"] },
			" _____ and _____",
		])
	})
	test("and one underscore right around its words is still italic", () => {
		expect(inlineTokens("See _By Five Years._ next")).toEqual([
			"See ",
			{ kind: "em", children: ["By Five Years."] },
			" next",
		])
	})
})
