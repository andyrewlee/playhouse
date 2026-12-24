import { describe, expect, test } from "bun:test"
import { parseBlocks } from "./markdown"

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
