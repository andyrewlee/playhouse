import { expect, test } from "bun:test"
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { COURSE } from "../../src/course/data"

test("every level with lessons to play has a test file here, and every part of a split one", () => {
	const levels = new Set(
		[...COURSE.lessons.values()].filter((l) => l.interactive?.screens.length).map((l) => l.level),
	)
	expect(levels.size).toBeGreaterThan(0)
	// `everyLessonOf("k3", 2, 2)` plays part 2 of 2 of K3; `everyLessonOf("k1")` all of K1.
	const parts = new Map<string, Set<string>>()
	const names = readdirSync(import.meta.dir).filter(
		(n) => n.endsWith(".test.ts") && n !== "levels.test.ts",
	)
	for (const name of names) {
		const text = readFileSync(join(import.meta.dir, name), "utf8")
		// Only a call on a line of its own counts, not one in a comment.
		for (const m of text.matchAll(/^await everyLessonOf\("(\w+)"(?:, (\d+), (\d+))?\)$/gmu)) {
			const [, level, part = "1", of = "1"] = m
			const seen = parts.get(`${level} of ${of}`) ?? new Set<string>()
			parts.set(`${level} of ${of}`, seen.add(part))
		}
	}
	for (const level of levels) {
		const split = [...parts].filter(([key]) => key.startsWith(`${level} of `))
		expect(split.length, `no file plays every lesson of ${level}`).toBe(1)
		const [key, seen] = split[0]!
		const of = Number(key.split(" of ")[1])
		expect([...seen].sort(), `parts of ${level}`).toEqual(
			Array.from({ length: of }, (_, i) => String(i + 1)),
		)
	}
})
