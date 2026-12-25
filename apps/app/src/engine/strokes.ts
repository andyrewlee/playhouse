/**
 * How each letter and number is written: the strokes a pencil makes, in order and in the direction it
 * goes. The same strokes as the printed handwriting pages (content/k3/tools/make_printables.py), so
 * what a child traces on screen is what they trace on paper.
 *
 * Units: the writing line is 0, the middle line 1, the top line 2 and the tail line -1.
 */
export type Point = readonly [x: number, y: number]
/** One stroke of the pencil, from its start; a dot is a stroke of one point. */
export type Stroke = readonly Point[]
export interface Glyph {
	readonly width: number
	readonly strokes: readonly Stroke[]
}

const arc = (
	cx: number,
	cy: number,
	rx: number,
	ry: number,
	from: number,
	turn: number,
): Stroke => {
	const n = Math.max(10, Math.floor(Math.abs(turn) / 5))
	return Array.from({ length: n + 1 }, (_, i) => {
		const a = ((from + (turn * i) / n) * Math.PI) / 180
		return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as const
	})
}
const curve = (a: Point, b: Point, c: Point, d: Point): Stroke =>
	Array.from({ length: 25 }, (_, i) => {
		const t = i / 24
		const [p, q, r, s] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
		return [
			p * a[0] + q * b[0] + r * c[0] + s * d[0],
			p * a[1] + q * b[1] + r * c[1] + s * d[1],
		] as const
	})
const line = (...points: readonly Point[]): Stroke => points
const join = (...parts: readonly Stroke[]): Stroke => parts.flat()
const dot = (x: number, y: number): Stroke => [[x, y]]
/** A round letter, from where c starts, all the way around. */
const round = (from = 45): Stroke => arc(0.5, 0.5, 0.5, 0.5, from, 360)

