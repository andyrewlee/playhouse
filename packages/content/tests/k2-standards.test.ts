import { describe, expect, test } from "bun:test"
import { join } from "node:path"
import { normalizeStandard } from "@playhouse/curriculum"
import { activityStandards } from "../src/coverage"
import { importCanonical } from "../src/import/canonical"
import { ImportReport } from "../src/lib/util"
import { REPO_ROOT } from "../src/index"

/** K2 is grounded in standards: every lesson, check, readiness item and activity names the codes it works on. */
const level = importCanonical(join(REPO_ROOT, "content", "k2"), REPO_ROOT, new ImportReport())!
const lessons = level.units.flatMap((u) => u.lessons)
const byId = new Map(lessons.map((l) => [l.id, l]))

describe("K2 standards", () => {
	test("every lesson check, unit check and readiness item has valid codes", () => {
		const checks = [
			...lessons.flatMap((l) => l.checks),
			...level.units.flatMap((u) => u.checks),
			...(level.readiness ?? []),
		]
		for (const c of checks) {
			expect(c.standards?.length ?? 0, c.id).toBeGreaterThan(0)
			for (const code of c.standards) expect(normalizeStandard(code), `${c.id} ${code}`).toBe(code)
		}
	})

	test("every activity has codes, from its own Standards line or the lessons it names", () => {
		for (const u of level.units)
			for (const a of u.activities) {
				if (/^about these activities$/i.test(a.heading)) continue
				expect(activityStandards(a, byId).length, `${u.id} ${a.heading}`).toBeGreaterThan(0)
			}
	})

	test("an activity's Standards line uses only real codes", () => {
		for (const u of level.units)
			for (const a of u.activities) {
				const line = /^\*\*Standards?:\*\*(.*)$/m.exec(a.markdown)
				if (!line) continue
				for (const raw of line[1]!
					.split(",")
					.map((s) => s.trim())
					.filter(Boolean))
					expect(normalizeStandard(raw), `${u.id} ${a.heading}: ${raw}`).toBe(raw)
			}
	})

	test("outside the computing unit, no lesson check is tagged PK.CS (its computing screen is a short touch, not what the check measures)", () => {
		for (const l of lessons) {
			if (l.id.startsWith("k2-u09-")) continue
			for (const c of l.checks) expect(c.standards.includes("PK.CS"), c.id).toBe(false)
		}
	})
})
