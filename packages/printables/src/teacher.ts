/**
 * The flowing-document writer behind the course teacher's editions and level guides (course.ts).
 *
 * Unlike the worksheets (one fixed page each), these are flowing documents. Every block is
 * measured before it is drawn and moves to a new page if it won't fit, so nothing is cut off
 * and headings never sit alone at the bottom of a page.
 */
import PDFDocument from "pdfkit"
import type { CheckItem, LearnerProfile } from "@playhouse/curriculum"
import { ACCENT, INK, MUTED, type Doc } from "./draw"
import { fontSources } from "./fonts"
import { PAGE_H, PAGE_W } from "./page"
import { finish } from "./pack"

// ------------------------------------------------------------------ layout constants
const ML = 54
const MR = 54
const TOP = 72
const BOTTOM = PAGE_H - 60
const W = PAGE_W - ML - MR
const GUTTER = 18
const COL = (W - GUTTER) / 2
const BODY = 11
const SMALL = 10
const GAP = 2 // line gap
const SHADE = "#EEF4FB"
const CHECK_BG = "#F6F7F9"
const RULE = "#D5DAE1"

/** Layout numbers for other flowing documents (the course teacher's editions). */
export const TE_LAYOUT = {
	ML,
	MR,
	TOP,
	BOTTOM,
	W,
	BODY,
	SMALL,
	GAP,
	SHADE,
	CHECK_BG,
	RULE,
} as const

/** A run of inline text with its style. */
export interface Span {
	text: string
	bold?: boolean
	italic?: boolean
}

// A tall scratch page for measuring styled text exactly: draw it at the top and read where it ends.
let scratch: Doc | null = null
let scratchUses = 0
const SCRATCH_H = 100_000

function scratchDoc(): Doc {
	if (!scratch) {
		scratch = new PDFDocument({ size: [PAGE_W, SCRATCH_H], margin: 0, autoFirstPage: true })
		scratch.registerFont("Regular", fontSources().adult.regular)
		scratch.registerFont("Bold", fontSources().adult.bold)
	} else if (++scratchUses % 400 === 0) {
		scratch.addPage({ size: [PAGE_W, SCRATCH_H], margin: 0 }) // keep the page's content small
	}
	return scratch
}

/** Height of styled spans at `width` and `size`, with the same options Flow.rich draws them with. */
export function measureRich(spans: Span[], width: number, size: number): number {
	const d = scratchDoc()
	spans.forEach((s, i) => {
		d.font(s.bold ? "Bold" : "Regular").fontSize(size)
		const opts = {
			width,
			lineGap: GAP,
			continued: i < spans.length - 1,
			oblique: s.italic ? 10 : false,
		} as const
		if (i === 0) d.text(s.text, 0, 0, opts)
		else d.text(s.text, opts)
	})
	return d.y
}

// ------------------------------------------------------------------ the flowing writer
interface TextOpts {
	size?: number
	font?: "Regular" | "Bold"
	color?: string
	x?: number
	width?: number
	indent?: number
	align?: "left" | "center" | "right"
}

/** A small layout engine over pdfkit: tracks y, measures before drawing, and starts new pages cleanly. */
export class Flow {
	readonly doc: Doc
	y = TOP
	private pages = 0

	constructor(
		title: string,
		readonly header: string,
		readonly footer = "Playhouse · Teacher's Edition",
	) {
		const doc = new PDFDocument({
			size: "LETTER",
			margins: { top: TOP, bottom: PAGE_H - BOTTOM, left: ML, right: MR },
			autoFirstPage: false,
			bufferPages: true,
			info: {
				Title: title,
				Author: "Playhouse",
				Creator: "@playhouse/printables",
			},
		})
		const { regular, bold } = fontSources().adult
		doc.registerFont("Regular", regular)
		doc.registerFont("Bold", bold)
		this.doc = doc
		// pdfkit adds pages by itself when one paragraph runs past the bottom; keep y in step.
		doc.on("pageAdded", () => {
			this.pages++
			this.y = TOP
		})
	}

	get pageCount(): number {
		return this.pages
	}

	newPage(): void {
		this.doc.addPage()
		this.y = TOP
	}

	/** Room left on this page. */
	get room(): number {
		return BOTTOM - this.y
	}

