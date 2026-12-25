/**
 * The shared picture views (Pic.ts, Art.ts, Cued.ts) through the real renderer: what each draws
 * and what a screen reader hears, and, with HtmlScene on a small page, that a countable group
 * counts each picture once, in the order tapped. No DOM.
 */
import { describe, expect, test } from "bun:test"
import { Effect, Schema, type Scope } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import type { Visual } from "../../engine/types"
import { renderView } from "../testing"
import { Art, countInGroup, groupItem } from "./Art"
import { CuedText, CuedTile, CuedWord } from "./Cued"
import { barred, DotCard, numberWord, Pic, PictureArt, TokenArt, visualLabel } from "./Pic"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("Pic: a course visual", () => {
	test("a picture from @playhouse/art is an image named by its word", async () => {
		const html = await renderView((h) => Pic(h, { picture: "cat" }))
		expect(html).toMatch(/<span class="pic"><svg[^>]*class="pic-svg"/)
		expect(html).toContain('role="img"')
		expect(html).toContain('aria-label="cat"')
	})

	test("letters, numerals, dots, tokens and text", async () => {
		expect(await renderView((h) => Pic(h, { letter: "B" }))).toContain(
			'<span class="pic-glyph">B</span>',
		)
		expect(await renderView((h) => Pic(h, { numeral: 7 }))).toContain(
			'<span class="pic-glyph">7</span>',
		)
		expect(await renderView((h) => DotCard(h, 4))).toContain('aria-label="4 dots"')
		// Past 6 a dot card is a ten frame, its dots red.
		expect(
			(await renderView((h) => DotCard(h, 8))).match(/<circle[^>]*fill="#E63946"/g),
		).toHaveLength(8)
		expect(await renderView((h) => TokenArt(h, "circle-red"))).toContain('aria-label="circle red"')
		expect(await renderView((h) => Pic(h, { text: "Hi" }))).toContain(
			'<span class="pic-text">Hi</span>',
		)
		// A word nothing draws still shows, as the word.
		expect(await renderView((h) => PictureArt(h, "zzzz"))).toContain("zzzz")
	})

	test("a turned shape turns only its drawing", async () => {
		expect(await renderView((h) => Pic(h, { shape: "triangle", rotate: 180 }))).toContain(
			"transform:rotate(180deg)",
		)
	})

	test("number words and labels", () => {
		expect(numberWord(3)).toBe("three")
		expect(numberWord(21)).toBe("21")
		expect(visualLabel({ picture: "cat" })).toBe("cat")
	})
})

