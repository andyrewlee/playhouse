import { describe, expect, test } from "bun:test"
import { DIAGRAM_NAMES, DIAGRAM_W, DIAGRAMS, toSvg } from "../src/index"
import { CONTINENTS, flat, inside, type Continent, type LonLat } from "../src/maps"

describe("the diagrams to label", () => {
	for (const name of DIAGRAM_NAMES) {
		const d = DIAGRAMS[name]
		test(name, () => {
			expect(toSvg([...d.prims])).not.toContain("NaN")
			expect(d.sources.length).toBeGreaterThan(0)
			const names = d.parts.map((p) => p.name)
			expect(names.length).toBeGreaterThanOrEqual(3)
			expect(names.length).toBeLessThanOrEqual(12)
			expect(new Set(names).size).toBe(names.length)
			// the word bank is in ABC order, so the parts must not be
			expect(names).not.toEqual(names.toSorted((a, b) => a.localeCompare(b, "en")))
			for (const p of d.parts) {
				for (const [x, y] of [p.at, p.tag ?? p.at]) {
					expect(x, p.name).toBeGreaterThanOrEqual(8)
					expect(x, p.name).toBeLessThanOrEqual(DIAGRAM_W - 8)
					expect(y, p.name).toBeGreaterThanOrEqual(8)
					expect(y, p.name).toBeLessThanOrEqual(d.h - 8)
				}
				expect(p.job.length, p.name).toBeGreaterThan(5)
			}
			// two numbers never touch
			const tags = d.parts.map((p) => p.tag ?? p.at)
			tags.forEach(([x, y], i) => {
				for (const [x2, y2] of tags.slice(i + 1))
					expect(Math.hypot(x - x2, y - y2), names[i]).toBeGreaterThan(28)
			})
			// what is printed never gives a name away
			for (const t of d.texts ?? [])
				for (const n of names) expect(t.text.toLowerCase()).not.toContain(n.toLowerCase())
			expect(JSON.stringify([d.title, d.parts, d.texts])).not.toMatch(/[—–]/)
		})
	}

	test("each number on the world map is on its own continent, and the oceans' are at sea", () => {
		const scale = DIAGRAM_W / 360
		const back = ([x, y]: readonly [number, number]): LonLat => [x / scale - 170, 88 - y / scale]
		expect(back(flat(-170, 88, scale)([20, 30]))[0]).toBeCloseTo(20)
		for (const p of DIAGRAMS["world-map"].parts) {
			const on = (Object.keys(CONTINENTS) as Continent[]).filter((c) =>
				CONTINENTS[c].some((outline) => inside(back(p.at), outline)),
			)
			expect([p.name, on]).toEqual([p.name, p.name.endsWith("Ocean") ? [] : [p.name as Continent]])
		}
	})

	test("the moon goes around the way it does seen from above the North Pole", () => {
		const { parts } = DIAGRAMS["moon-phases"]
		const at = (name: string) => parts.find((p) => p.name === name)!.at
		// sunlight comes from the left: new moon on the sun's side, then counterclockwise
		expect(at("new moon")[0]).toBeLessThan(at("Earth")[0])
		expect(at("full moon")[0]).toBeGreaterThan(at("Earth")[0])
		expect(at("first quarter")[1]).toBeGreaterThan(at("Earth")[1])
		expect(at("third quarter")[1]).toBeLessThan(at("Earth")[1])
	})
})
