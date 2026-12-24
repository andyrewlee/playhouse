import { describe, expect, test } from "bun:test"
import type { LearnerProfile, PrintableSpec } from "@playhouse/curriculum"
import { GLYPHS } from "../src/glyphs"
import { createDoc, type PageCtx } from "../src/page"
import { finish, levelFlashcardSpecs, renderChecklist, renderLevelFlashcards } from "../src/pack"
import { RENDERERS, renderSpec } from "../src/renderers"
import { countSounds, describeManipulative } from "../src/renderers/manipulatives"
import { MANIPULATIVE_CODES, codesFor } from "../src/standards-map"
import { ALL_MANIPULATIVES, ALL_SPECS, CUSTOM_MANIPULATIVES, FIXTURE_SHEET } from "./fixture"

// `bun run test:quick` sets QUICK=1 to skip the slowest whole-course tests; `bun run test` runs everything.
const QUICK = process.env.QUICK === "1"

const isPdf = (b: Buffer) => b.subarray(0, 5).toString() === "%PDF-"
const pageCount = (b: Buffer) => (b.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length

async function renderOne(spec: PrintableSpec, profile?: LearnerProfile): Promise<Buffer> {
	const doc = createDoc(spec.kind)
	const ctx: PageCtx = { doc, level: "k1", profile, seed: `test-${spec.kind}`, label: "Test" }
	renderSpec(ctx, spec)
	return finish(doc)
}

describe("glyphs", () => {
	const need = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")
	test.each(need)("glyph %s exists with strokes", (ch) => {
		const g = GLYPHS[ch]
		expect(g).toBeDefined()
		expect(g!.width).toBeGreaterThan(0)
		expect(g!.strokes.length).toBeGreaterThan(0)
		for (const s of g!.strokes)
			for (const [x, y] of s) {
				expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true)
				expect(y).toBeGreaterThanOrEqual(-0.05)
				expect(y).toBeLessThanOrEqual(3.05)
			}
	})
})

describe("every kind renders", () => {
	test("RENDERERS covers every fixture kind", () => {
		expect(Object.keys(RENDERERS).sort()).toEqual(Object.keys(ALL_SPECS).sort())
	})
	for (const spec of Object.values(ALL_SPECS) as PrintableSpec[]) {
		test(spec.kind, async () => {
			const pdf = await renderOne(spec)
			expect(isPdf(pdf)).toBe(true)
			expect(pageCount(pdf)).toBeGreaterThanOrEqual(1)
		})
	}
})

describe("personalization", () => {
	const base: Omit<LearnerProfile, "pace"> = {
		level: "k1",
		interests: ["dinosaurs"],
		favoritePictures: ["dog", "car"],
	}
	for (const pace of ["gentle", "steady", "stretch"] as const) {
		test.skipIf(QUICK)(
			`pace ${pace} renders every kind`,
			async () => {
				for (const spec of Object.values(ALL_SPECS) as PrintableSpec[]) {
					expect(isPdf(await renderOne(spec, { ...base, pace, name: "Mia" }))).toBe(true)
				}
			},
			60_000,
		)
	}
	test("name trace works for any name", async () => {
		for (const name of ["Mia", "Zoë", "Mary-Jo", "Alexandrina", "O'Neil", "Bo Li", "Xiomara9"]) {
			expect(
				isPdf(await renderOne({ kind: "name-trace" }, { ...base, pace: "steady", name })),
			).toBe(true)
		}
	})
})

describe("manipulatives", () => {
	test("every manipulative kind has standards", () => {
		expect(Object.keys(MANIPULATIVE_CODES).sort()).toEqual(
			ALL_MANIPULATIVES.map((m) => m.item).sort(),
		)
	})
	for (const spec of [...ALL_MANIPULATIVES, ...CUSTOM_MANIPULATIVES]) {
		const name = `${spec.item}${spec.numbers || spec.letters || spec.words ? " (custom)" : ""}`
		test(name, async () => {
			const pdf = await renderOne(spec)
			expect(isPdf(pdf)).toBe(true)
			expect(pageCount(pdf)).toBeGreaterThanOrEqual(1)
			expect(describeManipulative(spec).length).toBeGreaterThan(0)
		})
	}
	test("long lists paginate", async () => {
		const many = Array.from({ length: 100 }, (_, i) => i + 1)
		expect(
			pageCount(await renderOne({ kind: "manipulative", item: "number-cards", numbers: many })),
		).toBeGreaterThan(1)
		expect(
			pageCount(await renderOne({ kind: "manipulative", item: "number-line", numbers: [0, 100] })),
		).toBeGreaterThanOrEqual(1)
	})
	test("footer codes follow the item, not the kind", () => {
		const doc = createDoc("x")
		const ctx: PageCtx = { doc, level: "k1", seed: "x", label: "x" }
		expect(codesFor({ kind: "manipulative", item: "sound-boxes" } as PrintableSpec, ctx)).toContain(
			"RF.K.2d",
		)
		expect(
			codesFor({ kind: "manipulative", item: "pattern-blocks" } as PrintableSpec, ctx),
		).toContain("K.G.6")
	})
	test("sound counting for sound boxes", () => {
		expect(countSounds("cat")).toBe(3)
		expect(countSounds("fish")).toBe(3)
		expect(countSounds("ship")).toBe(3)
		expect(countSounds("frog")).toBe(4)
	})
})

describe("level sheets", () => {
	test("flashcards and checklist", async () => {
		expect(isPdf(await renderLevelFlashcards(FIXTURE_SHEET))).toBe(true)
		expect(isPdf(await renderChecklist(FIXTURE_SHEET))).toBe(true)
	})
	test("flashcards add the sight words the course teaches", () => {
		const sets = levelFlashcardSpecs({ id: "k3" }, ["the", "see", "the"])
		expect(sets[0]).toEqual({ kind: "flashcards", set: "sight-words", items: ["the", "see"] })
		expect(
			levelFlashcardSpecs({ id: "k3" }).some(
				(s) => s.kind === "flashcards" && s.set === "sight-words",
			),
		).toBe(false)
	})
	test("every grade level has cards, its own sight words first", async () => {
		for (const id of ["g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"] as const) {
			expect(levelFlashcardSpecs({ id }).length).toBeGreaterThan(0)
			expect(levelFlashcardSpecs({ id }, ["because"])[0]).toEqual({
				kind: "flashcards",
				set: "sight-words",
				items: ["because"],
			})
		}
		expect(isPdf(await renderLevelFlashcards({ ...FIXTURE_SHEET, id: "g4" }))).toBe(true)
	})
	test("empty level still renders a checklist", async () => {
		expect(isPdf(await renderChecklist({ ...FIXTURE_SHEET, milestones: [] }))).toBe(true)
	})
})
