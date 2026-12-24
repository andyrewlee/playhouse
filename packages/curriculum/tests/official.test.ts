import { describe, expect, test } from "bun:test"
import { ELEMENTARY_STANDARDS, MATH_PRACTICES, PROGRAM_CODES, STANDARDS } from "../src/index"
import {
	OFFICIAL_FOOTNOTES,
	OFFICIAL_LEAVES,
	OFFICIAL_STANDARDS,
	isOfficialLeaf,
	officialStandard,
	officialText,
} from "../src/official"

// The program's own lists: Kindergarten (with the pre-K program codes) and Grades 1 to 8.
const LISTED = [...STANDARDS, ...ELEMENTARY_STANDARDS]
const PROGRAM = new Set([...PROGRAM_CODES, ...MATH_PRACTICES].map((s) => s.code))
const COMMON_CORE = LISTED.filter((s) => !PROGRAM.has(s.code))

describe("official Common Core text", () => {
	test("the main entry point does not carry the official text (the app loads it per level)", async () => {
		const index = await import("../src/index")
		expect("officialText" in index).toBe(false)
	})

	test("the data covers every grade and both subjects", () => {
		const grades = new Set(OFFICIAL_STANDARDS.map((s) => `${s.grade} ${s.subject}`))
		for (const g of ["K", "1", "2", "3", "4", "5", "6", "7", "8"]) {
			expect(grades.has(`${g} Math`)).toBe(true)
			expect(grades.has(`${g} ELA`)).toBe(true)
		}
		expect(grades.has("6-8 ELA")).toBe(true)
		expect(OFFICIAL_LEAVES.length).toBe(954)
	})

	test("codes are unique and every lettered item has its stem", () => {
		const codes = OFFICIAL_STANDARDS.map((s) => s.code)
		expect(new Set(codes).size).toBe(codes.length)
		for (const s of OFFICIAL_STANDARDS) {
			if (!s.parent) continue
			expect(officialStandard(s.parent)).toBeDefined()
			expect(s.code.startsWith(`${s.parent}.`)).toBe(true)
		}
	})

	test("the text is clean: no footnote numbers, no doubled words, no empty items", () => {
		for (const s of [...OFFICIAL_STANDARDS, ...OFFICIAL_FOOTNOTES]) {
			expect(s.text.trim().length).toBeGreaterThan(10)
			// A footnote marker glued to a word ("problems1", "drawings.2 ").
			expect(s.text).not.toMatch(/[a-z][.,]?[1-9](?=\s|$)/)
			expect(s.text).not.toMatch(/\s{2,}/)
		}
		for (const s of OFFICIAL_STANDARDS) {
			// The one real repeat is "two two-digit" in 1.NBT.B.3 and 4.NBT.B.5.
			const repeat = s.text.match(/\b(\w+) \1\b/i)
			if (repeat) expect(repeat[0]).toBe("two two")
		}
	})

	test("every code in the program's lists is an official code a lesson can name", () => {
		const notOfficial = COMMON_CORE.filter((s) => !isOfficialLeaf(s.code)).map((s) => s.code)
		expect(notOfficial).toEqual([])
	})

	test("every official code is in the program's lists", () => {
		const listed = new Set(COMMON_CORE.map((s) => s.code))
		const missing = OFFICIAL_LEAVES.filter((s) => !listed.has(s.code)).map((s) => s.code)
		expect(missing).toEqual([])
	})

	test("every listed Common Core code has official wording and a parent wording", () => {
		for (const s of COMMON_CORE) {
			expect(officialText(s.code)?.length ?? 0).toBeGreaterThan(10)
			expect(s.text.length).toBeGreaterThan(10)
		}
	})

	test("a lettered item's official wording starts with its stem", () => {
		expect(officialText("RF.1.2.c")).toBe(
			"Demonstrate understanding of spoken words, syllables, and sounds (phonemes). Isolate and pronounce initial, medial vowel, and final sounds (phonemes) in spoken single-syllable words.",
		)
		expect(officialText("K.CC.A.1")).toBe("Count to 100 by ones and by tens.")
		expect(officialText("PK.MOTOR")).toBeUndefined()
	})
})
