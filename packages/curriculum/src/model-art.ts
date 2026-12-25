/**
 * How a math tool (models.ts) looks, and where it is touched. Pure: the app draws it as SVG and lays
 * buttons over it, and the printables draw the same lines on paper.
 */
import type { Paint, Prim } from "@playhouse/art"
import { figureArt, isFigure } from "./figures"
import { markName, type Coin, type Model } from "./models"
import { signed } from "./strokes"

export interface ModelText {
	readonly x: number
	/** The middle of the words, up and down. */
	readonly y: number
	readonly size: number
	readonly text: string
}
export interface ModelDrawing {
	readonly w: number
	readonly h: number
	readonly prims: readonly Prim[]
	readonly texts: readonly ModelText[]
}

const line = (x1: number, y1: number, x2: number, y2: number, sw = 2, stroke?: Paint): Prim => ({
	t: "line",
	x1,
	y1,
	x2,
	y2,
	sw,
	...(stroke === undefined ? {} : { stroke }),
})
const path = (d: string, fill: Paint | "none", sw = 2): Prim => ({ t: "path", d, fill, sw }) as Prim
const dot = (cx: number, cy: number, r: number, fill: Paint, sw = 2): Prim => ({
	t: "circle",
	cx,
	cy,
	r,
	fill,
	sw,
})
const n2 = (n: number) => Number(n.toFixed(2))
const box = (x: number, y: number, w: number, h: number, fill: Paint, sw = 2): Prim =>
	path(
		`M${n2(x)} ${n2(y)} L${n2(x + w)} ${n2(y)} L${n2(x + w)} ${n2(y + h)} L${n2(x)} ${n2(y + h)} Z`,
		fill,
		sw,
	)
/** A point on a circle, `turn` of the way round from the top. */
const around = (cx: number, cy: number, r: number, turn: number) => {
	const a = turn * 2 * Math.PI - Math.PI / 2
	return [n2(cx + r * Math.cos(a)), n2(cy + r * Math.sin(a))] as const
}

const BAR = { w: 200, h: 64, x: 6, y: 8 }
const LINE = { w: 220, h: 60, x: 14, y: 24 }
const GRID = { size: 120, pad: 12 }

const barPart = (parts: number) => (BAR.w - BAR.x * 2) / parts
const ticksOf = (m: Extract<Model, { kind: "number-line" }>) => (m.to - m.from) * (m.parts ?? 1)
const onLine = (m: Extract<Model, { kind: "number-line" }>, value: number) =>
	LINE.x + ((value - m.from) / (m.to - m.from)) * (LINE.w - LINE.x * 2)
const plane = (m: Extract<Model, { kind: "coordinate-plane" }>) => {
	const min = m.min ?? 0
	const cell = (GRID.size - GRID.pad * 2) / (m.max - min)
	return {
		min,
		cell,
		at: (x: number, y: number) =>
			[GRID.pad + (x - min) * cell, GRID.size - GRID.pad - (y - min) * cell] as const,
	}
}

/** Where the line through two points enters and leaves the grid. */
function across(
	p: { x: number; y: number },
	q: { x: number; y: number },
	min: number,
	max: number,
): readonly [readonly [number, number], readonly [number, number]] | undefined {
	const [dx, dy] = [q.x - p.x, q.y - p.y]
	if (dx === 0 && dy === 0) return undefined
	let [from, to] = [-Infinity, Infinity]
	for (const [start, move] of [
		[p.x, dx],
		[p.y, dy],
	] as const) {
		if (move === 0) continue
		const [a, b] = [(min - start) / move, (max - start) / move]
		from = Math.max(from, Math.min(a, b))
		to = Math.min(to, Math.max(a, b))
	}
	return [
		[p.x + dx * from, p.y + dy * from],
		[p.x + dx * to, p.y + dy * to],
	]
}

/** Drawn as their real sizes compare: a dime is the smallest. */
const COIN: Readonly<Record<Coin, { r: number; fill: Paint; worth: string }>> = {
	penny: { r: 15.5, fill: "orange", worth: "1¢" },
	nickel: { r: 17.5, fill: "gray", worth: "5¢" },
	dime: { r: 14.5, fill: "gray", worth: "10¢" },
	quarter: { r: 20, fill: "gray", worth: "25¢" },
}

