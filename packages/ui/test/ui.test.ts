import { describe, expect, test } from "bun:test"
import { CHILD_FONT_PX, CHILD_GAP_PX, TAP_PX, childVars } from "../src/sizes"

describe("research sizes", () => {
	test("targets and text shrink with age, gaps stay 24 px", () => {
		expect(TAP_PX).toEqual({
			k1: 96,
			k2: 80,
			k3: 64,
			g1: 60,
			g2: 56,
			g3: 52,
			g4: 48,
			g5: 48,
			g6: 48,
			g7: 48,
			g8: 48,
		})
		expect(CHILD_FONT_PX).toEqual({
			k1: 24,
			k2: 22,
			k3: 20,
			g1: 20,
			g2: 18,
			g3: 18,
			g4: 16,
			g5: 16,
			g6: 16,
			g7: 16,
			g8: 16,
		})
		expect(CHILD_GAP_PX).toBe(24)
		expect(childVars("k2")).toEqual({
			"--tap": "80px",
			"--child-font": "22px",
			"--child-gap": "24px",
		})
	})
})
