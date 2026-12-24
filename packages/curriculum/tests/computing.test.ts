import { describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Schema from "effect/Schema"
import {
	expandProgram,
	gridProblems,
	pathCells,
	robotFeatures,
	robotGuess,
	robotTurns,
	runProgram,
	shortestPath,
	standard,
	toBlocks,
	type ProgramGrid,
	type RobotItem,
} from "../src"
import { ScreenSchema } from "../src/schema"

const decodes = (value: unknown) =>
	Exit.isSuccess(Effect.runSyncExit(Schema.decodeUnknownEffect(ScreenSchema)(value)))

const grid: ProgramGrid = {
	size: 3,
	start: { row: 0, col: 0 },
	goal: { row: 2, col: 2 },
	rocks: [{ row: 0, col: 1 }],
}

describe("programs on a grid", () => {
	test("a repeat block is that arrow 2 or 3 times", () => {
		expect(
			expandProgram([
				{ dir: "right", times: 2 },
				{ dir: "down", times: 1 },
			]),
		).toEqual(["right", "right", "down"])
		expect(toBlocks(["right", "right", "down", "down", "down", "down"], true)).toEqual([
			{ dir: "right", times: 2 },
			{ dir: "down", times: 3 },
			{ dir: "down", times: 1 },
		])
		expect(toBlocks(["right", "right"])).toEqual([
			{ dir: "right", times: 1 },
			{ dir: "right", times: 1 },
		])
	})

	test("a run reaches the goal, or stops at the rock or edge and names the step", () => {
		const ok = runProgram(grid, [
			{ dir: "down", times: 2 },
			{ dir: "right", times: 2 },
		])
		expect(ok.end).toBe("goal")
		expect(ok.path.at(-1)).toEqual(grid.goal)
		const rock = runProgram(grid, [
			{ dir: "down", times: 1 },
			{ dir: "up", times: 1 },
			{ dir: "right", times: 1 },
		])
		expect(rock).toMatchObject({ end: "rock", failedMove: 2, failedBlock: 2 })
		expect(rock.path.at(-1)).toEqual({ row: 0, col: 0 })
		const edge = runProgram(grid, [{ dir: "left", times: 1 }])
		expect(edge).toMatchObject({ end: "edge", failedMove: 0, failedBlock: 0 })
		expect(runProgram(grid, [{ dir: "down", times: 1 }]).end).toBe("short")
		const past = runProgram(grid, [
			{ dir: "down", times: 2 },
			{ dir: "right", times: 2 },
			{ dir: "up", times: 1 },
		])
		expect(past.end).toBe("past")
	})

	test("the shortest way goes around the rocks", () => {
		const path = shortestPath(grid)!
		expect(path).toHaveLength(4)
		expect(runProgram(grid, toBlocks(path)).end).toBe("goal")
		expect(pathCells(grid, ["down", "right"])).toEqual([
			{ row: 1, col: 0 },
			{ row: 1, col: 1 },
		])
		const walled: ProgramGrid = {
			...grid,
			rocks: [
				{ row: 0, col: 1 },
				{ row: 1, col: 0 },
			],
		}
		expect(shortestPath(walled)).toBeNull()
		expect(gridProblems(walled)).toContain("no way from start to goal around the rocks")
	})

	test("grid checks", () => {
		expect(gridProblems(grid)).toEqual([])
		expect(gridProblems({ ...grid, size: 6 })).toContain("grid size must be 3, 4 or 5")
		expect(gridProblems({ ...grid, goal: { row: 3, col: 0 } })).toContain(
			"a grid square is off the grid",
		)
		expect(gridProblems({ ...grid, goal: grid.start })).toContain(
			"start and goal are the same square",
		)
		expect(gridProblems({ ...grid, rocks: [grid.goal] })).toContain(
			"a rock is on the start or the goal",
		)
	})
})

describe("the robot learns from examples", () => {
	const examples: RobotItem[] = [
		{ picture: "apple", group: 0, looks: ["red", "round"] },
		{ picture: "banana", group: 0, looks: ["yellow", "long"] },
		{ picture: "teddy", group: 1, looks: ["brown", "soft"] },
		{ picture: "car", group: 1, looks: ["blue", "wheels"] },
	]

	test("it sees looks, the picture and token parts, never the group", () => {
		expect(robotFeatures({ token: "circle-red", looks: ["Shiny"] }).sort()).toEqual([
			"circle",
			"red",
			"shiny",
		])
		expect(robotFeatures(examples[0]!)).not.toContain("0")
		expect(robotFeatures(examples[0]!)).toContain("picture:apple")
	})

	test("it guesses the group of the nearest example", () => {
		expect(robotGuess(examples, { picture: "strawberry", looks: ["red", "small"] }).group).toBe(0)
		expect(robotGuess(examples, { picture: "kite", looks: ["blue", "string"] })).toMatchObject({
			group: 1,
			nearest: 3,
			shared: 1,
		})
		// A red, round ball looks like the apple: a silly mistake.
		expect(robotGuess(examples, { picture: "ball", looks: ["red", "round"] }).group).toBe(0)
	})

	test("ties go to the group most tied examples are in, then to the newest example", () => {
		const ex: RobotItem[] = [
			{ token: "circle-red", group: 0 },
			{ token: "square-red", group: 0 },
			{ token: "triangle-blue", group: 1 },
		]
		expect(robotGuess(ex, { token: "triangle-red" }).group).toBe(0)
		expect(robotGuess(ex.slice(1), { token: "square-blue" }).group).toBe(1)
		expect(robotGuess([], { picture: "cat" }).group).toBe(0)
	})

	test("one more example fixes a mistake", () => {
		const tests: RobotItem[] = [
			{ picture: "strawberry", group: 0, looks: ["red", "small"] },
			{ picture: "ball", group: 1, looks: ["red", "round"] },
			{ picture: "kite", group: 1, looks: ["blue", "string"] },
		]
		expect(robotTurns(examples, tests)).toEqual([
			{ test: 0, guess: 0, right: true },
			{ test: 1, guess: 0, right: false, after: 1 },
			{ test: 2, guess: 1, right: true },
		])
	})
})

describe("computing screens in the course model", () => {
	test("PK.CS is a program code", () => {
		expect(standard("PK.CS").domain).toContain("Computational thinking")
	})

	test("the four new screen types decode", () => {
		expect(decodes({ type: "program", say: "Help the bunny.", grid, loops: true })).toBe(true)
		expect(decodes({ type: "program", say: "Help the bunny." })).toBe(false)
		expect(
			decodes({
				type: "debug",
				say: "Which step is wrong?",
				steps: [{ picture: "seed" }, { picture: "fire" }, { picture: "sprout" }],
				wrong: 1,
				fix: { picture: "water" },
			}),
		).toBe(true)
		expect(
			decodes({
				type: "debug",
				say: "Find the bug.",
				steps: [{ arrow: "down" }, { arrow: "sideways" }],
				wrong: 1,
			}),
		).toBe(false)
		expect(
			decodes({
				type: "teach-robot",
				say: "Teach the robot.",
				groups: [
					{ picture: "basket", text: "Fruit" },
					{ picture: "box", text: "Toys" },
				],
				examples: [{ picture: "apple", group: 0, looks: ["red"] }],
				tests: [{ picture: "ball", group: 1 }],
			}),
		).toBe(true)
		expect(
			decodes({
				type: "next-word",
				say: "What comes next?",
				words: "Twinkle, twinkle, little",
				options: [{ picture: "star" }, { picture: "car" }],
				answer: 0,
			}),
		).toBe(true)
	})
})
