import {
	isPrekLevel,
	modelProblem,
	pictureExists,
	type PageItem,
	type Visual,
} from "@playhouse/curriculum"
import { captionOf, drawVisual, visualWord } from "../visuals"
import { drawModel, INK, MUTED, type Doc } from "../draw"
import { ownPictureName } from "../own-pictures"
import { linesAsked } from "../asked-lines"
import {
	answerPages,
	childMin,
	CONTENT_BOTTOM,
	CONTENT_TOP,
	CONTENT_W,
	kid,
	MARGIN,
	newPage,
	type PageCtx,
} from "../page"
import { fitU, hasDescender, rowHeight, writingRow, type Renderer } from "./common"

/*
 * A page of a family's own questions. Each item is measured, then drawn where the last one ended, or
 * at the top of a new page when it doesn't fit.
 */
/** Space between items, roomy first. The closer ones are for a page that would spill one or two items. */
const SPACING = [
	{ gap: 20, close: false },
	{ gap: 14, close: false },
	{ gap: 10, close: true },
] as const
const NUMBER_W = 34
const RULE_GAP = 34
const SPACE_H = { line: 34, box: 130, lines: RULE_GAP * 3, work: 124, none: 0 } as const
const LETTERS = "ABCDEF"
const TIP =
	"Do the first one together, then let your child try. A picture or some counters can help."

interface Block {
	readonly height: number
	readonly draw: (y: number) => void
}

function words(doc: Doc, text: string, x: number, width: number, size: number, bold = true) {
	const font = bold ? "Bold" : "Regular"
	doc.font(font).fontSize(size)
	const height = doc.heightOfString(text, { width })
	return {
		height,
		draw: (y: number) =>
			void doc.font(font).fontSize(size).fillColor(INK).text(text, x, y, { width }),
	}
}

function rule(doc: Doc, x: number, y: number, width: number): void {
	doc
		.save()
		.lineWidth(1.2)
		.moveTo(x, y)
		.lineTo(x + width, y)
		.stroke("#5B6573")
		.restore()
}

function frame(doc: Doc, x: number, y: number, width: number, height: number): void {
	doc.save().lineWidth(1.2).roundedRect(x, y, width, height, 8).stroke("#9AA5B1").restore()
}

/** A visual that can't be drawn is said, not left blank. */
function checked(v: Visual): Visual {
	if (
		v.picture !== undefined &&
		ownPictureName(v.picture) === undefined &&
		!pictureExists(v.picture)
	)
		throw new Error(`there is no picture "${v.picture}"`)
	const wrong = v.model && modelProblem(v.model)
	if (wrong) throw new Error(`model ${v.model!.kind}: ${wrong}`)
	return v
}

function shown(doc: Doc, v: Visual, x: number, width: number): Block {
	checked(v)
	const height = v.model ? 120 : 110
	const caption = captionOf(v)
	const beside = height + 14
	const said =
		caption === undefined
			? undefined
			: words(doc, caption, x + beside, width - beside, childMin(doc), false)
	const tall = Math.max(height, said?.height ?? 0)
	return {
		height: tall + 10,
		draw: (y) => {
			if (v.model) drawModel(doc, v.model, x + width / 2, y + 6 + height / 2, width, height)
			else if (!drawVisual(doc, v, x + height / 2, y + 6 + height / 2, height))
				throw new Error("a picture to show is empty")
			said?.draw(y + 6 + Math.max(0, (height - said.height) / 2))
		},
	}
}

const onlyWords = (v: Visual): string | undefined =>
	v.picture || v.model || v.shape || v.token || v.dots !== undefined
		? undefined
		: v.numeral !== undefined
			? String(v.numeral)
			: (v.letter ?? v.text)

