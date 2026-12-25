/**
 * The harder problems at the end of a math unit's guide (Grades 2 to 8): every problem has the same
 * number and name in both halves, a real lesson to come after, a few hints, a full answer, and a
 * line for a parent who can't solve it. The heading is the one the app links to
 * (`HARDER_HEADING` in apps/app/src/islands/course/parts.ts).
 */
import { describe, expect, test } from "bun:test"
import { join } from "node:path"
import { ImportReport } from "../src"
import { importCanonical } from "../src/import/canonical"

const root = join(import.meta.dir, "../../..")
const HEADING = "Harder problems, if your child wants them"

/** Grades whose every math unit has them. */
const DONE = ["g2", "g3", "g4", "g5", "g6", "g7", "g8"]

describe("harder problems", () => {
	for (const id of DONE)
		test(id, () => {
			const level = importCanonical(join(root, "content", id), root, new ImportReport())!
			const bad: string[] = []
			for (const unit of level.units.filter((u) => /-m\d+$/.test(u.id))) {
				const page = unit.guide.find((s) => s.heading === HEADING)
				const [asked, answered] = page?.markdown.split("### Hints and answers\n") ?? []
				if (!asked || !answered) {
					bad.push(`${unit.id}: no harder problems`)
					continue
				}
				const problems = [...asked.matchAll(/^\*\*(\d+)\. (.+?)\*\* \(after lesson (\d+)\)$/gm)]
				const parts = answered.split(/^#### /m).slice(1)
				if (problems.length < 3 || problems.length !== parts.length)
					bad.push(`${unit.id}: ${problems.length} problems, ${parts.length} answers`)
				problems.forEach(([, n, name, after], i) => {
					const at = `${unit.id} problem ${n}`
					const part = parts[i] ?? ""
					if (Number(n) !== i + 1 || !part.startsWith(`${n}. ${name}\n`))
						bad.push(`${at}: out of order`)
					if (Number(after) < 1 || Number(after) > unit.lessons.length)
						bad.push(`${at}: no lesson ${after}`)
					if ((part.match(/^- \*\*Hint \d:\*\* \S/gm) ?? []).length < 2)
						bad.push(`${at}: too few hints`)
					for (const label of ["Answer", "What good thinking sounds like"])
						if (!part.includes(`\n**${label}:** `)) bad.push(`${at}: no "${label}"`)
				})
			}
			expect(bad).toEqual([])
		})
})
