import { describe, expect, test } from "bun:test"
import { PDFDocument } from "pdf-lib"
import type {
	CheckItem,
	CourseLesson,
	CourseLevel,
	CourseUnit,
	Screen,
} from "@playhouse/curriculum"
import { courseMilestones, courseSightWords } from "../src/course"
import { finish } from "../src/pack"
import { createDoc } from "../src/page"
import {
	equationParts,
	levelPractice,
	renderPracticePages,
	type PracticeEquation,
} from "../src/practice"
import { renderSpec } from "../src/renderers"
import { measureRich, numberRanges } from "../src/teacher"
import { pictureByKey, pictureName, pictureWord } from "../src/util"

const isPdf = (b: Buffer) => b.subarray(0, 5).toString() === "%PDF-"
const pages = async (b: Buffer) => (await PDFDocument.load(b)).getPageCount()

const lesson = (
	id: string,
	order: number,
	screens: Screen[],
	extra: Partial<CourseLesson> = {},
): CourseLesson => ({
	id,
	level: "k3",
	unitId: "u1",
	order,
	title: `Lesson ${id}`,
	strand: "math",
	standards: ["K.OA.A.1"],
	foundations: [],
	objective: "Finds a missing part.",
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
	...extra,
})

const eq = (
	a: number,
	b: number,
	unknown?: "a" | "b" | "result",
	resultFirst?: boolean,
	op: "+" | "-" | "×" | "÷" = "+",
): Screen => ({
	type: "equation",
	say: "",
	a,
	b,
	op,
	options: [],
	answer: 0,
	picture: "teddy",
	...(unknown ? { unknown } : {}),
	...(resultFirst === undefined ? {} : { resultFirst }),
})

const unit = (lessons: CourseLesson[], checks: CheckItem[] = [], number = 1): CourseUnit => ({
	id: `k3-u${number}`,
	level: "k3",
	number,
	title: "Parts of {{child_name}}'s numbers",
	guide: [],
	activities: [],
	checks,
	manipulativePdfs: [],
	lessons,
})

const level = (units: CourseUnit[]): CourseLevel => ({
	id: "k3",
	name: "K3",
	ages: "5 to 6",
	summary: "",
	guide: [],
	units,
	readiness: [],
})

describe("practice pages for the newer screens", () => {
	const screens: Screen[] = [
		eq(3, 2), // plain 3 + 2 = ?: not a missing-number item
		eq(3, 2, "b", true),
		eq(3, 2, "b", true), // repeat
		eq(4, 1, "a"),
		eq(5, 3, "result", true),
		eq(6, 2, "b"),
		eq(7, 1, "b"), // the 4th new one is over the per-lesson cap
		{ type: "build", say: "", target: 14, container: "double-ten-frame", item: "counter" },
		{ type: "build", say: "", target: 6, container: "ten-frame", item: "counter", twoColor: true },
	]

	test("collects missing-number equations, double ten frames and two-color builds", () => {
		const p = levelPractice(
			level([unit([lesson("l1", 1, screens), lesson("l2", 2, [eq(8, 2, "b", false, "-")])])]),
		)
		expect(p.doubleTenFrame).toBe(true)
		expect(p.twoColor).toBe(true)
		expect(p.equations.map((e) => [e.a, e.b, e.unknown, e.lessonId])).toEqual([
			[3, 2, "b", "l1"],
			[4, 1, "a", "l1"],
			[5, 3, "result", "l1"],
			[8, 2, "b", "l2"],
		])
	})

	test("equation parts put the box where the unknown is", () => {
		const e = (over: Partial<PracticeEquation>): PracticeEquation => ({
			a: 3,
			b: 2,
			op: "+",
			unknown: "b",
			resultFirst: false,
			lessonId: "x",
			...over,
		})
		expect(equationParts(e({}))).toEqual(["3", "+", "?", "=", "5"])
		expect(equationParts(e({ unknown: "a" }))).toEqual(["?", "+", "2", "=", "5"])
		expect(equationParts(e({ resultFirst: true }))).toEqual(["5", "=", "3", "+", "?"])
		expect(equationParts(e({ unknown: "result", resultFirst: true, op: "-", a: 6, b: 4 }))).toEqual(
			["?", "=", "6", "−", "4"],
		)
	})

	test("times and divided by: every one is taken, with its slot boxed and the lesson's math codes", () => {
		const g = (screens: Screen[]) =>
			levelPractice(
				level([
					unit([lesson("g3-m01-l01", 1, screens, { standards: ["3.OA.A.1", "3.OA.A.2", "MP7"] })]),
				]),
			)
		const p = g([eq(3, 4, undefined, undefined, "×"), eq(12, 3, "a", undefined, "÷"), eq(3, 2)])
		expect(p.equations.map((e) => [e.a, e.op, e.b, e.unknown])).toEqual([
			[3, "×", 4, "result"],
			[12, "÷", 3, "a"],
		])
		expect(p.equations[0]!.standards).toEqual(["3.OA.A.1", "3.OA.A.2"])
		const e = (over: Partial<PracticeEquation>): PracticeEquation => ({
			a: 3,
			b: 4,
			op: "×",
			unknown: "result",
			resultFirst: false,
			lessonId: "x",
			...over,
		})
		expect(equationParts(e({}))).toEqual(["3", "×", "4", "=", "?"])
		expect(equationParts(e({ op: "÷", a: 12, b: 3, unknown: "b" }))).toEqual([
			"12",
			"÷",
			"?",
			"=",
			"4",
		])
		expect(equationParts(e({ op: "÷", a: 12, b: 3, resultFirst: true }))).toEqual([
			"?",
			"=",
			"12",
			"÷",
			"3",
		])
	})

	test("times and divided by get pages of their own", async () => {
		const screens = [
			eq(3, 2, "b"),
			eq(3, 4, undefined, undefined, "×"),
			eq(20, 4, "b", undefined, "÷"),
			eq(12, 12, undefined, undefined, "×"),
		]
		const pdf = await renderPracticePages(
			level([unit([lesson("g3-m01-l01", 1, screens, { standards: ["3.OA.A.1"] })])]),
		)
		// one page of adding, one of times and divided by (the 12 x 12 fact prints without pictures)
		expect(await pages(pdf!)).toBe(2)
	})

	test("renders a file only when the level uses them", async () => {
		expect(await renderPracticePages(level([unit([lesson("l1", 1, [eq(1, 1)])])]))).toBeNull()
		const pdf = await renderPracticePages(level([unit([lesson("l1", 1, screens)])]))
		expect(isPdf(pdf!)).toBe(true)
		// double ten frame, two-color counters, shake and spill, one page of equations
		expect(await pages(pdf!)).toBe(4)
	})
})