	/** Start a new page unless `h` points fit. */
	ensure(h: number): void {
		if (this.pages === 0 || this.y + h > BOTTOM) this.newPage()
	}

	/** Vertical space. Skipped at the very top of a page so new pages start flush. */
	space(h: number): void {
		if (this.y > TOP) this.y += h
	}

	measure(text: string, o: TextOpts = {}): number {
		const d = this.doc
		d.font(o.font ?? "Regular").fontSize(o.size ?? BODY)
		return d.heightOfString(text, { width: (o.width ?? W) - (o.indent ?? 0), lineGap: GAP })
	}

	/** Draw text at the current y. Long text that runs past the page flows on to the next one. */
	text(text: string, o: TextOpts = {}): void {
		const d = this.doc
		const x = (o.x ?? ML) + (o.indent ?? 0)
		const width = (o.width ?? W) - (o.indent ?? 0)
		const h = this.measure(text, o)
		if (h <= BOTTOM - TOP) this.ensure(Math.min(h, (o.size ?? BODY) * 3)) // keep at least 3 lines together
		if (this.pages === 0) this.newPage()
		d.font(o.font ?? "Regular")
			.fontSize(o.size ?? BODY)
			.fillColor(o.color ?? INK)
		d.text(text, x, this.y, { width, lineGap: GAP, align: o.align ?? "left" })
		this.y = d.y
	}

	/** Text with a bold lead-in, e.g. "Why: practices counting." */
	lead(label: string, text: string, o: TextOpts = {}): void {
		const d = this.doc
		const x = (o.x ?? ML) + (o.indent ?? 0)
		const width = (o.width ?? W) - (o.indent ?? 0)
		const size = o.size ?? BODY
		const h = measureRich([{ text: `${label} `, bold: true }, { text }], width, size)
		this.ensure(Math.min(h, size * 3))
		d.font("Bold")
			.fontSize(size)
			.fillColor(o.color ?? INK)
			.text(`${label} `, x, this.y, { width, lineGap: GAP, continued: true })
		d.font("Regular").text(text, { width, lineGap: GAP })
		this.y = d.y
	}

	/**
	 * Height of styled text (bold and italic runs), laid out exactly as rich() draws it, on a scratch
	 * page. Guessing from one font let mixed text wrap a line longer than measured, so a "what to say"
	 * box could spill its last line on to a page of its own.
	 */
	measureSpans(spans: Span[], o: TextOpts = {}): number {
		const list = spans.filter((s) => s.text.length)
		if (!list.length) return 0
		return measureRich(list, (o.width ?? W) - (o.indent ?? 0), o.size ?? BODY)
	}

	/** Styled text (bold and italic runs) at the current y; flows on to the next page if long. */
	rich(spans: Span[], o: TextOpts = {}): void {
		const list = spans.filter((s) => s.text.length)
		if (!list.length) return
		const d = this.doc
		const x = (o.x ?? ML) + (o.indent ?? 0)
		const width = (o.width ?? W) - (o.indent ?? 0)
		const size = o.size ?? BODY
		const h = this.measureSpans(list, o)
		if (h <= BOTTOM - TOP) this.ensure(Math.min(h, size * 3))
		if (this.pages === 0) this.newPage()
		list.forEach((s, i) => {
			d.font(s.bold ? "Bold" : "Regular")
				.fontSize(size)
				.fillColor(o.color ?? INK)
			const opts = {
				width,
				lineGap: GAP,
				align: o.align ?? "left",
				continued: i < list.length - 1,
				oblique: s.italic ? 10 : false,
			} as const
			if (i === 0) d.text(s.text, x, this.y, opts)
			else d.text(s.text, opts)
		})
		this.y = d.y
	}

