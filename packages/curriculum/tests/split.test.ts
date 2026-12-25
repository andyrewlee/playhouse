import { describe, expect, test } from "bun:test"
import {
	applyLevelPart,
	joinCourse,
	splitCourse,
	type CheckItem,
	type Course,
	type CourseLesson,
	type TeacherSection,
} from "../src"

const te = (heading: string): TeacherSection[] => [{ heading, markdown: `About ${heading}.` }]
const check = (id: string): CheckItem[] => [
	{ id, prompt: `Can your child ${id}?` } as unknown as CheckItem,
]
const screens = (id: string) =>
	({ screens: [{ type: "show", say: id }] }) as unknown as CourseLesson["interactive"]

function lesson(id: string, play = true): CourseLesson {
	return {
		id,
		title: id,
		objective: `Learn ${id}.`,
		materials: ["blocks"],
		vocabulary: ["count"],
		...(play ? { words: [{ word: "count", meaning: `count in ${id}` }] } : {}),
		teacherEdition: te(id),
		checks: check(id),
		...(play ? { interactive: screens(id), objectiveChild: `I can ${id}.` } : {}),
		printablePdfs: [`content/${id}.pdf`],
		source: `content/${id}.md`,
	} as unknown as CourseLesson
}

const course = (): Course =>
	({
		generatedAt: "2026-12-14",
		levels: [
			{
				id: "k1",
				name: "K1",
				guide: te("k1 guide"),
				readiness: check("k1 ready"),
				units: [
					{
						id: "k1-u01",
						guide: te("u01 guide"),
						activities: te("u01 play"),
						checks: check("u01 check"),
						theme: "Counting",
						manipulativePdfs: ["content/k1/cards.pdf"],
						words: [{ word: "count", meaning: "to say how many" }],
						lessons: [lesson("k1-u01-l1"), lesson("k1-u01-l2", false)],
					},
				],
			},
			{
				id: "g1",
				name: "Grade 1",
				guide: [],
				readiness: [],
				units: [
					{
						id: "g1-m01",
						guide: [],
						activities: [],
						checks: [],
						manipulativePdfs: [],
						lessons: [lesson("g1-m01-l1")],
					},
				],
			},
		],
	}) as unknown as Course

