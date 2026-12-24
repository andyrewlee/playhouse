/**
 * Ball-and-stick handwriting glyphs for tracing.
 *
 * Coordinates are in "units", y running down: 0 = top line, 1 = dashed midline,
 * 2 = baseline, 3 = descender line. Capitals and digits fill 0..2; lowercase
 * x-height letters fill 1..2. Each glyph is a list of strokes in writing order;
 * a stroke is a list of points. A stroke with one point is a dot (i, j).
 */

export type Pt = [number, number]
export type Stroke = Pt[]
export interface Glyph {
	width: number
	strokes: Stroke[]
}

const DEG = Math.PI / 180

/** Points along an ellipse arc. Angles in degrees, y-down (0 = right, 90 = bottom, -90 = top). */
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 0): Pt[] {
	const steps = n || Math.max(8, Math.round(Math.abs(a1 - a0) / 8))
	const pts: Pt[] = []
	for (let i = 0; i <= steps; i++) {
		const a = (a0 + ((a1 - a0) * i) / steps) * DEG
		pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)])
	}
	return pts
}

/** Quadratic bezier points. */
function quad(p0: Pt, c: Pt, p1: Pt, n = 16): Pt[] {
	const pts: Pt[] = []
	for (let i = 0; i <= n; i++) {
		const t = i / n
		const u = 1 - t
		pts.push([
			u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0],
			u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1],
		])
	}
	return pts
}

const S = (...parts: (Pt | Pt[])[]): Stroke => {
	const out: Pt[] = []
	for (const p of parts) {
		if (typeof p[0] === "number") out.push(p as Pt)
		else out.push(...(p as Pt[]))
	}
	return out
}

const G = (width: number, ...strokes: Stroke[]): Glyph => ({ width, strokes })

