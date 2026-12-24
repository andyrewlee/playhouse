import { describe, expect, test } from "bun:test"
import type { CheckItem } from "@playhouse/curriculum"
import {
	checkKey,
	emptyProgress,
	exportProgress,
	recordCheck,
	recordLessonCheck,
	standardsStatus,
	statusFromScore,
} from "./progress"

const item: CheckItem = {
	id: "k1-u01-a1",
	prompt: "Ask: how many?",
	lookFor: "Says the total.",
	ifNotYet: "Count together.",
	milestone: "k1-m-count",
	standards: ["K.CC.4b"],
}
const place = { level: "k1" as const, unit: 1, week: 0 }

describe("progress (local only)", () => {
	test("records a check with milestone, standards and a dated entry", () => {
		const p = recordCheck(emptyProgress(), place, item, "emerging", "2026-11-30")
		expect(p.milestones["k1-m-count"]).toBe("emerging")
		expect(p.checks[checkKey(place, item.id)]).toBe("emerging")
		expect(p.entries).toHaveLength(1)
		expect(p.entries[0]).toMatchObject({
			date: "2026-11-30",
			level: "k1",
			unit: 1,
			week: 0,
			standards: ["K.CC.4b"],
			status: "emerging",
		})
	})

	test("re-tapping the same check on the same day replaces the entry", () => {
		let p = recordCheck(emptyProgress(), place, item, "not-yet", "2026-11-30")
		p = recordCheck(p, place, item, "emerging", "2026-11-30")
		expect(p.entries).toHaveLength(1)
		expect(p.entries[0]!.status).toBe("emerging")
	})

	test("a milestone at Got it is never downgraded", () => {
		let p = recordCheck(emptyProgress(), place, item, "got-it", "2026-11-29")
		p = recordCheck(p, place, item, "not-yet", "2026-11-30")
		expect(p.milestones["k1-m-count"]).toBe("got-it")
		expect(p.checks[checkKey(place, item.id)]).toBe("not-yet")
	})

	test("quick-check scores map to statuses", () => {
		expect(statusFromScore(3, 3)).toBe("got-it")
		expect(statusFromScore(2, 3)).toBe("emerging")
		expect(statusFromScore(1, 3)).toBe("not-yet")
		expect(statusFromScore(0, 0)).toBe("not-yet")
	})

	test("a lesson quick check adds an entry but no milestone", () => {
		const p = recordLessonCheck(
			emptyProgress(),
			{ level: "k1", unit: 1, week: 1 },
			{ key: "k1/1/1/2", title: "How many?", standards: ["K.CC.4a"] },
			2,
			3,
			"2026-11-30",
		)
		expect(p.entries[0]!.note).toContain("2 of 3")
		expect(p.entries[0]!.status).toBe("emerging")
		expect(Object.keys(p.milestones)).toHaveLength(0)
	})

	test("standardsStatus keeps the best status per standard for a level", () => {
		let p = recordCheck(emptyProgress(), place, item, "not-yet", "2026-11-28")
		p = recordLessonCheck(
			p,
			{ level: "k1", unit: 1, week: 1 },
			{ key: "x", title: "x", standards: ["K.CC.4b"] },
			3,
			3,
			"2026-11-29",
		)
		expect(standardsStatus(p, "k1")["K.CC.4b"]).toBe("got-it")
		expect(standardsStatus(p, "k2")).toEqual({})
	})

	test("export matches the log-progress skill's progress.local.json shape", () => {
		const p = recordCheck(emptyProgress(), place, item, "got-it", "2026-11-30")
		const file = JSON.parse(exportProgress(p, [])) as Record<string, unknown>
		expect(Object.keys(file).sort()).toEqual([
			"attempts",
			"currentUnit",
			"currentWeek",
			"entries",
			"level",
			"milestones",
		])
		expect(file.checks).toBeUndefined()
		const entry = (file.entries as Record<string, unknown>[])[0]!
		for (const k of ["date", "level", "unit", "week", "note", "milestones", "standards", "status"])
			expect(entry).toHaveProperty(k)
	})
})
