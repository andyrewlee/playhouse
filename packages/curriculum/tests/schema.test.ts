import { describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Schema from "effect/Schema"
import {
	CheckItemSchema,
	CourseSchema,
	ScreenSchema,
	StandardCodeSchema,
	decodeCourse,
} from "../src/schema"

const decodes = <S extends Schema.Top>(schema: S, value: unknown) =>
	Exit.isSuccess(Effect.runSyncExit(Schema.decodeUnknownEffect(schema as never)(value)))

describe("course schema", () => {
	test("standard codes must be canonical", () => {
		expect(decodes(StandardCodeSchema, "K.CC.B.4.a")).toBe(true)
		expect(decodes(StandardCodeSchema, "MP7")).toBe(true)
		expect(decodes(StandardCodeSchema, "PK.SEL")).toBe(true)
		expect(decodes(StandardCodeSchema, "K.CC.4a")).toBe(false)
		expect(decodes(StandardCodeSchema, "NOPE.1")).toBe(false)
	})

	test("screens decode by type", () => {
		expect(decodes(ScreenSchema, { type: "done", say: "All done!" })).toBe(true)
		expect(
			decodes(ScreenSchema, {
				type: "count",
				say: "How many?",
				picture: "apple",
				count: 3,
				options: [2, 3],
				answer: 3,
			}),
		).toBe(true)
		expect(
			decodes(ScreenSchema, {
				type: "count",
				say: "How many?",
				picture: "apple",
				count: 3,
				options: [2, 3],
			}),
		).toBe(false)
		expect(decodes(ScreenSchema, { type: "hologram", say: "?" })).toBe(false)
	})

	test("a check item with a short-form code fails", () => {
		const item = { id: "c", prompt: "p", lookFor: "l", ifNotYet: "n", standards: ["RF.K.2a"] }
		expect(decodes(CheckItemSchema, item)).toBe(false)
		expect(decodes(CheckItemSchema, { ...item, standards: ["RF.K.2.a"] })).toBe(true)
	})

	test("decodeCourse reports every problem", async () => {
		const bad = { generatedAt: "now", levels: [{ id: "k9", name: 1 }] }
		const exit = await Effect.runPromiseExit(decodeCourse(bad))
		expect(Exit.isFailure(exit)).toBe(true)
		expect(String(exit)).toContain(`["levels"][0]["id"]`)
		expect(String(exit)).toContain(`["levels"][0]["ages"]`)
		expect(decodes(CourseSchema, { generatedAt: "now", levels: [] })).toBe(true)
	})
})
