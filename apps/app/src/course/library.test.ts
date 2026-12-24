/** What the Library lists, over the real course and its index. */
import { describe, expect, test } from "bun:test"
import { LEVEL_IDS } from "@playhouse/curriculum"
import { COURSE } from "./data"
import { countOf, gameLabel, KINDS, listing, loadLibrary, type Ask } from "./library"

const index = await loadLibrary()
const ask = (change: Partial<Ask> = {}): Ask => ({
	q: "",
	grade: null,
	subject: null,
	kind: "lessons",
	...change,
})

describe("the library", () => {
	test("every level from pre-K to Grade 8 has every kind of material", () => {
		for (const grade of LEVEL_IDS)
			for (const kind of KINDS)
				expect([grade, kind, countOf(listing(ask({ grade, kind }), index)) > 0]).toEqual([
					grade,
					kind,
					true,
				])
		expect(countOf(listing(ask(), index))).toBe(COURSE.lessons.size)
	})

	test("a standard's code finds its lessons, whatever the kind asked for", () => {
		const found = listing(ask({ q: "3.NF.1" }), index).flatMap((group) => group.items)
		expect(found.length).toBeGreaterThan(0)
		for (const item of found) expect(item.standards.some((c) => c.startsWith("3.NF"))).toBe(true)
		const games = listing(ask({ q: "3.NF.1", kind: "games" }), index).flatMap((g) => g.items)
		expect(games.length).toBeGreaterThan(0)
		for (const game of games) expect(game.href).toMatch(/^#\/lesson\/.+\/play$/)
	})

	test("a subject narrows it, and nothing matching is an empty list", () => {
		const math = listing(ask({ grade: "g2", subject: "math" }), index).flatMap((g) => g.items)
		for (const item of math) expect(COURSE.lessons.get(item.lesson!)!.strand).toBe("math")
		expect(listing(ask({ q: "nothingmatcheszz" }), index)).toEqual([])
	})

	test("worksheets open the course's PDF, and every game type has plain words", () => {
		const [first] = listing(ask({ grade: "g1", kind: "worksheets" }), index)[0]!.items
		expect([first!.file, first!.href.endsWith(".pdf")]).toEqual([true, true])
		const types = new Set(Object.values(index.lessons).flatMap((l) => l.games))
		for (const type of types) expect(gameLabel(type)).toMatch(/^[A-Z]/)
	})
})