describe("pictures by key", () => {
	test("single pictures, spoken words and scenes from the full map", () => {
		expect(pictureName("teddy")).toBe("teddy")
		expect(pictureName(" Cat ")).toBe("cat")
		expect(pictureByKey("cat")?.length).toBeGreaterThan(0)
		expect(pictureByKey("plate-3-apples")?.length).toBeGreaterThan(0)
		expect(pictureWord("plate-3-apples")).toMatch(/3 apples/)
		expect(pictureByKey("not-a-picture-at-all")).toBeNull()
	})

	test("sorting cards draw scene keys, and an unknown one is an error that names it", async () => {
		const doc = createDoc("sort")
		const draw = (item: "picture-sort-cards" | "sound-boxes", words: string[]) =>
			renderSpec(
				{ doc, level: "k2", seed: "s", label: "test" },
				{ kind: "manipulative", item, words },
			)
		draw("picture-sort-cards", ["cat", "plate-3-apples"])
		// five to a page, and the sixth on the next one
		draw("sound-boxes", ["cat", "sun", "pig", "dog", "bus", "fish"])
		for (const item of ["picture-sort-cards", "sound-boxes"] as const)
			expect(() => draw(item, ["cat", "not-a-picture-at-all"])).toThrow(
				'there is no picture "not-a-picture-at-all"',
			)
		const pdf = await finish(doc)
		expect(await pages(pdf)).toBeGreaterThanOrEqual(3)
	})
})

describe("progress checklist and flashcards from the course", () => {
	const check = (id: string, milestone?: string): CheckItem => ({
		id,
		prompt: "p",
		lookFor: "l",
		ifNotYet: "n",
		...(milestone === undefined ? {} : { milestone }),
		standards: ["RF.K.1.d"],
	})

	test("milestones from unit checks, else lesson goals, without repeats or placeholders", () => {
		const ms = courseMilestones(
			level([
				unit(
					[lesson("a1", 1, [])],
					[
						check("c1", "names the letters in {{child_name}}'s name"),
						check("c2", "Names the letters in your child's name"),
					],
					1,
				),
				unit(
					[
						lesson("b1", 1, [], { objectiveChild: "I can find the missing part." }),
						lesson("b2", 2, []),
					],
					[check("c3")],
					2,
				),
			]),
			undefined,
		)
		expect(ms.map((m) => m.skill)).toEqual([
			"Names the letters in your child's name",
			"I can find the missing part.",
			"Finds a missing part.",
		])
		expect(ms[0]!.area).toBe("literacy") // no lesson shares its skills, so the area comes from its codes
		expect(ms[0]!.check).toBe("Unit 1: Parts of your child's numbers, end-of-unit check")
		expect(ms[1]!.check).toContain('lesson "Lesson b1"')
	})

	test("sight words from lesson titles", () => {
		const words = courseSightWords(
			level([
				unit([
					lesson("s1", 1, [], { title: "Sight words: I, a, the, see" }),
					lesson("s2", 2, [], { title: "Sight words: like, is, to, and the" }),
					lesson("s3", 3, [], { title: "Read the book: The Fat Cat" }),
				]),
			]),
		)
		expect(words).toEqual(["I", "a", "the", "see", "like", "is", "to"])
	})
})

describe("teacher's edition layout helpers", () => {
	test("number ranges", () => {
		expect(numberRanges([1, 2, 3, 5])).toBe("1 to 3, 5")
		expect(numberRanges([4, 5])).toBe("4, 5")
		expect(numberRanges([7])).toBe("7")
	})

	test("styled text is measured as drawn: bold wraps sooner than plain", () => {
		const text =
			"Say: Let's build a triangle together with straws. A straw can be a side. Count the corners with me."
		const plain = measureRich([{ text }], 200, 11)
		const bold = measureRich([{ text, bold: true }], 200, 11)
		expect(plain).toBeGreaterThan(0)
		expect(bold).toBeGreaterThanOrEqual(plain)
		expect(measureRich([{ text: "Say: ", bold: true }, { text }], 200, 11)).toBeGreaterThanOrEqual(
			plain,
		)
	})
})