type Graph = Extract<Model, { kind: "graph" }>
const GRAPH_PAINT: readonly Paint[] = ["blue", "red", "green", "yellow", "purple", "orange"]
/** The largest size at which words this long fit in `room`. */
const fitted = (text: string, room: number, most: number) =>
	n2(Math.min(most, room / Math.max(1, text.length * 0.58)))

function barGraph(m: Graph): ModelDrawing {
	const step = m.step ?? 1
	const lines = Math.max(1, Math.ceil(Math.max(...m.bars.map((b) => b.value)) / step))
	const top = m.title ? 20 : 8
	const [left, w, gap] = [26, 230, 11]
	const base = top + lines * gap
	const slot = (w - left - 4) / m.bars.length
	const labelSize = Math.min(...m.bars.map((b) => fitted(b.label, slot - 2, 10)))
	const prims: Prim[] = []
	const texts: ModelText[] = m.title
		? [{ x: w / 2, y: 9, size: fitted(m.title, w - 8, 11), text: m.title }]
		: []
	for (let i = 0; i <= lines; i++) {
		const y = base - i * gap
		prims.push(line(left, y, w - 4, y, i === 0 ? 2.2 : 0.6))
		texts.push({ x: left - 11, y, size: 8.5, text: String(i * step) })
	}
	prims.push(line(left, top - 2, left, base, 2.2))
	m.bars.forEach((bar, i) => {
		const high = (bar.value / step) * gap
		// the bars of a histogram touch
		const share = m.as === "histogram" ? 1 : 0.6
		const x = left + (i + (1 - share) / 2) * slot
		if (high > 0)
			prims.push(
				box(
					x,
					base - high,
					slot * share,
					high,
					m.as === "histogram" ? "blue" : GRAPH_PAINT[i % GRAPH_PAINT.length]!,
					1.6,
				),
			)
		texts.push({ x: left + (i + 0.5) * slot, y: base + 9, size: labelSize, text: bar.label })
	})
	return { w, h: base + 18, prims, texts }
}

function pictureGraph(m: Graph): ModelDrawing {
	const step = m.step ?? 1
	const top = m.title ? 20 : 4
	const [left, w, row] = [66, 236, 19]
	const prims: Prim[] = []
	const texts: ModelText[] = m.title
		? [{ x: w / 2, y: 9, size: fitted(m.title, w - 8, 11), text: m.title }]
		: []
	const labelSize = Math.min(...m.bars.map((b) => fitted(b.label, left - 6, 10)))
	m.bars.forEach((bar, i) => {
		const y = top + (i + 0.5) * row
		texts.push({ x: left / 2, y, size: labelSize, text: bar.label })
		const pictures = bar.value / step
		for (let k = 0; k < Math.floor(pictures); k++)
			prims.push(dot(left + 10 + k * 16, y, 6.5, "yellow", 1.4))
		if (pictures % 1 !== 0) {
			const x = left + 10 + Math.floor(pictures) * 16
			prims.push(path(`M${x} ${n2(y - 6.5)} A6.5 6.5 0 0 0 ${x} ${n2(y + 6.5)} Z`, "yellow", 1.4))
		}
		prims.push(line(2, top + (i + 1) * row, w - 2, top + (i + 1) * row, 0.5))
	})
	const base = top + m.bars.length * row
	prims.push(line(left, top, left, base, 1.6), dot(w / 2 - 24, base + 11, 6.5, "yellow", 1.4))
	texts.push({ x: w / 2 + 8, y: base + 11, size: 10, text: `= ${step}` })
	return { w, h: base + 21, prims, texts }
}

