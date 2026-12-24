import { describe, expect, test } from "bun:test"
import { MORE_PICTURES_A, MORE_WORDS_A } from "../src/more-a"
import { PICTURES, WORDS, picture, toSvg, type PictureName } from "../src/index"

/** The picture keys lessons use that start with a to f (the list this file was drawn for). */
const KEYS =
	`airplane alligator angry ant baby bag baseball-bat basket bath beach bear bee-honey bell bench
bicycle big-elephant bike bird block blocks boat bone boot bowl bowl-red bowl-yellow boy bread brush
bucket bug bun cactus calendar camera can candle cap cape carrot caterpillar chair cheese chef cherry
chick chicken chin clap climb clock coin cold cone cook cookie corn cot counter cow crab crayon cry cub
cube cup-tea cupcake dad dance deer dice dig dime dinosaur dish doctor doll door dress drop drum ear eat
egg-fried elephant elf envelope eye family fan farm farmer fast-cheetah feather fin fire firetruck foot
fork`
		.split(/\s+/)
		.filter(Boolean)

describe("more pictures a to f", () => {
	test("every key has a picture and a word with at least one syllable", () => {
		expect(KEYS.length).toBe(99)
		for (const k of KEYS) {
			expect(k in PICTURES, k).toBe(true)
			const w = WORDS[k as PictureName]
			expect(w, k).toBeDefined()
			expect(w.word.length, k).toBeGreaterThan(0)
			expect(w.syllables, k).toBeGreaterThanOrEqual(1)
		}
	})

	test("pictures and words line up one to one", () => {
		expect(Object.keys(MORE_WORDS_A).toSorted()).toEqual(Object.keys(MORE_PICTURES_A).toSorted())
	})

	test("each picture is a small set of shapes inside the box", () => {
		for (const k of KEYS as PictureName[]) {
			const prims = picture(k)
			expect(prims.length, k).toBeGreaterThanOrEqual(1)
			expect(prims.length, k).toBeLessThanOrEqual(20)
			for (const lineArt of [false, true]) {
				const svg = toSvg(picture(k, { lineArt }))
				expect(svg, k).not.toContain("NaN")
				expect(svg, k).not.toContain("undefined")
			}
		}
	})
})
