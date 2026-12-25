import { PALETTE, toLineArt, type Paint, type Prim } from "@playhouse/art"
import { modelArt, type Model } from "@playhouse/curriculum"
import {
	GLYPHS,
	LETTER_GAP,
	SPACE_WIDTH,
	pointAlong,
	strokeLength,
	type Glyph,
	type Pt,
	type Stroke,
} from "./glyphs"

export type Doc = PDFKit.PDFDocument

export const INK = "#222222"
export const GUIDE = "#9AA5B1"
export const TRACE = "#B8BEC6"
export const MUTED = "#6B7280"
export const START = "#2E9E5B"
export const ACCENT = "#2E86DE"

const hex = (p: Paint): string | null => (p === "none" ? null : PALETTE[p])

export interface PrimStyle {
	lineArt?: boolean
	/** Draw every outline dashed and gray with no fill (for tracing shapes). */
	dashed?: boolean
	/** Replace the main fill colour (first non-ink fill) with another paint. */
	recolor?: Paint | undefined
	rotate?: number
}

/** Draws a math tool (curriculum model-art.ts) as big as fits in `w` by `h` points, centred at (cx, cy). */
export function drawModel(
	doc: Doc,
	model: Model,
	cx: number,
	cy: number,
	w: number,
	h: number,
): void {
	const art = modelArt(model)
	const k = Math.min(w / art.w, h / art.h)
	const [x, y] = [cx - (art.w * k) / 2, cy - (art.h * k) / 2]
	// drawPrims centres a 100 x 100 box, so that box is put where the drawing's own corner lands
	drawPrims(doc, [...art.prims], x + 50 * k, y + 50 * k, 100 * k)
	doc.font("Bold").fillColor("#222222")
	for (const t of art.texts) {
		const size = t.size * k
		doc.fontSize(size)
		doc.text(t.text, x + t.x * k - doc.widthOfString(t.text) / 2, y + t.y * k - size * 0.6, {
			lineBreak: false,
		})
	}
}

/** Draw art primitives (100 x 100 box) centred at (cx, cy) scaled to `size` points. */
export function drawPrims(
	doc: Doc,
	prims: Prim[],
	cx: number,
	cy: number,
	size: number,
	style: PrimStyle = {},
): void {
	let list = style.lineArt ? toLineArt(prims) : prims
	if (style.recolor) {
		const main = list.find(
			(p) => p.t !== "line" && p.fill !== "ink" && p.fill !== "none" && p.fill !== "white",
		) as { fill: Paint } | undefined
		if (main) {
			const from = main.fill
			list = list.map((p) =>
				p.t !== "line" && p.fill === from ? ({ ...p, fill: style.recolor } as Prim) : p,
			)
		}
	}
	const k = size / 100
	doc.save()
	doc.translate(cx - size / 2, cy - size / 2)
	if (style.rotate) doc.rotate(style.rotate, { origin: [size / 2, size / 2] })
	doc.scale(k)
	doc.lineJoin("round").lineCap("round")
	for (const p of list) {
		const sw = p.sw ?? 3
		if (style.dashed) {
			doc.lineWidth(3 / k)
			doc.dash(7 / k, { space: 6 / k })
		} else {
			doc.lineWidth(sw)
			doc.undash()
		}
		const stroke = style.dashed
			? TRACE
			: hex(p.t === "line" ? (p.stroke ?? "ink") : (p.stroke ?? "ink"))
		const fill = style.dashed || p.t === "line" ? null : hex(p.fill)
		switch (p.t) {
			case "circle":
				doc.circle(p.cx, p.cy, p.r)
				break
			case "ellipse":
				doc.ellipse(p.cx, p.cy, p.rx, p.ry)
				break
			case "path":
				doc.path(p.d)
				break
			case "line":
				doc.moveTo(p.x1, p.y1).lineTo(p.x2, p.y2)
				break
		}
		const opacity = p.t === "path" ? (p.opacity ?? 1) : 1
		if (opacity < 1) doc.fillOpacity(opacity)
		if (fill && stroke && sw > 0.6) doc.fillAndStroke(fill, stroke)
		else if (fill) doc.fill(fill)
		else if (stroke) doc.stroke(stroke)
		if (opacity < 1) doc.fillOpacity(1)
	}
	doc.undash()
	doc.restore()
}

// ------------------------------------------------------------------ handwriting
/** Draw the 4-line handwriting guide. y = top line; u = points per unit (top to midline). */
export function drawGuides(
	doc: Doc,
	x: number,
	y: number,
	width: number,
	u: number,
	opts: { descender?: boolean } = {},
): void {
	doc.save()
	doc.lineWidth(1.2).strokeColor(GUIDE).undash()
	doc
		.moveTo(x, y)
		.lineTo(x + width, y)
		.stroke()
	doc
		.lineWidth(1.8)
		.moveTo(x, y + 2 * u)
		.lineTo(x + width, y + 2 * u)
		.stroke("#5B6573")
	doc
		.lineWidth(1)
		.dash(5, { space: 5 })
		.moveTo(x, y + u)
		.lineTo(x + width, y + u)
		.stroke(GUIDE)
	if (opts.descender)
		doc
			.dash(2, { space: 6 })
			.moveTo(x, y + 3 * u)
			.lineTo(x + width, y + 3 * u)
			.stroke("#C9CFD6")
	doc.undash()
	doc.restore()
}

