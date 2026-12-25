import { describe, expect, test } from "bun:test"
import { PDFDocument } from "pdf-lib"
import {
	LEVEL_IDS,
	type CourseLesson,
	type CourseLevel,
	type LevelId,
	type ProgramGrid,
	type Screen,
} from "@playhouse/curriculum"
import {
	COMPUTING_LIMITS,
	arrowCards,
	computingPages,
	computingPractice,
	debugPages,
	drawVisual,
	hasComputing,
	nextWordPages,
	programPages,
	robotPages,
	shortestPath,
	visualWord,
} from "../src/computing"
import { loadCourse } from "../src/course"
import { finish } from "../src/pack"
import { CHILD_MIN_PT, PARENT_MIN_PT, createDoc, type PageCtx } from "../src/page"
import { renderPracticePages } from "../src/practice"

const pages = async (b: Buffer) => (await PDFDocument.load(b)).getPageCount()

const lesson = (id: string, screens: Screen[]): CourseLesson => ({
	id,
	level: "k2",
	unitId: "u",
	order: 1,
	title: id,
	strand: "math",
	standards: ["PK.CS"],
	foundations: [],
	objective: "o",
	durationMin: 15,
	materials: [],
	manipulatives: [],
	vocabulary: [],
	review: [],
	prerequisites: [],
	teacherEdition: [],
	printablePdfs: [],
	checks: [],
	source: "x",
	interactive: { screens },
})
const level = (lessons: CourseLesson[], id: LevelId = "k2"): CourseLevel => ({
	id,
	name: id.toUpperCase(),
	ages: "",
	summary: "",
	guide: [],
	readiness: [],
	units: [
		{
			id: `${id}-u1`,
			level: id,
			number: 1,
			title: "U",
			guide: [],
			activities: [],
			checks: [],
			manipulativePdfs: [],
			lessons,
		},
	],
})

const grid = (over: Partial<ProgramGrid> = {}): ProgramGrid => ({
	size: 3,
	start: { row: 0, col: 0 },
	goal: { row: 0, col: 2 },
	...over,
})
const program = (g: ProgramGrid, loops = false): Screen => ({
	type: "program",
	say: "",
	grid: g,
	loops,
})
const debug = (wrong = 1): Screen => ({
	type: "debug",
	say: "",
	wrong,
	steps: [
		{ picture: "bread", name: "bread" },
		{ picture: "sock", name: "a sock" },
		{ picture: "eat" },
	],
	fix: { picture: "jam", name: "jam" },
})
const debugGrid: Screen = {
	type: "debug",
	say: "",
	wrong: 1,
	steps: [{ arrow: "right" }, { arrow: "down" }],
	fix: { arrow: "right" },
	grid: grid(),
}
const robot = (a = "Fruit"): Screen => ({
	type: "teach-robot",
	say: "",
	groups: [
		{ picture: "basket", text: a },
		{ picture: "box", text: "Toys" },
	],
	examples: [
		{ picture: "apple", group: 0 },
		{ picture: "car", group: 1 },
		{ picture: "apple", group: 0 },
	],
	tests: [
		{ shape: "circle", group: 1 },
		{ token: "star-yellow", group: 1 },
	],
})
const nextWord = (words = "Jack and Jill went up the"): Screen => ({
	type: "next-word",
	say: "",
	words,
	options: [{ picture: "hill" }, { picture: "bus" }],
	answer: 0,
})

