import { describe, expect, test } from "bun:test"
import { spellWithTiles } from "./phonics"

describe("spellWithTiles", () => {
	test("a digraph tile counts as one tile", () => {
		const tiles = ["f", "i", "sh", "s"]
		expect(spellWithTiles("fish", tiles)?.map((i) => tiles[i])).toEqual(["f", "i", "sh"])
		const d = ["d", "sh", "i", "h"]
		expect(spellWithTiles("dish", d)?.map((i) => d[i])).toEqual(["d", "i", "sh"])
	})
	test("single letters still work, each tile used once", () => {
		const tiles = ["t", "a", "c"]
		expect(spellWithTiles("cat", tiles)?.map((i) => tiles[i])).toEqual(["c", "a", "t"])
		expect(spellWithTiles("tat", tiles)).toBeNull()
	})
	test("backtracks when a long tile is a dead end", () => {
		const tiles = ["s", "h", "sh", "e"]
		expect(
			spellWithTiles("she", tiles)
				?.map((i) => tiles[i])
				.join(""),
		).toBe("she")
	})
})
