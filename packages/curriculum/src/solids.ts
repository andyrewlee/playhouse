/**
 * Solids, their nets, and a protractor: drawings a child reads but never sets, part of the figures
 * (figures.ts). Volume, surface area and measuring an angle can't be learned from words alone.
 */
import type { Prim } from "@playhouse/art"
import { Schema } from "effect"
import { box, type Drawing, dot, line, long, n2, path, type Text, wide } from "./strokes"

/** What the labels of each solid stand for, in order. */
export const SOLID_LABELS = {
	box: ["length", "width", "height"],
	prism: ["base of the triangle", "height of the triangle", "length"],
	pyramid: ["side of the base", "height", "slant height"],
	cylinder: ["radius", "height"],
	cone: ["radius", "height", "slant height"],
	sphere: ["radius"],
} as const
export const NET_LABELS = {
	box: ["length", "width", "height"],
	prism: ["base of the triangle", "height of the triangle", "length"],
	pyramid: ["side of the base", "slant height"],
} as const

export type SolidFigure =
	/**
	 * A solid. `labels`: see SOLID_LABELS, "" leaves one out. `across`: the first label of a round one
	 * is its diameter. `size`: a box's length, width and height, to scale; `cubes` cuts it in units.
	 */
	| {
			kind: "solid"
			as: keyof typeof SOLID_LABELS
			labels?: string[]
			across?: boolean
			size?: number[]
			cubes?: boolean
	  }
	/** A solid unfolded. `labels`: see NET_LABELS. `size`: a box's length, width and height. */
	| { kind: "net"; as: keyof typeof NET_LABELS; labels?: string[]; size?: number[] }
	/** A protractor on an angle. `rays`: where its sides cross the outer scale, whose 0 is on the left. */
	| { kind: "protractor"; rays: number[] }

export const SOLID_TOOLS: {
	readonly [K in SolidFigure["kind"]]: {
		about: string
		example: Extract<SolidFigure, { kind: K }>
	}
} = {
	solid: {
		about:
			'A solid: as is box, prism (triangular), pyramid (square), cylinder, cone or sphere. labels, "" to leave one out: box length, width, height; prism base and height of the triangle, then length; pyramid side, height, slant height; cylinder radius, height; cone radius, height, slant height; sphere radius. across: true makes the radius a diameter. For a box, size draws it to scale and cubes: true cuts it in unit cubes (whole numbers up to 8).',
		example: { kind: "solid", as: "box", size: [4, 2, 3], cubes: true },
	},
	net: {
		about:
			"A solid unfolded flat: as is box, prism (triangular) or pyramid (square). labels: box length, width, height; prism base and height of the triangle, then length; pyramid side, slant height. size draws a box to scale.",
		example: { kind: "net", as: "box", size: [5, 3, 2], labels: ["5", "3", "2"] },
	},
	protractor: {
		about:
			"A protractor on an angle, to read. rays is where the two sides cross the outer scale, which starts at 0 on the left; the inner one starts at 0 on the right.",
		example: { kind: "protractor", rays: [0, 50] },
	},
}

const opt = Schema.optionalKey
const strings = Schema.mutable(Schema.Array(Schema.String))
const numbers = Schema.mutable(Schema.Array(Schema.Finite))
export const SOLID_SCHEMAS = [
	Schema.Struct({
		kind: Schema.Literal("solid"),
		as: Schema.Literals(["box", "prism", "pyramid", "cylinder", "cone", "sphere"]),
		labels: opt(strings),
		across: opt(Schema.Boolean),
		size: opt(numbers),
		cubes: opt(Schema.Boolean),
	}),
	Schema.Struct({
		kind: Schema.Literal("net"),
		as: Schema.Literals(["box", "prism", "pyramid"]),
		labels: opt(strings),
		size: opt(numbers),
	}),
	Schema.Struct({ kind: Schema.Literal("protractor"), rays: numbers }),
] as const

