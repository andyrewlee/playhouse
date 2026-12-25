/**
 * Drawings a child reads but never sets: scatter plots, box plots, angles made by a line across two
 * parallel lines, triangles with their labels, tables, and a thing on a ruler. They are math tools
 * like the rest (models.ts), kept here with their shape, their rules, their words and their drawing.
 */
import type { Paint, Prim } from "@playhouse/art"
import { Schema } from "effect"

export interface Spot {
	x: number
	y: number
}
/** One side of a scatter plot: its name, and marks every `step` up to `max`. */
export interface Scale {
	name: string
	max: number
	step: number
}

export type Figure =
	/** Points between two scales that start at 0. `fit`: the two ends of a line. `join`: joined in order. */
	| { kind: "scatter"; x: Scale; y: Scale; points: Spot[]; fit?: Spot[]; join?: boolean }
	/** A box plot over a number line. */
	| {
			kind: "box-plot"
			from: number
			to: number
			step: number
			low: number
			q1: number
			median: number
			q3: number
			high: number
	  }
	/**
	 * Two parallel lines and one across them: eight angles, 1 to 4 where it meets the top line (top
	 * left, top right, bottom left, bottom right) and 5 to 8 below. `angles`: what is written in each.
	 */
	| { kind: "transversal"; angles?: string[] }
	/**
	 * A triangle on its base. `sides`: bottom, left, right. `angles` (inside) and `corners` (names,
	 * outside): bottom left, top, bottom right. `right`: a square corner at the bottom left. `outside`:
	 * the base goes on, with this in the angle there. `across`: a line parallel to the base, halfway up.
	 */
	| {
			kind: "triangle"
			right?: boolean
			sides?: string[]
			angles?: string[]
			corners?: string[]
			outside?: string
			across?: string
	  }
	/** Rows under headings; the first column names each row. */
	| { kind: "table"; head: string[]; rows: string[][] }
	/** A bar lying on a ruler from `from` (default 0) to `to`; each unit cut in `parts`. */
	| {
			kind: "ruler"
			unit: "inches" | "centimeters"
			length: number
			from?: number
			to: number
			parts?: number
	  }

export const FIGURE_KINDS = [
	"scatter",
	"box-plot",
	"transversal",
	"triangle",
	"table",
	"ruler",
] as const satisfies readonly Figure["kind"][]

export const isFigure = (m: { readonly kind: string }): m is Figure =>
	(FIGURE_KINDS as readonly string[]).includes(m.kind)

export const FIGURE_TOOLS: {
	readonly [K in Figure["kind"]]: { about: string; example: Extract<Figure, { kind: K }> }
} = {
	scatter: {
		about:
			"Points between two named scales that start at 0. fit gives the two ends of a line through them; join: true joins the points in order, for a line graph.",
		example: {
			kind: "scatter",
			x: { name: "minutes", max: 50, step: 10 },
			y: { name: "liters", max: 40, step: 10 },
			points: [
				{ x: 10, y: 8 },
				{ x: 20, y: 18 },
				{ x: 40, y: 33 },
			],
			fit: [
				{ x: 0, y: 0 },
				{ x: 48, y: 40 },
			],
		},
	},
	"box-plot": {
		about:
			"A box plot over a number line: the lowest and highest values, the quartiles, the median.",
		example: {
			kind: "box-plot",
			from: 0,
			to: 20,
			step: 2,
			low: 3,
			q1: 6,
			median: 10,
			q3: 13,
			high: 19,
		},
	},
	transversal: {
		about:
			'Two parallel lines with a line across them. angles writes something in each of the 8 angles (top left, top right, bottom left, bottom right, at the top line and then the bottom one); "" leaves one empty. Without it they are numbered 1 to 8.',
		example: { kind: "transversal", angles: ["110°", "", "", "", "x", "", "", ""] },
	},
	triangle: {
		about:
			'A triangle on its base. sides: bottom, left, right. angles (inside) and corners (names outside): bottom left, top, bottom right. right: true makes a square corner at the bottom left. outside: the base goes on past the triangle, with this in the angle there. across: a line parallel to the base halfway up, with this under it. "" leaves a label out.',
		example: { kind: "triangle", right: true, sides: ["4", "3", "?"] },
	},
	table: {
		about: "A table to read: 2 to 5 columns, 1 to 6 rows, short words or numbers.",
		example: {
			kind: "table",
			head: ["", "bus", "walks"],
			rows: [
				["Grade 7", "12", "8"],
				["Grade 8", "15", "?"],
			],
		},
	},
	ruler: {
		about:
			'A bar lying on a ruler to measure. unit: "inches" or "centimeters"; length is how long the ruler is; the bar goes from from (default 0) to to; parts cuts each unit (1, 2, 4, 8 or 10).',
		example: { kind: "ruler", unit: "inches", length: 6, to: 4 },
	},
}