	/** A tinted box with an accent bar holding styled lines, e.g. the words to say. */
	callout(lines: Span[][], o: { fill?: string; bar?: string; size?: number } = {}): void {
		const pad = 8
		const innerW = W - pad * 2 - 6
		const size = o.size ?? BODY
		const hs = lines.map((l) => this.measureSpans(l, { size, width: innerW }))
		const h = pad * 2 + hs.reduce((a, b) => a + b, 0) + (lines.length - 1) * 3
		if (h > BOTTOM - TOP) {
			// taller than a page: plain text, so nothing is lost
			for (const l of lines) {
				this.rich(l, { size })
				this.space(3)
			}
			return
		}
		this.ensure(h)
		const top = this.y
		this.doc
			.save()
			.roundedRect(ML, top, W, h, 4)
			.fill(o.fill ?? SHADE)
			.restore()
		this.doc
			.save()
			.rect(ML, top, 3.5, h)
			.fill(o.bar ?? ACCENT)
			.restore()
		this.y = top + pad
		lines.forEach((l, i) => {
			if (i) this.space(3)
			this.rich(l, { size, x: ML + pad + 6, width: innerW })
		})
		this.y = top + h
		this.space(6)
	}

	/** Paragraphs separated by blank lines in the source text. */
	paragraphs(text: string, o: TextOpts = {}): void {
		const parts = text
			.split(/\n\s*\n/)
			.map((p) => p.trim())
			.filter(Boolean)
		parts.forEach((p, i) => {
			if (i > 0) this.space(6)
			this.text(p.replace(/\s*\n\s*/g, " "), o)
		})
	}

	h1(text: string, sub?: string): void {
		const subH = sub ? this.measure(sub, { size: BODY, color: MUTED }) + 4 : 0
		this.ensure(this.measure(text, { size: 20, font: "Bold" }) + subH + 60)
		this.text(text, { size: 20, font: "Bold" })
		if (sub) {
			this.space(2)
			this.text(sub, { size: BODY, color: MUTED })
		}
		this.space(10)
	}

	/** Section heading with a rule. Keeps itself with at least `keep` points of what follows. */
	h2(text: string, keep = 60): void {
		this.space(8)
		const h = this.measure(text, { size: 14.5, font: "Bold" })
		this.ensure(h + 8 + keep)
		this.text(text, { size: 14.5, font: "Bold", color: ACCENT })
		this.doc
			.moveTo(ML, this.y + 2)
			.lineTo(ML + W, this.y + 2)
			.lineWidth(0.8)
			.strokeColor(ACCENT)
			.stroke()
		this.space(8)
	}

	h3(text: string, keep = 48, o: TextOpts = {}): void {
		this.space(6)
		const h = this.measure(text, { size: 12.5, font: "Bold", ...o })
		this.ensure(h + keep)
		this.text(text, { size: 12.5, font: "Bold", ...o })
		this.space(3)
	}

	bullets(items: string[], o: TextOpts & { numbered?: boolean } = {}): void {
		const size = o.size ?? BODY
		const ind = o.indent ?? 0
		// Room for "10." and up, so the number never wraps (a wrapped mark could spill onto the next page).
		const markW = o.numbered ? (items.length >= 10 ? 24 : 18) : 16
		items.forEach((item, i) => {
			const mark = o.numbered ? `${i + 1}.` : "•"
			const h = this.measure(item, { ...o, indent: ind + markW })
			this.ensure(Math.min(h, size * 3))
			const d = this.doc
			d.font(o.numbered ? "Bold" : "Regular")
				.fontSize(size)
				.fillColor(o.numbered ? ACCENT : INK)
				.text(mark, (o.x ?? ML) + ind, this.y, { width: markW, lineBreak: false })
			this.text(item, { ...o, indent: ind + markW })
			this.space(2)
		})
	}

	/** Two columns side by side, each a title and a list. Kept together on one page. */
	twoCol(left: [string, string[]], right: [string, string[]], o: { size?: number } = {}): void {
		const size = o.size ?? BODY
		const colH = ([title, items]: [string, string[]]) =>
			(title ? this.measure(title, { font: "Bold", size, width: COL }) + 3 : 0) +
			items.reduce((a, it) => a + this.measure(it, { size, width: COL, indent: 12 }) + 2, 0)
		const h = Math.max(colH(left), colH(right))
		if (h > BOTTOM - TOP - 40) {
			// too tall for side by side: stack them
			for (const [title, items] of [left, right]) {
				if (title) this.h3(title, 30, { size })
				this.bullets(items, { size })
			}
			return
		}
		this.ensure(h)
		const y0 = this.y
		let bottom = y0
		;[left, right].forEach(([title, items], ci) => {
			const x = ML + ci * (COL + GUTTER)
			this.y = y0
			if (title) {
				this.text(title, { font: "Bold", size, x, width: COL })
				this.space(3)
			}
			for (const it of items) {
				this.doc
					.font("Regular")
					.fontSize(size)
					.fillColor(INK)
					.text("•", x, this.y, { width: 12, lineBreak: false })
				this.text(it, { size, x, width: COL, indent: 12 })
				this.space(2)
			}
			bottom = Math.max(bottom, this.y)
		})
		this.y = bottom
	}