export function solidProblem(m: SolidFigure): string | undefined {
	if (m.kind === "protractor")
		return m.rays.length !== 2 || m.rays.some((r) => r < 0 || r > 180) || m.rays[0] === m.rays[1]
			? "rays is two different readings from 0 to 180"
			: undefined
	const parts: readonly string[] = m.kind === "solid" ? SOLID_LABELS[m.as] : NET_LABELS[m.as]
	if (m.labels && m.labels.length !== parts.length)
		return `labels of a ${m.as} are: ${parts.join(", ")}`
	if (long(m.labels ?? [], 10)) return "a label takes 10 letters or fewer"
	if (m.size) {
		if (m.as !== "box") return "only a box takes a size"
		if (m.size.length !== 3 || m.size.some((n) => !(n > 0)))
			return "size is length, width and height"
		if (Math.max(...m.size) / Math.min(...m.size) > 12) return "the box is too thin to draw"
	}
	if (m.kind === "solid") {
		if (m.across && !["cylinder", "cone", "sphere"].includes(m.as))
			return "only a round solid has a diameter"
		if (m.cubes && !(m.size && m.size.every((n) => Number.isInteger(n) && n <= 8)))
			return "cubes needs a size in whole numbers up to 8"
	}
	return undefined
}

export function solidLabel(m: SolidFigure): string {
	if (m.kind === "protractor")
		return `a protractor on an angle, one side at ${m.rays[0]} and the other at ${m.rays[1]} on the outer scale, ${180 - m.rays[0]!} and ${180 - m.rays[1]!} on the inner scale`
	const parts: readonly string[] = m.kind === "solid" ? SOLID_LABELS[m.as] : NET_LABELS[m.as]
	const name = { prism: "triangular prism", pyramid: "square pyramid" }[m.as as string] ?? m.as
	const across = m.kind === "solid" && m.across
	const said = (m.labels ?? []).flatMap((label, i) =>
		label ? [`${across && i === 0 ? "diameter" : parts[i]} ${label}`] : [],
	)
	const cubes =
		m.kind === "solid" && m.cubes && m.size
			? `built from cubes, ${m.size[0]} long, ${m.size[1]} wide and ${m.size[2]} high`
			: ""
	return [m.kind === "net" ? `the net of a ${name}` : `a ${name}`, cubes, ...said]
		.filter(Boolean)
		.join(", ")
}

