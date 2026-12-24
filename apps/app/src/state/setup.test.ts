/** Which grade each subject comes from, as it is kept in the settings. */
import { describe, expect, test } from "bun:test"
import { DEFAULT_SETTINGS, type Settings } from "../engine/settings"
import { setupOf, withSetup, withSubject } from "./setup"

const at = (level: "g3" | "g4"): Settings => ({
	...DEFAULT_SETTINGS,
	current: { ...DEFAULT_SETTINGS.current, level },
})

describe("each subject's grade", () => {
	test("a subject moves to another grade and back to the child's own", () => {
		const ahead = withSubject(at("g4"), "math", "g5")
		expect(setupOf(ahead).subjects).toEqual({ math: "g5" })
		expect(setupOf(withSubject(ahead, "math", "g4")).subjects).toBeUndefined()
	})

	test("a new level starts with every subject in it", () => {
		const ahead = withSubject(at("g4"), "math", "g5")
		expect(setupOf(withSetup(ahead, { level: "g3" })).subjects).toBeUndefined()
		expect(setupOf(withSetup(ahead, { level: "g4" })).subjects).toEqual({ math: "g5" })
	})

	test("a placement ahead in math brings math from there", () => {
		const placed = withSetup(at("g3"), {
			level: "g3",
			strands: { math: "g5-m01-l01", language: "g3-r01-l01" },
			placedOn: "2026-09-08",
		})
		expect(setupOf(placed).subjects).toEqual({ math: "g5" })
	})
})
