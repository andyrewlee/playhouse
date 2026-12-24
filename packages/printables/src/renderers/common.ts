import type { PrintableSpec } from "@playhouse/curriculum"
import { GLYPHS, LETTER_GAP, wordWidth } from "../glyphs"
import { drawGlyph, drawGuides, drawWord, type Doc, type GlyphMode } from "../draw"
import { kid, type PageCtx } from "../page"

export type SpecOf<K extends PrintableSpec["kind"]> = Extract<PrintableSpec, { kind: K }>
export type Renderer<K extends PrintableSpec["kind"]> = (ctx: PageCtx, spec: SpecOf<K>) => void

const DESCENDERS = new Set(["g", "j", "p", "q", "y"])
export const hasDescender = (s: string): boolean => Array.from(s).some((c) => DESCENDERS.has(c))

/** Height of one handwriting row (guides + descender space). */
export function rowHeight(u: number, descender: boolean): number {
	return 2 * u + (descender ? u : 0)
}

/**
 * A handwriting row: guides across the width and `items` written from the left,
 * repeated to fill the row. The first `models` copies are drawn solid, the rest dashed,
 * and the row can end with blank space for free writing.
 */
export function writingRow(
	doc: Doc,
	x: number,
	y: number,
	width: number,
	u: number,
	item: string,
	opts: {
		models?: number
		blankFrac?: number | undefined
		mode?: GlyphMode
		hints?: boolean
		maxCopies?: number
	} = {},
): void {
	const desc = hasDescender(item)
	drawGuides(doc, x, y, width, u, { descender: desc })
	const w = wordWidth(item) * u
	const gap = Math.max(u * 0.9, w * 0.25) + LETTER_GAP * u
	const usable = width * (1 - (opts.blankFrac ?? 0)) - u * 0.4
	let cx = x + u * 0.4
	let i = 0
	while (cx + w <= x + u * 0.4 + usable && i < (opts.maxCopies ?? 99)) {
		const mode: GlyphMode = i < (opts.models ?? 0) ? "model" : (opts.mode ?? "trace")
		drawWord(doc, item, cx, y, u, mode, { hints: opts.hints && i === 0 })
		cx += w + gap
		i++
	}
}

/** Fit a word to a width, returning a unit size no bigger than maxU. */
export function fitU(word: string, width: number, maxU: number): number {
	return Math.min(maxU, width / Math.max(1, wordWidth(word)))
}

/** Draw a word centred in a box. */
export function wordCentered(
	doc: Doc,
	word: string,
	cx: number,
	top: number,
	u: number,
	mode: GlyphMode,
	hints = false,
	color?: string,
): void {
	const w = wordWidth(word) * u
	drawWord(doc, word, cx - w / 2, top, u, mode, { hints, color })
}

export function glyphCentered(
	doc: Doc,
	ch: string,
	cx: number,
	top: number,
	u: number,
	mode: GlyphMode,
	hints = false,
	color?: string,
): void {
	const g = GLYPHS[ch]
	if (!g) return wordCentered(doc, ch, cx, top, u, mode, hints, color)
	drawGlyph(doc, g, cx - (g.width * u) / 2, top, u, mode, { hints, color })
}

/** Child-facing text that never auto-paginates. Sizes below the level minimum are raised to it. */
export function label(
	doc: Doc,
	text: string,
	x: number,
	y: number,
	size: number,
	opts: { width?: number; align?: "left" | "center" | "right"; font?: string; color?: string } = {},
): void {
	const s = kid(doc, size)
	doc
		.save()
		.font(opts.font ?? "Bold")
		.fontSize(s)
		.fillColor(opts.color ?? "#222222")
	// A raised size that no longer fits on one line shrinks back, but never below the minimum.
	let fs = s
	if (opts.width)
		while (fs > kid(doc, 0) && doc.widthOfString(text) > opts.width) doc.fontSize(--fs)
	doc.text(text, x, y, {
		width: opts.width,
		align: opts.align ?? "left",
		lineBreak: !!opts.width,
		height: opts.width ? fs * 3 : undefined,
	})
	doc.restore()
}

export const SOUND_HINT: Record<string, string> = {
	a: "/a/ as in apple",
	b: "/b/ as in ball",
	c: "/k/ as in cat",
	d: "/d/ as in dog",
	e: "/e/ as in egg",
	f: "/f/ as in fish",
	g: "/g/ as in goat",
	h: "/h/ as in house",
	i: "/i/ as in igloo",
	j: "/j/ as in jar",
	k: "/k/ as in kite",
	l: "/l/ as in leaf",
	m: "/m/ as in moon",
	n: "/n/ as in nest",
	o: "/o/ as in octopus",
	p: "/p/ as in pig",
	q: "/kw/ as in queen",
	r: "/r/ as in rainbow",
	s: "/s/ as in sun",
	t: "/t/ as in tree",
	u: "/u/ as in umbrella",
	v: "/v/ as in van",
	w: "/w/ as in web",
	x: "/ks/ as in box",
	y: "/y/ as in yo-yo",
	z: "/z/ as in zigzag",
}

export function chunk<T>(arr: T[], n: number): T[][] {
	const out: T[][] = []
	for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n))
	return out
}

export function cap(s: string): string {
	return s.charAt(0).toUpperCase() + s.slice(1)
}
