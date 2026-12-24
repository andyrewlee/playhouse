import { describe, expect, test } from "bun:test"
import { PICTURES, WORDS, picture, toSvg, type PictureName } from "../src/index"
import { MORE_PICTURES_C, MORE_WORDS_C } from "../src/more-c"

/** The picture keys lessons use that had no picture before (words p to z). */
const KEYS =
	`paint pan park path peach pear peas pencil penguin pet phone pie pine pizza plant plate police
pop popcorn potato pumpkin pup question rabbit rain raindrop rake ram rat read red red-block ride ring
robe robot rock rocket rope rose run sad sailboat scarf school scissors seal seed shark sheep shell ship
shirt shoe shovel sit six sled sleep sleepy slide slow-snail small-mouse snail snowball snowflake snowman
soap spider spoon sprout sunflower swim tag tape teacher teddy_bear teeth ten tent thumb thumbs-up tiger
tomato tooth toothbrush top tractor train troll truck tub tube tulip turtle two-bells two-dogs two-ducks
umbrella-rain unicorn up vase vest vet volcano walk watch water wave whale wig wind window worm write
yarn yawn yellow yo-yo zebra zero zip`
		.split(/\s+/)
		.map((k) => k.replace("_", " "))

describe("more pictures, p to z", () => {
	test("every key has a picture and a word with at least one syllable", () => {
		expect(KEYS.length).toBe(122)
		for (const k of KEYS) {
			expect(k in PICTURES, k).toBe(true)
			const w = WORDS[k as PictureName]
			expect(w, k).toBeDefined()
			expect(w.word.length, k).toBeGreaterThan(0)
			expect(w.syllables, k).toBeGreaterThanOrEqual(1)
		}
	})

	test("every picture and word in more-c lines up", () => {
		expect(Object.keys(MORE_WORDS_C).sort()).toEqual(Object.keys(MORE_PICTURES_C).sort())
	})

	test("pictures stay simple and inside the 100 x 100 box", () => {
		for (const k of Object.keys(MORE_PICTURES_C) as PictureName[]) {
			const prims = picture(k)
			expect(prims.length, k).toBeGreaterThan(0)
			expect(prims.length, k).toBeLessThanOrEqual(14)
			for (const p of prims) {
				if (p.t === "circle") {
					expect(p.cx - p.r, k).toBeGreaterThanOrEqual(-1)
					expect(p.cx + p.r, k).toBeLessThanOrEqual(101)
					expect(p.cy - p.r, k).toBeGreaterThanOrEqual(-1)
					expect(p.cy + p.r, k).toBeLessThanOrEqual(101)
				}
				if (p.t === "path") expect(p.d, k).not.toContain("NaN")
			}
			for (const lineArt of [false, true]) {
				const svg = toSvg(picture(k, { lineArt }))
				expect(svg.startsWith("<svg"), k).toBe(true)
				expect(svg, k).not.toContain("undefined")
			}
		}
	})
})
