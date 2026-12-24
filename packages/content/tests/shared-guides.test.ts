/** A guide that several levels carry is the same words in each: a level's files stay in its own folder. */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const read = (level: string, file: string) =>
	readFileSync(join(import.meta.dir, "../../../content", level, file), "utf8")

describe("guides shared between levels", () => {
	test("When reading is slow to come is the same in Kindergarten to Grade 3", () => {
		const file = "when-reading-is-slow.md"
		for (const level of ["g1", "g2", "g3"]) expect(read(level, file)).toBe(read("k3", file))
	})
	test("Handwriting and typing is the same in Grades 1 to 5", () => {
		const file = "handwriting-and-typing.md"
		for (const level of ["g2", "g3", "g4", "g5"]) expect(read(level, file)).toBe(read("g1", file))
	})
})
