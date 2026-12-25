/**
 * Solids with flat faces and round ones as points in space: what a flat cut through one leaves, worked out from
 * the points, and the solid drawn with the cut, its hidden edges dashed. solids.ts says what can be asked for.
 */
import type { Paint, Prim } from "@playhouse/art"
import { type Drawing, line, n2, path, type Text, wide } from "./strokes"

export type P3 = readonly [x: number, y: number, z: number]
type P2 = readonly [x: number, y: number]

export const CUT_WAYS = ["flat", "upright", "slanted", "corner"] as const
export interface Cut {
	/** flat: parallel to the base. upright: straight down. slanted: a box, bottom edge to top edge. corner: off a box. */
	way: (typeof CUT_WAYS)[number]
	/** How far along, from 0 to 1. A half when left out; a third for a corner, through the three corners next to it. */
	at?: number
}
export const cutAt = (cut: Cut): number => cut.at ?? (cut.way === "corner" ? 1 / 3 : 1 / 2)

/** x goes right, y up and z back. A face's points go round it in order; a smooth one is part of a round side. */
export interface Body {
	readonly points: readonly P3[]
	readonly faces: readonly { readonly ring: readonly number[]; readonly smooth?: boolean }[]
	readonly round: boolean
	/** The bases are its front and back, so it lies on its side. */
	readonly lying: boolean
}

const minus = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dotted = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const crossed = (a: P3, b: P3): P3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0],
]
const unit = (a: P3): P3 => {
	const far = Math.hypot(...a)
	return [a[0] / far, a[1] / far, a[2] / far]
}
const middle = (points: readonly P3[]): P3 => {
	const sum = (i: 0 | 1 | 2) => points.reduce((all, p) => all + p[i], 0) / points.length
	return [sum(0), sum(1), sum(2)]
}

/** A flat shape at the front, and the same one `long` behind it. */
export function prismOf(ends: readonly P2[], long: number, lying = true): Body {
	const n = ends.length
	return {
		points: [0, long].flatMap((z) => ends.map(([x, y]): P3 => [x, y, z])),
		faces: [
			{ ring: ends.map((_, i) => i) },
			{ ring: ends.map((_, i) => n + i) },
			...ends.map((_, i) => ({ ring: [i, (i + 1) % n, n + ((i + 1) % n), n + i] })),
		],
		round: false,
		lying,
	}
}
export function pyramidOf(l: number, w: number, h: number): Body {
	return {
		points: [
			[0, 0, 0],
			[l, 0, 0],
			[l, 0, w],
			[0, 0, w],
			[l / 2, h, w / 2],
		],
		faces: [
			{ ring: [0, 1, 2, 3] },
			{ ring: [0, 1, 4] },
			{ ring: [1, 2, 4] },
			{ ring: [2, 3, 4] },
			{ ring: [3, 0, 4] },
		],
		round: false,
		lying: false,
	}
}
const AROUND = 72
const circle = (r: number, y: number): P3[] =>
	Array.from({ length: AROUND }, (_, i) => {
		const a = (i * 2 * Math.PI) / AROUND
		return [r * Math.cos(a), y, r * Math.sin(a)]
	})
export function roundOf(as: "cylinder" | "cone", r: number, h: number): Body {
	const next = (i: number) => (i + 1) % AROUND
	const ring = Array.from({ length: AROUND }, (_, i) => i)
	return {
		points: [...circle(r, 0), ...(as === "cone" ? [[0, h, 0] as P3] : circle(r, h))],
		faces:
			as === "cone"
				? [{ ring }, ...ring.map((i) => ({ ring: [i, next(i), AROUND], smooth: true }))]
				: [
						{ ring },
						{ ring: ring.map((i) => i + AROUND) },
						...ring.map((i) => ({
							ring: [i, next(i), next(i) + AROUND, i + AROUND],
							smooth: true,
						})),
					],
		round: true,
		lying: false,
	}
}

