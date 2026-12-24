import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
	GRADE_STANDARDS,
	PREK_STANDARDS,
	STANDARDS,
	normalizeStandard,
	type CheckItem,
	type Course,
	type CourseLesson,
	type CourseUnit,
	type Screen,
} from "@playhouse/curriculum"
import {
	COMPLETE_GRADES,
	activityStandards,
	coverage,
	coverageMarkdown,
	isHandsOn,
	isInteractive,
	parsePracticeGames,
	socraticPrompts,
	type CoverageRow,
} from "../src/coverage"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"

const choose: Screen = {
	type: "choose",
	say: "Which?",
	options: [{ numeral: 1 }, { numeral: 2 }],
	answer: 0,
}
const show: Screen = { type: "show", say: "Look.", show: { numeral: 1 } }
const done: Screen = { type: "done", say: "Done." }

const check = (id: string, standards: string[]): CheckItem => ({
	id,
	prompt: "Ask.",
	lookFor: "Says it.",
	ifNotYet: "Try again.",
	standards,
})

function lesson(
	id: string,
	level: "k1" | "k2" | "k3",
	standards: string[],
	over: Partial<CourseLesson> = {},
): CourseLesson {
	return {
		id,
		level,
		unitId: `${level}-u`,
		order: 1,
		title: id,
		strand: "math",
		standards,
		foundations: [],
		objective: "o",
		durationMin: 10,
		materials: [],
		manipulatives: [],
		vocabulary: [],
		review: [],
		prerequisites: [],
		teacherEdition: [],
		printablePdfs: [],
		checks: [],
		source: "x",
		...over,
	}
}

function unit(
	id: string,
	level: "k1" | "k2" | "k3",
	lessons: CourseLesson[],
	over: Partial<CourseUnit> = {},
): CourseUnit {
	return {
		id,
		level,
		number: 1,
		title: id,
		guide: [],
		activities: [],
		checks: [],
		manipulativePdfs: [],
		lessons,
		...over,
	}
}

const SOCRATIC_TE = [
	{
		heading: "Teach it",
		markdown: 'Say: "How do you know?" Then: "Teddy says 4. Is Teddy right?"',
	},
]

const full = lesson("k3-m01-l01", "k3", ["K.CC.A.1"], {
	interactive: { screens: [show, choose, choose, choose, done] },
	manipulatives: ["counters"],
	teacherEdition: SOCRATIC_TE,
	checks: [check("c1", ["K.CC.A.1"])],
})
const thin = lesson("k3-m01-l02", "k3", ["K.CC.A.2"], {
	interactive: { screens: [show, choose, choose, done] },
	teacherEdition: [{ heading: "Teach it", markdown: "Show me 3." }],
})
const k1 = lesson("k1-u01-m1", "k1", ["K.CC.B.4.a"], {
	prek: ["PK.MATH.3"],
	interactive: { screens: [choose, choose, choose, done] },
	teacherEdition: [
		{ heading: "Guided play", markdown: "Why is that one first? What if we add one?" },
	],
	checks: [check("c2", ["K.CC.B.4.a"])],
})

const course: Course = {
	generatedAt: "t",
	levels: [
		{
			id: "k1",
			name: "K1",
			ages: "3",
			summary: "",
			guide: [],
			readiness: [],
			units: [
				unit("k1-u01", "k1", [k1], {
					activities: [{ heading: "Sock Match", markdown: "**Lessons:** k1-u01-m1" }],
				}),
			],
		},
		{ id: "k2", name: "K2", ages: "4", summary: "", guide: [], readiness: [], units: [] },
		{
			id: "k3",
			name: "K3",
			ages: "5",
			summary: "",
			guide: [],
			readiness: [],
			units: [
				unit("k3-m01", "k3", [full, thin], {
					checks: [check("u1", ["K.CC.A.2"])],
					activities: [
						{
							heading: "About these activities",
							markdown: "k3-m01-l01 Counting (K.CC.A.1), k3-m01-l02 (K.CC.A.2)",
						},
						{ heading: "Stair Count", markdown: "Goes with k3-m01-l02. (K.CC.A.1)" },
					],
				}),
			],
		},
	],
}

const META = `export const KIND_META: Record<LessonKind, KindMeta> = {
  count: { name: "Count with me", standards: ["K.CC.4a", "K.CC.5"], tip: "t", icon: "1" },
  "find-shape": { name: "Find the shape", standards: ["K.G.2", "K.G.1"], tip: "t", icon: "2" },
  feelings: { name: "Feelings faces", standards: ["PK.SEL", "SL.K.6"], tip: "t", icon: "3" },
};`

const games = parsePracticeGames(META)
const matrix = coverage(course, games)
const [kBand, pBand] = matrix.bands
const row = (rows: CoverageRow[], code: string) => rows.find((r) => r.code === code)!

