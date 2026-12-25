/** The math tools: every one a child sets can be set right, by touch and by buttons, and drawn. */
import { describe, expect, test } from "bun:test"
import {
	blankModel,
	LINES_SHOWN,
	markName,
	modelArt,
	modelLabel,
	modelMatches,
	modelProblem,
	seenOnly,
	modelSpots,
	modelSteps,
	type Model,
} from "../src/index"

const TOOLS: Model[] = [
	{ kind: "fraction", parts: 12, shaded: 7, as: "circle" },
	{ kind: "fraction", parts: 8, shaded: 3 },
	{ kind: "fraction", parts: 4, shaded: 3, as: "circle" },
	{ kind: "number-line", from: 0, to: 2, parts: 3, point: 4 / 3 },
	{ kind: "number-line", from: -5, to: 5, point: -2 },
	{ kind: "array", rows: 3, columns: 6 },
	{
		kind: "coordinate-plane",
		max: 6,
		points: [
			{ x: 2, y: 5 },
			{ x: 4, y: 0 },
		],
	},
	{ kind: "clock", hour: 9, minute: 45 },
	{ kind: "base-ten", hundreds: 1, tens: 3, ones: 4 },
]

/** The next move that gets nearer: a touch when there is one that does, else a button. */
function reach(asked: Model): number {
	let set = blankModel(asked)
	const seen = new Set<string>()
	let edge: { model: Model; moves: number }[] = [{ model: set, moves: 0 }]
	while (edge.length > 0 && seen.size < 20000) {
		const next: typeof edge = []
		for (const { model, moves } of edge) {
			if (modelMatches(model, asked)) return moves
			for (const to of [
				...modelSpots(model).map((spot) => spot.next),
				...modelSteps(model).flatMap((step) => step.next ?? []),
			]) {
				const key = JSON.stringify(to)
				if (seen.has(key)) continue
				seen.add(key)
				next.push({ model: to, moves: moves + 1 })
			}
		}
		edge = next
	}
	return Infinity
}

