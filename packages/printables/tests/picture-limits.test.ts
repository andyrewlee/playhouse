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

/** A JPEG's frame that says it is this big, drawn in this many goes, after a header with a small copy. */
const jpeg = (width: number, height: number, goes = 1): Uint8Array => {
	const two = (n: number) => [n >> 8, n & 255]
	const frame = [0xff, 0xc2, ...two(11), 8, ...two(height), ...two(width), 1, 1, 0x11, 0]
	const small = [0xff, 0xc0, ...two(11), 8, ...two(9), ...two(9), 1, 1, 0x11, 0]
	const go = [0xff, 0xda, ...two(8), 1, 1, 0, 0, 63, 0, 0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]
	return Uint8Array.from([
		0xff,
		0xd8,
		0xff,
		0xe1,
		...two(2 + small.length),
		...small,
		...frame,
		...Array.from({ length: goes }, () => go).flat(),
		0xff,
		0xd9,
	])
}

/** A WebP made of these parts, each a name and its bytes. */
const webp = (...parts: ReadonlyArray<readonly [string, ReadonlyArray<number>]>): Uint8Array => {
	const part = ([name, bytes]: readonly [string, ReadonlyArray<number>]) => {
		const size = Buffer.alloc(4)
		size.writeUInt32LE(bytes.length)
		return Buffer.concat([Buffer.from(name), size, Buffer.from(bytes)])
	}
	return part(["RIFF", [...Buffer.from("WEBP"), ...Buffer.concat(parts.map(part))]])
}
const low = (n: number, bytes: number) =>
	Array.from({ length: bytes }, (_, i) => (n >> (8 * i)) & 255)
const lossy = (width: number, height: number) =>
	["VP8 ", [0, 0, 0, 0x9d, 1, 0x2a, ...low(width, 2), ...low(height, 2), 0, 0]] as const
const lossless = (width: number, height: number) =>
	["VP8L", [0x2f, ...low((width - 1) | ((height - 1) << 14), 4), 0, 0, 0, 0, 0, 0, 0]] as const
const canvas = (width: number, height: number) =>
	["VP8X", [0, 0, 0, 0, ...low(width - 1, 3), ...low(height - 1, 3), 0, 0]] as const

/** Eight dots by four, written by cwebp: one that loses a little, and one that doesn't. */
const REAL = [
	"UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoIAAQAAgA0JaACdLoB+AADsAD+8Oj3/yC5YXXI1/8gP+MqfGVP+PIAAAA=",
	"UklGRhwAAABXRUJQVlA4TA8AAAAvB8AAAAcQ5Y/+ByKi/wEA",
]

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
		"thousands of rules for thousands of shapes": svg(
			`<style>${"a{b:c}".repeat(20_000)}</style>${"<path/>".repeat(2000)}`,
		),
		"the same, wrapped and split so it looks like less": svg(
			`<style a="</style>"><![CDATA[${"a{b:c}".repeat(10_000)}]]><b/>${"a{b:c}".repeat(10_000)}</style>${"<path/>".repeat(2000)}`,
		),
		"rules held against thousands of classes": svg(
			`<style>${".a{b:c}".repeat(10_000)}</style><path class="${"b ".repeat(50_000)}"/>`,
		),
		"a book of text, wrapped": svg(`<text><![CDATA[${"a>".repeat(100_000)}]]></text>`),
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

	test("a JPEG with too many dots, by its own frame and not the small copy in its header", () => {
		const problem = (bytes: Uint8Array) => pictureProblem("image/jpeg", bytes)
		expect(problem(jpeg(2048, 2048, 12))).toBeUndefined()
		expect(problem(jpeg(65_000, 10))).toContain("65000 by 10")
		expect(problem(jpeg(10, 2049))).toContain("10 by 2049")
		expect(problem(jpeg(10, 0))).toContain("how big")
		expect(problem(jpeg(10, 10, 1000))).toContain("too many times")
		const both = Buffer.concat([jpeg(10, 10).subarray(0, -2), jpeg(9000, 9000).subarray(2)])
		expect(problem(both)).toContain("one picture")
		for (let cut = 3; cut < 36; cut++) expect(problem(jpeg(10, 10).subarray(0, cut))).toBeDefined()
	})

	test("a WebP with too many dots, in any frame", () => {
		const problem = (bytes: Uint8Array) => pictureProblem("image/webp", bytes)
		for (const real of REAL) {
			expect(problem(Buffer.from(real, "base64"))).toBeUndefined()
			for (let cut = 12; cut < 30; cut++)
				expect(problem(Buffer.from(real, "base64").subarray(0, cut))).toBeDefined()
		}
		for (const kind of [lossy, lossless]) {
			expect(problem(webp(kind(2048, 2048)))).toBeUndefined()
			expect(problem(webp(kind(16_000, 10)))).toContain("16000 by 10")
			expect(problem(webp(canvas(10, 10), kind(10, 16_000)))).toContain("10 by 16000")
			const [name, bytes] = kind(9000, 9000)
			const inside = [...Buffer.from(name), ...low(bytes.length, 4), ...bytes]
			const frame = [...low(0, 6), ...low(9, 3), ...low(9, 3), ...low(0, 4), ...inside]
			expect(problem(webp(canvas(10, 10), kind(10, 10), ["ANMF", frame]))).toContain("9000 by 9000")
		}
		expect(problem(webp(canvas(1_000_000, 10), lossy(10, 10)))).toContain("1000000 by 10")
		expect(problem(webp(canvas(10, 10)))).toContain("whole WebP")
	})
})

test("honest pictures pass, however they are written", () => {
	const shade = '<linearGradient id="s"><stop offset="0"/></linearGradient>'
	const css = "<style>.a{fill:url(#s)}</style>"
	for (const fine of [
		svg('<circle cx="40" cy="40" r="30"/>'),
		svg(`<path d="M0 0${"l1.25 2.5 ".repeat(20_000)}"/>`),
		svg(`<defs>${shade}</defs>${css}${'<path class="a" d="M0 0h9"/>'.repeat(500)}`),
		svg(
			`<style>${Array.from({ length: 40 }, (_, i) => `.c${i}{fill:#abc;stroke:#${i}00}`).join("")}</style>${'<path class="c1 c2" d="M0 0h9"/>'.repeat(1500)}`,
		),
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