export type GlyphMode = "model" | "trace" | "faint"

function strokePath(doc: Doc, s: Stroke, ox: number, oy: number, u: number): void {
	doc.moveTo(ox + s[0]![0] * u, oy + s[0]![1] * u)
	for (let i = 1; i < s.length; i++) doc.lineTo(ox + s[i]![0] * u, oy + s[i]![1] * u)
}

/** Draw one glyph with its top-left at (x, y). Returns the glyph width in points. */
export function drawGlyph(
	doc: Doc,
	glyph: Glyph,
	x: number,
	y: number,
	u: number,
	mode: GlyphMode,
	opts: { hints?: boolean | undefined; color?: string | undefined; thin?: boolean } = {},
): number {
	const lw = opts.thin
		? Math.max(1, u * 0.28)
		: mode === "model"
			? Math.max(3, u * 0.16)
			: Math.max(2, u * 0.09)
	doc.save()
	doc.lineCap("round").lineJoin("round").lineWidth(lw)
	const color = opts.color ?? (mode === "model" ? INK : mode === "trace" ? "#8C96A3" : "#C9CFD6")
	glyph.strokes.forEach((s) => {
		if (s.length === 1) {
			doc.undash()
			doc.circle(x + s[0]![0] * u, y + s[0]![1] * u, lw * 0.75).fill(color)
			return
		}
		if (mode === "model") doc.undash()
		else doc.dash(Math.max(2, u * 0.07), { space: Math.max(3, u * 0.12) })
		strokePath(doc, s, x, y, u)
		doc.stroke(color)
	})
	doc.undash()
	if (opts.hints) {
		const placed: Pt[] = []
		glyph.strokes.forEach((s, i) => {
			const r = Math.max(5, u * 0.13)
			let [sx, sy] = s[0]!
			// When two strokes start at the same spot, slide the later dot a little way along its own stroke.
			if (
				s.length > 1 &&
				placed.some(([px, py]) => Math.hypot((px - sx) * u, (py - sy) * u) < r * 1.9)
			) {
				const frac = Math.min(0.45, (r * 2.7) / Math.max(1, strokeLength(s) * u))
				;[sx, sy] = pointAlong(s, frac).p
			}
			placed.push([sx, sy])
			doc.circle(x + sx * u, y + sy * u, r).fill(START)
			// The stroke number is a mark inside the start dot, drawn with the handwriting strokes
			// (not set as text): it tells the grown-up which stroke comes first.
			const num = GLYPHS[String(i + 1)]
			if (num) {
				const nu = r * 0.5
				doc.save()
				drawGlyph(doc, num, x + sx * u - (num.width * nu) / 2, y + sy * u - nu, nu, "model", {
					color: "#FFFFFF",
					thin: true,
				})
				doc.restore()
			}
			if (s.length > 1) {
				const { p, dir } = pointAlong(s, Math.min(0.5, 0.18 + 0.35 / Math.max(1, s.length / 6)))
				const ax = x + p[0] * u + -dir[1] * r * 1.8
				const ay = y + p[1] * u + dir[0] * r * 1.8
				arrow(doc, ax, ay, dir[0], dir[1], r * 2, START)
			}
		})
	}
	doc.restore()
	return glyph.width * u
}

/** Small arrow centred at (x, y) pointing along (dx, dy). */
export function arrow(
	doc: Doc,
	x: number,
	y: number,
	dx: number,
	dy: number,
	len: number,
	color: string,
): void {
	const hx = x + (dx * len) / 2
	const hy = y + (dy * len) / 2
	const tx = x - (dx * len) / 2
	const ty = y - (dy * len) / 2
	doc
		.save()
		.lineWidth(Math.max(1.5, len * 0.12))
		.lineCap("round")
		.undash()
	doc.moveTo(tx, ty).lineTo(hx, hy).stroke(color)
	const w = len * 0.35
	doc
		.moveTo(hx, hy)
		.lineTo(hx - dx * w - dy * w * 0.7, hy - dy * w + dx * w * 0.7)
		.lineTo(hx - dx * w + dy * w * 0.7, hy - dy * w - dx * w * 0.7)
		.closePath()
		.fill(color)
	doc.restore()
}

/** Draw a word with glyphs; characters without a glyph fall back to the font. Returns width in points. */
export function drawWord(
	doc: Doc,
	word: string,
	x: number,
	y: number,
	u: number,
	mode: GlyphMode,
	opts: { hints?: boolean | undefined; color?: string | undefined } = {},
): number {
	let cx = x
	Array.from(word).forEach((ch, i) => {
		if (i > 0) cx += LETTER_GAP * u
		if (ch === " ") {
			cx += (SPACE_WIDTH - LETTER_GAP) * u
			return
		}
		const g = GLYPHS[ch]
		if (g) cx += drawGlyph(doc, g, cx, y, u, mode, opts)
		else {
			doc
				.save()
				.font("Regular")
				.fontSize(u * 2.3)
				.fillColor(mode === "model" ? INK : TRACE)
			doc.text(ch, cx, y - u * 0.35, { lineBreak: false })
			doc.restore()
			cx += u
		}
	})
	return cx - x
}