type Row = readonly [width: number, strokes: readonly Stroke[]]
const ROWS: Readonly<Record<string, Row>> = {
	// lowercase
	a: [1.0, [round(), line([1, 1], [1, 0])]],
	b: [1.0, [line([0, 2], [0, 0]), arc(0.5, 0.5, 0.5, 0.5, 180, -360)]],
	c: [1.0, [arc(0.5, 0.5, 0.5, 0.5, 45, 270)]],
	d: [1.0, [round(), line([1, 2], [1, 0])]],
	e: [1.0, [join(line([0.02, 0.5], [1, 0.5]), arc(0.5, 0.5, 0.5, 0.5, 0, 315))]],
	f: [
		0.8,
		[join(arc(0.6, 1.65, 0.3, 0.3, 40, 140), line([0.3, 1.65], [0.3, 0])), line([0, 1], [0.65, 1])],
	],
	g: [1.0, [round(), join(line([1, 1], [1, -0.6]), arc(0.6, -0.6, 0.4, 0.4, 0, -180))]],
	h: [
		1.0,
		[line([0, 2], [0, 0]), join(arc(0.5, 0.5, 0.5, 0.5, 180, -180), line([1, 0.5], [1, 0]))],
	],
	i: [0.0, [line([0, 1], [0, 0]), dot(0, 1.5)]],
	j: [0.8, [join(line([0.8, 1], [0.8, -0.6]), arc(0.4, -0.6, 0.4, 0.4, 0, -180)), dot(0.8, 1.5)]],
	k: [0.9, [line([0, 2], [0, 0]), line([0.9, 1], [0.02, 0.42], [0.9, 0])]],
	l: [0.0, [line([0, 2], [0, 0])]],
	m: [
		1.4,
		[
			line([0, 1], [0, 0]),
			join(arc(0.35, 0.65, 0.35, 0.35, 180, -180), line([0.7, 0.65], [0.7, 0])),
			join(arc(1.05, 0.65, 0.35, 0.35, 180, -180), line([1.4, 0.65], [1.4, 0])),
		],
	],
	n: [
		1.0,
		[line([0, 1], [0, 0]), join(arc(0.5, 0.5, 0.5, 0.5, 180, -180), line([1, 0.5], [1, 0]))],
	],
	o: [1.0, [round(60)]],
	p: [1.0, [line([0, 1], [0, -1]), arc(0.5, 0.5, 0.5, 0.5, 180, -360)]],
	q: [1.0, [round(), line([1, 1], [1, -1])]],
	r: [0.85, [line([0, 1], [0, 0]), arc(0.5, 0.5, 0.5, 0.5, 180, -130)]],
	s: [0.95, [join(arc(0.48, 0.75, 0.45, 0.25, 30, 240), arc(0.48, 0.25, 0.47, 0.25, 90, -240))]],
	t: [0.8, [line([0.4, 1.7], [0.4, 0]), line([0, 1], [0.8, 1])]],
	u: [
		1.0,
		[
			join(line([0, 1], [0, 0.5]), arc(0.5, 0.5, 0.5, 0.5, 180, 180), line([1, 0.5], [1, 1])),
			line([1, 1], [1, 0]),
		],
	],
	v: [1.0, [line([0, 1], [0.5, 0], [1, 1])]],
	w: [1.4, [line([0, 1], [0.35, 0], [0.7, 1], [1.05, 0], [1.4, 1])]],
	x: [1.0, [line([0, 1], [1, 0]), line([1, 1], [0, 0])]],
	y: [1.0, [line([0, 1], [0.5, 0]), line([1, 1], [0, -1])]],
	z: [1.0, [line([0, 1], [1, 1], [0, 0], [1, 0])]],
	// uppercase
	A: [1.4, [line([0.7, 2], [0, 0]), line([0.7, 2], [1.4, 0]), line([0.25, 0.7], [1.15, 0.7])]],
	B: [
		1.2,
		[
			line([0, 2], [0, 0]),
			join(line([0, 2], [0.65, 2]), arc(0.65, 1.5, 0.5, 0.5, 90, -180), line([0.65, 1], [0, 1])),
			join(line([0, 1], [0.7, 1]), arc(0.7, 0.5, 0.5, 0.5, 90, -180), line([0.7, 0], [0, 0])),
		],
	],
	C: [1.6, [arc(0.8, 1, 0.8, 1, 45, 270)]],
	D: [
		1.3,
		[
			line([0, 2], [0, 0]),
			join(line([0, 2], [0.4, 2]), arc(0.4, 1, 0.9, 1, 90, -180), line([0.4, 0], [0, 0])),
		],
	],
	E: [
		1.1,
		[line([0, 2], [0, 0]), line([0, 2], [1.1, 2]), line([0, 1], [0.9, 1]), line([0, 0], [1.1, 0])],
	],
	F: [1.1, [line([0, 2], [0, 0]), line([0, 2], [1.1, 2]), line([0, 1], [0.9, 1])]],
	G: [1.7, [join(arc(0.85, 1, 0.85, 1, 45, 315)), line([1.7, 1], [1.05, 1])]],
	H: [1.2, [line([0, 2], [0, 0]), line([1.2, 2], [1.2, 0]), line([0, 1], [1.2, 1])]],
	I: [1.0, [line([0.5, 2], [0.5, 0]), line([0, 2], [1, 2]), line([0, 0], [1, 0])]],
	J: [1.0, [join(line([1, 2], [1, 0.5]), arc(0.5, 0.5, 0.5, 0.5, 0, -180))]],
	K: [1.2, [line([0, 2], [0, 0]), line([1.2, 2], [0.02, 0.9], [1.2, 0])]],
	L: [1.0, [line([0, 2], [0, 0], [1, 0])]],
	M: [1.5, [line([0, 2], [0, 0]), line([0, 2], [0.75, 0.6], [1.5, 2], [1.5, 0])]],
	N: [1.2, [line([0, 2], [0, 0]), line([0, 2], [1.2, 0], [1.2, 2])]],
	O: [1.8, [arc(0.9, 1, 0.9, 1, 80, 360)]],
	P: [
		1.1,
		[
			line([0, 2], [0, 0]),
			join(line([0, 2], [0.6, 2]), arc(0.6, 1.5, 0.5, 0.5, 90, -180), line([0.6, 1], [0, 1])),
		],
	],
	Q: [1.8, [arc(0.9, 1, 0.9, 1, 80, 360), line([1.05, 0.45], [1.75, -0.1])]],
	R: [
		1.2,
		[
			line([0, 2], [0, 0]),
			join(line([0, 2], [0.6, 2]), arc(0.6, 1.5, 0.5, 0.5, 90, -180), line([0.6, 1], [0, 1])),
			line([0.5, 1], [1.2, 0]),
		],
	],
	S: [1.2, [join(arc(0.6, 1.5, 0.55, 0.5, 30, 240), arc(0.6, 0.5, 0.6, 0.5, 90, -240))]],
	T: [1.2, [line([0.6, 2], [0.6, 0]), line([0, 2], [1.2, 2])]],
	U: [
		1.2,
		[join(line([0, 2], [0, 0.6]), arc(0.6, 0.6, 0.6, 0.6, 180, 180), line([1.2, 0.6], [1.2, 2]))],
	],
	V: [1.4, [line([0, 2], [0.7, 0], [1.4, 2])]],
	W: [1.8, [line([0, 2], [0.45, 0], [0.9, 2], [1.35, 0], [1.8, 2])]],
	X: [1.3, [line([0, 2], [1.3, 0]), line([1.3, 2], [0, 0])]],
	Y: [1.3, [line([0, 2], [0.65, 1]), line([1.3, 2], [0.65, 1]), line([0.65, 1], [0.65, 0])]],
	Z: [1.2, [line([0, 2], [1.2, 2], [0, 0], [1.2, 0])]],
	// numerals
	"0": [1.2, [arc(0.6, 1, 0.6, 1, 90, 360)]],
	"1": [0, [line([0, 2], [0, 0])]],
	"2": [1.2, [join(arc(0.6, 1.45, 0.55, 0.55, 160, -205), line([0.02, 0]), line([1.2, 0]))]],
	"3": [1.1, [join(arc(0.55, 1.5, 0.5, 0.5, 150, -240), arc(0.55, 0.5, 0.55, 0.5, 90, -240))]],
	"4": [1.2, [line([0.85, 2], [0, 0.7], [1.2, 0.7]), line([0.9, 2], [0.9, 0])]],
	"5": [
		1.15,
		[
			join(line([0.15, 2], [0.1, 1.05]), arc(0.55, 0.6, 0.55, 0.6, 140, -290)),
			line([0.15, 2], [1.05, 2]),
		],
	],
	"6": [
		1.15,
		[
			join(
				curve([0.95, 2], [0.45, 1.85], [0.05, 1.35], [0.05, 0.55]),
				arc(0.6, 0.55, 0.55, 0.55, 180, 360),
			),
		],
	],
	"7": [1.1, [line([0, 2], [1.1, 2], [0.35, 0])]],
	"8": [
		1.1,
		[
			join(
				arc(0.55, 1.5, 0.45, 0.5, 30, 240),
				arc(0.55, 0.5, 0.55, 0.5, 90, -360),
				arc(0.55, 1.5, 0.45, 0.5, 270, 120),
			),
		],
	],
	"9": [1.1, [arc(0.55, 1.45, 0.5, 0.5, 30, 360), line([1.05, 1.45], [1.05, 0])]],
}

