import { describe, expect, test } from "bun:test"
import { LETTER_PICTURES, WORDS, picture, toSvg, type PictureName } from "../src/index"

const names = Object.keys(WORDS) as PictureName[]

describe("@playhouse/art", () => {
	test("every picture renders to SVG, in colour and as line art", () => {
		expect(names.length).toBeGreaterThanOrEqual(60)
		for (const n of names) {
			for (const lineArt of [false, true]) {
				const svg = toSvg(picture(n, { lineArt }))
				expect(svg.startsWith("<svg"), n).toBe(true)
				expect(picture(n, { lineArt }).length, n).toBeGreaterThan(0)
			}
		}
	})
	test("letter pictures point at real pictures", () => {
		for (const [letter, name] of Object.entries(LETTER_PICTURES))
			expect(names, letter).toContain(name)
	})
})