describe("math tools", () => {
	test("each can be set to what is asked in a few moves, and doesn't start there", () => {
		for (const tool of TOOLS) {
			expect(modelProblem(tool)).toBeUndefined()
			const moves = reach(tool)
			expect([tool.kind, moves > 0 && moves <= 12]).toEqual([tool.kind, true])
		}
	})

	test("lines, rays and segments are drawn inside the box however they are turned, and never named", () => {
		for (const show of LINES_SHOWN)
			for (const turn of [0, 35, 90, 215]) {
				const model = { kind: "lines", show, turn } as const
				const numbers = JSON.stringify(modelArt(model).prims).match(/-?\d+(\.\d+)?/g)!
				expect(numbers.map(Number).every((n) => n >= 0 && n <= 100)).toBe(true)
				expect(modelLabel(model)).not.toMatch(/ray|segment|parallel|perpendicular|intersect/)
				expect(modelSteps(model)).toEqual([])
			}
		expect(modelLabel({ kind: "coordinate-plane", max: 5, points: [] })).toBe(
			"a grid with no points on it",
		)
	})

	test("graphs and coins are drawn whole, and a graph that would not fit is refused", () => {
		const bars = [
			{ label: "cats", value: 7 },
			{ label: "guinea pigs", value: 4 },
			{ label: "fish", value: 0 },
		]
		const bar = { kind: "graph", as: "bar", title: "Pets on our street", bars } as const
		const picture = { ...bar, as: "picture", step: 2 } as const
		for (const model of [bar, picture] as unknown as Model[]) {
			expect(modelProblem(model)).toBeUndefined()
			const art = modelArt(model)
			for (const text of art.texts) {
				const half = (text.text.length * text.size * 0.58) / 2
				expect(text.x - half).toBeGreaterThanOrEqual(-1)
				expect(text.x + half).toBeLessThanOrEqual(art.w + 1)
				expect(text.y + text.size / 2).toBeLessThanOrEqual(art.h)
			}
		}
		// 3 and a half, 2 and none, then one for the key
		const drawn = modelArt(picture as unknown as Model).prims
		expect(drawn.filter((prim) => prim.t === "circle")).toHaveLength(3 + 2 + 1)
		expect(drawn.filter((prim) => prim.t === "path")).toHaveLength(1)
		expect(modelProblem({ ...bar, bars: [bars[0]!, { label: "ants", value: 60 }] })).toContain("10")
		expect(modelProblem({ ...picture, bars: [...bars], step: 5 } as Model)).toContain("half")
		const coins: Model = { kind: "coins", coins: ["quarter", "dime", "dime", "penny"] }
		expect(modelArt(coins).texts.map((t) => t.text)).toEqual(["25¢", "10¢", "10¢", "1¢"])
		expect(modelLabel(coins)).toBe("a quarter, a dime, a dime, a penny")
	})

	test("a shape cut unevenly has parts of different sizes, and its name doesn't say so", () => {
		const cut: Model = { kind: "fraction", parts: 3, shaded: 0, uneven: true }
		const sizes = modelArt(cut).prims.map((prim) => JSON.stringify(prim))
		expect(new Set(sizes).size).toBe(3)
		expect(modelLabel(cut)).toBe("a bar cut in 3, with 0 shaded")
	})

	test("lines on a grid run to its edges, and names, joins and images can only be looked at", () => {
		const grid = { kind: "coordinate-plane", min: -4, max: 4 } as const
		const points = [
			{ x: 0, y: 1 },
			{ x: 1, y: 3 },
		]
		const drawn = modelArt({ ...grid, points, join: "line" }).prims
		const slope = drawn.filter((p) => p.t === "line" && p.stroke === "red")
		expect(slope).toHaveLength(1)
		// y = 2x + 1 enters at (-2.5, -4) and leaves at (1.5, 4)
		expect(slope[0]).toMatchObject({ x1: 30, y1: 108, x2: 78, y2: 12 })
		expect(seenOnly({ ...grid, points })).toBeUndefined()
		expect(seenOnly({ ...grid, points, join: "line" })).toBeDefined()
		expect(modelProblem({ ...grid, points: points.slice(1), join: "line" })).toContain("two points")
		expect(modelProblem({ ...grid, points, names: ["A"] })).toContain("each point")
	})

	test("a figure that would not fit is refused", () => {
		const y = { name: "liters", max: 40, step: 10 }
		const points = [{ x: 60, y: 10 }]
		expect(
			modelProblem({ kind: "scatter", x: { name: "minutes", max: 50, step: 10 }, y, points }),
		).toContain("on the graph")
		expect(modelProblem({ kind: "transversal", angles: ["x"] })).toContain("8 angles")
		expect(modelProblem({ kind: "crossing", angles: ["x"] })).toContain("4 angles")
		expect(
			modelProblem({ kind: "split-angle", degrees: [200, 170], angles: ["a", "b"] }),
		).toContain("360")
		expect(
			modelProblem({ kind: "inequality", from: 0, to: 5, step: 1, at: 7, side: "left" }),
		).toContain("between")
		expect(modelProblem({ kind: "spinner", sections: ["a", "b"], sizes: [1] })).toContain("size")
		expect(modelProblem({ kind: "solid", as: "cylinder", labels: ["3"] })).toContain("radius")
		expect(modelProblem({ kind: "solid", as: "box", cubes: true })).toContain("size")
		expect(modelProblem({ kind: "solid", as: "cone", size: [1, 2, 3] })).toContain("only a box")
		expect(modelProblem({ kind: "protractor", rays: [0] })).toContain("two")
		expect(modelProblem({ kind: "table", head: ["a", "b"], rows: [["1"]] })).toContain(
			"each heading",
		)
		expect(modelProblem({ kind: "ruler", unit: "inches", length: 6, to: 4.3, parts: 4 })).toContain(
			"on a mark",
		)
		expect(modelProblem({ kind: "fraction", as: "triangles", parts: 3, shaded: 0 })).toContain(
			"2 or 4",
		)
	})

	test("each is drawn inside its box, with nothing that isn't a number", () => {
		for (const tool of [...TOOLS, { kind: "angle", degrees: 120 } as const]) {
			const art = modelArt(tool)
			expect(JSON.stringify(art)).not.toContain("null")
			expect(JSON.stringify(art)).not.toContain("NaN")
			for (const text of art.texts) {
				expect(text.x).toBeGreaterThanOrEqual(0)
				expect(text.x).toBeLessThanOrEqual(art.w)
				expect(text.y).toBeLessThanOrEqual(art.h)
			}
			expect(modelLabel(tool).length).toBeGreaterThan(5)
		}
	})

	test("what can't be drawn is said", () => {
		expect(modelProblem({ kind: "fraction", parts: 4, shaded: 5 })).toContain("shaded")
		expect(modelProblem({ kind: "number-line", from: 0, to: 1, parts: 3, point: 0.5 })).toContain(
			"tick",
		)
		expect(modelProblem({ kind: "number-line", from: 0, to: 100, point: 5 })).toContain("40")
		expect(modelProblem({ kind: "coordinate-plane", max: 5, points: [{ x: 6, y: 1 }] })).toContain(
			"grid",
		)
	})

	test("blocks count by what they are worth: 12 ones are a ten and 2", () => {
		expect(
			modelMatches({ kind: "base-ten", tens: 0, ones: 12 }, { kind: "base-ten", tens: 1, ones: 2 }),
		).toBe(true)
	})
})

test("a line plot draws an X for each measurement above its mark, and says so", () => {
	const plot: Model = {
		kind: "number-line",
		from: 2,
		to: 4,
		parts: 4,
		point: 3.25,
		xs: [0, 0, 1, 0, 0, 3, 0, 0, 0],
	}
	expect(modelProblem(plot)).toBeUndefined()
	expect(modelLabel(plot)).toBe("a line plot from 2 to 4, with 1 X at 2 1/2, 3 Xs at 3 1/4")
	const { xs: _, ...line } = plot
	const art = modelArt(plot)
	// four Xs of two strokes each, in place of the line's one dot
	expect(art.prims.length).toBe(modelArt(line).prims.length + 8 - 1)
	expect(art.texts.map((t) => t.text)).toContain("3 1/4")
	expect(modelProblem({ ...plot, xs: [1, 2] })).toContain("9 marks")
})

test("negative numbers on a drawing, and in its words, have a true minus sign", () => {
	const grid: Model = { kind: "coordinate-plane", min: -4, max: 4, points: [{ x: -3, y: 1 }] }
	const marks = modelArt(grid).texts.map((t) => t.text)
	expect(marks).toContain("\u22124")
	expect(marks.join(" ")).not.toContain("-")
	expect(modelLabel(grid)).toBe("a grid with a point at (\u22123, 1)")
	const line: Model = { kind: "number-line", from: -3, to: 0, parts: 2, point: -2.5 }
	expect(modelLabel(line)).toBe("a number line from \u22123 to 0, with a point at \u22122.5")
	expect([0, 1, 5, 6].map((i) => markName(line, i))).toEqual([
		"\u22123",
		"\u22122 1/2",
		"\u22121/2",
		"0",
	])
})
