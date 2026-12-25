import { describe, expect, test } from "bun:test"
import * as Schema from "effect/Schema"
import {
	clueText,
	CROSSWORD_SIZE,
	crosswordLetters,
	crosswordSquares,
	givesAway,
	hasCrossword,
	layCrossword,
	PRINTABLE_KINDS,
	PrintableSpecSchema,
	unitCrossword,
	type Crossword,
	type CrosswordUnit,
} from "../src"

const WORDS = [
	["evaporation", "Water turning into a gas"],
	["condensation", "A gas turning back into drops"],
	["precipitation", "Rain, snow, sleet or hail"],
	["runoff", "Water that flows over the land"],
	["vapor", "Water as a gas"],
	["glacier", "A slow river of ice"],
	["groundwater", "What a well reaches (it is under your feet)"],
	["cloud", "Tiny drops high in the air"],
	["ocean", "Where most of Earth's water is"],
	["water cycle", "The path that never ends"],
].map(([word, clue]) => ({ word: word!, clue: clue! }))

/** Every run of two or more letters, read off the squares alone. */
function runs(puzzle: Crossword): string[] {
	const at = new Map(crosswordSquares(puzzle).map((s) => [`${s.row},${s.col}`, s.letter]))
	const out: string[] = []
	for (const [dr, dc] of [
		[0, 1],
		[1, 0],
	] as const)
		for (const s of crosswordSquares(puzzle)) {
			if (at.has(`${s.row - dr},${s.col - dc}`)) continue
			let word = ""
			for (let i = 0; at.has(`${s.row + dr * i},${s.col + dc * i}`); i++)
				word += at.get(`${s.row + dr * i},${s.col + dc * i}`)
			if (word.length > 1) out.push(word)
		}
	return out.toSorted()
}

/** The squares spell the words and nothing else, in one piece, numbered in reading order. */
function sound(puzzle: Crossword): void {
	expect(runs(puzzle)).toEqual(puzzle.words.map((w) => w.letters).toSorted())
	expect(Math.max(puzzle.rows, puzzle.cols)).toBeLessThanOrEqual(CROSSWORD_SIZE)
	const squares = crosswordSquares(puzzle)
	const left = new Set(squares.map((s) => `${s.row},${s.col}`))
	const walk = [squares[0]!].map((s) => [s.row, s.col] as const)
	left.delete(`${squares[0]!.row},${squares[0]!.col}`)
	for (const [r, c] of walk)
		for (const [a, b] of [
			[r + 1, c],
			[r - 1, c],
			[r, c + 1],
			[r, c - 1],
		] as const)
			if (left.delete(`${a},${b}`)) walk.push([a, b])
	expect(left.size).toBe(0)
	const numbers = squares.flatMap((s) => (s.number === undefined ? [] : [s.number]))
	expect(numbers).toEqual(numbers.map((_, i) => i + 1))
}

describe("crosswords", () => {
	test("the squares spell the words and nothing else, for many seeds", () => {
		for (let seed = 1; seed <= 25; seed++) {
			const puzzle = layCrossword(WORDS, seed)
			expect(puzzle.left).toEqual([])
			sound(puzzle)
		}
		expect(layCrossword(WORDS, 3)).toEqual(layCrossword(WORDS, 3))
	})

	test("a word with no letter to share is left out, and says so", () => {
		const { left, words } = layCrossword([
			...WORDS.slice(0, 3),
			{ word: "why", clue: "A question" },
		])
		expect(left.map((w) => w.word)).toEqual(["why"])
		expect(words).toHaveLength(3)
	})

	test("squares hold letters only, and clues say how many words an answer has", () => {
		expect(crosswordLetters("city-state")).toBe("CITYSTATE")
		expect(crosswordLetters("café")).toBe("CAFE")
		for (const no of ["power of 10", "mis-", "-able", "is", "subject-specific vocabulary"])
			expect(crosswordLetters(no)).toBeUndefined()
		expect(clueText({ word: "floor plan", clue: "a room seen from above." })).toBe(
			"A room seen from above (2 words)",
		)
		expect(clueText({ word: "appositive", clue: "Dr. Ruiz, our dentist, ..." })).toBe(
			"Dr. Ruiz, our dentist, ...",
		)
	})

	test("a clue that says its word, in any form, is caught", () => {
		expect(givesAway("evaporation", "When water evaporates")).toBe(true)
		expect(givesAway("unit rate", "A rate for 1 unit")).toBe(true)
		expect(givesAway("ratio table", "Rows of equal ratios")).toBe(false)
		expect(givesAway("plan", "What you do before a trip")).toBe(false)
	})

	test("a page with words that can't make a puzzle is refused with the reason", () => {
		const page = (words: { word: string; clue: string }[]) => {
			try {
				Schema.decodeSync(PrintableSpecSchema)({ kind: "crossword", title: "Water", words })
				return "fine"
			} catch (e) {
				return String(e)
			}
		}
		expect(page(WORDS)).toBe("fine")
		expect(Schema.is(PrintableSpecSchema)(PRINTABLE_KINDS.crossword.example)).toBe(true)
		const four = WORDS.slice(0, 4)
		expect(page([...four, { word: "why", clue: "A question" }])).toContain("don't cross")
		expect(page([...four, { word: "H2O", clue: "Water" }])).toContain("can't go in squares")
		expect(page([...four, { word: "Runoff", clue: "It flows" }])).toContain("there twice")
		expect(page([...four, { word: "ice", clue: "Frozen water, or ice" }])).toContain(
			"says the word",
		)
	})

	test("a unit's puzzle uses only words its lessons still teach, from Grade 2 up", () => {
		const unit = (level: "k3" | "g5", taught = WORDS.map((w) => w.word)): CrosswordUnit => ({
			level,
			words: WORDS.map((w) => ({ word: w.word, meaning: w.clue })),
			lessons: [{ vocabulary: taught } as unknown as CrosswordUnit["lessons"][number]],
		})
		expect(hasCrossword(unit("k3"))).toBe(false)
		expect(unitCrossword(unit("k3"), 1)).toBeUndefined()
		const some = WORDS.slice(0, 7).map((w) => w.word)
		for (let seed = 1; seed < 8; seed++) {
			const puzzle = unitCrossword(unit("g5", some), seed)!
			sound(puzzle)
			for (const w of puzzle.words) expect(some).toContain(w.word)
		}
	})
})