// ------------------------------------------------------------------ misc shapes
export function dashedRect(
	doc: Doc,
	x: number,
	y: number,
	w: number,
	h: number,
	color = GUIDE,
	r = 10,
): void {
	doc
		.save()
		.lineWidth(1.5)
		.dash(6, { space: 4 })
		.roundedRect(x, y, w, h, r)
		.stroke(color)
		.undash()
		.restore()
}

export function box(
	doc: Doc,
	x: number,
	y: number,
	w: number,
	h: number,
	opts: { r?: number; stroke?: string; fill?: string; lw?: number } = {},
): void {
	doc
		.save()
		.lineWidth(opts.lw ?? 2.5)
		.roundedRect(x, y, w, h, opts.r ?? 10)
	if (opts.fill) doc.fillAndStroke(opts.fill, opts.stroke ?? INK)
	else doc.stroke(opts.stroke ?? INK)
	doc.restore()
}

/** Scissors icon (about 22 pt) at (x, y), pointing right. */
export function scissors(doc: Doc, x: number, y: number, size = 22): void {
	const k = size / 22
	doc.save().translate(x, y).scale(k).lineWidth(1.8).strokeColor(INK).undash()
	doc.circle(-6, -5, 4).stroke()
	doc.circle(-6, 5, 4).stroke()
	doc.moveTo(-3, -3).lineTo(12, 4).stroke()
	doc.moveTo(-3, 3).lineTo(12, -4).stroke()
	doc.restore()
}

/** Full-width dashed cut line with a scissors icon at the left. */
export function cutLine(doc: Doc, y: number, x0 = 40, x1 = 572): void {
	scissors(doc, x0 + 10, y)
	doc
		.save()
		.lineWidth(1.4)
		.dash(7, { space: 5 })
		.moveTo(x0 + 28, y)
		.lineTo(x1, y)
		.stroke(MUTED)
		.undash()
		.restore()
}

export function cutLineV(doc: Doc, x: number, y0: number, y1: number): void {
	doc
		.save()
		.lineWidth(1)
		.dash(5, { space: 5 })
		.moveTo(x, y0)
		.lineTo(x, y1)
		.stroke("#A0A7B0")
		.undash()
		.restore()
}

export function checkbox(doc: Doc, x: number, y: number, size = 14): void {
	doc.save().lineWidth(1.5).roundedRect(x, y, size, size, 3).stroke(INK).restore()
}

/** A ten frame: 2 rows x 5. `filled` dots drawn; returns nothing. */
export function tenFrame(
	doc: Doc,
	x: number,
	y: number,
	cell: number,
	filled: number,
	opts: { dot?: string; empty?: boolean } = {},
): void {
	doc.save().lineWidth(2.5).strokeColor(INK)
	doc.rect(x, y, cell * 5, cell * 2).stroke()
	for (let i = 1; i < 5; i++)
		doc
			.moveTo(x + i * cell, y)
			.lineTo(x + i * cell, y + cell * 2)
			.stroke()
	doc
		.moveTo(x, y + cell)
		.lineTo(x + cell * 5, y + cell)
		.stroke()
	if (!opts.empty) {
		for (let i = 0; i < filled; i++) {
			const col = i % 5
			const row = Math.floor(i / 5)
			doc
				.circle(x + col * cell + cell / 2, y + row * cell + cell / 2, cell * 0.32)
				.fillAndStroke(opts.dot ?? "#E63946", INK)
		}
	}
	doc.restore()
}

/** A dot pattern like a die face for 1..6 (falls back to a grid). */
export function dotPattern(
	doc: Doc,
	cx: number,
	cy: number,
	size: number,
	n: number,
	color = "#2E86DE",
): void {
	const P: Record<number, [number, number][]> = {
		1: [[0, 0]],
		2: [
			[-1, -1],
			[1, 1],
		],
		3: [
			[-1, -1],
			[0, 0],
			[1, 1],
		],
		4: [
			[-1, -1],
			[1, -1],
			[-1, 1],
			[1, 1],
		],
		5: [
			[-1, -1],
			[1, -1],
			[0, 0],
			[-1, 1],
			[1, 1],
		],
		6: [
			[-1, -1],
			[1, -1],
			[-1, 0],
			[1, 0],
			[-1, 1],
			[1, 1],
		],
	}
	const pts =
		P[n] ??
		Array.from(
			{ length: n },
			(_, i) => [((i % 5) - 2) / 2, Math.floor(i / 5) - 0.5] as [number, number],
		)
	const step = size * 0.32
	const r = size * 0.11
	doc.save()
	for (const [dx, dy] of pts)
		doc.circle(cx + dx * step, cy + dy * step, r).fillAndStroke(color, INK)
	doc.restore()
}