/** `spare`: how much of an array's empty grid to show, for a child to choose from. */
export function modelArt(m: Model, spare?: { rows: number; columns: number }): ModelDrawing {
	if (isFigure(m)) return figureArt(m)
	switch (m.kind) {
		case "fraction": {
			if (m.as === "triangles") {
				const [a, b, c, d, mid] = ["8 8", "92 8", "92 92", "8 92", "50 50"]
				const cuts =
					m.parts === 2
						? [`M${a} L${c} L${d} Z`, `M${a} L${b} L${c} Z`]
						: [[a, b] as const, [b, c] as const, [c, d] as const, [d, a] as const].map(
								([p, q]) => `M${p} L${q} L${mid} Z`,
							)
				return {
					w: 100,
					h: 100,
					prims: cuts.map((cut, i) => path(cut, i < m.shaded ? "blue" : "white", 2.5)),
					texts: [],
				}
			}
			if (m.uneven) {
				// each part is a different size, the first the largest
				const sizes = Array.from({ length: m.parts }, (_, i) => m.parts + 1 - i)
				const all = sizes.reduce((sum, n) => sum + n, 0)
				const cut = (i: number) => sizes.slice(0, i).reduce((sum, n) => sum + n, 0) / all
				const fill = (i: number): Paint => (i < m.shaded ? "blue" : "white")
				if (m.as !== "circle") {
					const wide = BAR.w - BAR.x * 2
					return {
						w: BAR.w,
						h: BAR.h,
						texts: [],
						prims: sizes.map((n, i) =>
							box(BAR.x + cut(i) * wide, BAR.y, (n / all) * wide, BAR.h - BAR.y * 2, fill(i), 2.5),
						),
					}
				}
				const prims = sizes.map((n, i): Prim => {
					const [x1, y1] = around(50, 50, 44, cut(i))
					const [x2, y2] = around(50, 50, 44, cut(i + 1))
					return path(
						`M50 50 L${x1} ${y1} A44 44 0 ${n / all > 0.5 ? 1 : 0} 1 ${x2} ${y2} Z`,
						fill(i),
						2.5,
					)
				})
				return { w: 100, h: 100, prims, texts: [] }
			}
			if (m.as === "circle") {
				const prims = Array.from({ length: m.parts }, (_, i): Prim => {
					const fill: Paint = i < m.shaded ? "blue" : "white"
					if (m.parts === 1) return dot(50, 50, 44, fill, 2.5)
					const [x1, y1] = around(50, 50, 44, i / m.parts)
					const [x2, y2] = around(50, 50, 44, (i + 1) / m.parts)
					return path(`M50 50 L${x1} ${y1} A44 44 0 0 1 ${x2} ${y2} Z`, fill, 2.5)
				})
				return { w: 100, h: 100, prims, texts: [] }
			}
			const w = barPart(m.parts)
			return {
				w: BAR.w,
				h: BAR.h,
				texts: [],
				prims: Array.from({ length: m.parts }, (_, i) =>
					box(BAR.x + i * w, BAR.y, w, BAR.h - BAR.y * 2, i < m.shaded ? "blue" : "white", 2.5),
				),
			}
		}
		case "number-line": {
			const parts = m.parts ?? 1
			const ticks = ticksOf(m)
			const units = m.to - m.from
			// as many numbers as there is room for, always the two ends
			const room = Math.max(
				1,
				Math.floor(200 / (Math.max(`${m.from}`.length, `${m.to}`.length) * 8 + 6)),
			)
			const every =
				[1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => units / s <= room) ?? units
			// a line plot is taller by its tallest stack of Xs
			const y = LINE.y + (m.xs ? Math.max(0, ...m.xs) * 13 - 12 : 0)
			const prims: Prim[] = [line(LINE.x - 9, y, LINE.w - LINE.x + 9, y, 2.5)]
			const texts: ModelText[] = []
			// a fraction too wide for its place beside the last one goes on a second row
			let taken = -Infinity
			let low = false
			for (let i = 0; i <= ticks; i++) {
				const whole = i % parts === 0
				const value = m.from + i / parts
				const x = onLine(m, value)
				prims.push(line(x, y - (whole ? 9 : 5), x, y + (whole ? 9 : 5), whole ? 2.5 : 1.5))
				if (whole && ((value - m.from) % every === 0 || i === ticks))
					if (i !== ticks || units % every === 0 || every < units)
						texts.push({ x, y: y + 22, size: 12, text: signed(String(value)) })
				if (!m.xs) continue
				if (whole || m.xs[i]) {
					const text = markName(m, i)
					const half = (text.length * (whole ? 7 : 5)) / 2
					const second = !whole && x - half < taken + 3
					if (!whole) texts.push({ x, y: y + (second ? 32 : 21), size: 9, text })
					if (second) low = true
					else taken = x + half
				}
				for (let n = 0; n < (m.xs[i] ?? 0); n++) {
					const at = y - 16 - n * 13
					prims.push(
						line(x - 4, at - 4, x + 4, at + 4, 2.5),
						line(x - 4, at + 4, x + 4, at - 4, 2.5),
					)
				}
			}
			if (!m.xs) prims.push(dot(onLine(m, m.point), y, 5.5, "red"))
			return { w: LINE.w, h: LINE.h + y - LINE.y + (low ? 10 : 0), prims, texts }
		}
		case "array": {
			const rows = Math.max(m.rows, spare?.rows ?? 0)
			const columns = Math.max(m.columns, spare?.columns ?? 0)
			const cell = 100 / Math.max(rows, columns)
			return {
				w: columns * cell + 4,
				h: rows * cell + 4,
				texts: [],
				prims: Array.from({ length: rows * columns }, (_, i) => {
					const [r, c] = [Math.floor(i / columns), i % columns]
					const on = r < m.rows && c < m.columns
					return box(2 + c * cell, 2 + r * cell, cell, cell, on ? "yellow" : "white", on ? 2 : 0.8)
				}),
			}
		}
		case "coordinate-plane": {
			const { min, cell, at } = plane(m)
			const prims: Prim[] = []
			const texts: ModelText[] = []
			const every = m.max - min > 12 ? 5 : m.max - min > 8 ? 2 : 1
			for (let v = min; v <= m.max; v++) {
				const axis = v === 0
				prims.push(
					line(
						at(v, min)[0],
						at(v, min)[1],
						at(v, m.max)[0],
						at(v, m.max)[1],
						axis ? 2.2 : 0.6,
						axis ? "ink" : "gray",
					),
					line(
						at(min, v)[0],
						at(min, v)[1],
						at(m.max, v)[0],
						at(m.max, v)[1],
						axis ? 2.2 : 0.6,
						axis ? "ink" : "gray",
					),
				)
				if (v % every !== 0) continue
				const size = Math.min(7, cell * 0.8)
				// along the edges, where no point covers them
				texts.push({ x: at(v, min)[0], y: at(v, min)[1] + 6, size, text: signed(String(v)) })
				if (v !== 0 || min < 0)
					texts.push({ x: at(min, v)[0] - 6, y: at(min, v)[1], size, text: signed(String(v)) })
			}
			const joined = (points: typeof m.points, stroke: Paint, closed: boolean) => {
				for (let i = closed ? 0 : 1; i < points.length; i++) {
					const [p, q] = [points.at(i - 1)!, points[i]!]
					prims.push(line(...at(p.x, p.y), ...at(q.x, q.y), 2, stroke))
				}
			}
			if (m.image) {
				// open points, so the two shapes are told apart on a page printed in black and white
				joined(m.image, "blue", m.image.length > 2)
				for (const p of m.image) prims.push(dot(...at(p.x, p.y), 2.8, "white", 1.2))
			}
			if (m.join === "line")
				for (let i = 0; i + 1 < m.points.length; i += 2) {
					const ends = across(m.points[i]!, m.points[i + 1]!, min, m.max)
					if (ends)
						prims.push(line(...at(...ends[0]), ...at(...ends[1]), 2, i === 0 ? "red" : "green"))
				}
			else if (m.join) joined(m.points, "red", m.join === "shape")
			m.points.forEach((p, i) => {
				const [x, y] = at(p.x, p.y)
				prims.push(dot(x, y, m.join ? 2.8 : 3.6, "red", 1.5))
				if (m.names?.[i]) texts.push({ x: x + 6, y: y - 6, size: 8, text: m.names[i] })
			})
			return { w: GRID.size, h: GRID.size, prims, texts }
		}
		case "clock": {
			const prims: Prim[] = [dot(50, 50, 46, "white", 3)]
			const texts: ModelText[] = []
			for (let i = 0; i < 60; i++) {
				const [x1, y1] = around(50, 50, 44, i / 60)
				const [x2, y2] = around(50, 50, i % 5 ? 42 : 40, i / 60)
				prims.push(line(x1, y1, x2, y2, i % 5 ? 0.6 : 1.4))
			}
			for (let i = 1; i <= 12; i++) {
				const [x, y] = around(50, 50, 33.5, i / 12)
				texts.push({ x, y, size: 9, text: String(i) })
			}
			const [hx, hy] = around(50, 50, 18, ((m.hour % 12) + m.minute / 60) / 12)
			const [mx, my] = around(50, 50, 28, m.minute / 60)
			prims.push(
				line(50, 50, hx, hy, 4.5, "red"),
				line(50, 50, mx, my, 2.6, "blue"),
				dot(50, 50, 2.6, "ink", 0.5),
			)
			return { w: 100, h: 100, prims, texts }
		}
		case "base-ten": {
			const prims: Prim[] = []
			const u = 5
			let x = 4
			for (let i = 0; i < (m.hundreds ?? 0); i++) {
				prims.push(box(x, 5, u * 10, u * 10, "green", 1.4))
				for (let k = 1; k < 10; k++)
					prims.push(
						line(x + k * u, 5, x + k * u, 55, 0.5),
						line(x, 5 + k * u, x + 50, 5 + k * u, 0.5),
					)
				x += u * 10 + 5
			}
			for (let i = 0; i < m.tens; i++) {
				prims.push(box(x, 5, u, u * 10, "blue", 1.4))
				for (let k = 1; k < 10; k++) prims.push(line(x, 5 + k * u, x + u, 5 + k * u, 0.5))
				x += u + 3
			}
			if (m.tens > 0) x += 3
			for (let i = 0; i < m.ones; i++)
				prims.push(box(x + Math.floor(i / 5) * 8, 49 - (i % 5) * 9, u + 1, u + 1, "yellow", 1.4))
			x += Math.ceil(m.ones / 5) * 8
			return { w: Math.max(60, x + 4), h: 60, prims, texts: [] }
		}
		case "angle": {
			const turn = m.degrees / 360
			const arm = (t: number, r: number) => around(50, 50, r, 0.25 - t)
			const [x, y] = arm(turn, 44)
			const [ax, ay] = arm(0, 14)
			const [bx, by] = arm(turn, 14)
			return {
				w: 100,
				h: 100,
				texts: [],
				prims: [
					m.degrees === 90
						? path("M50 38 L62 38 L62 50", "none", 2)
						: path(`M${ax} ${ay} A14 14 0 ${m.degrees > 180 ? 1 : 0} 0 ${bx} ${by}`, "none", 2),
					line(50, 50, 94, 50, 3.5),
					line(50, 50, x, y, 3.5),
					dot(50, 50, 3, "ink", 1),
				],
			}
		}
		case "graph":
			return m.as === "picture" ? pictureGraph(m) : barGraph(m)
		case "coins": {
			// biggest coins 40 wide, six to a row
			const across = Math.min(6, m.coins.length)
			const rows = Math.ceil(m.coins.length / 6)
			const at = (i: number) => [22 + (i % 6) * 42, 22 + Math.floor(i / 6) * 42] as const
			return {
				w: across * 42 + 2,
				h: rows * 42 + 2,
				prims: m.coins.map((coin, i) => dot(...at(i), COIN[coin].r, COIN[coin].fill, 2)),
				texts: m.coins.map((coin, i) => {
					const [x, y] = at(i)
					return { x, y, size: 11, text: COIN[coin].worth }
				}),
			}
		}
		case "lines": {
			const a = ((m.turn ?? 0) * Math.PI) / 180
			const at = (x: number, y: number) =>
				[
					n2(50 + x * Math.cos(a) + y * Math.sin(a)),
					n2(50 - x * Math.sin(a) + y * Math.cos(a)),
				] as const
			const stroke = (from: readonly [number, number], to: readonly [number, number]) =>
				line(...at(...from), ...at(...to), 3)
			/** An arrow head at `tip`, pointing away from `tail`. */
			const arrow = (tip: readonly [number, number], tail: readonly [number, number]) => {
				const long = Math.hypot(tip[0] - tail[0], tip[1] - tail[1])
				const [ux, uy] = [(tip[0] - tail[0]) / long, (tip[1] - tail[1]) / long]
				const side = (s: number) =>
					at(tip[0] - 9 * ux - s * 5 * uy, tip[1] - 9 * uy + s * 5 * ux).join(" ")
				return path(`M${at(...tip).join(" ")} L${side(1)} L${side(-1)} Z`, "ink", 1)
			}
			const point = (x: number, y: number) => dot(...at(x, y), 4, "ink", 1)
			const both = (from: readonly [number, number], to: readonly [number, number]) => [
				stroke(from, to),
				arrow(from, to),
				arrow(to, from),
			]
			const drawn: Readonly<Record<typeof m.show, () => Prim[]>> = {
				point: () => [point(0, 0)],
				line: () => both([-42, 0], [42, 0]),
				segment: () => [stroke([-34, 0], [34, 0]), point(-34, 0), point(34, 0)],
				ray: () => [stroke([-34, 0], [42, 0]), arrow([42, 0], [-34, 0]), point(-34, 0)],
				parallel: () => [...both([-38, -13], [38, -13]), ...both([-38, 13], [38, 13])],
				perpendicular: () => [
					path(`M${at(9, 0).join(" ")} L${at(9, -9).join(" ")} L${at(0, -9).join(" ")}`, "none", 2),
					...both([-42, 0], [42, 0]),
					...both([0, -42], [0, 42]),
				],
				intersecting: () => [...both([-40, -13], [40, 13]), ...both([-28, 31], [28, -31])],
			}
			return { w: 100, h: 100, texts: [], prims: drawn[m.show]() }
		}
	}
}