const opt = Schema.optionalKey
const SpotSchema = Schema.Struct({ x: Schema.Finite, y: Schema.Finite })
const ScaleSchema = Schema.Struct({
	name: Schema.String,
	max: Schema.Finite,
	step: Schema.Finite,
})
const spots = Schema.mutable(Schema.Array(SpotSchema))
const strings = Schema.mutable(Schema.Array(Schema.String))

export const FIGURE_SCHEMAS = [
	Schema.Struct({
		kind: Schema.Literal("scatter"),
		x: ScaleSchema,
		y: ScaleSchema,
		points: spots,
		fit: opt(spots),
		join: opt(Schema.Boolean),
	}),
	Schema.Struct({
		kind: Schema.Literal("box-plot"),
		from: Schema.Finite,
		to: Schema.Finite,
		step: Schema.Finite,
		low: Schema.Finite,
		q1: Schema.Finite,
		median: Schema.Finite,
		q3: Schema.Finite,
		high: Schema.Finite,
	}),
	Schema.Struct({ kind: Schema.Literal("transversal"), angles: opt(strings) }),
	Schema.Struct({
		kind: Schema.Literal("triangle"),
		right: opt(Schema.Boolean),
		sides: opt(strings),
		angles: opt(strings),
		corners: opt(strings),
		outside: opt(Schema.String),
		across: opt(Schema.String),
	}),
	Schema.Struct({
		kind: Schema.Literal("table"),
		head: strings,
		rows: Schema.mutable(Schema.Array(strings)),
	}),
	Schema.Struct({
		kind: Schema.Literal("ruler"),
		unit: Schema.Literals(["inches", "centimeters"]),
		length: Schema.Finite,
		from: opt(Schema.Finite),
		to: Schema.Finite,
		parts: opt(Schema.Finite),
	}),
] as const

const long = (texts: readonly string[], most: number) => texts.some((t) => t.length > most)