export const GLYPHS: Record<string, Glyph> = {
	// ------------------------------------------------------------- capitals
	A: G(1.6, S([0.8, 0], [0, 2]), S([0.8, 0], [1.6, 2]), S([0.33, 1.25], [1.27, 1.25])),
	B: G(
		1.3,
		S([0, 0], [0, 2]),
		S([0, 0], [0.75, 0], arc(0.75, 0.5, 0.5, 0.5, -90, 90), [0, 1]),
		S([0, 1], [0.8, 1], arc(0.8, 1.5, 0.5, 0.5, -90, 90), [0, 2]),
	),
	C: G(1.7, S(arc(0.95, 1, 0.95, 1, -40, -320))),
	D: G(1.4, S([0, 0], [0, 2]), S([0, 0], [0.4, 0], arc(0.4, 1, 1, 1, -90, 90), [0, 2])),
	E: G(1.2, S([0, 0], [0, 2]), S([0, 0], [1.2, 0]), S([0, 1], [1.0, 1]), S([0, 2], [1.2, 2])),
	F: G(1.2, S([0, 0], [0, 2]), S([0, 0], [1.2, 0]), S([0, 1], [1.0, 1])),
	G: G(1.9, S(arc(0.95, 1, 0.95, 1, -40, -360), [1.1, 1])),
	H: G(1.4, S([0, 0], [0, 2]), S([1.4, 0], [1.4, 2]), S([0, 1], [1.4, 1])),
	I: G(1.0, S([0.5, 0], [0.5, 2]), S([0, 0], [1, 0]), S([0, 2], [1, 2])),
	J: G(1.2, S([0.9, 0], [0.9, 1.5], arc(0.45, 1.5, 0.45, 0.5, 0, 180)), S([0.4, 0], [1.2, 0])),
	K: G(1.3, S([0, 0], [0, 2]), S([1.3, 0], [0, 1.15]), S([0.42, 0.85], [1.3, 2])),
	L: G(1.1, S([0, 0], [0, 2], [1.1, 2])),
	M: G(1.8, S([0, 0], [0, 2]), S([0, 0], [0.9, 1.3], [1.8, 0], [1.8, 2])),
	N: G(1.4, S([0, 0], [0, 2]), S([0, 0], [1.4, 2], [1.4, 0])),
	O: G(1.9, S(arc(0.95, 1, 0.95, 1, -90, -450))),
	P: G(1.2, S([0, 0], [0, 2]), S([0, 0], [0.7, 0], arc(0.7, 0.5, 0.5, 0.5, -90, 90), [0, 1])),
	Q: G(1.9, S(arc(0.95, 1, 0.95, 1, -90, -450)), S([1.15, 1.45], [1.9, 2.1])),
	R: G(
		1.3,
		S([0, 0], [0, 2]),
		S([0, 0], [0.7, 0], arc(0.7, 0.5, 0.5, 0.5, -90, 90), [0, 1]),
		S([0.55, 1], [1.3, 2]),
	),
	S: G(1.3, S(arc(0.65, 0.5, 0.6, 0.5, -20, -270), arc(0.65, 1.5, 0.62, 0.5, -90, 160))),
	T: G(1.4, S([0, 0], [1.4, 0]), S([0.7, 0], [0.7, 2])),
	U: G(1.4, S([0, 0], [0, 1.3], arc(0.7, 1.3, 0.7, 0.7, 180, 0), [1.4, 0])),
	V: G(1.5, S([0, 0], [0.75, 2], [1.5, 0])),
	W: G(2.2, S([0, 0], [0.55, 2], [1.1, 0.6], [1.65, 2], [2.2, 0])),
	X: G(1.4, S([0, 0], [1.4, 2]), S([1.4, 0], [0, 2])),
	Y: G(1.4, S([0, 0], [0.7, 1]), S([1.4, 0], [0.7, 1], [0.7, 2])),
	Z: G(1.3, S([0, 0], [1.3, 0], [0, 2], [1.3, 2])),

	// ------------------------------------------------------------- lowercase
	a: G(1.1, S(arc(0.5, 1.5, 0.5, 0.5, -40, -400)), S([1.0, 1], [1.0, 2])),
	b: G(1.1, S([0, 0], [0, 2]), S(arc(0.55, 1.5, 0.53, 0.5, 180, 540))),
	c: G(1.0, S(arc(0.5, 1.5, 0.5, 0.5, -40, -320))),
	d: G(1.1, S(arc(0.5, 1.5, 0.5, 0.5, -40, -400)), S([1.0, 0], [1.0, 2])),
	e: G(1.0, S([0.02, 1.5], [1.0, 1.5], arc(0.5, 1.5, 0.5, 0.5, 0, -320))),
	f: G(0.9, S(arc(0.62, 0.42, 0.37, 0.4, -20, -180), [0.25, 2]), S([0, 1], [0.8, 1])),
	g: G(
		1.1,
		S(arc(0.5, 1.5, 0.5, 0.5, -40, -400)),
		S([1.0, 1], [1.0, 2.55], arc(0.52, 2.55, 0.48, 0.42, 0, 165)),
	),
	h: G(1.0, S([0, 0], [0, 2]), S(arc(0.5, 1.5, 0.5, 0.5, 180, 360), [1.0, 2])),
	i: G(0.4, S([0.2, 1], [0.2, 2]), [[0.2, 0.55]]),
	j: G(0.8, S([0.6, 1], [0.6, 2.6], arc(0.3, 2.6, 0.3, 0.35, 0, 165)), [[0.6, 0.55]]),
	k: G(1.0, S([0, 0], [0, 2]), S([0.9, 1], [0, 1.6]), S([0.32, 1.4], [1.0, 2])),
	l: G(0.3, S([0.15, 0], [0.15, 2])),
	m: G(
		1.7,
		S([0, 1], [0, 2]),
		S(arc(0.42, 1.42, 0.42, 0.42, 180, 360), [0.84, 2]),
		S(arc(1.26, 1.42, 0.42, 0.42, 180, 360), [1.68, 2]),
	),
	n: G(1.0, S([0, 1], [0, 2]), S(arc(0.5, 1.48, 0.5, 0.48, 180, 360), [1.0, 2])),
	o: G(1.0, S(arc(0.5, 1.5, 0.5, 0.5, -90, -450))),
	p: G(1.1, S([0, 1], [0, 3]), S(arc(0.55, 1.5, 0.53, 0.5, 180, 540))),
	q: G(1.1, S(arc(0.5, 1.5, 0.5, 0.5, -40, -400)), S([1.0, 1], [1.0, 3])),
	r: G(0.8, S([0, 1], [0, 2]), S(arc(0.45, 1.48, 0.45, 0.45, 180, 305))),
	s: G(0.9, S(arc(0.45, 1.25, 0.4, 0.25, -20, -270), arc(0.45, 1.75, 0.45, 0.25, -90, 160))),
	t: G(0.8, S([0.35, 0.3], [0.35, 2]), S([0, 1], [0.8, 1])),
	u: G(1.0, S([0, 1], [0, 1.5], arc(0.5, 1.5, 0.5, 0.5, 180, 0), [1.0, 1]), S([1.0, 1], [1.0, 2])),
	v: G(1.1, S([0, 1], [0.55, 2], [1.1, 1])),
	w: G(1.6, S([0, 1], [0.4, 2], [0.8, 1.3], [1.2, 2], [1.6, 1])),
	x: G(1.0, S([0, 1], [1, 2]), S([1, 1], [0, 2])),
	y: G(1.0, S([0, 1], [0.5, 2]), S([1, 1], [0.15, 3])),
	z: G(1.0, S([0, 1], [1, 1], [0, 2], [1, 2])),

	// ------------------------------------------------------------- digits
	"0": G(1.2, S(arc(0.6, 1, 0.6, 1, -90, -450))),
	"1": G(0.8, S([0.1, 0.35], [0.5, 0], [0.5, 2])),
	"2": G(1.2, S(arc(0.6, 0.6, 0.6, 0.6, 195, 400), [0, 2], [1.2, 2])),
	"3": G(1.1, S(arc(0.5, 0.5, 0.5, 0.5, 210, 450), arc(0.5, 1.5, 0.55, 0.5, -90, 150))),
	"4": G(1.3, S([0.9, 0], [0, 1.35], [1.3, 1.35]), S([0.9, 0], [0.9, 2])),
	"5": G(1.1, S([1.0, 0], [0.15, 0], [0.12, 0.86]), S(arc(0.5, 1.35, 0.55, 0.65, -130, 145))),
	"6": G(1.1, S(quad([0.95, 0.12], [0.05, 0.2], [0.05, 1.5]), arc(0.55, 1.5, 0.5, 0.5, 180, -180))),
	"7": G(1.2, S([0, 0], [1.2, 0], [0.35, 2])),
	"8": G(
		1.1,
		S(
			arc(0.55, 0.5, 0.45, 0.5, -30, -270),
			arc(0.55, 1.5, 0.55, 0.5, -90, 270),
			arc(0.55, 0.5, 0.45, 0.5, 90, -30),
		),
	),
	"9": G(1.1, S(arc(0.5, 0.55, 0.5, 0.55, 0, -360)), S([1.0, 0.55], [1.0, 2])),
}