describe("coverage criteria", () => {
	test("interactive means at least three scored screens", () => {
		expect(isInteractive(full)).toBe(true)
		expect(isInteractive(thin)).toBe(false)
	})

	test("hands-on is manipulatives or a hands-on, guided play or off-screen section", () => {
		expect(isHandsOn(full)).toBe(true)
		expect(isHandsOn(thin)).toBe(false)
		expect(isHandsOn(k1)).toBe(true)
		expect(
			isHandsOn(
				lesson("x", "k2", [], {
					teacherEdition: [{ heading: "Off-screen and everyday", markdown: "Play." }],
				}),
			),
		).toBe(true)
	})

	test("Socratic prompts are counted, and Why counts only as a question", () => {
		expect(socraticPrompts(SOCRATIC_TE)).toBe(2)
		expect(
			socraticPrompts([
				{
					heading: "h",
					markdown: "Why it matters: counting. What do you think will happen next? Show me.",
				},
			]),
		).toBe(2)
		expect(socraticPrompts([{ heading: "h", markdown: "Why does the tower fall?" }])).toBe(1)
	})

	test("an activity's standards are the codes it names, else its lessons' standards; the intro is not an activity", () => {
		const byId = new Map([
			[thin.id, thin],
			[k1.id, k1],
		])
		expect(
			activityStandards(
				{ heading: "Stair Count", markdown: "Goes with k3-m01-l02. (K.CC.A.1)" },
				byId,
			),
		).toEqual(["K.CC.A.1"])
		expect(
			activityStandards({ heading: "Sock Match", markdown: "**Lessons:** k1-u01-m1" }, byId),
		).toEqual(["K.CC.B.4.a"])
		expect(
			activityStandards({ heading: "About these activities", markdown: "(K.CC.A.1)" }, byId),
		).toEqual([])
		// Short and parent codes are made canonical.
		expect(activityStandards({ heading: "a", markdown: "(K.CC.4)" }, byId)).toEqual([
			"K.CC.B.4.a",
			"K.CC.B.4.b",
			"K.CC.B.4.c",
		])
	})

	test("practice games are read from KIND_META with canonical codes", () => {
		expect(games).toEqual([
			{ kind: "count", name: "Count with me", standards: ["K.CC.B.4.a", "K.CC.B.5"] },
			{ kind: "find-shape", name: "Find the shape", standards: ["K.G.A.2", "K.G.A.1"] },
			{ kind: "feelings", name: "Feelings faces", standards: ["PK.SEL", "SL.K.6"] },
		])
	})
})

describe("coverage matrix", () => {
	test("the K band lists every Common Core K code, all expected", () => {
		const k = STANDARDS.filter((s) => s.subject === "ELA" || s.subject === "Math")
		expect(kBand!.rows.map((r) => r.code)).toEqual(k.map((s) => s.code))
		expect(kBand!.expected).toBe(k.length)
		expect(kBand!.buildingToward).toEqual([])
	})

	test("a standard with all five parts is fully covered", () => {
		const r = row(kBand!.rows, "K.CC.A.1")
		expect(r).toMatchObject({
			lessons: 1,
			lessonIds: ["k3-m01-l01"],
			interactiveLessons: 1,
			practiceGames: 0,
			handsOnLessons: 1,
			unitActivities: 1,
			lessonChecks: 1,
			unitChecks: 0,
			socraticLessons: 1,
			missing: [],
			fullyCovered: true,
		})
	})

	test("the gap list says exactly which parts are missing", () => {
		// K.CC.A.2: one lesson with 2 scored screens, no manipulatives, one Socratic prompt; a unit check item.
		expect(row(kBand!.rows, "K.CC.A.2")).toMatchObject({
			lessons: 1,
			interactiveLessons: 0,
			handsOnLessons: 0,
			unitActivities: 0,
			unitChecks: 1,
			missing: ["interactive", "handsOn", "socratic"],
		})
		// A practice game alone counts as interactive.
		expect(row(kBand!.rows, "K.G.A.2")).toMatchObject({
			lessons: 0,
			practiceGames: 1,
			practiceGameKinds: ["find-shape"],
			missing: ["lessons", "handsOn", "checks", "socratic"],
		})
		expect(kBand!.fullyCovered).toBe(1)
		expect(kBand!.gaps.lessons).toBe(kBand!.expected - 2)
	})

	test("the pre-K band expects every NY pre-K code and maps K tags through prekFor", () => {
		expect(pBand!.rows.map((r) => r.code)).toEqual(PREK_STANDARDS.map((s) => s.code))
		expect(pBand!.rows.every((r) => r.expected)).toBe(true)
		const counting = PREK_STANDARDS.filter((s) => s.leadsTo.includes("K.CC.B.4.a")).map(
			(s) => s.code,
		)
		for (const code of counting) {
			const r = row(pBand!.rows, code)
			expect(r.lessonChecks).toBe(1)
			expect(r.unitActivities).toBe(1)
			// The count game is tagged K.CC.B.4.a, which leads into these pre-K standards.
			expect(r.practiceGames).toBe(1)
		}
		expect(row(pBand!.rows, "PK.MATH.3")).toMatchObject({
			lessons: 1,
			interactiveLessons: 1,
			handsOnLessons: 1,
			socraticLessons: 1,
		})
	})

	test("K codes in the pre-K band are building toward, never gaps", () => {
		expect(pBand!.buildingToward.length).toBe(kBand!.rows.length)
		expect(pBand!.buildingToward.every((r) => !r.expected)).toBe(true)
		expect(row(pBand!.buildingToward, "K.CC.B.4.a")).toMatchObject({
			lessons: 1,
			lessonChecks: 1,
			unitActivities: 1,
		})
		expect(pBand!.expected).toBe(PREK_STANDARDS.length)
	})

	test("the Markdown has the summary, a table per band and the gap list", () => {
		const md = coverageMarkdown(matrix)
		expect(md).toContain("| Kindergarten (K3) | 88 | 1 |")
		expect(md).toContain(
			"- **K.CC.A.2**: no interactive game, no hands-on activity, no Socratic script.",
		)
		expect(md).toContain(
			"| K.CC.A.1 | Counting and Cardinality | 1 | 1 / 0 | 1 / 1 | 1 / 0 | 1 | covered |",
		)
		expect(md).toContain("building toward")
		expect(md).not.toMatch(/—/)
	})
})

