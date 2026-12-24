/**
 * A lesson's materials list is what the app's Today screen tells a parent to gather. Each entry is
 * one thing to gather, so an entry cut in the middle of a parenthesis ("a basket (a carrot") reads
 * as nonsense on that screen.
 */
import { describe, expect, test } from "bun:test"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"

const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
const lessons = course.levels.flatMap((l) => l.units.flatMap((u) => u.lessons))

describe("materials lists", () => {
	test("no entry is cut inside a parenthesis", () => {
		const open = (m: string) => (m.match(/\(/g)?.length ?? 0) - (m.match(/\)/g)?.length ?? 0)
		const cut = lessons.flatMap((l) =>
			l.materials.filter((m) => open(m) !== 0).map((m) => `${l.id}: ${m}`),
		)
		expect(cut).toEqual([])
	})
})
