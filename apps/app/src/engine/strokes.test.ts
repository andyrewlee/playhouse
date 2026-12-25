import { describe, expect, test } from "bun:test"
import { COURSE } from "../course/data"
import { glyphOf, strokesDrawn, strokesFor, type Point } from "./strokes"

describe("the strokes of letters and numbers", () => {
	test("every letter and number the course asks a child to trace has its strokes", () => {
		const asked = [...COURSE.lessons.values()]
			.flatMap((l) => l.interactive?.screens ?? [])
			.flatMap((s) =>
				s.type === "trace" ? [s.case === "lower" ? s.glyph.toLowerCase() : s.glyph] : [],
			)
		expect(asked.length).toBeGreaterThan(50)
		expect(asked.filter((g) => strokesFor(g) === undefined)).toEqual([])
	})

	test("all letters and numbers stay between the lines", () => {
		for (const sign of "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
			const glyph = glyphOf(sign)
			expect(glyph).toBeDefined()
			for (const [x, y] of glyph!.strokes.flat()) {
				expect(x).toBeGreaterThanOrEqual(-0.01)
				expect(x).toBeLessThanOrEqual(glyph!.width + 0.11)
				expect(y).toBeGreaterThanOrEqual(-1.01)
				expect(y).toBeLessThanOrEqual(2.01)
			}
		}
	})

	test("the pencil starts where children are taught to: tall letters at the top, round ones at c", () => {
		const start = (sign: string) => glyphOf(sign)!.strokes[0]![0]!
		for (const sign of "bhklBDLMT1") expect(start(sign)[1]).toBe(2)
		for (const sign of "adgqc") expect(start(sign)).toEqual(start("c"))
		expect(start("e")[1]).toBe(0.5)
		expect(glyphOf("i")!.strokes).toHaveLength(2)
	})

	test("a short word is laid out in a row, and a sign without strokes has none", () => {
		expect(strokesFor("cat")!.width).toBeCloseTo(1 + 1 + 0.8 + 2 * 0.55)
		expect(strokesFor("cat")!.strokes).toHaveLength(5)
		expect(strokesFor("?")).toBeUndefined()
	})
})

describe("how much of a letter is drawn", () => {
	const a = strokesFor("a")!.strokes.map((s) => s.map(([x, y]): Point => [x * 55, y * 55]))
	const [round, stick] = [a[0]!, a[1]!]
	const half = Math.floor(round.length / 2)

	test("a finger lifted halfway round goes on with the same stroke", () => {
		expect(strokesDrawn(a, [], 14)).toBe(0)
		expect(strokesDrawn(a, [round.slice(0, half)], 14)).toBe(0)
		expect(strokesDrawn(a, [round.slice(0, half), round.slice(half)], 14)).toBe(1)
		expect(strokesDrawn(a, [round, stick], 14)).toBe(2)
	})
	test("a wobbly line counts, and taps and a line elsewhere don't", () => {
		expect(strokesDrawn(a, [round.map(([x, y], i) => [x + (i % 2 ? 7 : -7), y + 5])], 14)).toBe(1)
		expect(strokesDrawn(a, [[[70, 40]], [[60, 5]]], 14)).toBe(0)
		expect(
			strokesDrawn(
				a,
				[
					[
						[-60, -60],
						[-20, -60],
					],
				],
				14,
			),
		).toBe(0)
	})
	test("every letter and number is finished by following its own strokes", () => {
		for (const sign of "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
			const strokes = strokesFor(sign)!.strokes.map((s) =>
				s.map(([x, y]): Point => [x * 55, y * 55]),
			)
			expect(strokesDrawn(strokes, strokes, 14)).toBe(strokes.length)
		}
	})
})
