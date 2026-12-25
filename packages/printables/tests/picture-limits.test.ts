/** A small file can hold a drawing that takes for ever: such a picture is refused, and honest ones aren't. */
import { describe, expect, test } from "bun:test"
import { crc32, deflateSync } from "node:zlib"
import type { PrintableSpec } from "@playhouse/curriculum"
import { renderPages } from "../src/draw-pages"
import { pictureProblem } from "../src/picture-limits"

const svg = (inside: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inside}</svg>`
const problem = (text: string) => pictureProblem("image/svg+xml", new TextEncoder().encode(text))

/** Shapes that each show the one before twice: 2 to the power of `n` in the end. */
const doubling = (n: number, hash = "#") =>
	svg(
		`<g id="a0"><path d="M0 0h1v1z"/></g>${Array.from(
			{ length: n },
			(_, i) => `<g id="a${i + 1}"><use href="${hash}a${i}"/><use xlink:href='${hash}a${i}'/></g>`,
		).join("")}`,
	)

/** A PNG that says it is this big, and holds `raw` bytes once unpacked. */
const png = (width: number, height: number, raw: number): Uint8Array => {
	const number = (n: number) => {
		const four = Buffer.alloc(4)
		four.writeUInt32BE(n)
		return four
	}
	const chunk = (type: string, data: Uint8Array) => {
		const body = Buffer.concat([Buffer.from(type), data])
		return Buffer.concat([number(data.length), body, number(crc32(body))])
	}
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk("IHDR", Buffer.concat([number(width), number(height), Buffer.from([8, 6, 0, 0, 0])])),
		chunk("IDAT", deflateSync(Buffer.alloc(raw))),
		chunk("IEND", new Uint8Array()),
	])
}

describe("a picture that is too much to draw", () => {
	const marker =
		'<marker id="m"><path d="M0 0h1"/></marker><path marker-mid="url(#m)" d="M0 0HERE"/>'
	const bombs: Readonly<Record<string, string>> = {
		"shapes that reuse shapes": doubling(24),
		"the same, with its marks spelled another way": doubling(24, "&#35;"),
		"masks inside masks": svg(
			Array.from({ length: 24 }, (_, i) => {
				const next = `<path d="M0 0h9v9z" style="mask:url('#m${i + 1}')"/>`
				return `<mask id="m${i}">${next}${next}</mask>`
			}).join(""),
		),
		"a marker at every point of a long line": svg(marker.replace("HERE", "h1v1".repeat(20_000))),
		"groups thousands deep": svg("<g>".repeat(20_000)),
		"colors that lead on to each other": svg(
			Array.from({ length: 2000 }, (_, i) => `<linearGradient id="g${i}" href="#g${i + 1}"/>`).join(
				"",
			),
		),
		"a book of text": svg(`<text>${"a".repeat(200_000)}</text>`),
		"a style that draws a big shape for every small one": svg(
			`<style>path{mask:url(#big)}</style><mask id="big">${"<path/>".repeat(200)}</mask>${"<path/>".repeat(200)}`,
		),
	}
	for (const [name, bomb] of Object.entries(bombs))
		test(name, () => {
			expect(problem(bomb)).toContain("too much to draw")
		})

	test("entities, and a picture packed inside a picture, whose size can't be told", () => {
		expect(problem(`<!DOCTYPE svg [<!ENTITY a "aa">]>${svg("&a;")}`)).toContain("entities")
		const packed = 'image href="data:image/svg+xml;base64,AAAA"/'
		expect(problem(svg(`<${packed}>`))).toContain("packed inside")
	})

	test("a PNG with too many dots, or that unpacks to more than it says", () => {
		expect(pictureProblem("image/png", png(8000, 10, 100))).toContain("8000 by 10")
		expect(pictureProblem("image/png", png(10, 10, 5_000_000))).toContain("unpacked")
		expect(pictureProblem("image/png", png(40, 40, 161 * 40))).toBeUndefined()
	})
})

test("honest pictures pass, however they are written", () => {
	const shade = '<linearGradient id="s"><stop offset="0"/></linearGradient>'
	const css = "<style>.a{fill:url(#s)}</style>"
	for (const fine of [
		svg('<circle cx="40" cy="40" r="30"/>'),
		svg(`<path d="M0 0${"l1.25 2.5 ".repeat(20_000)}"/>`),
		svg(`<defs>${shade}</defs>${css}${'<path class="a" d="M0 0h9"/>'.repeat(500)}`),
		svg('<g id="leg"><path d="M0 0h1"/></g><use href="#leg" x="3"/><use href="#leg" x="6"/>'),
		// one that shows itself is drawn no further, and unfinished ones are read as far as they go
		svg('<g id="a"><use href="#a"/></g>'),
		"<svg><!-- never closed",
		'<svg a="never closed',
	])
		expect(problem(fine)).toBeUndefined()
})

describe("on a page", () => {
	const page = (times: number): PrintableSpec =>
		({
			kind: "questions",
			title: "Rex",
			items: Array.from({ length: times }, () => ({
				type: "problem",
				text: "Who is it?",
				show: { picture: "my:rex" },
			})),
		}) as PrintableSpec
	const draw = async (text: string, times = 1) => {
		const bytes = new TextEncoder().encode(text)
		const pictures = new Map([["rex", { type: "image/svg+xml", bytes }]])
		return (await renderPages("g1", "x", [page(times)], { pictures })).toString("latin1")
	}

	test("one kept from before these limits is refused too, and many big ones are", async () => {
		await expect(draw(doubling(24))).rejects.toThrow("too much to draw")
		await expect(draw(svg("<path/>".repeat(4500)), 10)).rejects.toThrow(
			"too many detailed pictures",
		)
	})

	test("a picture's own link leads nowhere", async () => {
		const pdf = await draw(
			svg('<a href="javascript:alert(1)"><path d="M0 0h90v90z"/></a><path d="M0 0h9v9z"/>'),
		)
		expect(pdf).not.toMatch(/\/Annots \[\s*\d/u)
	})
})