describe("Art: a game's stimulus or choice", () => {
	test("each kind of visual draws with a name for screen readers", async () => {
		const cases: ReadonlyArray<readonly [Visual, string]> = [
			[{ t: "pic", name: "cat" }, 'aria-label="cat"'],
			[{ t: "dots", n: 3 }, 'aria-label="3 dots"'],
			[{ t: "frames", n: 7 }, 'aria-label="ten frame with 7"'],
			[{ t: "claps", n: 2 }, 'aria-label="2 claps"'],
			[{ t: "blank" }, 'aria-label="missing"'],
			[{ t: "group", pic: "cat", n: 3 }, 'aria-label="3 cats"'],
			// the picture's own word, not its file's name
			[{ t: "group", pic: "hat-winter", n: 1 }, 'aria-label="1 winter hat"'],
			[{ t: "text", text: "A", size: "huge" }, ">A<"],
		]
		for (const [v, has] of cases) {
			const html = await renderView((h) => Art(h, v, { place: "stimulus" }))
			expect(html).toContain(has)
		}
		const row = await renderView((h) =>
			Art(h, { t: "row", items: [{ t: "pic", name: "cat" }, { t: "blank" }] }, { place: "choice" }),
		)
		expect(row).toContain('aria-label="cat"')
		expect(row).toContain('aria-label="missing"')
	})

	test("a group's taken-away pictures stay, faded", async () => {
		const html = await renderView((h) =>
			Art(h, { t: "group", pic: "cat", n: 4, gone: 1 }, { place: "stimulus" }),
		)
		expect(html.match(/class="group-item/g)).toHaveLength(4)
	})

	test("an item's count is its place among its group's counted items", () => {
		const a = groupItem("0", 0)
		const b = groupItem("0", 2)
		const other = groupItem("1", 0)
		expect(countInGroup([], a)).toBe(1)
		expect(countInGroup([a, other], b)).toBe(2)
		expect(countInGroup([a, b], b)).toBe(2)
	})
})

const CountMessage = UiSchema.TaggedEnum({ Counted: { item: Schema.String } })

/** A page that counts the cats in a group, as the lesson player does. */
const CountProbe = Html.component({
	name: "CountProbe",
	props: Schema.Struct({}),
	model: Schema.Array(Schema.String),
	message: CountMessage,
}).make({
	init: () => [],
	update: {
		Counted: ($, { item }) => ($.model.includes(item) ? $.model : [...$.model, item]),
	},
	view: (h, counted) =>
		h.div.children(
			Art(
				h,
				{ t: "group", pic: "cat", n: 3 },
				{
					place: "stimulus",
					count: { counted, onCount: (item) => CountMessage.Counted({ item }) },
				},
			),
		),
})

describe("Art: counting a group (HtmlScene)", () => {
	test("each picture is a button; a tap counts it, and its number shows on it", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(CountProbe, {})
				const cat = (n: number) => HtmlLocator.role("button", { name: `cat ${n}` })
				s.expect(HtmlLocator.role("group", { name: "3 cats" }))
					.toExist()
					.expect(cat(1))
					.toHaveAttribute("class", /\bcountable\b/)
					.click(cat(3))
					.expect(cat(3))
					.toHaveText("1")
					.click(cat(1))
					.expect(cat(1))
					.toHaveText("2")
					.expect(cat(1))
					.toHaveAttribute("class", /\bcounted\b/)
					// A second tap on a counted picture sends nothing, so it isn't counted again.
					.click(cat(3))
					.expectIgnored()
					.expect(cat(3))
					.toHaveText("1")
					.expect(Locator.text("3"))
					.toBeAbsent()
			}),
		))
})

describe("Cued: taught letter groups in colour", () => {
	const cues = new Map([["sh", 1]])

	test("a cued word reads as the whole word; its coloured pieces are for the eye", async () => {
		const html = await renderView((h) => CuedWord(h, "ship", cues))
		expect(html).toContain('class="cue-word"')
		expect(html).toMatch(/<span class="[^"]+">ship<\/span>/)
		expect(html).toContain('aria-hidden="true"')
		expect(html).toMatch(/<span class="cue cue-[a-z]+" data-cue="sh" style="[^"]+">sh<\/span>ip/)
	})

	test("a word with nothing taught, and a line with no cues, stay plain", async () => {
		expect(await renderView((h) => CuedWord(h, "cat", cues))).toBe("<div>cat</div>")
		expect(await renderView((h) => CuedText(h, "The cat sat.", new Map()))).toBe(
			"<div>The cat sat.</div>",
		)
		expect(await renderView((h) => CuedText(h, "A fish.", cues))).toContain('data-cue="sh"')
	})

	test("a tile that is a whole taught group is highlighted as one", async () => {
		expect(await renderView((h) => CuedTile(h, "sh", cues))).toContain('data-cue="sh"')
		expect(await renderView((h) => CuedTile(h, "m", cues))).toBe("<div>m</div>")
	})
})

test("a repeating decimal is drawn with its bar", () => {
	expect(barred("0.2272727..., with the bar over 27")).toEqual({ lead: "0.2", block: "27" })
	expect(barred("0.4545..., with the bar over 45")).toEqual({ lead: "0.", block: "45" })
	expect(barred("0.227, exactly")).toBeUndefined()
})
