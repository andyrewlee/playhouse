import { describe, expect, test } from "bun:test"
import {
	LEVEL_IDS,
	gridProblems,
	robotTurns,
	runProgram,
	shortestPath,
	toBlocks,
	type Screen,
} from "@playhouse/curriculum"
import { CourseLessonSchema } from "@playhouse/curriculum/schema"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Schema from "effect/Schema"
import { COMPUTING_PRACTICE, computingPractice, robotScreen, ROBOT_SETS } from "./computing"

const decodes = (v: unknown) =>
	Exit.isSuccess(Effect.runSyncExit(Schema.decodeUnknownEffect(CourseLessonSchema)(v)))

type Of<T extends Screen["type"]> = Extract<Screen, { type: T }>

describe("Thinking like a computer", () => {
	test("tagged PK.CS, with a program, a bug, a robot and a next word, then done", () => {
		for (const level of LEVEL_IDS) {
			const l = computingPractice(level, 7)
			expect(l.standards).toEqual(["PK.CS"])
			expect(COMPUTING_PRACTICE.standards).toEqual(["PK.CS"])
			expect(l.interactive!.screens.map((s) => s.type)).toEqual([
				"program",
				"debug",
				"teach-robot",
				"program",
				"next-word",
				"done",
			])
			expect(decodes(l)).toBe(true)
		}
	})

	test("every grid can be solved, and grows with the level; K3 and the grades have repeats", () => {
		for (const level of LEVEL_IDS) {
			for (let seed = 1; seed <= 40; seed++) {
				const programs = computingPractice(level, seed).interactive!.screens.filter(
					(s): s is Of<"program"> => s.type === "program",
				)
				for (const p of programs) {
					expect(gridProblems(p.grid)).toEqual([])
					expect(p.grid.size).toBe(
						{ k1: 3, k2: 4, k3: 5, g1: 5, g2: 5, g3: 5, g4: 5, g5: 5, g6: 5, g7: 5, g8: 5 }[level],
					)
					expect(!!p.loops).toBe(level !== "k1" && level !== "k2")
					const way = shortestPath(p.grid)!
					expect(runProgram(p.grid, toBlocks(way, !!p.loops)).end).toBe("goal")
				}
			}
		}
	})

	test("each debug screen has exactly one wrong step, and the fix works", () => {
		for (const level of LEVEL_IDS) {
			for (let seed = 1; seed <= 40; seed++) {
				const d = computingPractice(level, seed).interactive!.screens[1] as Of<"debug">
				expect(d.wrong).toBeGreaterThanOrEqual(0)
				expect(d.wrong).toBeLessThan(d.steps.length)
				if (level === "k1") expect(d.grid).toBeUndefined()
				if (level === "k3") expect(d.grid).toBeDefined()
				if (d.grid) {
					const arrows = d.steps.map((s) => ({ dir: s.arrow!, times: 1 }))
					expect(runProgram(d.grid, arrows).end).not.toBe("goal")
					arrows[d.wrong] = { dir: d.fix!.arrow!, times: 1 }
					expect(runProgram(d.grid, arrows).end).toBe("goal")
				}
			}
		}
	})

	test("the robot gets exactly one guess wrong, and one more example fixes it", () => {
		for (const level of LEVEL_IDS) {
			for (const set of ROBOT_SETS) {
				const s = robotScreen(level, set) as Of<"teach-robot">
				const turns = robotTurns(s.examples, s.tests)
				const wrong = turns.filter((t) => !t.right)
				expect(wrong).toHaveLength(1)
				expect(wrong[0]!.after).toBe(s.tests[wrong[0]!.test]!.group)
			}
		}
	})

	test("the next word is one of the choices, with fewer choices at K1", () => {
		const k1 = computingPractice("k1", 3).interactive!.screens[4] as Of<"next-word">
		const k3 = computingPractice("k3", 3).interactive!.screens[4] as Of<"next-word">
		expect(k1.options).toHaveLength(2)
		expect(k3.options).toHaveLength(3)
		expect(k3.options[k3.answer]).toBeDefined()
	})

	test("the same seed gives the same set", () => {
		expect(computingPractice("k2", 11)).toEqual(computingPractice("k2", 11))
	})
})