/** A place on the drawing that sets the tool, as a share of its width and height. */
export interface ModelSpot {
	readonly label: string
	readonly x: number
	readonly y: number
	readonly w: number
	readonly h: number
	readonly on: boolean
	readonly next: Model
}

/** How big an array a child can build. */
export const ARRAY_ROOM = { rows: 10, columns: 10 } as const

/** Where the tool can be touched, and what each touch makes it. */
export function modelSpots(m: Model): ModelSpot[] {
	switch (m.kind) {
		case "fraction": {
			// touching the last shaded part takes it back
			const upTo = (i: number): Model => ({ ...m, shaded: i + 1 === m.shaded ? i : i + 1 })
			if (m.as === "circle") {
				// a square in the middle of each slice, as big as fits beside the next slice's
				const from = m.parts === 1 ? 0 : 28
				const size =
					m.parts === 1 ? 60 : Math.min(30, 2 * from * Math.sin(Math.PI / m.parts) * 0.95)
				return Array.from({ length: m.parts }, (_, i) => {
					const [x, y] = around(50, 50, from, (i + 0.5) / m.parts)
					return {
						label: `part ${i + 1}`,
						x: (x - size / 2) / 100,
						y: (y - size / 2) / 100,
						w: size / 100,
						h: size / 100,
						on: i < m.shaded,
						next: upTo(i),
					}
				})
			}
			const w = barPart(m.parts)
			return Array.from({ length: m.parts }, (_, i) => ({
				label: `part ${i + 1}`,
				x: (BAR.x + i * w) / BAR.w,
				y: BAR.y / BAR.h,
				w: w / BAR.w,
				h: 1 - (BAR.y * 2) / BAR.h,
				on: i < m.shaded,
				next: upTo(i),
			}))
		}
		case "number-line": {
			const ticks = ticksOf(m)
			const w = (LINE.w - LINE.x * 2) / ticks / LINE.w
			return Array.from({ length: ticks + 1 }, (_, i) => {
				const point = m.from + i / (m.parts ?? 1)
				return {
					label: `tick ${i + 1}`,
					x: onLine(m, point) / LINE.w - w / 2,
					y: 0,
					w,
					h: 0.8,
					on: Math.abs(point - m.point) < 1e-3,
					next: { ...m, point },
				}
			})
		}
		case "array":
			return Array.from({ length: ARRAY_ROOM.rows * ARRAY_ROOM.columns }, (_, i) => {
				const [r, c] = [Math.floor(i / ARRAY_ROOM.columns), i % ARRAY_ROOM.columns]
				return {
					label: `${r + 1} by ${c + 1}`,
					x: (2 + c * 10) / 104,
					y: (2 + r * 10) / 104,
					w: 10 / 104,
					h: 10 / 104,
					on: r < m.rows && c < m.columns,
					next: { ...m, rows: r + 1, columns: c + 1 },
				}
			})
		case "coordinate-plane": {
			const { min, cell, at } = plane(m)
			const n = m.max - min + 1
			return Array.from({ length: n * n }, (_, i) => {
				const [x, y] = [min + (i % n), m.max - Math.floor(i / n)]
				const [px, py] = at(x, y)
				const had = m.points.some((p) => p.x === x && p.y === y)
				return {
					label: signed(`(${x}, ${y})`),
					x: (px - cell / 2) / GRID.size,
					y: (py - cell / 2) / GRID.size,
					w: cell / GRID.size,
					h: cell / GRID.size,
					on: had,
					next: {
						...m,
						points: had ? m.points.filter((p) => p.x !== x || p.y !== y) : [...m.points, { x, y }],
					},
				}
			})
		}
		default:
			return []
	}
}