describe("splitCourse", () => {
	test("the outline has every level, unit and lesson but none of their parts", () => {
		const { outline } = splitCourse(course())
		expect(outline.levels.map((l) => l.id)).toEqual(["k1", "g1"])
		const k1 = outline.levels[0]!
		expect([k1.guide, k1.readiness]).toEqual([[], []])
		const u01 = k1.units[0]!
		expect([u01.guide, u01.activities, u01.checks, u01.manipulativePdfs]).toEqual([[], [], [], []])
		expect(u01.theme).toBe("Counting")
		expect(
			u01.lessons.map((l) => [
				l.id,
				l.title,
				l.teacherEdition,
				l.checks,
				"interactive" in l,
				"objectiveChild" in l,
				"words" in l,
				l.printablePdfs,
				l.source,
			]),
		).toEqual([
			["k1-u01-l1", "k1-u01-l1", [], [], false, false, false, [], ""],
			["k1-u01-l2", "k1-u01-l2", [], [], false, false, false, [], ""],
		])
	})

	test("the outline keeps what pages read across levels", () => {
		const l1 = splitCourse(course()).outline.levels[0]!.units[0]!.lessons[0]!
		expect([l1.objective, l1.materials, l1.vocabulary]).toEqual([
			"Learn k1-u01-l1.",
			["blocks"],
			["count"],
		])
	})

	test("with the official text, each part carries the wording of its lessons' codes", () => {
		const lookup = (code: string) => (code.startsWith("K.") ? `official ${code}` : undefined)
		const c = course()
		c.levels[0]!.units[0]!.lessons[0]!.standards = ["K.CC.A.1", "PK.MOTOR"]
		const { parts } = splitCourse(c, lookup)
		expect(parts[0]!.official).toEqual({ "K.CC.A.1": "official K.CC.A.1" })
		expect(splitCourse(c).parts[0]!.official).toBeUndefined()
		const again = course()
		again.levels[0]!.units[0]!.lessons[0]!.standards = ["K.CC.A.1", "PK.MOTOR"]
		expect(joinCourse(splitCourse(c, lookup))).toStrictEqual(again)
	})

	test("one part per level, keyed by level, unit and lesson id", () => {
		const { parts } = splitCourse(course())
		expect(parts.map((p) => p.level)).toEqual(["k1", "g1"])
		expect(parts[0]!.guide).toEqual(te("k1 guide"))
		expect(parts[0]!.readiness).toEqual(check("k1 ready"))
		expect(parts[0]!.units["k1-u01"]).toEqual({
			guide: te("u01 guide"),
			activities: te("u01 play"),
			checks: check("u01 check"),
			manipulativePdfs: ["content/k1/cards.pdf"],
			words: [{ word: "count", meaning: "to say how many" }],
		})
		expect(parts[0]!.lessons["k1-u01-l1"]).toEqual({
			teacherEdition: te("k1-u01-l1"),
			checks: check("k1-u01-l1"),
			interactive: screens("k1-u01-l1"),
			objectiveChild: "I can k1-u01-l1.",
			words: [{ word: "count", meaning: "count in k1-u01-l1" }],
			printablePdfs: ["content/k1-u01-l1.pdf"],
			source: "content/k1-u01-l1.md",
		})
		expect("interactive" in parts[0]!.lessons["k1-u01-l2"]!).toBe(false)
		expect("objectiveChild" in parts[0]!.lessons["k1-u01-l2"]!).toBe(false)
	})

	test("leaves the course it was given alone", () => {
		const c = course()
		splitCourse(c)
		expect(c).toEqual(course())
	})

	test("joining the split gives the course back", () => {
		expect(joinCourse(splitCourse(course()))).toStrictEqual(course())
	})
})

describe("applyLevelPart", () => {
	test("fills a level in place, keeping its objects", () => {
		const { outline, parts } = splitCourse(course())
		const level = outline.levels[0]!
		const lessonBefore = level.units[0]!.lessons[0]!
		applyLevelPart(level, parts[0]!)
		expect(level.units[0]!.lessons[0]).toBe(lessonBefore)
		expect(lessonBefore.teacherEdition).toEqual(te("k1-u01-l1"))
		expect(lessonBefore.interactive).toEqual(screens("k1-u01-l1"))
		expect(lessonBefore.checks).toEqual(check("k1-u01-l1"))
		expect(level.units[0]!.activities).toEqual(te("u01 play"))
		expect(level.units[0]!.checks).toEqual(check("u01 check"))
		expect(level.readiness).toEqual(check("k1 ready"))
		expect(lessonBefore.objectiveChild).toBe("I can k1-u01-l1.")
		expect(lessonBefore.words).toEqual([{ word: "count", meaning: "count in k1-u01-l1" }])
		expect(lessonBefore.printablePdfs).toEqual(["content/k1-u01-l1.pdf"])
		expect(lessonBefore.source).toBe("content/k1-u01-l1.md")
		expect(level.units[0]!.manipulativePdfs).toEqual(["content/k1/cards.pdf"])
		expect("interactive" in level.units[0]!.lessons[1]!).toBe(false)
		expect("objectiveChild" in level.units[0]!.lessons[1]!).toBe(false)
	})

	test("ignores ids the level doesn't have", () => {
		const { outline, parts } = splitCourse(course())
		const part = {
			...parts[0]!,
			lessons: {
				...parts[0]!.lessons,
				"k1-u99-l1": { teacherEdition: te("gone"), checks: [], printablePdfs: [], source: "" },
			},
		}
		applyLevelPart(outline.levels[0]!, part)
		expect(outline.levels[0]!.units[0]!.lessons.map((l) => l.id)).toEqual([
			"k1-u01-l1",
			"k1-u01-l2",
		])
	})
})