/** The plane of a cut: a point on it, the way it faces, and its own two directions, the second the more upright. */
interface Plane {
	readonly on: P3
	readonly normal: P3
	readonly right: P3
	readonly up: P3
}
/** A round solid is seen from the front, so its upright cut is turned to be seen at a slant. */
const TURN = (38 * Math.PI) / 180

export function planeOf(body: Body, cut: Cut): Plane {
	const at = cutAt(cut)
	const most = (i: 0 | 1 | 2) => Math.max(...body.points.map((p) => p[i]))
	const [l, h, w] = [most(0), most(1), most(2)]
	const facing = (on: P3, normal: P3): Plane => {
		const n = unit(normal)
		const flat = Math.abs(n[1]) > 0.999
		const right: P3 = flat ? [1, 0, 0] : unit(crossed([0, 1, 0], n))
		const up = crossed(n, right)
		return {
			on,
			normal: n,
			right,
			up: up[1] < -1e-9 || (flat && up[2] < 0) ? minus([0, 0, 0], up) : up,
		}
	}
	switch (cut.way) {
		case "flat":
			return body.lying ? facing([0, 0, w * at], [0, 0, -1]) : facing([0, h * at, 0], [0, 1, 0])
		case "upright": {
			if (!body.round) return facing([l * at, 0, 0], [1, 0, 0])
			const n: P3 = [Math.sin(TURN), 0, -Math.cos(TURN)]
			const far = l * (2 * at - 1)
			return facing([n[0] * far, 0, n[2] * far], n)
		}
		case "slanted":
			return facing([0, 0, 0], [0, w, -h])
		case "corner":
			// (l - x) / l + (h - y) / h + z / w = 3 at
			return facing([l * (1 - 3 * at), h, 0], [1 / l, 1 / h, -1 / w])
	}
}

/** The flat shape the cut leaves: its corners in order. */
export function sectionOf(body: Body, plane: Plane): P3[] {
	const size = Math.max(...body.points.flat())
	const off = body.points.map((p) => {
		const d = dotted(minus(p, plane.on), plane.normal)
		return Math.abs(d) < size * 1e-9 ? 0 : d
	})
	const met: P3[] = []
	const add = (p: P3) => {
		if (!met.some((q) => Math.hypot(...minus(p, q)) < size * 1e-6)) met.push(p)
	}
	for (const { ring } of body.faces)
		ring.forEach((a, i) => {
			const b = ring[(i + 1) % ring.length]!
			const [p, q, dp, dq] = [body.points[a]!, body.points[b]!, off[a]!, off[b]!]
			if (dp === 0) add(p)
			if (dp * dq < 0) {
				const t = dp / (dp - dq)
				add([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t])
			}
		})
	const center = middle(met)
	const turn = (p: P3) => {
		const d = minus(p, center)
		return Math.atan2(dotted(d, plane.up), dotted(d, plane.right))
	}
	const round = met.toSorted((p, q) => turn(p) - turn(q))
	// A point in the middle of a straight side is no corner.
	return round.filter((p, i) => {
		const [a, b] = [round.at(i - 1)!, round[(i + 1) % round.length]!]
		return Math.hypot(...crossed(unit(minus(p, a)), unit(minus(b, p)))) > 1e-6
	})
}

/** The same shape seen straight on. */
export const flatOf = (section: readonly P3[], plane: Plane): P2[] =>
	section.map((p) => [dotted(p, plane.right), -dotted(p, plane.up)])

/** What the flat shape is like, without its name: "3 straight sides". */
export function sidesOf(section: readonly P3[]): string {
	const n = section.length
	if (n > 12) return "no corners, round all the way"
	const sides = section.map((p, i) => minus(section[(i + 1) % n]!, p))
	const square = sides.filter(
		(s, i) => Math.abs(dotted(unit(s), unit(sides[(i + 1) % n]!))) < 1e-6,
	).length
	const lengths = sides.map((s) => Math.hypot(...s))
	const same = Math.max(...lengths) - Math.min(...lengths) < 1e-6 * Math.max(...lengths)
	return `${n} straight sides${same ? " of the same length" : ""}${square > 0 ? ` and ${square} square corners` : ""}`
}

