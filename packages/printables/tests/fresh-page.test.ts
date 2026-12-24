import { describe, expect, test } from "bun:test"
import { FRESH_SKILLS, type PrintableSpec } from "@playhouse/curriculum"
import { PDFDocument } from "pdf-lib"
import { renderPages } from "../src/draw-pages"

const page = (skill: string, step: 1 | 2 | 3, seed = 41): PrintableSpec => ({
	kind: "fresh",
	skill,
	step,
	seed,
})

describe("a page of new problems", () => {
	test("draws every skill at every step, with answers on a page of their own", async () => {
		for (const skill of FRESH_SKILLS) {
			const level = skill.id.slice(0, 2) as "g1"
			const pdf = await renderPages(
				level,
				"x",
				([1, 2, 3] as const).map((step) => page(skill.id, step)),
			)
			expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThanOrEqual(6)
		}
	}, 120_000)

	test("refuses a skill that isn't there", () => {
		expect(renderPages("g5", "x", [page("nope", 2)])).rejects.toThrow(/no skill "nope"/)
	})
})
