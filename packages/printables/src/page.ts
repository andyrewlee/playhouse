import PDFDocument from "pdfkit"
import { isPrekLevel, type LearnerProfile, type LevelId } from "@playhouse/curriculum"
import { INK, MUTED, type Doc } from "./draw"
import { fontSources } from "./fonts"
import { codesFor } from "./standards-map"

/*
 * Page rules (QA's printable checks):
 *  - US Letter, all ink at least 0.5 in (36 pt) from every edge.
 *  - Child-facing text at least 24 pt (K1), 20 pt (K2), 18 pt (K3 and G1), 16 pt (G2) or 14 pt (G3 to G5).
 *  - Grown-up text at least 10 pt, and only in the header band (top 1.75 in) or the footer band
 *    (bottom 0.9 in). Everything between is the child's area.
 *  - Child-facing text and letters are set in Andika (SIL OFL), a typeface made for beginning
 *    readers: single-storey a and g, and distinct I, l and 1.
 */
export const PAGE_W = 612
export const PAGE_H = 792
/** Layout margin. Ink stays inside 0.5 in (36 pt); 40 leaves room for stroke widths at the edge. */
export const MARGIN = 40
/** The short bar beside every worksheet title, in the app's teal. */
const TITLE_BAR_W = 6
const TITLE_BAR = "#1d6a70"
/** Grown-up text must sit above this line (top 1.75 in)... */
export const HEADER_BAND = 126
/** ...or below this one (bottom 0.9 in). */
export const FOOTER_BAND = PAGE_H - 64.8
/** The child's area on a worksheet, below the title and above the grown-up line. */
export const CONTENT_TOP = 122
export const CONTENT_BOTTOM = 716
export const CONTENT_W = PAGE_W - MARGIN * 2

/** Smallest child-facing text for each level, in points. */
export const CHILD_MIN_PT: Record<LevelId, number> = {
	k1: 24,
	k2: 20,
	k3: 18,
	g1: 18,
	g2: 16,
	g3: 14,
	g4: 14,
	g5: 14,
	g6: 14,
	g7: 14,
	g8: 14,
}
/** Smallest grown-up text, in points. */
export const PARENT_MIN_PT = 10

// Andika sits its baseline lower in the line box than DejaVu (ascender 1.221 vs 0.928 em) and has a
// taller line (1.611 vs 1.164 em). Worksheet layouts place text by its top edge, so text drawn in
// Andika is moved up by the difference: every baseline lands where the layout put it.
const ANDIKA_SHIFT = 1.2207 - 0.9282
const ANDIKA_LINE_GAP = 1.1641 - 1.6113

type Loose = (...a: unknown[]) => unknown

/** Register fonts on a document: "Regular"/"Bold" are Andika, "Adult"/"AdultBold" are DejaVu Sans. */
export function registerFonts(doc: Doc): void {
	const { child, adult } = fontSources()
	doc.registerFont("Regular", child.regular)
	doc.registerFont("Bold", child.bold)
	doc.registerFont("Adult", adult.regular)
	doc.registerFont("AdultBold", adult.bold)
	const raw = doc as unknown as {
		_font?: { name?: string }
		_fontSize: number
		text: Loose
		heightOfString: Loose
	}
	const isAndika = () => /Andika/i.test(raw._font?.name ?? "")
	const text = raw.text.bind(doc) as Loose
	const height = raw.heightOfString.bind(doc) as Loose
	const withGap = (o: unknown): unknown => {
		const opts = { ...((o && typeof o === "object" ? o : {}) as { lineGap?: number }) }
		if (opts.lineGap === undefined) opts.lineGap = ANDIKA_LINE_GAP * raw._fontSize
		return opts
	}
	raw.text = (t: unknown, x?: unknown, y?: unknown, o?: unknown) => {
		if (!isAndika()) return text(t, x, y, o)
		if (typeof x === "number" && typeof y === "number")
			return text(t, x, y - ANDIKA_SHIFT * raw._fontSize, withGap(o))
		if (x && typeof x === "object") return text(t, withGap(x))
		return text(t, x, y, o)
	}
	raw.heightOfString = (t: unknown, o?: unknown) =>
		isAndika() ? height(t, withGap(o)) : height(t, o)
}