/** What can't be drawn, or undefined. */
export function figureProblem(m: Figure): string | undefined {
	switch (m.kind) {
		case "scatter": {
			for (const side of [m.x, m.y]) {
				if (!side.name.trim() || side.name.length > 24)
					return "name each scale in 24 letters or fewer"
				if (!(side.step > 0) || !(side.max > 0)) return "max and step must be more than 0"
				const marks = side.max / side.step
				if (marks > 10 || Math.abs(marks - Math.round(marks)) > 1e-6)
					return "max must be 1 to 10 whole steps"
			}
			if (m.points.length < 1 || m.points.length > 20) return "give 1 to 20 points"
			if (m.fit && m.fit.length !== 2) return "fit is the two ends of a line"
			return [...m.points, ...(m.fit ?? [])].some(
				(p) => p.x < 0 || p.y < 0 || p.x > m.x.max || p.y > m.y.max,
			)
				? "every point must be on the graph"
				: undefined
		}
		case "box-plot": {
			if (!(m.step > 0) || (m.to - m.from) / m.step > 12 || m.to <= m.from)
				return "from to to must be 1 to 12 steps"
			const five = [m.from, m.low, m.q1, m.median, m.q3, m.high, m.to]
			return five.some((v, i) => i > 0 && v < five[i - 1]!)
				? "low, q1, median, q3 and high must go up, between from and to"
				: undefined
		}
		case "transversal":
			if (m.angles && m.angles.length !== 8) return 'give 8 angles, with "" for an empty one'
			return m.angles && long(m.angles, 6) ? "write 6 letters or fewer in an angle" : undefined
		case "triangle":
			for (const three of [m.sides, m.angles, m.corners])
				if (three && three.length !== 3) return "sides, angles and corners each take 3 labels"
			if (long([...(m.sides ?? []), m.across ?? ""], 10)) return "a side takes 10 letters or fewer"
			return long([...(m.angles ?? []), ...(m.corners ?? []), m.outside ?? ""], 5)
				? "an angle or a corner takes 5 letters or fewer"
				: undefined
		case "table":
			if (m.head.length < 2 || m.head.length > 5) return "give 2 to 5 columns"
			if (m.rows.length < 1 || m.rows.length > 6) return "give 1 to 6 rows"
			if (m.rows.some((r) => r.length !== m.head.length))
				return "every row needs one cell for each heading"
			return long([m.head, ...m.rows].flat(), 16) ? "a cell takes 16 letters or fewer" : undefined
		case "ruler": {
			const parts = m.parts ?? 1
			if (![1, 2, 4, 8, 10].includes(parts)) return "parts is 1, 2, 4, 8 or 10"
			if (!Number.isInteger(m.length) || m.length < 1 || m.length > 15)
				return "a ruler is 1 to 15 long"
			const from = m.from ?? 0
			if (from < 0 || m.to <= from || m.to > m.length) return "the bar must lie on the ruler"
			return [from, m.to].some((v) => Math.abs(v * parts - Math.round(v * parts)) > 1e-6)
				? "the bar must start and end on a mark"
				: undefined
		}
	}
}

/** What a figure shows, in words, for somebody who can't see it. */
export function figureLabel(m: Figure): string {
	const said = (texts: readonly string[] | undefined) => (texts ?? []).filter(Boolean).join(", ")
	switch (m.kind) {
		case "scatter":
			return `a graph of ${m.y.name} against ${m.x.name}, with points at ${m.points.map((p) => `(${p.x}, ${p.y})`).join(", ")}${m.fit ? ", and a line through them" : ""}`
		case "box-plot":
			return `a box plot from ${m.low} to ${m.high}, the box from ${m.q1} to ${m.q3}, its line at ${m.median}`
		case "transversal":
			return `two parallel lines with a line across them, and ${m.angles ? `angles marked ${m.angles.flatMap((a, i) => (a ? [`${["top left", "top right", "bottom left", "bottom right"][i % 4]} at the ${i < 4 ? "top" : "bottom"} line ${a}`] : [])).join(", ")}` : "angles numbered 1 to 8"}`
		case "triangle":
			return [
				`a ${m.right ? "right " : ""}triangle`,
				said(m.sides) && `sides ${said(m.sides)}`,
				said(m.angles) && `angles ${said(m.angles)}`,
				said(m.corners) && `corners ${said(m.corners)}`,
				m.outside && `the angle outside ${m.outside}`,
				m.across !== undefined && `a line across it, parallel to the base ${m.across}`.trim(),
			]
				.filter(Boolean)
				.join(", ")
		case "table":
			return `a table: ${[m.head, ...m.rows].map((r) => r.map((c) => c || "blank").join(", ")).join("; ")}`
		case "ruler":
			return `a bar on a ruler marked in ${m.unit}, from ${m.from ?? 0} to ${m.to}`
	}
}

interface Text {
	readonly x: number
	readonly y: number
	readonly size: number
	readonly text: string
}
interface Drawing {
	readonly w: number
	readonly h: number
	readonly prims: readonly Prim[]
	readonly texts: readonly Text[]
}

const n2 = (n: number) => Number(n.toFixed(2))
const line = (x1: number, y1: number, x2: number, y2: number, sw = 2, stroke?: Paint): Prim => ({
	t: "line",
	x1: n2(x1),
	y1: n2(y1),
	x2: n2(x2),
	y2: n2(y2),
	sw,
	...(stroke === undefined ? {} : { stroke }),
})
const path = (d: string, fill: Paint | "none", sw = 2): Prim => ({ t: "path", d, fill, sw }) as Prim
const box = (x: number, y: number, w: number, h: number, fill: Paint, sw = 2) =>
	path(
		`M${n2(x)} ${n2(y)} L${n2(x + w)} ${n2(y)} L${n2(x + w)} ${n2(y + h)} L${n2(x)} ${n2(y + h)} Z`,
		fill,
		sw,
	)