/** The choices, in a row when they fit and one under another when they are long. */
function choices(doc: Doc, all: readonly Visual[], x: number, width: number): Block {
	const size = childMin(doc)
	const r = size * 0.78
	const cell = width / all.length
	const texts = all.map((v) => onlyWords(checked(v)))
	/** A letter to circle, at the size a child reads. */
	const mark = (letter: number, cx: number, cy: number) => {
		doc.save().lineWidth(1.4).circle(cx, cy, r).stroke(MUTED).restore()
		doc.font("Bold").fontSize(size).fillColor(MUTED)
		const t = LETTERS[letter]!
		doc.text(t, cx - doc.widthOfString(t) / 2, cy - size * 0.58, { lineBreak: false })
	}
	const inset = r * 2 + 10
	if (texts.every((t) => t !== undefined)) {
		doc.font("Regular").fontSize(size)
		const row = texts.every((t) => doc.widthOfString(t) <= cell - inset - 10)
		const lines = texts.map((t, i) =>
			words(
				doc,
				t,
				row ? x + cell * i + inset : x + inset,
				(row ? cell : width) - inset,
				size,
				false,
			),
		)
		const step = (l: { height: number }) => Math.max(l.height, r * 2) + 8
		const at = (
			l: { height: number; draw: (y: number) => void },
			i: number,
			cx: number,
			y: number,
		) => {
			mark(i, cx, y + r)
			l.draw(y + r - size * 0.58)
		}
		if (row)
			return {
				height: r * 2 + 12,
				draw: (y) => lines.forEach((l, i) => at(l, i, x + cell * i + r, y + 8)),
			}
		return {
			height: lines.reduce((h, l) => h + step(l), 8),
			draw: (y) => {
				let top = y + 8
				lines.forEach((l, i) => {
					at(l, i, x + r, top)
					top += step(l)
				})
			},
		}
	}
	const box = Math.min(104, cell - 12)
	doc.font("Regular").fontSize(size)
	const under = { width: cell - 8, align: "center" } as const
	const captions = all.map((v) => captionOf(v))
	const room = Math.max(0, ...captions.map((c) => (c ? doc.heightOfString(c, under) + 4 : 0)))
	return {
		height: box + room + 16 + r * 2,
		draw: (y) =>
			all.forEach((v, i) => {
				const cx = x + cell * i + cell / 2
				if (!drawVisual(doc, v, cx, y + 8 + box / 2, box)) throw new Error("a choice is empty")
				const caption = captions[i]
				if (caption) {
					doc.font("Regular").fontSize(size).fillColor(INK)
					doc.text(caption, cx - under.width / 2, y + box + 12, under)
				}
				mark(i, cx, y + box + room + 16 + r)
			}),
	}
}

const stack = (blocks: readonly Block[]): Block => ({
	height: blocks.reduce((h, b) => h + b.height, 0),
	draw: (y) => {
		let at = y
		for (const b of blocks) {
			b.draw(at)
			at += b.height
		}
	},
})

/** `count` lines to write on, across the page. */
const writingLines = (doc: Doc, count: number, x: number, width: number): Block => ({
	height: RULE_GAP * count,
	draw: (y) => {
		for (let i = 1; i <= count; i++) rule(doc, x, y + RULE_GAP * i - 4, width)
	},
})

function space(
	doc: Doc,
	kind: keyof typeof SPACE_H,
	x: number,
	width: number,
	close: boolean,
): Block {
	if (kind === "lines") return writingLines(doc, 3, x, width)
	return {
		height: SPACE_H[kind] - (close && kind === "line" ? 5 : 0),
		draw: (y) => {
			if (kind === "line") rule(doc, x, y + (close ? 26 : 30), Math.min(240, width))
			if (kind === "box") frame(doc, x, y + 8, width, 118)
			if (kind === "work") {
				frame(doc, x, y + 8, width, 78)
				rule(doc, x, y + 118, Math.min(240, width))
			}
		},
	}
}

function blockOf(ctx: PageCtx, item: PageItem, close: boolean): Block {
	const { doc } = ctx
	const size = kid(doc, 0)
	const x = MARGIN + NUMBER_W
	const width = CONTENT_W - NUMBER_W
	/** A question that asks for a sentence or a story gets the lines for it. Before Kindergarten, they say it. */
	const asked = (text: string, chosen = false) =>
		isPrekLevel(ctx.level) ? 0 : linesAsked(text, chosen)
	switch (item.type) {
		case "text":
			return words(doc, item.text, MARGIN, CONTENT_W, size, false)
		case "problem": {
			const kind = item.space ?? "line"
			const lines = kind === "line" || kind === "lines" ? asked(item.text) : 0
			return stack([
				words(doc, item.text, x, width, size),
				...(item.show ? [shown(doc, item.show, x, width)] : []),
				lines > 0
					? writingLines(doc, Math.max(lines, kind === "lines" ? 3 : 0), x, width)
					: space(doc, kind, x, width, close),
			])
		}
		case "choice":
			return stack([
				words(doc, item.text, x, width, size),
				...(item.show ? [shown(doc, item.show, x, width)] : []),
				choices(doc, item.choices, x, width),
				writingLines(doc, asked(item.text, true), x, width),
			])
		case "write": {
			const picture = item.draw ? 190 : 0
			return stack([
				words(doc, item.prompt, x, width, size),
				{
					height: picture + item.lines * RULE_GAP,
					draw: (y) => {
						if (item.draw) frame(doc, x, y + 8, width, picture - 14)
						for (let i = 1; i <= item.lines; i++)
							rule(doc, x, y + picture + RULE_GAP * i - 4, width)
					},
				},
			])
		}
		case "sums": {
			doc.font("Bold").fontSize(size)
			const longest = Math.max(...item.sums.map((t) => doc.widthOfString(t)))
			const columns = Math.max(1, Math.min(3, Math.floor(width / (longest + 90))))
			const cell = width / columns
			if (longest > width - 60) throw new Error("a sum is too long for one line")
			const row = size + 26
			return {
				height: Math.ceil(item.sums.length / columns) * row,
				draw: (y) =>
					item.sums.forEach((t, i) => {
						const [cx, cy] = [x + cell * (i % columns), y + Math.floor(i / columns) * row]
						doc.font("Bold").fontSize(size).fillColor(INK).text(t, cx, cy, { lineBreak: false })
						const from = cx + doc.widthOfString(t) + 8
						rule(doc, from, cy + size * 1.15, Math.min(90, cx + cell - 14 - from))
					}),
			}
		}
		case "trace": {
			const u = Math.min(...item.words.map((w) => fitU(w, CONTENT_W - 20, 20)))
			const rows = item.words.map((w) => rowHeight(u, hasDescender(w)) + 16)
			return {
				height: rows.reduce((a, b) => a + b, 0),
				draw: (y) => {
					let at = y
					item.words.forEach((w, i) => {
						writingRow(doc, MARGIN, at, CONTENT_W, u, w, { models: 1 })
						at += rows[i]!
					})
				},
			}
		}
	}
}