/** `date` is the day the file says it was made; give one for a file that is kept, so it can be drawn again. */
export function createDoc(title: string, date?: Date): Doc {
	const doc = new PDFDocument({
		size: "LETTER",
		margin: 0,
		autoFirstPage: false,
		// No built-in font: its metrics are files, and every page sets one of ours.
		font: null as never,
		info: {
			Title: title,
			Author: "Playhouse",
			Creator: "@playhouse/printables",
			...(date ? { CreationDate: date } : {}),
		},
	})
	registerFonts(doc)
	return doc
}

const MIN_BY_DOC = new WeakMap<Doc, number>()

/** The smallest child-facing size for the page being drawn (set by newPage and pageChrome). */
export function childMin(doc: Doc): number {
	return MIN_BY_DOC.get(doc) ?? CHILD_MIN_PT.k1
}

/** A child-facing font size: the layout's size, raised to the level minimum when it's smaller. */
export function kid(doc: Doc, size: number): number {
	return Math.max(size, childMin(doc))
}

export type Pace = LearnerProfile["pace"]

/** Everything a renderer needs to lay out a page. */
export interface PageCtx {
	doc: Doc
	level: LevelId
	profile?: LearnerProfile | undefined
	/** e.g. "K1 · Unit 1 · Week 2" */
	label: string
	/** Extra standards for this page (merged with the kind's defaults). */
	standards?: string[]
	/** Seed so every pack renders the same way each time. */
	seed: string
	/** Keeps a page of answers for the end of the file. Without it the answers follow their own page. */
	answersLast?: ((draw: () => void) => void) | undefined
}

/** Draws a page of answers, at the end of the file when it has several pages (draw-pages.ts). */
export function answerPages(ctx: PageCtx, draw: () => void): void {
	if (ctx.answersLast) ctx.answersLast(draw)
	else draw()
}

/** A side with nothing for the child, before the answers. */
export function blankSide(doc: Doc, text: string): void {
	doc.addPage({ size: "LETTER", margin: 0 })
	doc.font("Adult").fontSize(PARENT_MIN_PT).fillColor(MUTED)
	doc.text(text, MARGIN, PAGE_H - 64, { width: CONTENT_W, align: "center" })
}

export function pace(ctx: PageCtx): Pace {
	return ctx.profile?.pace ?? "steady"
}

/** Pick a number of items by pace. */
export function byPace(ctx: PageCtx, gentle: number, steady: number, stretch: number): number {
	const p = pace(ctx)
	return p === "gentle" ? gentle : p === "stretch" ? stretch : steady
}

export interface PageOpts {
	codes?: string[]
	noName?: boolean
	titleSize?: number
	landscape?: boolean
}

