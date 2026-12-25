/** A flat cut through a solid: the shape it leaves is exact, its labels stay clear, and its name isn't said. */
import { describe, expect, test } from "bun:test"
import { cutAt, type Cut, planeOf, prismOf, pyramidOf, roundOf, sectionOf } from "../src/cuts"
import { modelArt, modelLabel, modelProblem, type Model } from "../src/index"

const box = (l: number, w: number, h: number) =>
	prismOf(
		[
			[0, 0],
			[l, 0],
			[l, h],
			[0, h],
		],
		w,
		false,
	)
const sides = (body: Parameters<typeof sectionOf>[0], cut: Cut) => {
	const met = sectionOf(body, planeOf(body, cut))
	return met
		.map((p, i) => {
			const q = met[(i + 1) % met.length]!
			return Number(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]).toFixed(4))
		})
		.toSorted((a, b) => a - b)
}

describe("the shape a cut leaves", () => {
	test("a box parallel to a face is that face, and on a slant a longer one", () => {
		expect(sides(box(12, 7, 4), { way: "flat", at: 0.3 })).toEqual([7, 7, 12, 12])
		expect(sides(box(12, 7, 4), { way: "upright", at: 0.7 })).toEqual([4, 4, 7, 7])
		expect(sides(box(10, 3, 4), { way: "slanted" })).toEqual([5, 5, 10, 10])
	})

	test("a cube's corner is a triangle with equal sides, and through its middle a hexagon", () => {
		const root2 = Number(Math.SQRT2.toFixed(4))
		expect(sides(box(1, 1, 1), { way: "corner" })).toEqual([root2, root2, root2])
		expect(sides(box(2, 2, 2), { way: "corner", at: 0.5 })).toEqual(Array(6).fill(root2))
	})

	test("a pyramid shrinks toward its point, and straight down it is a triangle or a trapezoid", () => {
		expect(sides(pyramidOf(12, 12, 9), { way: "flat", at: 2 / 3 })).toEqual([4, 4, 4, 4])
		expect(sides(pyramidOf(10, 6, 8), { way: "flat" })).toEqual([3, 3, 5, 5])
		expect(sides(pyramidOf(6, 6, 4), { way: "upright" })).toEqual([5, 5, 6])
		const beside = sides(pyramidOf(8, 8, 8), { way: "upright", at: 0.75 })
		expect(beside).toHaveLength(4)
		expect([beside[0], beside[3]]).toEqual([4, 8])
	})

	test("a round solid leaves a circle, a rectangle or a triangle", () => {
		const flat = sectionOf(roundOf("cone", 6, 10), planeOf(roundOf("cone", 6, 10), { way: "flat" }))
		for (const [x, , z] of flat) expect(Math.hypot(x, z)).toBeCloseTo(3, 2)
		expect(sides(roundOf("cylinder", 5, 9), { way: "upright" }).slice(0, 2)).toEqual([9, 9])
		expect(sides(roundOf("cone", 5, 12), { way: "upright" })).toHaveLength(3)
	})
})

const ENDS = ["right", "hexagon", "trapezoid"] as const
const cuts: Model[] = (
	[
		["box", ["flat", "upright", "slanted", "corner"]],
		["prism", ["flat", "upright"]],
		["pyramid", ["flat", "upright"]],
		["cylinder", ["flat", "upright"]],
		["cone", ["flat", "upright"]],
	] as const
).flatMap(([as, ways]) => ways.map((way): Model => ({ kind: "solid", as, cut: { way } })))
const solids: Model[] = [
	...cuts,
	...ENDS.map((ends): Model => ({ kind: "solid", as: "prism", ends, cut: { way: "flat" } })),
	{ kind: "solid", as: "box", labels: ["12 cm", "7 cm", "4 cm"], cut: { way: "flat" } },
	{ kind: "solid", as: "prism", ends: "right", labels: ["8 cm", "6 cm", "10 cm", "5 cm"] },
	{ kind: "solid", as: "prism", ends: "hexagon", labels: ["5 cm", "13 cm"] },
	{ kind: "solid", as: "prism", ends: "trapezoid", labels: ["10 cm", "14 cm", "8 cm", "250 cm"] },
	{ kind: "solid", as: "pyramid", size: [10, 6, 8], labels: ["10 cm", "6 cm", "8 cm"] },
]

describe("solids drawn from their points", () => {
	test("each is drawn inside its box, with no line through a label", () => {
		for (const model of solids) {
			expect(modelProblem(model)).toBeUndefined()
			const art = modelArt(model)
			expect(JSON.stringify(art)).not.toMatch(/NaN|null/)
			const lines = art.prims.flatMap((p) => {
				if (p.t === "line") return [[p.x1, p.y1, p.x2, p.y2]]
				if (p.t !== "path") return []
				const at = p.d.match(/-?[\d.]+/g)!.map(Number)
				return at.slice(0, -2).flatMap((x, i) => (i % 2 ? [] : [[x, ...at.slice(i + 1, i + 4)]]))
			}) as [number, number, number, number][]
			for (const text of art.texts) {
				const half = (text.text.length * text.size * 0.58) / 2
				expect(text.x - half).toBeGreaterThanOrEqual(0)
				expect(text.x + half).toBeLessThanOrEqual(art.w)
				for (const [x1, y1, x2, y2] of lines)
					for (let t = 0; t <= 1; t += 0.02) {
						const inside =
							Math.abs(x1 + (x2 - x1) * t - text.x) < half &&
							Math.abs(y1 + (y2 - y1) * t - text.y) < text.size * 0.4
						expect(inside).toBe(false)
					}
			}
		}
	})

	test("a cut is described by where it goes, never by the shape it leaves", () => {
		for (const model of cuts) {
			const said = modelLabel(model).split("with a flat cut")[1]!
			expect(said.length).toBeGreaterThan(8)
			expect(said).not.toMatch(/triang|rectang|square|trapez|hexagon|circle|round|sides? of/)
		}
		const slice: Model = { kind: "slice", as: "pyramid", cut: { way: "upright", at: 0.75 } }
		expect(modelLabel(slice)).toBe("a flat shape with 4 straight sides")
		expect(cutAt({ way: "corner" })).toBeCloseTo(1 / 3)
	})

	test("what can't be cut or labelled is said", () => {
		const cut = { way: "slanted" } as const
		expect(modelProblem({ kind: "solid", as: "cone", cut })).toContain("only a box")
		expect(modelProblem({ kind: "solid", as: "sphere", cut })).toContain("sphere")
		expect(modelProblem({ kind: "solid", as: "box", ends: "right" })).toContain("only a prism")
		expect(
			modelProblem({
				kind: "solid",
				as: "pyramid",
				labels: ["6", "4", ""],
				cut: { way: "flat" },
			}),
		).toContain("height")
	})
})