const numbered = (item: PageItem) => item.type !== "text" && item.type !== "trace"

function answerOf(item: PageItem): string | undefined {
	if (item.type === "problem") return item.answer
	if (item.type === "sums") return item.answers?.map((a, i) => `${item.sums[i]} ${a}`).join("     ")
	if (item.type !== "choice" || item.answer === undefined) return undefined
	const right = item.choices[item.answer]!
	const word =
		onlyWords(right) ??
		captionOf(right) ??
		(right.picture?.startsWith("my:") ? "" : visualWord(right))
	return `${LETTERS[item.answer]}${word ? `. ${word}` : ""}`
}

/** How many pages blocks of these heights take, and which of them are on the last one. */
function paged(heights: readonly number[], gap: number): { pages: number; last: number } {
	let y = CONTENT_TOP + 6
	let pages = 1
	let last = 0
	for (const height of heights) {
		if (y + height > CONTENT_BOTTOM) {
			pages++
			last = 0
			y = CONTENT_TOP + 6
		}
		last++
		y += height + gap
	}
	return { pages, last }
}

export const questions: Renderer<"questions"> = (ctx, spec) => {
	const { doc } = ctx
	const tip = spec.tip ?? TIP
	const start = (title: string, foot: string) => {
		newPage(ctx, spec, title, foot, { noName: title !== spec.title })
		return CONTENT_TOP + 6
	}
	let y = start(spec.title, tip)
	/** Runs something for an item, and says which item it was when it can't be drawn. */
	const item = <A>(i: number, work: () => A): A => {
		try {
			return work()
		} catch (e) {
			throw new Error(
				`item ${i + 1} (${spec.items[i]!.type}): ${e instanceof Error ? e.message : String(e)}`,
			)
		}
	}
	/** Puts a block where the last one ended, or on a new page. */
	const place = (block: Block, gap: number, title: string, foot: string, before?: () => void) => {
		if (block.height > CONTENT_BOTTOM - CONTENT_TOP - 6)
			throw new Error("this is too long for one page: make it shorter, or two items")
		if (y + block.height > CONTENT_BOTTOM) y = start(title, foot)
		before?.()
		block.draw(y)
		y += block.height + gap
	}

	const layouts = SPACING.map(({ gap, close }) => () => {
		const blocks = spec.items.map((each, i) => item(i, () => blockOf(ctx, each, close)))
		return {
			gap,
			blocks,
			...paged(
				blocks.map((b) => b.height),
				gap,
			),
		}
	})
	const roomy = layouts[0]!()
	// one or two items alone on another sheet come back when a little less space makes room
	const closer =
		roomy.pages > 1 && roomy.last <= 2
			? layouts
					.slice(1)
					.map((layout) => layout())
					.find((l) => l.pages < roomy.pages)
			: undefined
	const { blocks, gap } = closer ?? roomy
	let number = 0
	blocks.forEach((block, i) =>
		item(i, () =>
			place(block, gap, `${spec.title}, continued`, tip, () => {
				if (!numbered(spec.items[i]!)) return
				number++
				const size = childMin(doc)
				doc.font("Bold").fontSize(size).fillColor("#1d6a70")
				doc.text(`${number}.`, MARGIN, y, { lineBreak: false })
			}),
		),
	)

	const answers = spec.items.filter(numbered).map(answerOf)
	if (spec.answerPage === false || answers.every((a) => a === undefined)) return
	answerPages(ctx, () => {
		const title = `Answers: ${spec.title}`
		const foot = "Ask how your child worked it out before you say if it is right."
		y = start(title, foot)
		answers.forEach((answer, i) => {
			if (answer === undefined) return
			place(
				words(doc, `${i + 1}.   ${answer}`, MARGIN, CONTENT_W, childMin(doc), false),
				SPACING[0].gap - 8,
				title,
				foot,
			)
		})
	})
}
