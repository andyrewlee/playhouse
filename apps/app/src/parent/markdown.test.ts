import { describe, expect, test } from "bun:test"
import { inlineTokens, parseBlocks, safeHref } from "./markdown"

describe("a verse keeps its lines", () => {
	test("in a paragraph, with or without two spaces at the end", () => {
		expect(parseBlocks("Tip, tap,  \nrain on the roof.\n\nAfter.")).toEqual([
			{ kind: "p", text: "Tip, tap,\nrain on the roof." },
			{ kind: "p", text: "After." },
		])
	})
	test("in a quote, with its gaps between verses", () => {
		expect(parseBlocks("> One pot,\n> half full.\n>\n> Two old people.")).toEqual([
			{ kind: "quote", text: "One pot,\nhalf full.\n\nTwo old people." },
		])
	})
	test("in a list, only where a line ends in two spaces", () => {
		expect(parseBlocks("- Dear Nia,  \n  thank you\n- a long line\n  wrapped")).toEqual([
			{ kind: "ul", items: ["Dear Nia,\nthank you", "a long line wrapped"] },
		])
	})
})

describe("bold", () => {
	test("may have italic inside it", () => {
		expect(
			inlineTokens("**Putting Teddy *in* the box when you said *on*.** Boxes are *deep*."),
		).toEqual([
			{
				kind: "strong",
				children: [
					"Putting Teddy ",
					{ kind: "em", children: ["in"] },
					" the box when you said ",
					{ kind: "em", children: ["on"] },
					".",
				],
			},
			" Boxes are ",
			{ kind: "em", children: ["deep"] },
			".",
		])
		expect(inlineTokens("**a** and **b *c***, 2 * 3 * 4")).toEqual([
			{ kind: "strong", children: ["a"] },
			" and ",
			{ kind: "strong", children: ["b ", { kind: "em", children: ["c"] }] },
			", 2 * 3 * 4",
		])
	})
})

describe("blanks to write on", () => {
	test("stay blanks, however many a line has", () => {
		for (const line of [
			"3 × (−1) = ___, 3 × (−2) = ___, 3 × (−3) = ___.",
			'the text says, "___" (paragraph ___). This shows _____',
			"__at and c__",
			"c _ t, _ + _ = 5, snake_case_name",
		])
			expect(inlineTokens(line)).toEqual([line])
		expect(inlineTokens("3, 4, \\_\\_ (answer 5)")).toEqual(["3, 4, __ (answer 5)"])
		expect(inlineTokens("**Write:** _____ and _____")).toEqual([
			{ kind: "strong", children: ["Write:"] },
			" _____ and _____",
		])
	})
	test("and one underscore right around its words is still italic", () => {
		expect(inlineTokens("See _By Five Years._ next")).toEqual([
			"See ",
			{ kind: "em", children: ["By Five Years."] },
			" next",
		])
	})
})

test("a link never leads to a script, however its scheme is written", () => {
	const letters = ["javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,x", "vbscript:x"]
	const hidden = ["\u0001javascript:alert(1)", "java\tscript:alert(1)", "java\nscript:alert(1)"]
	for (const href of [...letters, ...hidden, " javascript:alert(1)", "//elsewhere.example"])
		expect(safeHref(href)).toBeNull()
	expect(inlineTokens("[Play](\u0001javascript:x)")).toMatchObject([{ kind: "link", href: null }])
	for (const href of ["https://a.example/b", "mailto:a@b.example", "#/today", "a/b"])
		expect(safeHref(href)).toBe(href)
})

describe("a list set in under a point", () => {
	const md =
		"- 5 cards, one each:\n  1. *Trader:* I sell\n     olive oil.\n  2. *Farmer:* I grow it.\n- a pencil"
	test("stays under it, with its own numbers and the lines that go on", () => {
		expect(parseBlocks(md)).toEqual([
			{
				kind: "ul",
				items: ["5 cards, one each:", "a pencil"],
				under: {
					0: [{ kind: "ol", items: ["*Trader:* I sell olive oil.", "*Farmer:* I grow it."] }],
				},
			},
		])
	})
	test("no point of the course is lost under another", async () => {
		const count = (blocks: ReturnType<typeof parseBlocks>): number =>
			blocks.reduce(
				(n, b) =>
					b.kind === "ul" || b.kind === "ol"
						? n + b.items.length + Object.values(b.under ?? {}).reduce((m, u) => m + count(u), 0)
						: n,
				0,
			)
		const root = new URL("../../../../content/", import.meta.url).pathname
		for await (const file of new Bun.Glob("**/lessons/*.md").scan(root)) {
			const text = (await Bun.file(root + file).text()).replace(/^---\n[\s\S]*?\n---\n/, "")
			const lists = text
				.split(/\n\s*\n/)
				.filter(
					(part) =>
						/^\s*([-*+]|\d+[.)])\s/.test(part) &&
						!/\n(#|\||\s*>|```)/.test(part) &&
						!/^\s*([-*_]\s*){3,}$/m.test(part),
				)
			for (const part of lists)
				expect({ file, points: count(parseBlocks(part)) }).toEqual({
					file,
					points: part.split("\n").filter((l) => /^\s*([-*+]|\d+[.)])\s+/.test(l)).length,
				})
		}
	})
})
