import { describe, expect, test } from "bun:test"
import { STANDARDS, normalizeStandard, standard } from "../src/index"

describe("Common Core standards", () => {
	test("short, long and prefixed codes normalise to the long form", () => {
		expect(normalizeStandard("K.CC.4a")).toBe("K.CC.B.4.a")
		expect(normalizeStandard("CCSS.MATH.CONTENT.K.CC.B.4.a")).toBe("K.CC.B.4.a")
		expect(normalizeStandard("RF.K.2a")).toBe("RF.K.2.a")
		expect(normalizeStandard("MP7")).toBe("MP7")
	})
	test("every standard looks itself up", () => {
		expect(STANDARDS.length).toBeGreaterThan(80)
		for (const s of STANDARDS) expect(standard(s.code)?.code).toBe(s.code)
	})
	test("unknown codes are rejected", () => {
		expect(normalizeStandard("NOPE.1")).toBeNull()
	})
})