/** Letter-to-letter gap in units. */
export const LETTER_GAP = 0.45
/** Width of a space in units. */
export const SPACE_WIDTH = 0.9

export function hasGlyph(ch: string): boolean {
	return ch in GLYPHS
}

/** Width in units of a word written with glyphs (unknown characters count as 1 unit). */
export function wordWidth(word: string): number {
	let w = 0
	Array.from(word).forEach((ch, i) => {
		if (i > 0) w += LETTER_GAP
		if (ch === " ") w += SPACE_WIDTH - LETTER_GAP
		else w += GLYPHS[ch]?.width ?? 1
	})
	return w
}

/** Total length of a stroke (units). */
export function strokeLength(s: Stroke): number {
	let len = 0
	for (let i = 1; i < s.length; i++)
		len += Math.hypot(s[i]![0] - s[i - 1]![0], s[i]![1] - s[i - 1]![1])
	return len
}

/** Point and direction (unit vector) at a fraction of the stroke's length. */
export function pointAlong(s: Stroke, frac: number): { p: Pt; dir: Pt } {
	const total = strokeLength(s)
	let target = total * frac
	for (let i = 1; i < s.length; i++) {
		const a = s[i - 1]!
		const b = s[i]!
		const seg = Math.hypot(b[0] - a[0], b[1] - a[1])
		if (seg > 0 && target <= seg) {
			const t = target / seg
			return {
				p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
				dir: [(b[0] - a[0]) / seg, (b[1] - a[1]) / seg],
			}
		}
		target -= seg
	}
	const a = s[s.length - 2] ?? s[0]!
	const b = s[s.length - 1]!
	const seg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
	return { p: b, dir: [(b[0] - a[0]) / seg, (b[1] - a[1]) / seg] }
}