export function solidArt(m: SolidFigure): Drawing {
	const prims: Prim[] = []
	const texts: Text[] = []
	const write = (text: string | undefined, x: number, y: number, size = 11) => {
		if (text) texts.push({ x: n2(x), y: n2(y), size, text })
	}
	/** Beside a spot, so the words begin (or end) there. */
	const right = (text: string | undefined, x: number, y: number) =>
		write(text, x + wide(text ?? "", 11) / 2, y)
	const left = (text: string | undefined, x: number, y: number) =>
		write(text, x - wide(text ?? "", 11) / 2, y)
	if (m.kind === "protractor") {
		const [w, h, cx, cy, r] = [240, 138, 120, 122, 106]
		const at = (outer: number, far: number) => {
			const a = ((180 - outer) * Math.PI) / 180
			return [n2(cx + Math.cos(a) * far), n2(cy - Math.sin(a) * far)] as const
		}
		prims.push(path(`M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy} Z`, "white", 2))
		for (let v = 0; v <= 180; v += 5)
			prims.push(line(...at(v, r), ...at(v, v % 10 === 0 ? r - 7 : r - 4), 1))
		for (const v of m.rays)
			prims.push(
				line(cx, cy, ...at(v, 66), 3, "blue"),
				line(...at(v, 66), ...at(v, r + 9), 1.2, "blue"),
			)
		for (let v = 0; v <= 180; v += 10) {
			// 0 and 180 stand on the bottom edge, so they are lifted off it.
			const lift = v === 0 || v === 180 ? 5 : 0
			const [x, y] = at(v, r - 14)
			write(String(v), x, y - lift, 7.5)
			const [ix, iy] = at(v, r - 29)
			write(String(180 - v), ix, iy - lift, 6.5)
		}
		prims.push(dot(cx, cy, 3, "ink"))
		return { w, h, prims, texts }
	}
	const [a, b, c] = m.labels ?? []
	/** Room added on the left for a long label there, which has `room` already. */
	const more = (label: string | undefined, room: number) =>
		Math.max(0, wide(label ?? "", 11) + 4 - room)
	/** The drawing, wide enough for the labels on its right. */
	const drawn = (w: number, h: number): Drawing => ({
		w: n2(Math.max(w, ...texts.map((t) => t.x + wide(t.text, t.size) / 2 + 4))),
		h,
		prims,
		texts,
	})
	if (m.kind === "net") {
		const w = 240
		if (m.as === "box") {
			const [l, d, t] = (m.size ?? [4, 2, 3]) as [number, number, number]
			const u = Math.min(200 / (2 * (l + d)), 132 / (t + 2 * d))
			const [L, D, T] = [l * u, d * u, t * u]
			const [x, y] = [34 + more(c, 28) + (200 - 2 * (L + D)) / 2, 16 + D]
			prims.push(
				box(x, y, D, T, "yellow"),
				box(x + D, y, L, T, "sky"),
				box(x + D + L, y, D, T, "yellow"),
				box(x + 2 * D + L, y, L, T, "sky"),
				box(x + D, y - D, L, D, "white"),
				box(x + D, y + T, L, D, "white"),
			)
			write(a, x + 2 * D + 1.5 * L, y - 9)
			// Over the narrow face, and never over the edge of the one that folds up beside it.
			if (wide(b ?? "", 11) > D - 6) left(b, x + D - 4, y - 9)
			else write(b, x + D / 2, y - 9)
			left(c, x - 6, y + T / 2)
			return drawn(w + more(c, 28), n2(y + T + D + 6))
		}
		if (m.as === "pyramid") {
			const [s, t, cx, cy] = [58, 46, 120, 82]
			const [x1, x2, y1, y2] = [cx - s / 2, cx + s / 2, cy - s / 2, cy + s / 2]
			prims.push(
				box(x1, y1, s, s, "yellow"),
				path(`M${x1} ${y1} L${cx} ${y1 - t} L${x2} ${y1} Z`, "sky"),
				path(`M${x1} ${y2} L${cx} ${y2 + t} L${x2} ${y2} Z`, "sky"),
				path(`M${x1} ${y1} L${x1 - t} ${cy} L${x1} ${y2} Z`, "sky"),
				path(`M${x2} ${y1} L${x2 + t} ${cy} L${x2} ${y2} Z`, "sky"),
			)
			if (b) {
				prims.push(line(cx, y1, cx, y1 - t, 1.4, "red"))
				right(b, cx + s / 2 + 2, y1 - t / 2)
				prims.push(line(cx + 3, y1 - t / 2, cx + s / 2, y1 - t / 2, 0.8, "red"))
			}
			write(a, cx, y2 - 9)
			return drawn(w, 164)
		}
		const [base, side, deep, tall] = [52, 48, 40, 54]
		const middle = 120 + more(c, 40)
		const [x, y] = [middle - base / 2 - side, 50]
		const [m1, m2] = [x + side, x + side + base]
		prims.push(
			box(x, y, side, tall, "sky"),
			box(m1, y, base, tall, "sky"),
			box(m2, y, side, tall, "sky"),
			path(`M${m1} ${y} L${middle} ${y - deep} L${m2} ${y} Z`, "yellow"),
			path(`M${m1} ${y + tall} L${middle} ${y + tall + deep} L${m2} ${y + tall} Z`, "yellow"),
		)
		write(a, middle, y + 10)
		if (b) {
			prims.push(line(middle, y, middle, y - deep, 1.4, "red"))
			prims.push(line(middle + 3, y - deep / 2, m2, y - deep / 2, 0.8, "red"))
			right(b, m2 + 3, y - deep / 2)
		}
		left(c, x - 6, y + tall / 2)
		return drawn(w + more(c, 40), 150)
	}
	const [w, h] = [230, 156]
	switch (m.as) {
		case "box": {
			const [l, d, t] = (m.size ?? [4, 3, 3]) as [number, number, number]
			// Depth goes up and to the right, shorter than it is, the way a child sees a box.
			const [gx, gy] = [0.46, 0.36]
			const u = Math.min(140 / (l + gx * d), 118 / (t + gy * d))
			const [L, T, dx, dy] = [l * u, t * u, gx * d * u, gy * d * u]
			const x = 44 + more(c, 37) + (140 - L - dx) / 2
			const y = 10 + (118 - T - dy) / 2 + dy
			const face = (
				points: readonly (readonly [number, number])[],
				fill: "sky" | "white" | "yellow",
			) => path(`M${points.map(([px, py]) => `${n2(px)} ${n2(py)}`).join(" L")} Z`, fill, 2.2)
			prims.push(
				box(x, y, L, T, "sky", 2.2),
				face(
					[
						[x, y],
						[x + dx, y - dy],
						[x + L + dx, y - dy],
						[x + L, y],
					],
					"white",
				),
				face(
					[
						[x + L, y],
						[x + L + dx, y - dy],
						[x + L + dx, y - dy + T],
						[x + L, y + T],
					],
					"yellow",
				),
			)
			if (m.kind === "solid" && m.cubes) {
				for (let i = 1; i < l; i++) {
					const at = x + i * u
					prims.push(line(at, y, at, y + T, 1.3), line(at, y, at + dx, y - dy, 1.3))
				}
				for (let i = 1; i < t; i++) {
					const at = y + i * u
					prims.push(line(x, at, x + L, at, 1.3), line(x + L, at, x + L + dx, at - dy, 1.3))
				}
				for (let i = 1; i < d; i++) {
					const [px, py] = [(dx * i) / d, (dy * i) / d]
					prims.push(
						line(x + px, y - py, x + L + px, y - py, 1.3),
						line(x + L + px, y - py, x + L + px, y - py + T, 1.3),
					)
				}
			}
			write(a, x + L / 2, y + T + 12)
			right(b, x + L + dx / 2 + 6, y + T - dy / 2 + 7)
			left(c, x - 7, y + T / 2)
			return drawn(w, h)
		}
		case "prism": {
			const [x, y, base, tall, dx, dy] = [46 + more(b, 52), 126, 76, 62, 84, 40]
			const tip = x + base / 2
			prims.push(
				path(
					`M${tip} ${y - tall} L${tip + dx} ${y - tall - dy} L${x + base + dx} ${y - dy} L${x + base} ${y} Z`,
					"yellow",
					2.2,
				),
				path(`M${x} ${y} L${tip} ${y - tall} L${x + base} ${y} Z`, "sky", 2.2),
			)
			write(a, tip, y + 12)
			if (b) {
				prims.push(line(tip, y, tip, y - tall, 1.4, "red"))
				prims.push(path(`M${tip} ${y - 7} l7 0 l0 7`, "none", 1.2))
				left(b, x + 6, y - tall / 2)
				prims.push(line(x + 9, y - tall / 2, tip - 2, y - tall / 2, 0.8, "red"))
			}
			right(c, x + base + dx / 2 + 7, y - dy / 2 + 7)
			return drawn(w, h)
		}
		case "pyramid": {
			const [x, y, s, dx, dy] = [46 + more(b, 54), 128, 96, 40, 28]
			const [ax, ay] = [x + (s + dx) / 2, 14]
			const [mx, my] = [ax, y - dy / 2]
			prims.push(
				path(`M${x} ${y} L${x + dx} ${y - dy} L${x + s + dx} ${y - dy}`, "none", 0.9),
				line(x + dx, y - dy, ax, ay, 0.9),
				path(`M${x + s} ${y} L${x + s + dx} ${y - dy} L${ax} ${ay} Z`, "yellow", 2.2),
				path(`M${x} ${y} L${x + s} ${y} L${ax} ${ay} Z`, "sky", 2.2),
			)
			write(a, x + s / 2, y + 12)
			if (b) {
				prims.push(line(mx, my, ax, ay, 1.6, "red"), dot(mx, my, 2, "red", 0.8))
				left(b, x + 8, (my + ay) / 2 - 8)
				prims.push(line(x + 11, (my + ay) / 2 - 8, mx - 2, (my + ay) / 2 - 8, 0.8, "red"))
			}
			if (c) {
				const [ex, ey] = [x + s + dx / 2, y - dy / 2]
				prims.push(line(ex, ey, ax, ay, 1.6, "blue"))
				right(c, (ex + ax) / 2 + 18, (ey + ay) / 2 - 4)
				prims.push(
					line(
						(ex + ax) / 2 + 2,
						(ey + ay) / 2 - 4,
						(ex + ax) / 2 + 15,
						(ey + ay) / 2 - 4,
						0.8,
						"blue",
					),
				)
			}
			return drawn(w, h)
		}
		case "cylinder": {
			const [cx, top, base, rx, ry] = [112, 32, 126, 50, 15]
			prims.push(
				path(
					`M${cx - rx} ${top} L${cx - rx} ${base} A${rx} ${ry} 0 0 0 ${cx + rx} ${base} L${cx + rx} ${top} Z`,
					"sky",
					2.2,
				),
				{ t: "ellipse", cx, cy: top, rx, ry, fill: "white", sw: 2.2 },
			)
			if (a) {
				prims.push(line(m.across ? cx - rx : cx, top, cx + rx, top, 1.6, "red"))
				prims.push(dot(cx, top, 2, "red", 0.8))
				write(a, m.across ? cx : cx + rx / 2, top - 24)
				prims.push(
					line(
						m.across ? cx : cx + rx / 2,
						top - 16,
						m.across ? cx : cx + rx / 2,
						top - 2,
						0.8,
						"red",
					),
				)
			}
			right(b, cx + rx + 8, (top + base) / 2)
			return drawn(w, h)
		}
		case "cone": {
			const [cx, top, base, rx, ry] = [112 + more(b, 62), 12, 124, 54, 15]
			prims.push(
				path(
					`M${cx} ${top} L${cx - rx} ${base} A${rx} ${ry} 0 0 0 ${cx + rx} ${base} Z`,
					"sky",
					2.2,
				),
				path(`M${cx - rx} ${base} A${rx} ${ry} 0 0 1 ${cx + rx} ${base}`, "none", 0.9),
			)
			if (a) {
				prims.push(line(m.across ? cx - rx : cx, base, cx + rx, base, 1.6, "red"))
				write(a, m.across ? cx : cx + rx / 2, base + 25)
				prims.push(
					line(
						m.across ? cx : cx + rx / 2,
						base + 2,
						m.across ? cx : cx + rx / 2,
						base + 17,
						0.8,
						"red",
					),
				)
			}
			if (b) {
				prims.push(
					line(cx, top, cx, base, 1.6, "red"),
					path(`M${cx - 7} ${base} l0 -7 l7 0`, "none", 1.2),
				)
				left(b, cx - rx + 4, 62)
				prims.push(line(cx - rx + 7, 62, cx - 2, 62, 0.8, "red"))
			}
			right(c, cx + rx / 2 + 9, 62)
			prims.push(dot(cx, base, 2, "red", 0.8))
			return drawn(w, h)
		}
		case "sphere": {
			const [cx, cy, r] = [112, 78, 62]
			prims.push(
				dot(cx, cy, r, "sky", 2.2),
				path(`M${cx - r} ${cy} A${r} 17 0 0 0 ${cx + r} ${cy}`, "none", 1.6),
				path(`M${cx - r} ${cy} A${r} 17 0 0 1 ${cx + r} ${cy}`, "none", 0.7),
			)
			if (a) {
				prims.push(line(m.across ? cx - r : cx, cy, cx + r, cy, 1.8, "red"))
				const mid = m.across ? cx : cx + r / 2
				write(a, mid, cy - 30)
				prims.push(line(mid, cy - 22, mid, cy - 2, 0.8, "red"))
			}
			prims.push(dot(cx, cy, 2.4, "red", 0.8))
			return drawn(w, h)
		}
	}
}
