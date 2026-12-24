import { describe, expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import { ASK_WHY_CHANCE, shouldAskWhy, whyPrompt } from "./askwhy"

describe("how do you know? cards", () => {
	test("about 1 in 4 right answers, fewer at K1", () => {
		expect(ASK_WHY_CHANCE.k2).toBe(1 / 4)
		expect(ASK_WHY_CHANCE.k3).toBe(1 / 4)
		expect(ASK_WHY_CHANCE.k1).toBeLessThan(ASK_WHY_CHANCE.k2)
		const rolls = Array.from({ length: 1000 }, (_, i) => (i + 0.5) / 1000)
		const rate = (level: "k1" | "k2") =>
			rolls.filter((roll) => shouldAskWhy({ level, hint: 0, askedLast: false, roll })).length /
			rolls.length
		expect(rate("k2")).toBeCloseTo(0.25, 2)
		expect(rate("k1")).toBeCloseTo(0.125, 2)
	})

	test("never twice in a row, never after help, never when switched off", () => {
		const base = { level: "k2" as const, hint: 0 as const, askedLast: false, roll: 0 }
		expect(shouldAskWhy(base)).toBe(true)
		expect(shouldAskWhy({ ...base, askedLast: true })).toBe(false)
		expect(shouldAskWhy({ ...base, hint: 1 })).toBe(false)
		expect(shouldAskWhy({ ...base, enabled: false })).toBe(false)
		expect(shouldAskWhy({ ...base, roll: 0.99 })).toBe(false)
	})

	test("every screen type gets short words for the grown-up, with no em dashes", () => {
		const screens: Screen[] = [
			{ type: "count", say: "", picture: "duck", count: 3, options: [2, 3, 4], answer: 3 },
			{ type: "equation", say: "", a: 2, b: 1, op: "+", options: [2, 3, 4], answer: 3 },
			{
				type: "program",
				say: "",
				grid: { size: 3, start: { row: 0, col: 0 }, goal: { row: 0, col: 2 } },
			},
			{ type: "debug", say: "", steps: [{ picture: "seed" }, { picture: "fire" }], wrong: 1 },
			{
				type: "next-word",
				say: "",
				words: "Twinkle, twinkle, little",
				options: [{ picture: "star" }, { picture: "car" }],
				answer: 0,
			},
		]
		for (const s of screens) {
			const p = whyPrompt(s)
			expect(p.length).toBeGreaterThan(10)
			expect(p.length).toBeLessThan(160)
			expect(p).not.toContain("—")
		}
		expect(whyPrompt(screens[0]!)).toContain("How do you know there are 3?")
		expect(whyPrompt(screens[1]!)).toContain("2 plus 1 is 3")
	})
})