/** Start a new worksheet page: codes and label, name line, title, and the grown-up tip at the bottom. */
export function newPage(
	ctx: PageCtx,
	spec: { kind: string } | null,
	title: string,
	tip: string,
	opts: PageOpts = {},
): Doc {
	const { doc } = ctx
	doc.addPage({ size: "LETTER", margin: 0, layout: opts.landscape ? "landscape" : "portrait" })
	pageChrome(ctx, tip, opts.codes ?? codesFor(spec, ctx))
	const W = doc.page.width
	if (!opts.noName) {
		doc.font("Regular").fontSize(14).fillColor(MUTED)
		const name = ctx.profile?.name?.trim()
		doc.text("Name:", MARGIN, 54, { lineBreak: false })
		if (name) {
			doc
				.font("Bold")
				.fontSize(18)
				.fillColor(INK)
				.text(name, MARGIN + 50, 51, { lineBreak: false })
		} else {
			doc
				.save()
				.lineWidth(1)
				.moveTo(MARGIN + 48, 68)
				.lineTo(MARGIN + 220, 68)
				.stroke(MUTED)
				.restore()
		}
		doc
			.font("Regular")
			.fontSize(14)
			.fillColor(MUTED)
			.text("Date:", W - MARGIN - 160, 54, { lineBreak: false })
		doc
			.save()
			.lineWidth(1)
			.moveTo(W - MARGIN - 118, 68)
			.lineTo(W - MARGIN, 68)
			.stroke(MUTED)
			.restore()
	}
	// Title: one line inside the header band, left-aligned beside a short teal bar (the same look
	// as the K3 and grade 1 to 8 worksheets).
	const tx = MARGIN + TITLE_BAR_W + 10
	let size = opts.titleSize ?? 32
	doc.font("Bold").fontSize(size)
	while (size > 18 && doc.widthOfString(title) > W - MARGIN - tx) doc.fontSize(--size)
	const top = (opts.noName ? 58 : 78) + (32 - size) * 0.6
	doc
		.save()
		.roundedRect(MARGIN, top + size * 0.18, TITLE_BAR_W, size * 0.78, TITLE_BAR_W / 2)
		.fill(TITLE_BAR)
		.restore()
	doc.fillColor(INK).text(title, tx, top, { width: W - MARGIN - tx, lineBreak: false })
	doc.fillColor(INK)
	return doc
}

/**
 * The grown-up parts every worksheet page shares: the standards and page label along the top edge,
 * and the "For grown-ups" tip in the footer band. Also sets the child-facing minimum for the page.
 */
export function pageChrome(ctx: PageCtx, tip: string, codes: string[]): void {
	const { doc } = ctx
	MIN_BY_DOC.set(doc, CHILD_MIN_PT[ctx.level] ?? CHILD_MIN_PT.k1)
	const W = doc.page.width
	const H = doc.page.height
	const cw = W - MARGIN * 2
	doc.save()
	// Top edge: standards (left) and where the page belongs (right).
	doc.font("Adult").fontSize(PARENT_MIN_PT).fillColor("#7A818B")
	// K3 and the grade levels teach their codes; K1 and K2 build toward them.
	const prefix = isPrekLevel(ctx.level) ? "Builds toward Common Core:" : "Common Core:"
	const codeText = codes.length ? `${prefix} ${codes.join(", ")}` : ""
	const labelW = Math.min(cw * 0.45, doc.widthOfString(ctx.label) + 2)
	doc.text(ctx.label, W - MARGIN - labelW, MARGIN, {
		width: labelW,
		align: "right",
		lineBreak: false,
		ellipsis: true,
	})
	if (codeText)
		doc.text(codeText, MARGIN, MARGIN, {
			width: cw - labelW - 14,
			lineBreak: false,
			ellipsis: true,
		})
	// Footer band: a rule, then the tip in at most two lines.
	const ruleY = H - 70
	doc
		.save()
		.lineWidth(0.6)
		.moveTo(MARGIN, ruleY)
		.lineTo(W - MARGIN, ruleY)
		.stroke("#D1D5DB")
		.restore()
	doc.font("AdultBold").fontSize(PARENT_MIN_PT).fillColor(MUTED)
	doc.text("For grown-ups: ", MARGIN, ruleY + 6, {
		continued: true,
		width: cw,
		height: 24,
		ellipsis: true,
		lineGap: 0,
	})
	doc.font("Adult").text(tip, { width: cw, height: 24, ellipsis: true, lineGap: 0 })
	doc.restore()
	doc.font("Regular").fillColor(INK)
}

/** Older name for pageChrome. */
export const footer = pageChrome

/** True when a tip fits the two footer lines at the grown-up size. */
export function tipFits(doc: Doc, tip: string, width = CONTENT_W): boolean {
	doc.font("AdultBold").fontSize(PARENT_MIN_PT)
	return doc.heightOfString(`For grown-ups: ${tip}`, { width, lineGap: 0 }) <= 24
}