// ---------------------------------------------------------------- the drawing

export interface Tag {
	readonly text: string | undefined
	/** What it measures: the words go beside its middle. */
	readonly from: P3
	readonly to: P3
	readonly side: "left" | "right" | "below" | "above"
	/** Draw the length itself too, with a thin line out to the words. */
	readonly inside?: boolean
	/** Only the thin line. */
	readonly reach?: boolean
}
type Seg = readonly [P2, P2]

const SIZE = 11
/** Whether a line comes into a box around some words. */
function meets([a, b]: Seg, x: number, y: number, halfW: number, halfH: number): boolean {
	let [from, to] = [0, 1]
	for (const [start, move, low, high] of [
		[a[0], b[0] - a[0], x - halfW, x + halfW],
		[a[1], b[1] - a[1], y - halfH, y + halfH],
	] as const) {
		if (Math.abs(move) < 1e-9) {
			if (start < low || start > high) return false
			continue
		}
		const [p, q] = [(low - start) / move, (high - start) / move]
		from = Math.max(from, Math.min(p, q))
		to = Math.min(to, Math.max(p, q))
	}
	return from <= to
}

const round = (points: readonly P2[]) =>
	`M${points.map(([x, y]) => `${n2(x)} ${n2(y)}`).join(" L")}`
const filled = (points: readonly P2[], fill: Paint, opacity?: number): Prim => ({
	t: "path",
	d: `${round(points)} Z`,
	fill,
	stroke: opacity === undefined ? fill : "none",
	sw: 0.5,
	...(opacity === undefined ? {} : { opacity }),
})
function dashes([[x1, y1], [x2, y2]]: Seg): Prim[] {
	const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 7))
	const at = (t: number) => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t] as const
	return Array.from({ length: n }, (_, i) => line(...at((i + 0.15) / n), ...at((i + 0.8) / n), 1.1))
}