	/** A shaded box, e.g. for the words to say. */
	shaded(title: string, lines: string[], fill = SHADE): void {
		const pad = 9
		const innerW = W - pad * 2
		const titleH = this.measure(title, { font: "Bold", size: SMALL + 0.5, width: innerW })
		const linesH = lines.reduce((a, l) => a + this.measure(l, { width: innerW, indent: 10 }) + 3, 0)
		const h = pad * 2 + titleH + 4 + linesH
		this.ensure(Math.min(h, BOTTOM - TOP))
		const top = this.y
		this.doc.save().roundedRect(ML, top, W, h, 5).fill(fill).restore()
		this.y = top + pad
		this.text(title, { font: "Bold", size: SMALL + 0.5, color: ACCENT, x: ML + pad, width: innerW })
		this.space(4)
		for (const l of lines) {
			this.text(l, { x: ML + pad, width: innerW, indent: 10 })
			this.space(3)
		}
		this.y = Math.max(this.y, top + h)
		this.space(4)
	}

	/** A check for understanding: what to ask, what to look for, what to do next. */
	check(item: CheckItem, title = "Check for understanding"): void {
		const pad = 9
		const innerW = W - pad * 2
		const rows: [string, string][] = [
			["Ask:", item.prompt],
			["Look for:", item.lookFor],
			["If not yet:", item.ifNotYet],
		]
		if (item.ifEasy) rows.push(["If it's easy:", item.ifEasy])
		const rowH = (l: string, t: string) =>
			measureRich([{ text: `${l} `, bold: true }, { text: t }], innerW, 10.5)
		const h =
			pad * 2 +
			this.measure(title, { font: "Bold", size: SMALL + 0.5 }) +
			4 +
			rows.reduce((a, [l, t]) => a + rowH(l, t) + 3, 0)
		this.ensure(h)
		const top = this.y
		this.doc.save().roundedRect(ML, top, W, h, 5).fill(CHECK_BG).restore()
		this.doc
			.save()
			.roundedRect(ML, top, W, h, 5)
			.lineWidth(0.8)
			.strokeColor(RULE)
			.stroke()
			.restore()
		this.doc.save().rect(ML, top, 4, h).fill(ACCENT).restore()
		this.y = top + pad
		this.text(title, { font: "Bold", size: SMALL + 0.5, color: ACCENT, x: ML + pad, width: innerW })
		this.space(4)
		for (const [l, t] of rows) {
			this.lead(l, t, { size: 10.5, x: ML + pad, width: innerW })
			this.space(3)
		}
		this.y = top + h
		this.space(8)
	}

