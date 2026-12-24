import { expect, test } from "bun:test"
import { readdirSync } from "node:fs"
import { COURSE } from "../../src/course/data"

test("every level with lessons to play has a test file here", () => {
	const levels = new Set(
		[...COURSE.lessons.values()].filter((l) => l.interactive?.screens.length).map((l) => l.level),
	)
	expect(levels.size).toBeGreaterThan(0)
	const files = readdirSync(import.meta.dir).map((name) => name.replace(".test.ts", ""))
	for (const level of levels) expect(files).toContain(level)
})
