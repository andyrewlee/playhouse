import { expect, test } from "bun:test"
import { LEVEL_IDS } from "@playhouse/curriculum"
import { findLevel } from "../data"
import { checkKey, emptyProgress, recordCheck } from "../engine/progress"
import { checkPractice } from "./checkPractice"

test.each(LEVEL_IDS)(
	"%s: every authored check has a distinct practice link and a teaching suggestion",
	(id) => {
		const level = findLevel(id)!
		const p = emptyProgress(id)
		const items = [
			{ unit: 0, week: 0, items: level.readiness },
			...level.units.flatMap((u) => [
				{ unit: u.number, week: 0, items: u.assessment },
				...u.weeks.map((w) => ({ unit: u.number, week: w.inUnit, items: w.checks })),
			]),
		]
		let total = 0
		for (const { unit, week, items: list } of items)
			for (const item of list) {
				p.checks[checkKey({ level: id, unit, week }, item.id)] = "emerging"
				total++
			}
		const rows = checkPractice(level, p)
		expect(rows.length).toBeGreaterThan(0)
		expect(new Set(rows.map((r) => r.href)).size).toBe(total)
		expect(
			rows.every(
				(r) =>
					/^#\/check\/[kg]\d(?:\/\d+){0,2}\?at=question-[\w-]+$/.test(r.href) &&
					r.item.ifNotYet.trim(),
			),
		).toBe(true)
	},
)
test("practice uses current marks, including a later struggle after an earlier success", () => {
	const level = findLevel("g8")!
	const [one, two] = level.readiness
	const at = { level: level.id, unit: 0, week: 0 }
	let p = recordCheck(emptyProgress("g8"), at, one!, "got-it", "2026-05-01")
	p = recordCheck(p, at, one!, "not-yet", "2026-05-08")
	p = recordCheck(p, at, two!, "emerging", "2026-05-09")
	expect(checkPractice(level, p).map((r) => r.item.id)).toEqual([one!.id, two!.id])
	expect(checkPractice(findLevel("g7")!, p)).toEqual([])
	p = recordCheck(p, at, one!, "got-it", "2026-05-10")
	expect(checkPractice(level, p).map((r) => r.item.id)).toEqual([two!.id])
})
