import { describe, expect, test } from "bun:test"
import { DIAGRAM_NAMES, DIAGRAMS } from "@playhouse/art"
import { describeSpec, PrintableSpecSchema, type PrintableSpec } from "@playhouse/curriculum"
import * as Schema from "effect/Schema"
import { PDFDocument } from "pdf-lib"
import { renderPages } from "../src/draw-pages"
import { lessonLabels } from "../src/lesson-labels"

const pages = async (level: "g2" | "g5", specs: PrintableSpec[]) =>
	(await PDFDocument.load(await renderPages(level, "Test", specs))).getPageCount()
const ok = Schema.is(PrintableSpecSchema)

describe("the label worksheet", () => {
	test("every diagram is one page, with its answers on a page at the end, with a word bank and without", async () => {
		const two = DIAGRAM_NAMES.length * 2
		expect(
			await pages(
				"g2",
				DIAGRAM_NAMES.map((diagram) => ({ kind: "label", diagram })),
			),
		).toBe(two)
		expect(
			await pages(
				"g5",
				DIAGRAM_NAMES.map((diagram) => ({ kind: "label", diagram, bank: false })),
			),
		).toBe(two)
	})

	test("a page can ask for some of the parts, by their own names", async () => {
		const parts = ["Africa", "Asia", "Europe"]
		expect(ok({ kind: "label", diagram: "world-map", parts })).toBe(true)
		expect(await pages("g2", [{ kind: "label", diagram: "world-map", parts }])).toBe(3)
		for (const wrong of [["Africa", "Atlantis"], ["Africa", "Africa"], ["Africa"]])
			expect(ok({ kind: "label", diagram: "world-map", parts: wrong })).toBe(false)
		expect(ok({ kind: "label", diagram: "the moon" })).toBe(false)
		await expect(
			renderPages("g2", "Test", [
				{ kind: "label", diagram: "world-map", parts: ["Africa", "Atlantis"] },
			]),
		).rejects.toThrow("world-map has the parts")
	})

	test("a parent reads what it is", () => {
		expect(describeSpec({ kind: "label", diagram: "wave" })).toBe(
			`${DIAGRAMS.wave.title} (5 parts to name)`,
		)
	})
})

describe("the lessons' own pictures to label", async () => {
	const all = await lessonLabels()
	test("there are 15", () => expect(all.length).toBe(15))
	for (const lesson of all)
		test(`${lesson.id} lists its file, and it is up to date (bun run labels draws them)`, async () => {
			expect(lesson.listed).toBe(true)
			const kept = Bun.file(lesson.path)
			expect(await kept.exists()).toBe(true)
			expect(Buffer.compare(Buffer.from(await kept.arrayBuffer()), await lesson.draw())).toBe(0)
		})
})