export interface ModelStep {
	readonly label: string
	readonly text: string
	/** Null when it can go no further. */
	readonly next: Model | null
}

const step = (label: string, text: string, next: Model, ok: boolean): ModelStep => ({
	label,
	text,
	next: ok ? next : null,
})

/** Buttons that move the tool a step at a time: for what is too small to touch, and for a keyboard. */
export function modelSteps(m: Model): ModelStep[] {
	switch (m.kind) {
		case "fraction":
			return [
				step("Shade one less", "−", { ...m, shaded: m.shaded - 1 }, m.shaded > 0),
				step("Shade one more", "+", { ...m, shaded: m.shaded + 1 }, m.shaded < m.parts),
			]
		case "number-line": {
			const parts = m.parts ?? 1
			const tick = Math.round((m.point - m.from) * parts)
			const to = (t: number) => ({ ...m, point: m.from + t / parts })
			return [
				step("Move left", "←", to(tick - 1), tick > 0),
				step("Move right", "→", to(tick + 1), tick < ticksOf(m)),
			]
		}
		case "clock": {
			const at = (minutes: number): Model => {
				const all = ((((m.hour % 12) * 60 + m.minute + minutes) % 720) + 720) % 720
				return { ...m, hour: Math.floor(all / 60) || 12, minute: all % 60 }
			}
			return [
				step("One hour back", "−1 hour", at(-60), true),
				step("One hour on", "+1 hour", at(60), true),
				step("Five minutes back", "−5 min", at(-5), true),
				step("Five minutes on", "+5 min", at(5), true),
				step("One minute on", "+1 min", at(1), true),
			]
		}
		case "base-ten": {
			const both = (name: "hundreds" | "tens" | "ones", one: string, most: number) => {
				const had = m[name] ?? 0
				return [
					step(`Take away a ${one}`, `− ${one}`, { ...m, [name]: had - 1 }, had > 0),
					step(`Add a ${one}`, `+ ${one}`, { ...m, [name]: had + 1 }, had < most),
				]
			}
			return [
				...(m.hundreds === undefined ? [] : both("hundreds", "hundred", 9)),
				...both("tens", "ten", 19),
				...both("ones", "one", 19),
			]
		}
		default:
			return []
	}
}
