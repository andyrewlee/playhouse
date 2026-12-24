import { describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Schema from "effect/Schema"
import {
	ELEMENTARY_LEVELS,
	EQUATION_OPS,
	EQUATION_WORDS,
	LEVEL_IDS,
	PREK_LEVELS,
	equationProblem,
	equationResult,
	gradeOf,
	gradeOfLevel,
	isElementary,
	isLevelId,
	isPrekLevel,
	levelLabel,
	levelOfGrade,
} from "../src"
import { LevelIdSchema, ScreenSchema } from "../src/schema"

const decodes = <S extends Schema.Top>(schema: S, value: unknown) =>
	Exit.isSuccess(Effect.runSyncExit(Schema.decodeUnknownEffect(schema as never)(value)))

describe("levels", () => {
	test("LEVEL_IDS lists the three K levels, then the eight grades, in order", () => {
		expect([...LEVEL_IDS]).toEqual([
			"k1",
			"k2",
			"k3",
			"g1",
			"g2",
			"g3",
			"g4",
			"g5",
			"g6",
			"g7",
			"g8",
		])
		expect([...PREK_LEVELS]).toEqual(["k1", "k2"])
		expect([...ELEMENTARY_LEVELS]).toEqual(["g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"])
		for (const id of LEVEL_IDS) expect(decodes(LevelIdSchema, id)).toBe(true)
		expect(decodes(LevelIdSchema, "g9")).toBe(false)
	})

	test("helpers name each level's kind and grade", () => {
		expect(LEVEL_IDS.map(gradeOfLevel)).toEqual([null, null, 0, 1, 2, 3, 4, 5, 6, 7, 8])
		expect(LEVEL_IDS.filter(isElementary)).toEqual(["g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"])
		expect(LEVEL_IDS.filter(isPrekLevel)).toEqual(["k1", "k2"])
		expect(isLevelId("g3")).toBe(true)
		expect(isLevelId("k4")).toBe(false)
		expect(levelOfGrade(0)).toBe("k3")
		expect(levelOfGrade(4)).toBe("g4")
		expect(levelOfGrade(8)).toBe("g8")
		expect(gradeOfLevel("g7")).toBe(gradeOf("7.SP.C.8.a"))
		expect(levelLabel("g2")).toBe("Grade 2")
		// A level's grade matches the grade of the standards it teaches.
		expect(gradeOfLevel("g1")).toBe(gradeOf("1.OA.A.1"))
		expect(gradeOfLevel("k3")).toBe(gradeOf("K.CC.A.1"))
	})
})

describe("equations", () => {
	test("results for all four operations", () => {
		expect(EQUATION_OPS.map((op) => equationResult({ a: 12, b: 3, op }))).toEqual([15, 9, 36, 4])
		expect(EQUATION_WORDS["×"]).toBe("times")
		expect(EQUATION_WORDS["÷"]).toBe("divided by")
	})

	test("a division must be exact and never by zero; no result below zero", () => {
		expect(equationProblem({ a: 12, b: 4, op: "÷" })).toBeUndefined()
		expect(equationProblem({ a: 0, b: 4, op: "÷" })).toBeUndefined()
		expect(equationProblem({ a: 13, b: 4, op: "÷" })).toBe("has a remainder")
		expect(equationProblem({ a: 12, b: 0, op: "÷" })).toBe("divides by zero")
		expect(equationProblem({ a: 2, b: 5, op: "-" })).toBe("is below zero")
		expect(equationProblem({ a: 7, b: 0, op: "×" })).toBeUndefined()
	})

	test("the schema takes × and ÷ and nothing else", () => {
		const eq = {
			type: "equation",
			say: "What is 3 times 4?",
			a: 3,
			b: 4,
			options: [7, 12],
			answer: 12,
		}
		expect(decodes(ScreenSchema, { ...eq, op: "×" })).toBe(true)
		expect(decodes(ScreenSchema, { ...eq, op: "÷", a: 12, b: 3, answer: 4 })).toBe(true)
		expect(decodes(ScreenSchema, { ...eq, op: "*" })).toBe(false)
		expect(decodes(ScreenSchema, { ...eq, op: "x" })).toBe(false)
	})
})
