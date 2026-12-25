import { describe, expect, test } from "bun:test"
import { dirname, join } from "node:path"
import { PrintableSpecSchema, type PrintableSpec } from "@playhouse/curriculum"
import * as Schema from "effect/Schema"
import { PDFDocument } from "pdf-lib"
import { renderPages } from "../src/draw-pages"

const pagesOf = async (pdf: Uint8Array) => (await PDFDocument.load(pdf)).getPageCount()
const page = (items: object[], more: object = {}) =>
	Schema.decodeUnknownSync(PrintableSpecSchema)({
		kind: "questions",
		title: "Dinosaur sums",
		items,
		...more,
	}) as PrintableSpec
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="red"/><text x="1" y="5" font-size="3">Rex</text></svg>`
const PNG = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
	"base64",
)
const rex = [{ type: "problem", text: "How many teeth?", show: { picture: "my:rex" } }]

describe("a page of the family's own questions", () => {
	test("draws every kind of item, and answers on a page of their own", async () => {
		const items = [
			{ type: "text", text: "Rex shares his cookies." },
			{
				type: "problem",
				text: "What part?",
				show: { model: { kind: "fraction", parts: 4, shaded: 3 } },
				answer: "3/4",
			},
			{ type: "problem", text: "Show your thinking.", space: "work" },
			{
				type: "choice",
				text: "Which is a dog?",
				choices: [{ picture: "dog" }, { picture: "cat" }],
				answer: 0,
			},
			{
				type: "choice",
				text: "Why?",
				choices: [
					{ text: "Because the parts are all the same size and there are four of them" },
					{ text: "No reason" },
				],
				answer: 0,
			},
			{ type: "sums", sums: ["6 × 7 =", "6 × 8 ="], answers: ["42", "48"] },
			{ type: "write", prompt: "Tell the story.", lines: 3, draw: true },
			{ type: "trace", words: ["dog", "cat"] },
		]
		for (const level of ["k1", "k3", "g3", "g8"] as const) {
			const all = await pagesOf(await renderPages(level, "x", [page(items)]))
			const without = await pagesOf(
				await renderPages(level, "x", [page(items, { answerPage: false })]),
			)
			// an odd last page has a blank back, so the answers start a sheet
			expect(all).toBe(without + (without % 2) + 1)
		}
	}, 30_000)

	test("prints the words that go with a picture, once, and only when they say more than it does", async () => {
		const { createDoc } = await import("../src/page")
		const { renderSpec } = await import("../src/renderers")
		const doc = createDoc("captions")
		const printed: string[] = []
		const text = doc.text.bind(doc) as (...a: unknown[]) => typeof doc
		doc.text = ((...a: unknown[]) => {
			printed.push(String(a[0]))
			return text(...a)
		}) as typeof doc.text
		const items = [
			{
				type: "choice",
				text: "Which one?",
				show: { picture: "frog", text: "Information" },
				choices: [
					{ picture: "egg", text: "Book 1" },
					{ picture: "cat", text: "Cat" },
				],
				answer: 0,
			},
		]
		renderSpec({ doc, level: "k3", seed: "s", label: "x" }, page(items))
		const times = (words: string) => printed.filter((t) => t === words).length
		expect([times("Information"), times("Book 1"), times("Cat")]).toEqual([1, 1, 0])
		expect(printed.some((t) => t.includes("A. Book 1"))).toBe(true)
	})

	test("goes on to more pages, and prints no answer page without answers", async () => {
		const items = Array.from({ length: 12 }, () => ({
			type: "problem",
			text: "And?",
			space: "work",
		}))
		expect(await pagesOf(await renderPages("g3", "x", [page(items)]))).toBe(4)
	})

	test("shows the family's own pictures: SVG and PNG, and says why not for the rest", async () => {
		const draw = (type: string, bytes: Uint8Array) =>
			renderPages("g3", "x", [page(rex)], { pictures: new Map([["rex", { type, bytes }]]) })
		expect(await pagesOf(await draw("image/svg+xml", new TextEncoder().encode(SVG)))).toBe(1)
		expect(await pagesOf(await draw("image/png", PNG))).toBe(1)
		expect(draw("image/webp", PNG)).rejects.toThrow(/WebP/)
		expect(draw("image/png", PNG.subarray(0, 20))).rejects.toThrow()
		expect(renderPages("g3", "x", [page(rex)])).rejects.toThrow(/no family picture/)
	})

	test("needs no disk, so the server's Worker can draw it", async () => {
		const seen = new Set<string>()
		const walk = async (file: string): Promise<void> => {
			if (seen.has(file)) return
			seen.add(file)
			// the fonts' own disk path is taken only when nobody gave it fonts
			if (file.endsWith("/fonts.ts")) return
			const source = await Bun.file(file).text()
			expect({ file, disk: /import\.meta|node:fs|node:module/.test(source) }).toEqual({
				file,
				disk: false,
			})
			for (const { path } of new Bun.Transpiler({ loader: "ts" }).scanImports(source))
				if (path.startsWith(".")) await walk(Bun.resolveSync(path, dirname(file)))
		}
		await walk(join(import.meta.dir, "../src/draw-pages.ts"))
		expect(seen.size).toBeGreaterThan(10)
	})

	test("refuses what can't be right", () => {
		expect(() =>
			page([{ type: "choice", text: "?", choices: [{ text: "a" }, { text: "b" }], answer: 2 }]),
		).toThrow()
		expect(() => page([{ type: "sums", sums: ["1 + 1 ="], answers: ["2", "3"] }])).toThrow()
		expect(
			renderPages("g3", "x", [page([{ type: "problem", text: "?", show: { picture: "zzz" } }])]),
		).rejects.toThrow(/no picture "zzz"/)
	})
})
