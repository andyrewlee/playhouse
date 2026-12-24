/** The weeks of word work in content/words: whole, and about what they say they are about. */
import { describe, expect, test } from "bun:test"
import { habitsOf, wordKey, WordsSchema, type LevelId } from "@playhouse/curriculum"
import * as Schema from "effect/Schema"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const dir = join(import.meta.dir, "../../../content/words")
const files = readdirSync(dir).filter((f) => f.endsWith(".json"))

describe("word work", () => {
	for (const file of files) {
		const level = file.replace(".json", "") as LevelId
		const { weeks } = Schema.decodeUnknownSync(WordsSchema)(
			JSON.parse(readFileSync(join(dir, file), "utf8")),
		)
		test(`${level} has 36 whole weeks, on every day of the plan`, () => {
			expect(weeks).toHaveLength(36)
			for (const w of weeks) {
				expect(new Set(w.read).size).toBe(12)
				expect(new Set(w.spell).size).toBe(8)
				expect(w.tricky).toHaveLength(2)
				expect(w.sentences).toHaveLength(2)
				// Grades 1 and 2 are where reading is learned: three little stories a week.
				if (level === "g1" || level === "g2") {
					expect(w.story).toBeDefined()
					expect(w.more).toHaveLength(2)
				}
				expect(JSON.stringify(w)).not.toMatch(/[—–]/)
			}
			for (const d of [0, 1, 2, 3, 4])
				expect(habitsOf(level, d).map((h) => h.id)).toContain(wordKey(level))
		})
		test(`${level} has tricky words that are new, and in no other list that week`, () => {
			const before = new Set<string>()
			weeks.forEach((w, i) => {
				for (const word of w.tricky) {
					expect([...w.read, ...w.spell], `week ${i + 1}: ${word}`).not.toContain(word)
					expect(before.has(word), `week ${i + 1}: ${word} was tricky before`).toBe(false)
					before.add(word)
				}
			})
		})
	}
})
