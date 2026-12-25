import { DIAGRAM_W, DIAGRAMS, type DiagramPart, type Spot } from "@playhouse/art"
import { drawPrims, INK, type Doc } from "../draw"
import {
	answerPages,
	childMin,
	CONTENT_BOTTOM,
	CONTENT_TOP,
	CONTENT_W,
	MARGIN,
	newPage,
} from "../page"
import type { Renderer } from "./common"

const TIP = "Let your child start with the parts they know. Then look at what is left, together."
const FOOT = "Ask what each part is for. The words after each name are one way to say it."
const BANK_TIP =
	"There is no word bank, so this is harder. Take any name that means the same thing."

/** The number of a part, in a circle that shows on any color. */
function number(doc: Doc, n: number, [x, y]: Spot, size: number): void {
	const r = size * 0.78
	doc.save().lineWidth(1.6).circle(x, y, r).fillAndStroke("#FFFFFF", INK).restore()
	doc.font("Bold").fontSize(size).fillColor(INK)
	const t = String(n)
	doc.text(t, x - doc.widthOfString(t) / 2, y - size * 0.58, { lineBreak: false })
}

/** The picture `k` times its full size, in the middle of the page, with its parts numbered. */
function picture(
	doc: Doc,
	name: keyof typeof DIAGRAMS,
	parts: readonly DiagramPart[],
	y: number,
	k: number,
): void {
	const art = DIAGRAMS[name]
	const x = MARGIN + (CONTENT_W - DIAGRAM_W * k) / 2
	const on = ([px, py]: Spot): Spot => [x + px * k, y + py * k]
	doc
		.save()
		.rect(x - 1, y - 1, DIAGRAM_W * k + 2, art.h * k + 2)
		.clip()
	// drawPrims centers a 100 x 100 box, so that box is put where the drawing's own corner lands
	drawPrims(doc, [...art.prims], x + 50 * k, y + 50 * k, 100 * k)
	doc.restore()
	const size = childMin(doc)
	for (const t of art.texts ?? []) {
		const [tx, ty] = on(t.at)
		doc.font("Regular").fontSize(size).fillColor(INK)
		doc.text(t.text, tx - doc.widthOfString(t.text) / 2, ty - size * 0.58, { lineBreak: false })
	}
	for (const p of parts) {
		if (!p.tag) continue
		const [[ax, ay], [bx, by]] = [on(p.at), on(p.tag)]
		doc.save().lineWidth(3.6).moveTo(ax, ay).lineTo(bx, by).stroke("#FFFFFF").restore()
		doc.save().lineWidth(1.6).moveTo(ax, ay).lineTo(bx, by).stroke(INK).restore()
		doc.save().lineWidth(1).circle(ax, ay, 3).fillAndStroke(INK, "#FFFFFF").restore()
	}
	parts.forEach((p, i) => number(doc, i + 1, on(p.tag ?? p.at), size))
}

/** Words in rows, centered, as wide as `width`. */
function rows(doc: Doc, all: readonly string[], width: number, gap: number): string[][] {
	const out: string[][] = [[]]
	let used = 0
	for (const word of all) {
		const w = doc.widthOfString(word) + gap
		if (used + w > width && used > 0) {
			out.push([])
			used = 0
		}
		out.at(-1)!.push(word)
		used += w
	}
	return out
}