describe("computing screens on paper", () => {
	test("shortest path goes around rocks, and is null when the goal is walled in", () => {
		expect(shortestPath(grid())).toEqual(["right", "right"])
		const around = shortestPath(grid({ goal: { row: 2, col: 1 }, rocks: [{ row: 1, col: 0 }] }))
		expect(around).toHaveLength(3)
		expect(around![0]).toBe("right")
		expect(
			shortestPath(
				grid({
					rocks: [
						{ row: 0, col: 1 },
						{ row: 1, col: 1 },
						{ row: 2, col: 1 },
					],
				}),
			),
		).toBeNull()
	})

	test("collects each kind, without repeats, sampled across lessons", () => {
		const p = computingPractice(
			level([
				lesson("a", [
					program(grid()),
					program(grid()),
					program(grid({ goal: { row: 2, col: 2 } }), true),
					program(grid({ goal: { row: 1, col: 1 } })),
				]),
				lesson("b", [
					debug(),
					debug(),
					debugGrid,
					robot(),
					robot(),
					nextWord(),
					nextWord(),
					nextWord("One, two, buckle my"),
				]),
			]),
		)
		expect(p.programs.map((x) => [x.lessonId, x.steps.length])).toEqual([
			["a", 2],
			["a", 4],
		]) // repeat dropped, third over the per-lesson cap
		expect(p.loops).toBe(true)
		expect(p.debugs.map((d) => [d.wrong, !!d.grid])).toEqual([
			[1, false],
			[1, true],
		])
		expect(p.robots).toHaveLength(1)
		expect(p.robots[0]!.items).toHaveLength(4) // the repeated apple once
		expect(p.nextWords.map((n) => n.words)).toEqual([
			"Jack and Jill went up the",
			"One, two, buckle my",
		])
		expect(hasComputing(p)).toBe(true)
		expect(hasComputing(computingPractice(level([lesson("c", [])])))).toBe(false)
	})

	test("caps keep the pages short", () => {
		const many = Array.from({ length: 30 }, (_, i) =>
			lesson(`l${i}`, [nextWord(`Line number ${i}`)]),
		)
		expect(computingPractice(level(many)).nextWords).toHaveLength(COMPUTING_LIMITS.nextWords)
	})

	test("words for answer keys", () => {
		expect(visualWord({ picture: "jam", name: "jam" })).toBe("jam")
		expect(visualWord({ arrow: "left" } as never)).toBe("left")
		expect(visualWord({ token: "star-yellow" })).toBe("star yellow")
		expect(visualWord({ numeral: 4 })).toBe("4")
		// the word printed under the picture, not the picture's own
		expect(visualWord({ picture: "jacket", text: "coat" })).toBe("coat")
	})

	test("every kind of visual draws", async () => {
		const doc = createDoc("v")
		doc.addPage({ size: "LETTER", margin: 0 })
		for (const v of [
			{ picture: "apple" },
			{ shape: "triangle", rotate: 180 },
			{ token: "circle-red" },
			{ numeral: 7 },
			{ letter: "m" },
			{ dots: 4 },
			{ dots: 14 },
			{ text: "take away 3" },
			{ arrow: "up" },
		]) {
			expect(drawVisual(doc, v as never, 300, 300, 80)).toBe(true)
		}
		expect(drawVisual(doc, {}, 300, 300, 80)).toBe(false)
		expect(drawVisual(doc, { picture: "no-such-picture-key" }, 300, 300, 80)).toBe(false)
		await finish(doc)
	})

	test("page counts: arrow cards, 2 grids a page, 3 strips a page, mat and cards, 2 lines a page", async () => {
		const count = async (draw: (ctx: PageCtx) => void) => {
			const doc = createDoc("c")
			draw({ doc, level: "k2", seed: "s", label: "K2" })
			return pages(await finish(doc))
		}
		const p = computingPractice(
			level([
				lesson("a", [program(grid()), program(grid({ goal: { row: 2, col: 2 } }))]),
				lesson("b", [program(grid({ goal: { row: 1, col: 2 } })), debug(), debugGrid]),
				lesson("c", [debug(2), robot(), nextWord(), nextWord("Baa, baa, black")]),
				lesson("d", [nextWord("Twinkle, twinkle, little")]),
			]),
		)
		expect(await count((ctx) => arrowCards(ctx, true))).toBe(1)
		expect(await count((ctx) => programPages(ctx, p.programs))).toBe(2)
		expect(await count((ctx) => debugPages(ctx, p.debugs))).toBe(1)
		expect(await count((ctx) => robotPages(ctx, p.robots))).toBe(2)
		expect(await count((ctx) => nextWordPages(ctx, p.nextWords))).toBe(2)
		expect(await count((ctx) => computingPages(ctx, p))).toBe(1 + 2 + 1 + 2 + 2)
	})

	test("a level with only computing screens gets practice pages", async () => {
		const pdf = await renderPracticePages(
			level([lesson("a", [debug(), robot(), nextWord()])], "k1"),
		)
		expect(pdf).not.toBeNull()
		expect(await pages(pdf!)).toBe(1 + 2 + 1)
	})

	test.each([...LEVEL_IDS] as LevelId[])(
		"%s: child text at the level minimum, grown-up text only in the bands",
		async (lv) => {
			const doc = createDoc("qa")
			const seen: { size: number; y: number; text: string; font: string }[] = []
			const raw = doc as unknown as {
				_font?: { name?: string }
				_fontSize: number
				y: number
				text: (...a: unknown[]) => unknown
			}
			const orig = raw.text.bind(doc)
			raw.text = (t: unknown, x?: unknown, y?: unknown, o?: unknown) => {
				if (String(t).trim())
					seen.push({
						size: raw._fontSize,
						y: typeof y === "number" ? y : raw.y,
						text: String(t),
						font: raw._font?.name ?? "",
					})
				return orig(t, x, y, o)
			}
			const p = computingPractice(
				level(
					[
						lesson("a", [program(grid(), true), debug(), debugGrid]),
						lesson("b", [
							robot("Not a triangle"),
							nextWord("It's raining, it's pouring, the old man is"),
						]),
					],
					lv,
				),
			)
			computingPages({ doc, level: lv, seed: "qa", label: "QA" }, p)
			await finish(doc)
			expect(seen.filter((t) => t.size < PARENT_MIN_PT - 0.01)).toEqual([])
			const body = seen.filter((t) => t.y + 0.93 * t.size > 127 && t.y + 0.93 * t.size < 792 - 65.8)
			expect(
				body.filter((t) => t.size < CHILD_MIN_PT[lv] - 0.01).map((t) => `${t.size}pt ${t.text}`),
			).toEqual([])
			expect(body.filter((t) => !/Andika/i.test(t.font)).map((t) => t.text)).toEqual([])
		},
	)

	test("a picture there is no drawing for stops the build, not an empty box or its word", () => {
		const missing = { picture: "no-such-picture-key" }
		const ctx = (): PageCtx => ({ doc: createDoc("m"), level: "k2", seed: "s", label: "K2" })
		const steps = [{ arrow: "up" }, missing] as never
		expect(() => debugPages(ctx(), [{ steps, wrong: 0, lessonId: "a" }])).toThrow("no drawing")
		const groups = [{ picture: "apple" }, { text: "Other" }]
		const items = [{ ...missing, group: 0 }]
		expect(() => robotPages(ctx(), [{ groups, items, lessonId: "a" }])).toThrow("no drawing")
		const options = [{ picture: "apple" }, missing]
		expect(() =>
			nextWordPages(ctx(), [{ words: "I ate an", options, answer: 0, lessonId: "a" }]),
		).toThrow("no drawing")
		expect(() =>
			programPages(ctx(), [
				{
					grid: grid({ character: "no-such-picture-key" }),
					loops: false,
					steps: [],
					lessonId: "a",
				},
			]),
		).toThrow("no drawing")
	})

	test("the real course: each lesson's computing screens have their drawings, not only the ones sampled", () => {
		for (const lv of loadCourse().levels) {
			const ctx: PageCtx = { doc: createDoc(lv.id), level: lv.id, seed: "s", label: lv.id }
			for (const unit of lv.units)
				for (const l of unit.lessons)
					computingPages(ctx, computingPractice({ ...lv, units: [{ ...unit, lessons: [l] }] }))
		}
	}, 30_000)

	test("the real course: K1 to K3 each get computing pages, sampling the new screens", () => {
		for (const lv of loadCourse().levels.filter((l) => !l.id.startsWith("g"))) {
			const p = computingPractice(lv)
			expect(hasComputing(p)).toBe(true)
			expect(p.debugs.length + p.nextWords.length + p.robots.length).toBeGreaterThan(0)
			if (lv.id !== "k1") expect(p.programs.length).toBeGreaterThan(0)
		}
	})
})
