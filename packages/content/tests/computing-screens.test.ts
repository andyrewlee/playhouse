/**
 * The computing screens (program, debug, teach-robot, next-word) pass through the shared converter
 * in lib/screens.ts from every level's source, and are checked by screenProblems.
 */
import { describe, expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import { join } from "node:path"
import { importCanonical } from "../src/import/canonical"
import { REPO_ROOT } from "../src/index"
import { ImportReport } from "../src/lib/util"
import { ScreenSchema } from "@playhouse/curriculum/schema"
import * as Schema from "effect/Schema"
import { SOURCE_PARSE } from "../src/canonical/schema"
import { computingScreen, screenProblems } from "../src/lib/screens"

const PROGRAM = {
	type: "program",
	say: "Help the bunny get to the carrot.",
	grid: {
		size: 4,
		start: [0, 0],
		goal: { row: 3, col: 3 },
		rocks: [{ row: 1, col: 1 }],
		character: "rabbit",
		goal_picture: "carrot",
	},
	loops: true,
	max_steps: 8,
}
const DEBUG_PICTURES = {
	type: "debug",
	say: "Which step is wrong?",
	steps: ["seed", { picture: "fire", name: "fire" }, "sprout"],
	wrong: 1,
	fix: "water",
}
const DEBUG_ARROWS = {
	type: "debug",
	say: "The bunny went the wrong way. Which arrow is wrong?",
	grid: { size: 3, start: [0, 0], goal: [0, 2] },
	steps: ["right", "down"],
	wrong: 1,
	fix: "right",
}
const ROBOT = {
	type: "teach-robot",
	say: "Teach the robot: fruit in the basket, toys in the box.",
	groups: [
		{ picture: "basket", text: "Fruit" },
		{ picture: "box", text: "Toys" },
	],
	examples: [
		{ picture: "apple", group: 0, looks: ["red", "round"] },
		{ picture: "car", group: 1, looks: ["blue", "wheels"] },
	],
	tests: [{ picture: "ball", group: 1, looks: ["red", "round"] }],
}
const NEXT = {
	type: "next-word",
	say: "Twinkle, twinkle, little what?",
	words: "Twinkle, twinkle, little",
	options: ["star", "car", "cake"],
	answer: "star",
}

describe("the shared computing converter", () => {
	test("reads each type, with snake_case or camelCase keys and [row, col] squares", () => {
		const p = computingScreen(PROGRAM, { say: "" }) as Extract<Screen, { type: "program" }>
		expect(p).toMatchObject({ type: "program", say: PROGRAM.say, loops: true, maxSteps: 8 })
		expect(p.grid).toEqual({
			size: 4,
			start: { row: 0, col: 0 },
			goal: { row: 3, col: 3 },
			rocks: [{ row: 1, col: 1 }],
			character: "rabbit",
			goalPicture: "carrot",
		})
		expect(computingScreen(DEBUG_PICTURES, { say: "" })).toMatchObject({
			type: "debug",
			steps: [{ picture: "seed" }, { picture: "fire", name: "fire" }, { picture: "sprout" }],
			wrong: 1,
			fix: { picture: "water" },
		})
		expect(computingScreen(DEBUG_ARROWS, { say: "" })).toMatchObject({
			steps: [{ arrow: "right" }, { arrow: "down" }],
			fix: { arrow: "right" },
		})
		expect(computingScreen(ROBOT, { say: "" })).toMatchObject({
			type: "teach-robot",
			examples: [{ picture: "apple", group: 0, looks: ["red", "round"] }, { group: 1 }],
		})
		expect(computingScreen(NEXT, { say: "" })).toMatchObject({
			type: "next-word",
			words: "Twinkle, twinkle, little",
			answer: 0,
			options: [{ picture: "star" }, { picture: "car" }, { picture: "cake" }],
		})
		expect(computingScreen({ type: "tap_choice" }, { say: "x" })).toBeNull()
	})

	test("valid screens have no problems; broken ones say why", () => {
		for (const raw of [PROGRAM, DEBUG_PICTURES, DEBUG_ARROWS, ROBOT, NEXT])
			expect(screenProblems(computingScreen(raw, { say: "" })!)).toEqual([])
		const walled = computingScreen(
			{
				...PROGRAM,
				grid: {
					size: 3,
					start: [0, 0],
					goal: [2, 2],
					rocks: [
						[0, 1],
						[1, 0],
					],
				},
			},
			{ say: "" },
		)!
		expect(screenProblems(walled)).toContain("program no way from start to goal around the rocks")
		expect(
			screenProblems(
				computingScreen({ ...PROGRAM, grid: { ...PROGRAM.grid, size: 7 } }, { say: "" })!,
			),
		).toContain("program grid size must be 3, 4 or 5")
		expect(
			screenProblems(computingScreen({ ...DEBUG_ARROWS, steps: ["right", "right"] }, { say: "" })!),
		).toContain("debug steps already reach the goal, so no step is wrong")
		expect(screenProblems(computingScreen({ ...DEBUG_ARROWS, fix: "up" }, { say: "" })!)).toContain(
			"debug fix does not reach the goal",
		)
		expect(
			screenProblems(computingScreen({ ...DEBUG_PICTURES, wrong: 5 }, { say: "" })!),
		).toContain("debug wrong is not a step")
		expect(
			screenProblems(computingScreen({ ...ROBOT, examples: [ROBOT.examples[0]] }, { say: "" })!),
		).toContain("teach-robot needs 2+ examples, each with a group")
		expect(
			screenProblems(computingScreen({ ...ROBOT, groups: [{ picture: "box" }] }, { say: "" })!),
		).toContain("teach-robot needs exactly 2 groups")
		expect(screenProblems(computingScreen({ ...NEXT, answer: "moon" }, { say: "" })!)).toContain(
			"next-word answer out of range",
		)
	})
})

describe("the importers accept the computing screens", () => {
	test("K1's computing lessons import with their computing screens, written as the app plays them", () => {
		const report = new ImportReport()
		const k1 = importCanonical(join(REPO_ROOT, "content", "k1"), REPO_ROOT, report)!
		const types = new Set(
			k1.units.flatMap((u) =>
				u.lessons.flatMap((l) => (l.interactive?.screens ?? []).map((s) => s.type)),
			),
		)
		for (const t of ["debug", "teach-robot", "next-word"])
			expect(types.has(t as Screen["type"])).toBe(true)
		expect(report.warnings).toEqual([])
	})

	test("canonical source (K2) writes them in the model's own shape, and the schema takes them", () => {
		for (const raw of [PROGRAM, DEBUG_PICTURES, DEBUG_ARROWS, ROBOT, NEXT]) {
			const screen = computingScreen(raw, {
				say: raw.say,
				hints: ["Follow the arrows with your finger."],
			})!
			const decoded = Schema.decodeUnknownSync(
				ScreenSchema,
				SOURCE_PARSE,
			)(JSON.parse(JSON.stringify(screen)))
			expect(decoded).toEqual(screen)
			expect(screenProblems(decoded)).toEqual([])
		}
		// The looser source forms (snake_case keys, [row, col] squares) are not the canonical form.
		expect(() => Schema.decodeUnknownSync(ScreenSchema, SOURCE_PARSE)(PROGRAM)).toThrow()
	})
})