/** A picture with numbered parts to name, the names to choose from, and a page of answers. */
export const label: Renderer<"label"> = (ctx, spec) => {
	const { doc } = ctx
	const art = DIAGRAMS[spec.diagram]
	if (!art) throw new Error(`there is no diagram "${String(spec.diagram)}"`)
	const parts = spec.parts ? art.parts.filter((p) => spec.parts!.includes(p.name)) : art.parts
	if (parts.length < 2 || (spec.parts && parts.length !== new Set(spec.parts).size))
		throw new Error(`${spec.diagram} has the parts ${art.parts.map((p) => p.name).join(", ")}`)

	const bank = spec.bank !== false
	newPage(ctx, spec, art.title, bank ? TIP : BANK_TIP)
	const size = childMin(doc)
	const top = CONTENT_TOP + 4
	const LINE = 36
	const lineRows = Math.ceil(parts.length / 2)
	doc.font("Regular").fontSize(size)
	const ask = bank
		? "Write the name of each numbered part. Use each name in the box once."
		: "Write the name of each numbered part."
	const askH = doc.heightOfString(ask, { width: CONTENT_W })
	const GAP = 30
	const names = parts.map((p) => p.name).toSorted((a, b) => a.localeCompare(b, "en"))
	doc.font("Bold")
	const words = bank ? rows(doc, names, CONTENT_W - 24, GAP) : []
	const ROW = size + 10
	const bankH = bank ? words.length * ROW + 12 : 0

	const room = CONTENT_BOTTOM - top - askH - bankH - lineRows * LINE - 34
	const k = Math.min(1, room / art.h)
	let y = top
	doc.font("Regular").fontSize(size).fillColor(INK).text(ask, MARGIN, y, { width: CONTENT_W })
	y += askH + 10
	picture(doc, spec.diagram, parts, y, k)
	y += art.h * k + 12
	if (bank) {
		doc
			.save()
			.lineWidth(1.4)
			.roundedRect(MARGIN, y, CONTENT_W, bankH, 8)
			.stroke("#9AA5B1")
			.restore()
		doc.font("Bold").fontSize(size).fillColor(INK)
		words.forEach((row, r) => {
			const wide = row.reduce((n, w) => n + doc.widthOfString(w), 0) + GAP * (row.length - 1)
			let x = MARGIN + (CONTENT_W - wide) / 2
			for (const w of row) {
				doc.text(w, x, y + 9 + r * ROW, { lineBreak: false })
				x += doc.widthOfString(w) + GAP
			}
		})
		y += bankH + 2
	}
	// numbers run down the left side, then down the right
	const half = (CONTENT_W - 24) / 2
	parts.forEach((_, i) => {
		const x = MARGIN + (i < lineRows ? 0 : half + 24)
		const base = y + LINE * ((i % lineRows) + 1) - 6
		doc.font("Bold").fontSize(size).fillColor("#1d6a70")
		doc.text(`${i + 1}.`, x, base - size, { lineBreak: false })
		doc
			.save()
			.lineWidth(1.2)
			.moveTo(x + 30, base)
			.lineTo(x + half, base)
			.stroke("#5B6573")
			.restore()
	})

	const answers = parts.map((p, i) => ({ name: `${i + 1}. ${p.name}: `, job: p.job }))
	const heights = answers.map((a) => {
		const name = doc.font("Bold").fontSize(size).widthOfString(a.name)
		const one = name + doc.font("Regular").widthOfString(a.job) <= CONTENT_W - 2
		return doc.font("Bold").heightOfString(one ? a.name : a.name + a.job, { width: CONTENT_W }) + 5
	})
	const listH = heights.reduce((a, b) => a + b, 0)
	const answerK = Math.min(1, (CONTENT_BOTTOM - top - 16 - listH) / art.h)
	if (Math.min(k, answerK) < 0.6)
		throw new Error("the picture has no room left on its page: ask fewer parts")
	answerPages(ctx, () => {
		newPage(ctx, spec, `Answers: ${art.title}`, FOOT, { noName: true })
		picture(doc, spec.diagram, parts, top, answerK)
		let y = top + art.h * answerK + 16
		answers.forEach((a, i) => {
			doc.font("Bold").fontSize(size).fillColor(INK)
			doc.text(a.name, MARGIN, y, { width: CONTENT_W, continued: true })
			doc.font("Regular").text(a.job, { width: CONTENT_W })
			y += heights[i]!
		})
	})
}
