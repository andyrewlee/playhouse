/** A guide that several levels carry is the same words in each: a level's files stay in its own folder. */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const read = (level: string, file: string) =>
	readFileSync(join(import.meta.dir, "../../../content", level, file), "utf8")

describe("guides shared between levels", () => {
	test("When reading is slow to come is the same in Kindergarten to Grade 3, but for its stories", () => {
		const file = "when-reading-is-slow.md"
		// The quick looks are for Kindergarten to Grade 2, so Grade 3 doesn't send a parent to them.
		const looks = [
			/^Not sure which one you're seeing\? "Three quick looks a year".*\n\n/m,
			/^- the same line of the "Three quick looks" page.*\n/m,
			/ and your quick look counts/,
		]
		// One paragraph names the stories a child can go back to, which depends on the grade.
		const own = /^A child who reads slowly needs far more pages.*$/m
		const shared = (level: string) => {
			expect(read(level, file)).toMatch(own)
			const page = read(level, file)
			for (const look of looks) expect(look.test(page)).toBe(level !== "g3")
			return looks.reduce((text, look) => text.replace(look, ""), page.replace(own, ""))
		}
		for (const level of ["g1", "g2", "g3"]) {
			expect(shared(level)).toBe(shared("k3"))
			expect(read(level, file)).toContain("Word work")
		}
	})
	test("When reading is slow to come is another page from Grade 4 on, the same to Grade 8", () => {
		const file = "when-reading-is-slow.md"
		for (const level of ["g5", "g6", "g7", "g8"]) expect(read(level, file)).toBe(read("g4", file))
	})
	test("Handwriting and typing is the same in Grades 1 to 5", () => {
		const file = "handwriting-and-typing.md"
		for (const level of ["g2", "g3", "g4", "g5"]) expect(read(level, file)).toBe(read("g1", file))
	})
})