describe("grade bands", () => {
	test("there is one band per grade with every code of that grade, expected, after K and pre-K", () => {
		expect(matrix.bands.map((b) => b.id)).toEqual([
			"k",
			"prek",
			"g1",
			"g2",
			"g3",
			"g4",
			"g5",
			"g6",
			"g7",
			"g8",
		])
		for (const g of [1, 2, 3, 4, 5, 6, 7, 8] as const) {
			const b = matrix.bands[g + 1]!
			expect(b.name).toBe(`Grade ${g} (G${g})`)
			expect(b.levels).toEqual([`g${g}`])
			expect(b.rows.map((r) => r.code)).toEqual(GRADE_STANDARDS[g].map((s) => s.code))
			expect(b.rows.every((r) => r.expected && r.lessons === 0)).toBe(true)
			expect(b.fullyCovered).toBe(0)
			expect(b.gaps.lessons).toBe(b.expected)
		}
	})

	test("the Markdown lists every grade's rows even with no grade lessons", () => {
		const md = coverageMarkdown(matrix)
		for (const g of [1, 2, 3, 4, 5, 6, 7, 8])
			expect(md).toContain(`## Grade ${g} (G${g}): Common Core Grade ${g}`)
		expect(md).toContain("G1 has no lessons yet")
		expect(md).toContain(
			"| 1.OA.A.1 | Operations and Algebraic Thinking | 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 | missing:",
		)
		expect(md).toContain("| 5.NF.B.4.a |")
		expect(md).toContain("| 8.F.B.4 |")
	})
})

describe("coverage of the real course", () => {
	const real = coverage(
		buildCourse(REPO_ROOT, new ImportReport(), undefined, "t"),
		parsePracticeGames(
			readFileSync(join(REPO_ROOT, "apps", "app", "src", "engine", "meta.ts"), "utf8"),
		),
	)

	test("practice games all parse, with known codes", () => {
		expect(real.practiceGames.length).toBeGreaterThanOrEqual(20)
		for (const g of real.practiceGames) {
			expect(g.standards.length).toBeGreaterThan(0)
			for (const c of g.standards) expect(normalizeStandard(c)).toBe(c)
		}
	})

	test("every K code has a K3 lesson, an interactive game, a hands-on activity and a check", () => {
		const k = real.bands.find((b) => b.id === "k")!
		expect(k.expected).toBe(88)
		expect({
			lessons: k.gaps.lessons,
			interactive: k.gaps.interactive,
			handsOn: k.gaps.handsOn,
			checks: k.gaps.checks,
		}).toEqual({ lessons: 0, interactive: 0, handsOn: 0, checks: 0 })
		// Unit checks and activities are imported for K3.
		expect(k.rows.filter((r) => r.unitChecks > 0).length).toBeGreaterThan(60)
		expect(k.rows.filter((r) => r.unitActivities > 0).length).toBeGreaterThan(60)
	})

	test("every code of a finished grade (COMPLETE_GRADES) is fully covered", () => {
		for (const g of COMPLETE_GRADES) {
			const b = real.bands.find((x) => x.id === `g${g}`)!
			expect(b.rows.filter((r) => !r.fullyCovered).map((r) => r.code)).toEqual([])
		}
	})
})
