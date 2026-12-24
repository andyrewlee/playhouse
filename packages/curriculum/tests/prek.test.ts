import { describe, expect, test } from "bun:test"
import {
	PREK_GAP_ACTIVITIES,
	PREK_ROUTINES,
	PREK_STANDARDS,
	STANDARDS,
	isPrekStandard,
	prekFor,
} from "../src/index"

describe("New York State pre-K standards", () => {
	test("29 ELA and 15 math standards with unique codes (there is no PK.MATH.5)", () => {
		expect(PREK_STANDARDS.filter((s) => s.subject === "ELA")).toHaveLength(29)
		expect(PREK_STANDARDS.filter((s) => s.subject === "Math")).toHaveLength(15)
		expect(new Set(PREK_STANDARDS.map((s) => s.code)).size).toBe(PREK_STANDARDS.length)
		expect(isPrekStandard("PK.MATH.5")).toBe(false)
	})

	test("every Kindergarten code a pre-K standard leads into is a real Common Core K code", () => {
		const k = new Set(STANDARDS.map((s) => s.code))
		for (const s of PREK_STANDARDS) for (const c of s.leadsTo) expect(k.has(c)).toBe(true)
	})

	test("every Common Core K ELA and counting standard has a pre-K standard that leads into it", () => {
		const led = new Set(PREK_STANDARDS.flatMap((s) => s.leadsTo))
		const missing = STANDARDS.filter(
			(s) => s.subject === "ELA" || s.domain === "Counting and Cardinality",
		)
			.map((s) => s.code)
			.filter((c) => !led.has(c))
		expect(missing).toEqual([])
	})

	test("prekFor maps K codes and skills to pre-K codes, in document order and without repeats", () => {
		expect(prekFor(["K.CC.B.4.a", "K.CC.B.4.b"])).toEqual(["PK.MATH.3"])
		expect(prekFor(["K.CC.B.5"], ["pat-extend"])).toEqual(["PK.MATH.4a", "PK.MATH.4b", "PK.MATH.9"])
		expect(prekFor(["RF.K.2.a", "K.G.A.1"])).toEqual(["PK.ELAL.2", "PK.MATH.12"])
		expect(prekFor(["PK.MOTOR"])).toEqual([])
	})

	test("routines and gap activities only name real pre-K codes", () => {
		for (const r of PREK_ROUTINES) for (const c of r.prek) expect(isPrekStandard(c)).toBe(true)
		for (const c of Object.keys(PREK_GAP_ACTIVITIES)) expect(isPrekStandard(c)).toBe(true)
	})
})