const dot = (cx: number, cy: number, r: number, fill: Paint, sw = 1.4): Prim => ({
	t: "circle",
	cx: n2(cx),
	cy: n2(cy),
	r,
	fill,
	sw,
})
/** About how wide a text is. */
const wide = (text: string, size: number) => text.length * size * 0.58
const steps = (from: number, to: number, step: number) =>
	Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => n2(from + i * step))

export function figureArt(m: Figure): Drawing {
	const prims: Prim[] = []
	const texts: Text[] = []
	const write = (text: string | undefined, x: number, y: number, size: number) => {
		if (text) texts.push({ x: n2(x), y: n2(y), size, text })
	}
	switch (m.kind) {
		case "scatter": {
			const [w, h, left, top, right, base] = [236, 158, 30, 20, 226, 128]
			const at = (p: Spot) =>
				[left + (p.x / m.x.max) * (right - left), base - (p.y / m.y.max) * (base - top)] as const
			for (const v of steps(0, m.x.max, m.x.step)) {
				const [x] = at({ x: v, y: 0 })
				prims.push(line(x, top, x, base, v === 0 ? 2.2 : 0.6, v === 0 ? "ink" : "gray"))
				write(String(v), x, base + 8, 8)
			}
			for (const v of steps(0, m.y.max, m.y.step)) {
				const [, y] = at({ x: 0, y: v })
				prims.push(line(left, y, right, y, v === 0 ? 2.2 : 0.6, v === 0 ? "ink" : "gray"))
				write(String(v), left - 4 - wide(String(v), 8) / 2, y, 8)
			}
			write(m.y.name, 4 + wide(m.y.name, 9) / 2, 8, 9)
			write(m.x.name, (left + right) / 2, base + 21, 9)
			const joined = m.join ? m.points.map(at) : []
			for (let i = 1; i < joined.length; i++)
				prims.push(line(...joined[i - 1]!, ...joined[i]!, 2, "blue"))
			if (m.fit) prims.push(line(...at(m.fit[0]!), ...at(m.fit[1]!), 2, "blue"))
			for (const p of m.points) prims.push(dot(...at(p), 3.4, "red"))
			return { w, h, prims, texts }
		}
		case "box-plot": {
			const [w, h, left, right, y] = [236, 74, 14, 222, 52]
			const at = (v: number) => left + ((v - m.from) / (m.to - m.from)) * (right - left)
			prims.push(line(left - 6, y, right + 6, y, 2))
			for (const v of steps(m.from, m.to, m.step)) {
				prims.push(line(at(v), y - 4, at(v), y + 4, 1.4))
				write(String(v), at(v), y + 13, 9)
			}
			prims.push(
				line(at(m.low), 24, at(m.q1), 24, 2),
				line(at(m.q3), 24, at(m.high), 24, 2),
				line(at(m.low), 17, at(m.low), 31, 2),
				line(at(m.high), 17, at(m.high), 31, 2),
				box(at(m.q1), 10, at(m.q3) - at(m.q1), 28, "sky", 2),
				line(at(m.median), 10, at(m.median), 38, 3),
			)
			return { w, h, prims, texts }
		}
		case "transversal": {
			prims.push(
				line(8, 40, 192, 40, 2.4),
				line(8, 92, 192, 92, 2.4),
				line(146.8, 6.5, 54, 126, 2.4, "blue"),
			)
			const marks = m.angles ?? Array.from({ length: 8 }, (_, i) => String(i + 1))
			const beside = [
				[-17, -10],
				[25, -9],
				[-25, 11],
				[17, 11],
			] as const
			marks.forEach((text, i) => {
				const [cx, cy] = i < 4 ? [120.8, 40] : [80.4, 92]
				const [dx, dy] = beside[i % 4]!
				write(text, cx + dx, cy + dy, 11)
			})
			return { w: 200, h: 132, prims, texts }
		}
		case "triangle": {
			const [w, h, y] = [210, 146, 116]
			const [bl, tip, br]: Spot[] = m.right
				? [
						{ x: 44, y },
						{ x: 44, y: 20 },
						{ x: 164, y },
					]
				: [
						{ x: 34, y },
						{ x: 88, y: 20 },
						{ x: 158, y },
					]
			const [a, b, c] = [bl!, tip!, br!]
			prims.push(path(`M${a.x} ${a.y} L${b.x} ${b.y} L${c.x} ${c.y} Z`, "white", 2.6))
			if (m.right) prims.push(path(`M${a.x} ${a.y - 11} l11 0 l0 11`, "none", 1.6))
			if (m.outside !== undefined) {
				prims.push(line(c.x, y, 204, y, 2.6))
				write(m.outside, c.x + 16, y - 12, 10)
			}
			if (m.across !== undefined) {
				const half = (p: Spot) => [(p.x + b.x) / 2, (p.y + b.y) / 2] as const
				prims.push(line(...half(a), ...half(c), 2.2, "blue"))
				write(m.across, (half(a)[0] + half(c)[0]) / 2, half(a)[1] + 9, 10)
			}
			const [bottom, left, right] = m.sides ?? []
			write(bottom, (a.x + c.x) / 2, y + 12, 12)
			if (left) write(left, (a.x + b.x) / 2 - 7 - wide(left, 12) / 2, (a.y + b.y) / 2 - 2, 12)
			if (right) write(right, (b.x + c.x) / 2 + 8 + wide(right, 12) / 2, (b.y + c.y) / 2 - 5, 12)
			const [atA, atB, atC] = m.angles ?? []
			write(atA, a.x + (m.right ? 23 : 25), y - (m.right ? 18 : 10), 10)
			write(atB, b.x + (m.right ? 14 : 2), b.y + 29, 10)
			write(atC, c.x - 32, y - 9, 10)
			const [nameA, nameB, nameC] = m.corners ?? []
			write(nameA, a.x - 10, y + 8, 12)
			write(nameB, b.x, b.y - 10, 12)
			write(nameC, c.x + 9, y + (m.outside === undefined ? 8 : 13), 12)
			return { w, h, prims, texts }
		}
		case "table": {
			const size = 11
			const widths = m.head.map((_, c) =>
				Math.max(34, ...[m.head, ...m.rows].map((r) => wide(r[c]!, size) + 12)),
			)
			const row = 20
			const total = widths.reduce((sum, n) => sum + n, 0)
			const all = [m.head, ...m.rows]
			prims.push(box(2, 2, total, row * all.length, "white", 2), box(2, 2, total, row, "sky", 2))
			for (let i = 1; i < all.length; i++)
				prims.push(line(2, 2 + i * row, 2 + total, 2 + i * row, 1.2))
			let x = 2
			widths.forEach((width, c) => {
				if (c > 0) prims.push(line(x, 2, x, 2 + row * all.length, 1.2))
				all.forEach((r, i) => write(r[c], x + width / 2, 2 + (i + 0.5) * row, size))
				x += width
			})
			return { w: n2(total + 4), h: row * all.length + 4, prims, texts }
		}
		case "ruler": {
			const parts = m.parts ?? 1
			const [left, wideUnit] = [10, 212 / m.length]
			const at = (v: number) => left + v * wideUnit
			const from = m.from ?? 0
			prims.push(
				box(at(from), 8, at(m.to) - at(from), 14, "orange", 2),
				box(3, 26, 226, 30, "yellow", 2),
			)
			for (let i = 0; i <= m.length * parts; i++) {
				const whole = i % parts === 0
				const half = parts > 1 && (i * 2) % parts === 0
				prims.push(line(at(i / parts), 26, at(i / parts), whole ? 40 : half ? 36 : 32, 1.4))
				if (whole) write(String(i / parts), at(i / parts), 48, Math.min(10, wideUnit * 0.75))
			}
			write(m.unit, 116, 64, 9)
			return { w: 232, h: 71, prims, texts }
		}
	}
}
