import { describe, expect, test } from "bun:test"
import { MORE_PICTURES_B, MORE_WORDS_B } from "../src/more-b"
import { PICTURES, WORDS, picture, toSvg, type PictureName } from "../src/index"

/** Picture keys that lessons use, starting g to o, that used to fall back to emoji. */
const KEYS = [
	"firefighter",
	"game",
	"garage",
	"gate",
	"giraffe",
	"girl",
	"globe",
	"glove",
	"go-light",
	"goose",
	"gorilla",
	"grandma",
	"grapes",
	"guitar",
	"ham",
	"hammer",
	"hand",
	"happy",
	"hat-winter",
	"hen",
	"hill",
	"hippo",
	"hive",
	"home",
	"hop",
	"horse",
	"hot",
	"hot-face",
	"hug",
	"hut",
	"ice cream",
	"ice",
	"iguana",
	"jacket",
	"jam",
	"jet",
	"jug",
	"juice",
	"jump",
	"kangaroo",
	"key",
	"kick",
	"kid",
	"king",
	"kit",
	"ladder",
	"lake",
	"lamp",
	"laugh",
	"leg",
	"lemon",
	"lion",
	"lips",
	"lock",
	"log",
	"man",
	"map",
	"math",
	"milk",
	"mitten",
	"mom",
	"monkey",
	"moth",
	"mouse",
	"muffin",
	"mug",
	"mule",
	"music",
	"nap",
	"night",
	"nine",
	"no-sign",
	"nose",
	"nut",
	"orange",
	"otter",
	"owl",
	"ox",
]

describe("more pictures, g to o", () => {
	test("every key has a picture and a spoken word", () => {
		expect(KEYS.length).toBe(78)
		for (const k of KEYS) {
			expect(k in PICTURES, k).toBe(true)
			const w = WORDS[k as PictureName]
			expect(w, k).toBeDefined()
			expect(w.word.length, k).toBeGreaterThan(0)
			expect(w.syllables, k).toBeGreaterThanOrEqual(1)
		}
	})
	test("every picture has a word, and the reverse", () => {
		expect(Object.keys(MORE_WORDS_B).sort()).toEqual(Object.keys(MORE_PICTURES_B).sort())
	})
	test("pictures are small and draw in colour and as line art", () => {
		for (const k of KEYS) {
			const prims = picture(k as PictureName)
			expect(prims.length, k).toBeGreaterThanOrEqual(2)
			expect(prims.length, k).toBeLessThanOrEqual(20)
			for (const lineArt of [false, true]) {
				const svg = toSvg(picture(k as PictureName, { lineArt }))
				expect(svg, k).not.toContain("NaN")
				expect(svg, k).not.toContain("undefined")
			}
		}
	})
})
