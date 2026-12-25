import { expect, test } from "bun:test"
import { PRINTABLE_KINDS, type PrintableSpec } from "@playhouse/curriculum"
import { PDFDocument } from "pdf-lib"
import { renderPages } from "../src/draw-pages"

const pages = async (level: "g2" | "g8", spec: PrintableSpec) =>
	(await PDFDocument.load(await renderPages(level, "Test", [spec]))).getPageCount()
const small = PRINTABLE_KINDS.crossword.example as Extract<PrintableSpec, { kind: "crossword" }>

test("a short crossword is one page with a blank back, and its answers", async () => {
	expect(await pages("g2", small)).toBe(3)
	expect(await pages("g8", { ...small, bank: false })).toBe(3)
})

const WORDS =
	"evaporation condensation precipitation runoff vapor glacier groundwater cloud ocean transpiration reservoir aquifer stream erosion".split(
		" ",
	)
const water = (count: number, clue: string): PrintableSpec => ({
	kind: "crossword",
	title: "Water",
	bank: true,
	words: WORDS.slice(0, count).map((word) => ({ word, clue })),
})

test("long clues get a page of their own", async () => {
	expect(
		await pages(
			"g2",
			water(
				10,
				"Something a family could say about this word, in about as many words as a unit uses",
			),
		),
	).toBe(3)
	expect(
		await pages(
			"g8",
			water(
				14,
				"Something a family could say about this word, in about as many words as a unit uses",
			),
		),
	).toBe(3)
})

test("more clues than a page holds are refused, saying what to change", async () => {
	const longest =
		"Something you would say about this word that takes a good many words to say, right up to the longest a clue can be"
	await expect(pages("g2", water(14, longest))).rejects.toThrow("use fewer words or shorter clues")
})