/** A solid as it is seen from the front, above and the right; a round one from the front and above. */
export function bodyArt(
	body: Body,
	tags: readonly Tag[],
	{ cut, square }: { readonly cut?: Cut | undefined; readonly square?: P3 | undefined } = {},
): Drawing {
	const [gx, gy] = body.round ? [0, 0.3] : [0.46, 0.36]
	const plain = ([x, y, z]: P3): P2 => [x + gx * z, -(y + gy * z)]
	const spread = body.points.map(plain)
	const across = (i: 0 | 1, points: readonly P2[]) => {
		const all = points.map((p) => p[i])
		return [Math.min(...all), Math.max(...all)] as const
	}
	const [[x0, x1], [y0, y1]] = [across(0, spread), across(1, spread)]
	const k = Math.min(150 / (x1 - x0), 112 / (y1 - y0))
	const see = (p: P3): P2 => {
		const [x, y] = plain(p)
		return [x * k, y * k]
	}
	const viewer: P3 = [gx, gy, -1]
	const center = middle(body.points)
	const faces = body.faces.map(({ ring, smooth }) => {
		const points = ring.map((i) => body.points[i]!)
		const face = crossed(minus(points[1]!, points[0]!), minus(points[2]!, points[0]!))
		const out = dotted(face, minus(middle(points), center)) < 0 ? minus([0, 0, 0], face) : face
		return { ring, points, smooth, out: unit(out), seen: dotted(out, viewer) > 1e-9 }
	})
	const prims: Prim[] = []
	const segs: Seg[] = []
	if (body.round) {
		// The outside of all its points, then its flat top.
		const left = spread.toSorted((a, b) => a[0] - b[0] || a[1] - b[1])
		const hull: P2[] = []
		for (const some of [left, left.toReversed()]) {
			const from = hull.length
			for (const p of some) {
				while (hull.length >= from + 2) {
					const [a, b] = [hull.at(-2)!, hull.at(-1)!]
					if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
					hull.pop()
				}
				hull.push(p)
			}
			hull.pop()
		}
		prims.push(
			filled(
				hull.map(([x, y]) => [x * k, y * k]),
				"sky",
			),
		)
	}
	for (const f of faces)
		if (f.seen && !f.smooth)
			prims.push(
				filled(
					f.points.map(see),
					f.out[2] < -0.99
						? "sky"
						: f.out[1] > 0.99
							? "white"
							: body.lying || f.out[0] > 0.01
								? "yellow"
								: "sky",
				),
			)
	const edges = new Map<string, { ends: readonly [number, number]; faces: number[] }>()
	faces.forEach(({ ring }, f) =>
		ring.forEach((a, i) => {
			const b = ring[(i + 1) % ring.length]!
			const key = a < b ? `${a} ${b}` : `${b} ${a}`
			const edge = edges.get(key) ?? { ends: [a, b] as const, faces: [] }
			edge.faces.push(f)
			edges.set(key, edge)
		}),
	)
	const hidden: Prim[] = []
	const shown: Seg[] = []
	let turn = 0
	for (const { ends, faces: two } of edges.values()) {
		const seg: Seg = [see(body.points[ends[0]]!), see(body.points[ends[1]]!)]
		const [a, b] = two.map((f) => faces[f]!)
		if (a!.smooth && b!.smooth && a!.seen === b!.seen) continue
		segs.push(seg)
		if (a!.seen || b!.seen) shown.push(seg)
		// A round edge is many short ones, so every other one is a dash.
		else if (!body.round) hidden.push(...dashes(seg))
		else if (turn++ % 2 === 0) hidden.push(line(...seg[0], ...seg[1], 1.1))
	}
	/** Short edges end to end as one line, so a curve has no gaps. */
	const joined: P2[][] = []
	for (const [a, b] of shown) {
		const last = joined.at(-1)
		const end = last?.at(-1)
		if (last && end && Math.hypot(end[0] - a[0], end[1] - a[1]) < 0.01) last.push(b)
		else joined.push([a, b])
	}
	let section: P2[] = []
	if (cut) {
		const plane = planeOf(body, cut)
		const corners = sectionOf(body, plane)
		section = corners.map(see)
		const flat = corners.map((p) => {
			const d = minus(p, plane.on)
			return [dotted(d, plane.right), dotted(d, plane.up)] as const
		})
		const [[u0, u1], [v0, v1]] = [across(0, flat), across(1, flat)]
		const past = 9 / k
		const on = (u: number, v: number): P3 => {
			const at = (i: 0 | 1 | 2) => plane.on[i] + plane.right[i] * u + plane.up[i] * v
			return [at(0), at(1), at(2)]
		}
		const sheet = [
			on(u0 - past, v0 - past),
			on(u1 + past, v0 - past),
			on(u1 + past, v1 + past),
			on(u0 - past, v1 + past),
		].map(see)
		prims.push(filled(sheet, "purple", 0.22), filled(section, "orange", 0.6))
		sheet.forEach((p, i) => {
			const seg: Seg = [p, sheet[(i + 1) % 4]!]
			segs.push(seg)
			prims.push(line(...seg[0], ...seg[1], 0.9, "purple"))
		})
		section.forEach((p, i) => segs.push([p, section[(i + 1) % section.length]!]))
	}
	prims.push(...hidden, ...joined.map((points) => path(round(points), "none", 2.2)))
	if (cut) prims.push({ t: "path", d: `${round(section)} Z`, fill: "none", stroke: "red", sw: 1.8 })

	if (square) {
		const [x, y] = see(square)
		prims.push(
			path(`M${n2(x)} ${n2(y - 8)} L${n2(x + 8)} ${n2(y - 8)} L${n2(x + 8)} ${n2(y)}`, "none", 1.2),
		)
	}

	const texts: Text[] = []
	const [[left, right], [top, bottom]] = [across(0, segs.flat()), across(1, segs.flat())]
	for (const { text, from, to, side, inside, reach } of tags) {
		if (!text) continue
		const [a, b] = [see(from), see(to)]
		const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
		const half = wide(text, SIZE) / 2
		const own = { left: [-1, 0], right: [1, 0.35], below: [0, 1], above: [0, -1] } as const
		const [dx, dy] = own[side]
		let [x, y] = [mx + Math.sign(dx) * (half + 6), my + dy * (SIZE / 2 + 6)]
		if (inside) prims.push(line(...a, ...b, 1.4, "red"))
		if (inside || reach) {
			// Straight out past everything drawn.
			if (side === "left") x = left - half - 4
			if (side === "right") [x, y] = [right + half + 4, my]
			if (side === "above") y = top - SIZE / 2 - 5
			if (side === "below") y = bottom + SIZE / 2 + 5
			prims.push(
				side === "left"
					? line(mx - 2, my, x + half + 3, my, 0.8, "red")
					: side === "right"
						? line(mx + 2, my, x - half - 3, my, 0.8, "red")
						: line(mx, my, mx, side === "above" ? y + SIZE / 2 + 2 : y - SIZE / 2 - 2, 0.8, "red"),
			)
		}
		const clear = () => !segs.some((s) => meets(s, x, y, half + 2, SIZE / 2 + 1))
		for (let i = 0; i < 40 && !clear(); i++) [x, y] = [x + dx * 2, y + dy * 2]
		texts.push({ x, y, size: SIZE, text })
	}
	return boxed(prims, texts, [
		...segs.flat(),
		...texts.flatMap((t): P2[] => [
			[t.x - wide(t.text, SIZE) / 2, t.y - SIZE / 2],
			[t.x + wide(t.text, SIZE) / 2, t.y + SIZE / 2],
		]),
	])
}