	/** A table. Cells are text; a cell of "[ ]" draws an empty box to tick. Repeats the header after a page break. */
	table(
		headers: string[],
		widths: number[],
		rows: string[][],
		o: { size?: number; minRow?: number; shadeFirst?: boolean } = {},
	): void {
		const size = o.size ?? 10
		const pad = 5
		const d = this.doc
		const xs = widths.reduce<number[]>((a, w, i) => [...a, (a[i] ?? ML) + w], [ML])
		const total = widths.reduce((a, b) => a + b, 0)
		const cellH = (cells: string[], font: "Regular" | "Bold") =>
			Math.max(
				o.minRow ?? 0,
				...cells.map(
					(c, i) =>
						(c === "[ ]" ? 14 : this.measure(c, { size, font, width: widths[i]! - pad * 2 })) +
						pad * 2,
				),
			)
		const head = () => {
			const h = cellH(headers, "Bold")
			d.save().rect(ML, this.y, total, h).fill("#E3ECF7").restore()
			headers.forEach((hd, i) => {
				d.font("Bold")
					.fontSize(size)
					.fillColor(INK)
					.text(hd, xs[i]! + pad, this.y + pad, {
						width: widths[i]! - pad * 2,
						lineGap: GAP,
						align: i > 0 && rows.every((r) => r[i] === "[ ]") ? "center" : "left",
					})
			})
			d.rect(ML, this.y, total, h).lineWidth(0.6).strokeColor(RULE).stroke()
			this.y += h
		}
		this.ensure(cellH(headers, "Bold") + cellH(rows[0] ?? headers, "Regular"))
		head()
		for (const r of rows) {
			const h = cellH(r, "Regular")
			if (this.y + h > BOTTOM) {
				this.newPage()
				head()
			}
			r.forEach((c, i) => {
				const x = xs[i]!
				const w = widths[i]!
				if (c === "[ ]") {
					d.rect(x + w / 2 - 6, this.y + h / 2 - 6, 12, 12)
						.lineWidth(0.9)
						.strokeColor(MUTED)
						.stroke()
				} else if (c) {
					d.font(o.shadeFirst && i === 0 ? "Bold" : "Regular")
						.fontSize(size)
						.fillColor(INK)
						.text(c, x + pad, this.y + pad, { width: w - pad * 2, lineGap: GAP })
				}
			})
			// grid
			d.lineWidth(0.6).strokeColor(RULE)
			d.rect(ML, this.y, total, h).stroke()
			for (let i = 1; i < xs.length - 1; i++)
				d.moveTo(xs[i]!, this.y)
					.lineTo(xs[i]!, this.y + h)
					.stroke()
			this.y += h
		}
		this.space(10)
	}

	/** "Label: ______" write-on lines across the page. */
	writeLines(labels: string[]): void {
		this.ensure(26)
		const d = this.doc
		const w = (W - GUTTER * (labels.length - 1)) / labels.length
		labels.forEach((l, i) => {
			const x = ML + i * (w + GUTTER)
			d.font("Bold").fontSize(BODY).fillColor(INK).text(l, x, this.y, { lineBreak: false })
			const lw = d.widthOfString(l) + 6
			d.moveTo(x + lw, this.y + 12)
				.lineTo(x + w, this.y + 12)
				.lineWidth(0.8)
				.strokeColor(MUTED)
				.stroke()
		})
		this.y += 24
	}

	notesLines(n: number, title = "Notes"): void {
		this.h3(title, 26 * Math.min(n, 3))
		for (let i = 0; i < n; i++) {
			this.ensure(24)
			this.y += 20
			this.doc
				.moveTo(ML, this.y)
				.lineTo(ML + W, this.y)
				.lineWidth(0.6)
				.strokeColor(RULE)
				.stroke()
		}
		this.space(8)
	}

	/**
	 * Keep a block together: draw it on a scratch page to learn its height, then start a new page
	 * here if it won't fit (blocks taller than a page just flow).
	 */
	keep(draw: (f: Flow) => void, o: { minRoom?: number } = {}): void {
		const h = Flow.heightOf(draw)
		if (this.pages === 0) this.newPage()
		else if (this.y + h > BOTTOM) {
			// Doesn't fit here. Split it at its natural breaks only if a good part of the page is left;
			// otherwise start it on a fresh page so it reads in one piece.
			const minRoom = o.minRoom ?? BOTTOM - TOP
			if (h <= BOTTOM - TOP && this.room < minRoom) this.newPage()
		}
		draw(this)
	}

	static heightOf(draw: (f: Flow) => void): number {
		const scratch = new Flow("measure", "")
		scratch.newPage()
		draw(scratch)
		return scratch.pageCount > 1 ? Infinity : scratch.y - TOP
	}

