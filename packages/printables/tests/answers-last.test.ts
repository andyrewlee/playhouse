import { expect, test } from "bun:test"
import type { PageItem, PrintableSpec } from "@playhouse/curriculum"
import { PDFDocument } from "pdf-lib"
import { linesAsked } from "../src/asked-lines"
import { readAnswerKeywords } from "../src/answers-last"
import { renderPages } from "../src/draw-pages"

const read = async (level: "k1" | "g3", pages: PrintableSpec[]) => {
	const pdf = await PDFDocument.load(await renderPages(level, "Grade 3 · Test", pages))
	return { pages: pdf.getPageCount(), at: readAnswerKeywords(pdf.getKeywords()) }
}
const page = (items: PageItem[]): PrintableSpec => ({ kind: "questions", title: "Sums", items })
const sum: PageItem = { type: "problem", text: "What is 6 × 7?", answer: "42" }
const fresh: PrintableSpec = { kind: "fresh", skill: "g5-add-mixed", step: 2, seed: 41, count: 3 }
const label: PrintableSpec = { kind: "label", diagram: "wave" }

test("answers come after every child's page, on a fresh sheet", async () => {
	// one page: its back stays blank
	expect(await read("g3", [page([sum])])).toEqual({ pages: 3, at: { child: 1, answers: 3 } })
	// two pages fill a sheet
	expect(await read("g3", [page([sum]), page([sum])])).toEqual({
		pages: 4,
		at: { child: 2, answers: 3 },
	})
	const mixed = await read("g3", [fresh, label, page([sum]), { kind: "draw-me" }, page([sum])])
	expect(mixed).toEqual({ pages: 10, at: { child: 5, answers: 7 } })
	expect((await read("g3", [{ kind: "draw-me" }])).at).toBeUndefined()
})

test("an answer page that can't be drawn still says which page it was", async () => {
	const long = Array.from({ length: 300 }, () => "word").join(" ")
	const wrong = page([{ type: "problem", text: "And?", answer: Array(9).fill(long).join(" ") }])
	await expect(renderPages("g3", "x", [page([sum]), wrong])).rejects.toThrow(
		/^page 2 \(questions\)/,
	)
})

test("one or two questions don't get a sheet of their own when a little less space holds them", async () => {
	const child = async (count: number) =>
		(await read("g3", [page(Array.from({ length: count }, () => sum))])).at!.child
	const counts = await Promise.all(Array.from({ length: 14 }, (_, i) => child(i + 1)))
	const fits = counts.lastIndexOf(1) + 1
	// 594 points hold 8 at the roomy spacing
	expect(fits).toBeGreaterThan(8)
	expect(counts).toEqual(counts.toSorted((a, b) => a - b))
})

test("room to write follows what is asked", () => {
	for (const [text, lines] of [
		["Write a sentence about the picture.", 2],
		["Write two sentences about your dog.", 4],
		["Write a story about a dragon who loses a tooth.", 8],
		["Make up your own silly story.", 8],
		["Write a short, funny paragraph.", 8],
		["Explain how you got your answer.", 3],
		["How do you know?", 3],
		["Why did Rex hide?", 3],
		["What is 6 × 7?", 0],
		["Write 3/4 as a decimal.", 0],
		["Write a number sentence for the picture.", 0],
		["Write the number in the story.", 0],
		["Read the story. How many bears are there?", 0],
		["Write the letter that comes after B.", 0],
		["Finish the sentence: The dog ____ home.", 0],
	] as const)
		expect([text, linesAsked(text)]).toEqual([text, lines])
	expect(linesAsked("Why did Rex hide?", true)).toBe(0)
	expect(linesAsked("Which is bigger? Explain.", true)).toBe(3)
})

test("a story gets a page's worth more room than a sum, and before Kindergarten it is told aloud", async () => {
	const story: PageItem = { type: "problem", text: "Write a story about a lost tooth." }
	const pages = async (level: "k1" | "g3", item: PageItem) =>
		(await read(level, [page([item, item, item])])).pages
	expect(await pages("g3", story)).toBe(2)
	expect(await pages("k1", story)).toBe(1)
})