/** The drawing moved to begin at 0, with a little room round it. */
function boxed(prims: readonly Prim[], texts: readonly Text[], all: readonly P2[]): Drawing {
	const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])]
	const [ox, oy] = [6 - Math.min(...xs), 6 - Math.min(...ys)]
	const moved = (p: Prim): Prim => {
		if (p.t === "line")
			return {
				...p,
				x1: n2(p.x1 + ox),
				x2: n2(p.x2 + ox),
				y1: n2(p.y1 + oy),
				y2: n2(p.y2 + oy),
			}
		if (p.t !== "path") return { ...p, cx: n2(p.cx + ox), cy: n2(p.cy + oy) }
		return {
			...p,
			d: p.d.replace(
				/(-?[\d.]+) (-?[\d.]+)/g,
				(_, x: string, y: string) => `${n2(Number(x) + ox)} ${n2(Number(y) + oy)}`,
			),
		}
	}
	return {
		w: n2(Math.max(...xs) + ox + 6),
		h: n2(Math.max(...ys) + oy + 6),
		prims: prims.map(moved),
		texts: texts.map((t) => ({ ...t, x: n2(t.x + ox), y: n2(t.y + oy) })),
	}
}

/** The flat shape a cut leaves, seen straight on. */
export function sliceArt(body: Body, cut: Cut): Drawing {
	const plane = planeOf(body, cut)
	const flat = flatOf(sectionOf(body, plane), plane)
	const [xs, ys] = [flat.map((p) => p[0]), flat.map((p) => p[1])]
	const k = Math.min(
		150 / (Math.max(...xs) - Math.min(...xs)),
		100 / (Math.max(...ys) - Math.min(...ys)),
	)
	const points = flat.map(([x, y]): P2 => [x * k, y * k])
	return boxed([path(`${round(points)} Z`, "orange", 2.2)], [], points)
}