	/** Running header and page numbers on every page. Call once at the end. */
	async finish(): Promise<Buffer> {
		const d = this.doc
		const range = d.bufferedPageRange()
		for (let i = range.start; i < range.start + range.count; i++) {
			d.switchToPage(i)
			// Writing inside the margins would add a page, so draw with no bottom margin for a moment.
			const saved = d.page.margins.bottom
			d.page.margins.bottom = 0
			// Running header and footer: 10 pt, inside the 0.5 in margin (QA's page rules).
			d.font("Regular").fontSize(10).fillColor(MUTED)
			d.text(this.header, ML, 40, { width: W - 100, lineBreak: false, ellipsis: true })
			d.text(`Page ${i - range.start + 1} of ${range.count}`, ML + W - 100, 40, {
				width: 100,
				align: "right",
				lineBreak: false,
			})
			d.moveTo(ML, 56)
				.lineTo(ML + W, 56)
				.lineWidth(0.5)
				.strokeColor(RULE)
				.stroke()
			d.text(this.footer, ML, PAGE_H - 50, { width: W, align: "center", lineBreak: false })
			d.page.margins.bottom = saved
		}
		d.flushPages()
		return finish(d)
	}
}

// ------------------------------------------------------------------ shared pieces
/** Check numbers for a label: [1, 2, 3, 5] -> "1 to 3, 5". */
export function numberRanges(ns: number[]): string {
	const parts: string[] = []
	for (let i = 0; i < ns.length;) {
		let j = i
		while (j + 1 < ns.length && ns[j + 1] === ns[j]! + 1) j++
		parts.push(j - i >= 2 ? `${ns[i]} to ${ns[j]}` : ns.slice(i, j + 1).join(", "))
		i = j + 1
	}
	return parts.join(", ")
}

export function codeList(codes: string[]): string {
	return [...new Set(codes)].join(", ")
}

export function bookTitle(f: Flow, kicker: string, title: string, lines: string[]): void {
	f.ensure(BOTTOM - TOP)
	f.y += 60
	f.text(kicker, { size: 13, color: ACCENT, font: "Bold" })
	f.space(6)
	f.text(title, { size: 32, font: "Bold" })
	f.space(10)
	for (const l of lines) {
		f.text(l, { size: 12.5, color: MUTED })
		f.space(2)
	}
	f.space(14)
	f.doc
		.moveTo(ML, f.y)
		.lineTo(ML + W, f.y)
		.lineWidth(1.5)
		.strokeColor(ACCENT)
		.stroke()
	f.space(18)
}

/** Who the record is for: the profile's name if there is one, or a line to write it. */
export function childLine(f: Flow, profile?: LearnerProfile): void {
	if (profile?.name) {
		f.lead("Child:", profile.name)
		f.space(6)
		f.writeLines(["Date started:", "Date finished:"])
	} else {
		f.writeLines(["Child:", "Date started:", "Date finished:"])
	}
	f.space(4)
}

/** A fill-in record sheet: Not yet / Getting there / Got it, plus a date. */
export function recordSheet(f: Flow, items: CheckItem[], profile?: LearnerProfile): void {
	childLine(f, profile)
	const widths = [24, 262, 56, 62, 50, 50]
	f.table(
		["#", "Check (ask, then look for)", "Not yet", "Getting there", "Got it", "Date"],
		widths,
		items.map((c, i) => [
			String(i + 1),
			`${c.prompt}\nLook for: ${c.lookFor}${c.standards.length ? `\n${codeList(c.standards)}` : ""}`,
			"[ ]",
			"[ ]",
			"[ ]",
			"",
		]),
		{ size: 10, minRow: 40 },
	)
	// Numbered to match the table. Items with no "if not yet" idea are left out (some sources put it in
	// "look for" instead); with none at all the section is skipped rather than printing bare numbers.
	// The same idea for several checks is printed once, under all their numbers.
	const notYet = new Map<string, number[]>()
	items.forEach((c, i) => {
		const text = c.ifNotYet.trim()
		if (text) notYet.set(text, [...(notYet.get(text) ?? []), i + 1])
	})
	if (notYet.size) {
		f.h3("If it's not yet", 40)
		f.text(
			"Not yet is useful news, not a grade. Pick the matching idea below, practice in play for a week or two, and check again.",
			{ size: 10.5, color: MUTED },
		)
		f.space(4)
		for (const [text, ns] of notYet) {
			f.lead(`${numberRanges(ns)}.`, text, { size: 10.5 })
			f.space(2)
		}
	}
	// Room for notes if the page has it; a page of nothing but note lines isn't worth printing.
	const lines = Math.min(4, Math.floor((f.room - 40) / 20))
	if (lines >= 2) f.notesLines(lines)
}