/** A letter's or number's strokes, or undefined for a sign that has none here. */
export const glyphOf = (sign: string): Glyph | undefined => {
	const row = Object.hasOwn(ROWS, sign) ? ROWS[sign] : undefined
	return row && { width: row[0], strokes: row[1] }
}

/** Points along a stroke, close enough together to see how much of it was followed. */
const along = (stroke: Stroke): Point[] =>
	stroke.flatMap(([x, y], i) => {
		const from = stroke[i - 1]
		if (!from) return [[x, y] as const]
		const n = Math.max(1, Math.ceil(Math.hypot(x - from[0], y - from[1]) / 6))
		return Array.from({ length: n }, (_, k): Point => {
			const t = (k + 1) / n
			return [from[0] + (x - from[0]) * t, from[1] + (y - from[1]) * t]
		})
	})

const nearLine = ([x, y]: Point, a: Point, b: Point, reach: number): boolean => {
	const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
	const long = dx * dx + dy * dy
	const t = long === 0 ? 0 : Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / long))
	return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) <= reach
}

/** How much of a stroke has to be followed: small hands cut corners. */
const ENOUGH = 0.85

/**
 * How many strokes are drawn, in order from the first: a stroke is drawn when most of it
 * has a line within `reach`, and the line gets to its end. A child who lifts the pencil halfway goes on with the same stroke, and
 * what is drawn for one stroke doesn't count again for the next, which may run right beside it.
 */
export function strokesDrawn(
	strokes: readonly Stroke[],
	lines: readonly (readonly Point[])[],
	reach: number,
): number {
	let done = 0
	let points = along(strokes[0] ?? [])
	let met = new Set<number>()
	for (const line of lines)
		for (const [i, to] of line.entries()) {
			if (done === strokes.length) return done
			const near = (p: Point) => nearLine(p, line[i - 1] ?? to, to, reach)
			for (const [k, p] of points.entries()) if (near(p)) met.add(k)
			// a round letter ends where it starts, so being there counts only once the way round is done
			if (met.size < points.length * ENOUGH || !near(points.at(-1)!)) continue
			points = along(strokes[++done] ?? [])
			met = new Set()
		}
	return done
}

const BETWEEN = 0.55
const SPACE = 0.9

/** A letter, a number or a short word laid out to be traced, or undefined when a sign has no strokes. */
export function strokesFor(text: string): Glyph | undefined {
	const strokes: Stroke[] = []
	let x = 0
	for (const [i, sign] of Array.from(text).entries()) {
		if (sign === " ") {
			x += SPACE
			continue
		}
		const glyph = glyphOf(sign)
		if (!glyph) return undefined
		if (i > 0) x += BETWEEN
		const left = x
		strokes.push(...glyph.strokes.map((s) => s.map(([px, py]) => [px + left, py] as const)))
		x += glyph.width
	}
	return strokes.length > 0 ? { width: x, strokes } : undefined
}
