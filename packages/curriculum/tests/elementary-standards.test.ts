import { describe, expect, test } from "bun:test"
import {
	ELEMENTARY_STANDARDS,
	GRADE_STANDARDS,
	STANDARDS,
	gradeOf,
	normalizeStandard,
	standard,
} from "../src/index"

// Leaf-code counts per grade, checked against thecorestandards.org (Dec 2026).
const COUNTS: Record<number, { ela: number; math: number }> = {
	1: { ela: 72, math: 23 },
	2: { ela: 63, math: 27 },
	3: { ela: 79, math: 33 },
	4: { ela: 75, math: 34 },
	5: { ela: 73, math: 34 },
	6: { ela: 79, math: 42 }, // 69 + 10 history reading (RH)
	7: { ela: 76, math: 37 }, // 66 + 10 science reading (RST)
	8: { ela: 86, math: 33 }, // 68 + 18 writing in history and science (WHST)
}

const ELA = /^(RL|RI|RF|W|SL|L)\.([1-8])\.(\d+)(\.[a-j])?$/
// Grades 6 to 8 literacy in history, science and technical subjects, one strand per grade.
const BAND = /^(RH|RST|WHST)\.6-8\.(\d+)(\.[a-f])?$/
const MATH = /^([1-8])\.(OA|NBT|NF|MD|G|RP|NS|EE|F|SP)\.([A-D])\.(\d+)(\.[a-d])?$/

describe("grade 1 to 8 standards", () => {
	for (const [g, list] of Object.entries(GRADE_STANDARDS)) {
		test(`grade ${g} has every leaf code once, in canonical form`, () => {
			const want = COUNTS[Number(g)]!
			expect(list.filter((s) => s.subject === "ELA").length).toBe(want.ela)
			expect(list.filter((s) => s.subject === "Math").length).toBe(want.math)
			expect(new Set(list.map((s) => s.code)).size).toBe(list.length)
			for (const s of list) {
				const m = ELA.exec(s.code) ?? MATH.exec(s.code) ?? BAND.exec(s.code)
				expect(m, s.code).not.toBeNull()
				expect(gradeOf(s.code)).toBe(Number(g))
				expect(s.text).not.toContain("—")
				expect(s.text.length).toBeGreaterThan(10)
			}
		})
	}
	test("no parent code sits beside its lettered parts", () => {
		const codes = new Set(ELEMENTARY_STANDARDS.map((s) => s.code))
		for (const c of codes)
			if (/\.[a-j]$/.test(c)) expect(codes.has(c.replace(/\.[a-j]$/, ""))).toBe(false)
	})
	test("short and prefixed spellings normalise", () => {
		expect(normalizeStandard("3.NF.3a")).toBe("3.NF.A.3.a")
		expect(normalizeStandard("CCSS.MATH.CONTENT.4.NBT.B.5")).toBe("4.NBT.B.5")
		expect(normalizeStandard("rf.1.3G")).toBe("RF.1.3.g")
		expect(normalizeStandard("CCSS.ELA-LITERACY.L.1.1.J")).toBe("L.1.1.j")
		expect(normalizeStandard("5.MD.5c")).toBe("5.MD.C.5.c")
		expect(normalizeStandard("K.CC.4a")).toBe("K.CC.B.4.a")
		expect(normalizeStandard("RL.1.8")).toBeNull()
		expect(normalizeStandard("2.NF.A.1")).toBeNull()
		expect(normalizeStandard("6.RP.3c")).toBe("6.RP.A.3.c")
		expect(normalizeStandard("CCSS.MATH.CONTENT.8.F.B.4")).toBe("8.F.B.4")
		expect(normalizeStandard("7.SP.8b")).toBe("7.SP.C.8.b")
		expect(normalizeStandard("CCSS.ELA-LITERACY.WHST.6-8.1.A")).toBe("WHST.6-8.1.a")
		expect(normalizeStandard("rst.6-8.7")).toBe("RST.6-8.7")
		expect(normalizeStandard("WHST.6-8.3")).toBeNull()
		expect(normalizeStandard("W.6.2f")).toBe("W.6.2.f")
		expect(normalizeStandard("RF.6.3.a")).toBeNull()
		expect(normalizeStandard("RL.7.8")).toBeNull()
	})
	test("every standard looks itself up and Kindergarten stays separate", () => {
		for (const s of ELEMENTARY_STANDARDS) expect(standard(s.code).code).toBe(s.code)
		expect(STANDARDS.every((s) => gradeOf(s.code) === 0)).toBe(true)
		expect(gradeOf("MP3")).toBeNull()
	})
})
