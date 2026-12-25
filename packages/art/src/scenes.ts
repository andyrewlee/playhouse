/**
 * Scene pictures: compound picture keys such as "plate-3-apples", "cars-2-plus-1", "bear-under-block"
 * or "book-front-cover", drawn by composing single pictures. Every scene is a 100 x 100 Prim list,
 * like any other picture, so the app and the printables draw it the same way.
 *
 * The single pictures come from a lookup the caller passes (the app passes the full PICTURES map), so
 * scenes pick up new pictures as they are added. A part the lookup doesn't have is drawn as a plain
 * coloured circle, so a count picture still shows the right number of things.
 */
import type { Paint } from "./paint"
import { C, E, L, P, eye, type Prim } from "./prims"

export type PictureLookup = (name: string) => Prim[] | null

// ------------------------------------------------------------------ transforms

/** A transform p -> (p.x * sx + dx, p.y * sy + dy). Negative sx or sy mirrors. */
interface Xf {
	sx: number
	sy: number
	dx: number
	dy: number
}

const r2 = (n: number): number => Math.round(n * 100) / 100
const TOKEN = /[MLHVCSQTAZmlhvcsqtaz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g
const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }

/**
 * Transform SVG path data. Handles M L H V C S Q T A Z, absolute or relative, with implicit repeats;
 * the result is all absolute. Arc radii scale too, and a mirror flips the arc's sweep.
 */
export function transformPath(d: string, xf: Xf): string {
	const toks = d.match(TOKEN) ?? []
	const out: string[] = []
	const X = (x: number) => r2(x * xf.sx + xf.dx)
	const Y = (y: number) => r2(y * xf.sy + xf.dy)
	const mirror = xf.sx * xf.sy < 0
	let i = 0
	let cmd = ""
	let cx = 0
	let cy = 0
	let sx0 = 0
	let sy0 = 0
	while (i < toks.length) {
		const t = toks[i]!
		if (/[a-zA-Z]/.test(t)) {
			cmd = t
			i++
			if (cmd === "Z" || cmd === "z") {
				out.push("Z")
				cx = sx0
				cy = sy0
				continue
			}
		} else if (!cmd) {
			i++
			continue
		}
		const up = cmd.toUpperCase()
		const rel = cmd !== up
		const n = ARGS[up] ?? 0
		if (n === 0) {
			i++
			continue
		}
		const a = toks.slice(i, i + n).map(Number)
		if (a.length < n || a.some((v) => Number.isNaN(v))) break
		i += n
		const ax = (v: number) => (rel ? cx + v : v)
		const ay = (v: number) => (rel ? cy + v : v)
		switch (up) {
			case "M": {
				cx = ax(a[0]!)
				cy = ay(a[1]!)
				sx0 = cx
				sy0 = cy
				out.push(`M${X(cx)} ${Y(cy)}`)
				// Further pairs after M are lines.
				cmd = rel ? "l" : "L"
				break
			}
			case "L":
			case "T": {
				cx = ax(a[0]!)
				cy = ay(a[1]!)
				out.push(`${up}${X(cx)} ${Y(cy)}`)
				break
			}
			case "H": {
				cx = rel ? cx + a[0]! : a[0]!
				out.push(`L${X(cx)} ${Y(cy)}`)
				break
			}
			case "V": {
				cy = rel ? cy + a[0]! : a[0]!
				out.push(`L${X(cx)} ${Y(cy)}`)
				break
			}
			case "C": {
				const pts = [ax(a[0]!), ay(a[1]!), ax(a[2]!), ay(a[3]!), ax(a[4]!), ay(a[5]!)]
				out.push(
					`C${X(pts[0]!)} ${Y(pts[1]!)} ${X(pts[2]!)} ${Y(pts[3]!)} ${X(pts[4]!)} ${Y(pts[5]!)}`,
				)
				cx = pts[4]!
				cy = pts[5]!
				break
			}
			case "S":
			case "Q": {
				const pts = [ax(a[0]!), ay(a[1]!), ax(a[2]!), ay(a[3]!)]
				out.push(`${up}${X(pts[0]!)} ${Y(pts[1]!)} ${X(pts[2]!)} ${Y(pts[3]!)}`)
				cx = pts[2]!
				cy = pts[3]!
				break
			}
			case "A": {
				const ex = ax(a[5]!)
				const ey = ay(a[6]!)
				const rot = mirror ? -a[2]! : a[2]!
				const sweep = mirror ? 1 - a[4]! : a[4]!
				out.push(
					`A${r2(a[0]! * Math.abs(xf.sx))} ${r2(a[1]! * Math.abs(xf.sy))} ${rot} ${a[3]} ${sweep} ${X(ex)} ${Y(ey)}`,
				)
				cx = ex
				cy = ey
				break
			}
		}
	}
	return out.join(" ")
}

/** Stroke widths shrink more gently than shapes, so small copies keep a readable outline. */
const strokeScale = (k: number): number => (k >= 1 ? k : Math.sqrt(k))

function transform(prims: Prim[], xf: Xf): Prim[] {
	const k = Math.sqrt(Math.abs(xf.sx * xf.sy))
	const sw = (w: number | undefined) => r2((w ?? 3) * strokeScale(k))
	const ax = Math.abs(xf.sx)
	const ay = Math.abs(xf.sy)
	return prims.map((p): Prim => {
		switch (p.t) {
			case "circle":
				if (ax === ay)
					return {
						...p,
						cx: r2(p.cx * xf.sx + xf.dx),
						cy: r2(p.cy * xf.sy + xf.dy),
						r: r2(p.r * ax),
						sw: sw(p.sw),
					}
				return {
					t: "ellipse",
					cx: r2(p.cx * xf.sx + xf.dx),
					cy: r2(p.cy * xf.sy + xf.dy),
					rx: r2(p.r * ax),
					ry: r2(p.r * ay),
					fill: p.fill,
					stroke: p.stroke,
					sw: sw(p.sw),
				}
			case "ellipse":
				return {
					...p,
					cx: r2(p.cx * xf.sx + xf.dx),
					cy: r2(p.cy * xf.sy + xf.dy),
					rx: r2(p.rx * ax),
					ry: r2(p.ry * ay),
					sw: sw(p.sw),
				}
			case "line":
				return {
					...p,
					x1: r2(p.x1 * xf.sx + xf.dx),
					y1: r2(p.y1 * xf.sy + xf.dy),
					x2: r2(p.x2 * xf.sx + xf.dx),
					y2: r2(p.y2 * xf.sy + xf.dy),
					sw: sw(p.sw),
				}
			case "path":
				return { ...p, d: transformPath(p.d, xf), sw: sw(p.sw) }
		}
	})
}

/**
 * Place a 100 x 100 picture with its centre at (x, y), scaled by `scale`. Stroke widths scale by the
 * square root of a shrink, so small copies keep a visible outline.
 */
export function place(prims: Prim[], x: number, y: number, scale: number): Prim[] {
	return transform(prims, { sx: scale, sy: scale, dx: x - 50 * scale, dy: y - 50 * scale })
}

/** Turn a 100 x 100 picture upside down (a half turn about its centre). */
export function halfTurn(prims: Prim[]): Prim[] {
	return transform(prims, { sx: -1, sy: -1, dx: 100, dy: 100 })
}

// ------------------------------------------------------------------ bounds and fitting

interface Box {
	x: number
	y: number
	w: number
	h: number
}

/** Rough bounds of a picture (path control points count, so curves may overshoot a little). */
export function bounds(prims: Prim[]): Box {
	let x0 = Infinity
	let y0 = Infinity
	let x1 = -Infinity
	let y1 = -Infinity
	const add = (x: number, y: number) => {
		x0 = Math.min(x0, x)
		y0 = Math.min(y0, y)
		x1 = Math.max(x1, x)
		y1 = Math.max(y1, y)
	}
	for (const p of prims) {
		if (p.t === "circle") {
			add(p.cx - p.r, p.cy - p.r)
			add(p.cx + p.r, p.cy + p.r)
		} else if (p.t === "ellipse") {
			add(p.cx - p.rx, p.cy - p.ry)
			add(p.cx + p.rx, p.cy + p.ry)
		} else if (p.t === "line") {
			add(p.x1, p.y1)
			add(p.x2, p.y2)
		} else {
			// Absolute coordinates are enough here: every picture path is absolute.
			const toks = p.d.match(TOKEN) ?? []
			let cmd = ""
			let nums: number[] = []
			const flush = () => {
				const up = cmd.toUpperCase()
				if (up === "A") {
					for (let j = 0; j + 6 < nums.length + 1; j += 7) {
						const rx = nums[j] ?? 0
						const ry = nums[j + 1] ?? 0
						const ex = nums[j + 5] ?? 0
						const ey = nums[j + 6] ?? 0
						add(ex, ey)
						// An arc can bulge up to its radius past its end point.
						add(ex - rx, ey - ry)
						add(ex + rx, ey + ry)
					}
				} else if (up === "H") for (const n of nums) add(n, y0 === Infinity ? 0 : y0)
				else if (up === "V") for (const n of nums) add(x0 === Infinity ? 0 : x0, n)
				else for (let j = 0; j + 1 < nums.length; j += 2) add(nums[j]!, nums[j + 1]!)
				nums = []
			}
			for (const t of toks) {
				if (/[a-zA-Z]/.test(t)) {
					flush()
					cmd = t
				} else nums.push(Number(t))
			}
			flush()
		}
	}
	if (x0 === Infinity) return { x: 0, y: 0, w: 100, h: 100 }
	return { x: x0, y: y0, w: Math.max(x1 - x0, 1), h: Math.max(y1 - y0, 1) }
}

/** Arcs overshoot in bounds(); keep the overshoot inside the picture's own box. */
function clampBox(b: Box): Box {
	const x = Math.max(b.x, 0)
	const y = Math.max(b.y, 0)
	return { x, y, w: Math.min(b.x + b.w, 100) - x, h: Math.min(b.y + b.h, 100) - y }
}

/** Scale and move a picture so its drawn part fills `box`, centred, or standing on the box's bottom. */
function fitInto(prims: Prim[], box: Box, align: "center" | "bottom" = "center"): Prim[] {
	const b = clampBox(bounds(prims))
	const s = Math.min(box.w / b.w, box.h / b.h)
	const tx = box.x + box.w / 2 - (b.x + b.w / 2) * s
	const ty =
		align === "bottom" ? box.y + box.h - (b.y + b.h) * s : box.y + box.h / 2 - (b.y + b.h / 2) * s
	return transform(prims, { sx: s, sy: s, dx: tx, dy: ty })
}

const topOf = (prims: Prim[]): number => clampBox(bounds(prims)).y

/**
 * Cells for n things in a box: rows as even as possible (the middle row of 5 holds 1, like a die),
 * choosing the row count that gives the biggest cells.
 */
function grid(n: number, box: Box, maxRows = n): Box[] {
	if (n <= 0) return []
	let best: { size: number; rows: number[] } = { size: 0, rows: [n] }
	for (let r = 1; r <= Math.min(n, maxRows); r++) {
		const base = Math.floor(n / r)
		const rows = Array.from({ length: r }, () => base)
		let extra = n - base * r
		for (let k = 0; extra > 0; k++, extra--) {
			const idx = k % 2 === 0 ? Math.floor(k / 2) : r - 1 - Math.floor(k / 2)
			rows[idx] = rows[idx]! + 1
		}
		const cols = Math.max(...rows)
		const size = Math.min(box.w / cols, box.h / r)
		if (size > best.size + 0.01) best = { size, rows }
	}
	const { size, rows } = best
	const top = box.y + (box.h - size * rows.length) / 2
	const cells: Box[] = []
	rows.forEach((count, ri) => {
		const left = box.x + (box.w - size * count) / 2
		for (let c = 0; c < count; c++)
			cells.push({ x: left + c * size, y: top + ri * size, w: size, h: size })
	})
	return cells
}

const pad = (b: Box, f: number): Box => ({
	x: b.x + (b.w * (1 - f)) / 2,
	y: b.y + (b.h * (1 - f)) / 2,
	w: b.w * f,
	h: b.h * f,
})

// ------------------------------------------------------------------ parts

const PLACEHOLDER_PAINT: Record<string, Paint> = {
	apple: "red",
	banana: "yellow",
	bear: "brown",
	bell: "yellow",
	block: "red",
	boat: "blue",
	bunny: "white",
	bus: "yellow",
	car: "red",
	carrot: "orange",
	chair: "brown",
	cookie: "tan",
	cow: "white",
	cupcake: "pink",
	dog: "tan",
	drum: "red",
	duck: "yellow",
	flower: "pink",
	ladybug: "red",
	leaf: "green",
	rock: "gray",
	star: "yellow",
	turtle: "green",
	umbrella: "purple",
}
const SPARE: Paint[] = ["red", "blue", "green", "orange", "purple", "pink", "yellow", "sky"]

/** A plain coloured circle, standing in for a picture that isn't drawn yet. */
export function placeholder(name: string): Prim[] {
	let h = 0
	for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
	const fill = PLACEHOLDER_PAINT[name] ?? SPARE[h % SPARE.length]!
	return [C(50, 50, 36, fill), C(38, 38, 7, "white", 0.5)]
}

/** Other picture names worth trying for a part. */
const ALIASES: Record<string, string[]> = {
	bear: ["teddy"],
	bunny: ["rabbit"],
	cupcake: ["muffin", "cake"],
	cookie: ["biscuit"],
	boat: ["sailboat", "ship"],
	rock: ["stone"],
	block: ["cube"],
}

/** Drawn here when the lookup has nothing better: parts whose shape the scene's meaning needs. */
const BUILT_IN: Record<string, Prim[]> = {
	block: [
		P("M18 40 L62 40 L62 88 L18 88 Z", "red"),
		P("M18 40 L36 24 L80 24 L62 40 Z", "pink"),
		P("M62 40 L80 24 L80 72 L62 88 Z", "red"),
	],
	bell: [
		C(50, 14, 5, "yellow"),
		P("M50 18 Q26 18 26 50 Q26 64 18 72 L82 72 Q74 64 74 50 Q74 18 50 18 Z", "yellow"),
		C(50, 78, 7, "orange"),
	],
	girl: [
		E(50, 28, 19, 20, "brown"),
		C(50, 31, 14, "tan"),
		eye(45, 30, 2),
		eye(55, 30, 2),
		P("M45 36 Q50 40 55 36", "none", 2),
		L(40, 54, 24, 66, "tan", 4),
		L(60, 54, 76, 66, "tan", 4),
		L(44, 78, 42, 94, "tan", 4),
		L(56, 78, 58, 94, "tan", 4),
		P("M50 45 L30 80 L70 80 Z", "pink"),
	],
}

function singularCandidates(word: string): string[] {
	const out = [word]
	if (word.endsWith("ies")) out.push(`${word.slice(0, -3)}y`)
	if (word.endsWith("es")) out.push(word.slice(0, -2))
	if (word.endsWith("s") && !word.endsWith("ss")) out.push(word.slice(0, -1))
	return out
}

/** The singular of a key word, for labels: "apples" -> "apple", "bus" stays "bus". */
const IE_WORDS = new Set([
	"cookie",
	"pie",
	"tie",
	"brownie",
	"movie",
	"smoothie",
	"veggie",
	"birdie",
	"doggie",
	"magpie",
])

function singular(word: string): string {
	if (/(ss|us)$/.test(word)) return word
	if (word.endsWith("ies"))
		return IE_WORDS.has(word.slice(0, -1)) ? word.slice(0, -1) : `${word.slice(0, -3)}y`
	if (/(ches|shes|xes|sses|buses|puses)$/.test(word)) return word.slice(0, -2)
	if (word.endsWith("s")) return word.slice(0, -1)
	return word
}

function plural(word: string): string {
	if (/(s|x|ch|sh)$/.test(word)) return `${word}es`
	if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`
	return `${word}s`
}

const SPOKEN: Record<string, string> = { teddy: "teddy bear" }
const say = (thing: string): string => SPOKEN[thing] ?? thing.replace(/-/g, " ")
const count = (n: number, thing: string): string =>
	`${n} ${n === 1 ? say(thing) : plural(say(thing))}`

/** A part by name: the lookup (trying singulars and aliases), then a built-in drawing, then a circle. */
function part(name: string, lookup: PictureLookup): Prim[] {
	for (const cand of singularCandidates(name)) {
		for (const n of [cand, ...(ALIASES[cand] ?? [])]) {
			const found = lookup(n)
			if (found && found.length) return found
		}
		const built = BUILT_IN[cand]
		if (built) return built
	}
	return placeholder(singular(name))
}

// ------------------------------------------------------------------ stroke lettering

/** Simple stroke capitals and digits, 10 units tall, drawn from the top where children start. */
const GLYPHS: Record<string, { d: string; w: number }> = {
	A: { d: "M3.5 0 L0 10 M3.5 0 L7 10 M1.3 6.4 L5.7 6.4", w: 7 },
	B: {
		d: "M0 0 L0 10 M0 0 L3.6 0 Q6 0 6 2.4 Q6 4.8 3.6 4.8 L0 4.8 M3.6 4.8 Q6.6 4.8 6.6 7.4 Q6.6 10 3.8 10 L0 10",
		w: 6.6,
	},
	C: { d: "M6.4 1.6 Q5 0 3.6 0 Q0 0 0 5 Q0 10 3.6 10 Q5 10 6.4 8.4", w: 6.4 },
	D: { d: "M0 0 L0 10 L2.8 10 Q6.6 10 6.6 5 Q6.6 0 2.8 0 Z", w: 6.6 },
	E: { d: "M6 0 L0 0 L0 10 L6 10 M0 5 L4.8 5", w: 6 },
	F: { d: "M6 0 L0 0 L0 10 M0 5 L4.8 5", w: 6 },
	G: { d: "M6.4 1.6 Q5 0 3.6 0 Q0 0 0 5 Q0 10 3.6 10 Q6.6 10 6.6 6 L3.8 6", w: 6.6 },
	H: { d: "M0 0 L0 10 M6.4 0 L6.4 10 M0 5 L6.4 5", w: 6.4 },
	I: { d: "M2.4 0 L2.4 10 M0 0 L4.8 0 M0 10 L4.8 10", w: 4.8 },
	J: { d: "M5 0 L5 7 Q5 10 2.5 10 Q0 10 0 7.6", w: 5 },
	K: { d: "M0 0 L0 10 M6 0 L0 6.2 M2 4.4 L6.4 10", w: 6.4 },
	L: { d: "M0 0 L0 10 L5.6 10", w: 5.6 },
	M: { d: "M0 10 L0 0 L4 7 L8 0 L8 10", w: 8 },
	N: { d: "M0 10 L0 0 L6.4 10 L6.4 0", w: 6.4 },
	O: { d: "M3.6 0 A3.6 5 0 0 0 3.6 10 A3.6 5 0 0 0 3.6 0 Z", w: 7.2 },
	P: { d: "M0 10 L0 0 L3.6 0 Q6.4 0 6.4 2.8 Q6.4 5.6 3.6 5.6 L0 5.6", w: 6.4 },
	Q: { d: "M3.6 0 A3.6 5 0 0 0 3.6 10 A3.6 5 0 0 0 3.6 0 Z M4.4 7 L7.4 10.4", w: 7.4 },
	R: { d: "M0 10 L0 0 L3.6 0 Q6.4 0 6.4 2.8 Q6.4 5.6 3.6 5.6 L0 5.6 M3.2 5.6 L6.6 10", w: 6.6 },
	S: {
		d: "M6 1.4 Q4.8 0 3.2 0 Q0.4 0 0.4 2.6 Q0.4 4.6 3.2 5 Q6.2 5.4 6.2 7.6 Q6.2 10 3.2 10 Q1.2 10 0 8.6",
		w: 6.2,
	},
	T: { d: "M0 0 L7 0 M3.5 0 L3.5 10", w: 7 },
	U: { d: "M0 0 L0 6.6 Q0 10 3.2 10 Q6.4 10 6.4 6.6 L6.4 0", w: 6.4 },
	V: { d: "M0 0 L3.4 10 L6.8 0", w: 6.8 },
	W: { d: "M0 0 L2 10 L4.4 3 L6.8 10 L8.8 0", w: 8.8 },
	X: { d: "M0 0 L6.4 10 M6.4 0 L0 10", w: 6.4 },
	Y: { d: "M0 0 L3.4 5 L6.8 0 M3.4 5 L3.4 10", w: 6.8 },
	Z: { d: "M0 0 L6.4 0 L0 10 L6.4 10", w: 6.4 },
	"0": { d: "M3 0 A3 5 0 0 0 3 10 A3 5 0 0 0 3 0 Z", w: 6 },
	"1": { d: "M1 2 L3.5 0 L3.5 10 M1 10 L6 10", w: 6 },
	"2": { d: "M0.5 2.5 Q1 0 3 0 Q5.8 0 5.6 2.8 Q5.4 5 0.4 10 L6 10", w: 6 },
	"3": { d: "M0.5 1 Q3 -0.5 5 1 Q6.5 3.5 2.5 4.8 Q6.5 5.5 5.6 8.4 Q4 10.8 0.4 9.2", w: 6 },
	"4": { d: "M4.5 10 L4.5 0 L0 7 L6 7", w: 6 },
	"5": { d: "M5.6 0 L1 0 L0.6 4.4 Q4 3 5.6 5.6 Q6.6 9 3.4 10 Q1.4 10.4 0.2 9", w: 6 },
	"6": { d: "M5 0.6 Q1 0 0.4 5.6 Q0 10 3 10 Q6 10 6 7 Q6 4.4 3.2 4.4 Q0.6 4.4 0.4 6.6", w: 6 },
	"7": { d: "M0 0 L6 0 L2 10", w: 6 },
	"8": {
		d: "M3 4.6 A2.4 2.3 0 0 1 3 0 A2.4 2.3 0 0 1 3 4.6 Z M3 4.6 A2.9 2.7 0 0 0 3 10 A2.9 2.7 0 0 0 3 4.6 Z",
		w: 6,
	},
	"9": {
		d: "M5.6 3.4 Q5.4 5.6 3 5.6 Q0.4 5.6 0.4 2.8 Q0.4 0 3 0 Q5.8 0 5.6 3.6 Q5.4 9 1 10",
		w: 6,
	},
}
const GAP = 2.4
const SPACE = 4.5

function textWidth(s: string, h: number): number {
	let w = 0
	for (const ch of s.toUpperCase())
		w += (ch === " " ? SPACE : (GLYPHS[ch]?.w ?? 6) + GAP) * (h / 10)
	return Math.max(w - GAP * (h / 10), 0)
}

/** Capital letters and digits as ink strokes: top-left at (x, y), cap height h. */
function text(s: string, x: number, y: number, h: number, stroke: Paint = "ink", sw = 2.5): Prim[] {
	const k = h / 10
	const out: Prim[] = []
	let cx = x
	for (const ch of s.toUpperCase()) {
		if (ch === " ") {
			cx += SPACE * k
			continue
		}
		const g = GLYPHS[ch]
		if (g) out.push(P(transformPath(g.d, { sx: k, sy: k, dx: cx, dy: y }), "none", sw, stroke))
		cx += ((g?.w ?? 6) + GAP) * k
	}
	return out
}

/** Text centred on (cx, cy). */
const textAt = (
	s: string,
	cx: number,
	cy: number,
	h: number,
	stroke: Paint = "ink",
	sw = 2.5,
): Prim[] => text(s, cx - textWidth(s, h) / 2, cy - h / 2, h, stroke, sw)

/** Where a glyph's pen starts, for a "start here" dot. */
function glyphStart(ch: string, x: number, y: number, h: number): [number, number] {
	const m = GLYPHS[ch]?.d.match(/^M([-\d.]+) ([-\d.]+)/)
	return m ? [x + Number(m[1]) * (h / 10), y + Number(m[2]) * (h / 10)] : [x, y]
}

/** A rounded rectangle. */
function rr(
	x: number,
	y: number,
	w: number,
	h: number,
	r: number,
	fill: Paint,
	sw?: number,
	stroke?: Paint,
): Prim {
	const d = `M${x + r} ${y} L${x + w - r} ${y} Q${x + w} ${y} ${x + w} ${y + r} L${x + w} ${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} L${x + r} ${y + h} Q${x} ${y + h} ${x} ${y + h - r} L${x} ${y + r} Q${x} ${y} ${x + r} ${y} Z`
	return P(d, fill, sw, stroke)
}

// ------------------------------------------------------------------ scene builders

/** n copies of a thing, in a neat grid. */
function many(
	thing: string,
	n: number,
	lookup: PictureLookup,
	box: Box = { x: 4, y: 4, w: 92, h: 92 },
): Prim[] {
	const pic = part(thing, lookup)
	return grid(n, box).flatMap((cell) => fitInto(pic, pad(cell, 0.86)))
}

/** n things in one row. */
function row(
	things: string[],
	lookup: PictureLookup,
	box: Box = { x: 2, y: 20, w: 96, h: 60 },
): Prim[] {
	const w = box.w / Math.max(things.length, 1)
	return things.flatMap((t, i) =>
		fitInto(part(t, lookup), pad({ x: box.x + i * w, y: box.y, w, h: box.h }, 0.88)),
	)
}

const PLATE: Prim[] = [E(50, 72, 47, 20, "white"), E(50, 70, 33, 12, "white", 2)]

/** A plate holding n things. */
function plate(thing: string, n: number, lookup: PictureLookup): Prim[] {
	if (n === 0) return [...PLATE]
	const pic = part(thing, lookup)
	const cells = grid(n, { x: 10, y: n > 3 ? 18 : 26, w: 80, h: n > 3 ? 58 : 50 }, 2)
	return [...PLATE, ...cells.flatMap((cell) => fitInto(pic, pad(cell, 0.9), "bottom"))]
}

/** A basket holding n things: they sit behind the basket's front, tops showing. */
function basket(thing: string, n: number, lookup: PictureLookup): Prim[] {
	const pic = part(thing, lookup)
	const cells = grid(n, { x: 12, y: 4, w: 76, h: 54 }, 2)
	const lowest = Math.max(...cells.map((c) => c.y + c.h))
	const shift = 66 - lowest
	const items = cells.flatMap((cell) =>
		fitInto(pic, pad({ ...cell, y: cell.y + shift }, 0.92), "bottom"),
	)
	return [
		P("M16 56 C16 6 84 6 84 56", "none", 5, "brown"),
		...items,
		P("M8 54 L92 54 L82 94 L18 94 Z", "tan"),
		L(12, 68, 88, 68, "brown", 2.5),
		L(15, 81, 85, 81, "brown", 2.5),
		L(36, 54, 38, 94, "brown", 2.5),
		L(64, 54, 62, 94, "brown", 2.5),
	]
}

/** Things side by side, standing on one line. */
function sideBySide(a: Prim[], b: Prim[]): Prim[] {
	return [
		...fitInto(a, { x: 4, y: 18, w: 44, h: 64 }, "bottom"),
		...fitInto(b, { x: 52, y: 18, w: 44, h: 64 }, "bottom"),
	]
}

const PLUS: Prim[] = [L(50, 38, 50, 62, "green", 6), L(38, 50, 62, 50, "green", 6)]

/** A group, a plus sign, then a second group. */
function plusScene(thing: string, a: number, b: number, lookup: PictureLookup): Prim[] {
	const pic = part(thing, lookup)
	const left = grid(a, { x: 2, y: 8, w: 36, h: 84 }).flatMap((c) => fitInto(pic, pad(c, 0.9)))
	const right = grid(b, { x: 62, y: 8, w: 36, h: 84 }).flatMap((c) => fitInto(pic, pad(c, 0.9)))
	return [...left, ...PLUS, ...right]
}

const GROUND = L(4, 94, 96, 94, "green", 3)
const FURNITURE = new Set(["chair", "table", "bed", "desk", "bench"])

type Where = "on" | "under" | "in" | "behind" | "in-front" | "next-to"

/** One thing placed relative to another. */
function position(aName: string, where: Where, bName: string, lookup: PictureLookup): Prim[] {
	const a = part(aName, lookup)
	const b = part(bName, lookup)
	switch (where) {
		case "on": {
			const base = fitInto(b, { x: 22, y: 58, w: 56, h: 36 }, "bottom")
			const top = topOf(base)
			return [GROUND, ...base, ...fitInto(a, { x: 28, y: top - 44 + 3, w: 44, h: 44 }, "bottom")]
		}
		case "under": {
			if (FURNITURE.has(bName)) {
				// The furniture stands over the thing beneath it.
				return [
					GROUND,
					...fitInto(b, { x: 8, y: 6, w: 84, h: 88 }, "bottom"),
					...fitInto(a, { x: 32, y: 66, w: 36, h: 28 }, "bottom"),
				]
			}
			const below = fitInto(a, { x: 30, y: 60, w: 40, h: 34 }, "bottom")
			return [
				GROUND,
				...fitInto(b, { x: 24, y: 6, w: 52, h: topOf(below) - 14 }, "bottom"),
				...below,
			]
		}
		case "in": {
			// The thing is drawn first, so the container's front hides its lower half.
			const box = fitInto(b, { x: 18, y: 50, w: 64, h: 44 }, "bottom")
			const top = topOf(box)
			return [GROUND, ...fitInto(a, { x: 30, y: top - 30, w: 40, h: 50 }, "bottom"), ...box]
		}
		case "behind":
			return [
				GROUND,
				...fitInto(a, { x: 38, y: 8, w: 48, h: 52 }),
				...fitInto(b, { x: 14, y: 22, w: 60, h: 72 }, "bottom"),
			]
		case "in-front":
			return [
				GROUND,
				...fitInto(b, { x: 6, y: 6, w: 52, h: 76 }, "bottom"),
				...fitInto(a, { x: 40, y: 40, w: 56, h: 54 }, "bottom"),
			]
		case "next-to":
			return [GROUND, ...sideBySide(a, b)]
	}
}

const GARAGE: Prim[] = [
	P("M6 40 L50 10 L94 40 L94 94 L6 94 Z", "red"),
	P("M18 46 L82 46 L82 94 L18 94 Z", "gray"),
]

/** Four garages; two hold a car, two are empty. */
function garages(lookup: PictureLookup): Prim[] {
	const full = [
		...GARAGE,
		...fitInto(part("car", lookup), { x: 22, y: 56, w: 56, h: 36 }, "bottom"),
	]
	return grid(4, { x: 2, y: 2, w: 96, h: 96 }).flatMap((cell, i) =>
		fitInto(i < 2 ? full : GARAGE, pad(cell, 0.92)),
	)
}

/** A balance: the heavy thing's side is down. */
function scale(heavy: string, light: string, lookup: PictureLookup): Prim[] {
	return [
		P("M50 50 L38 94 L62 94 Z", "gray"),
		L(28, 95, 72, 95, "ink", 4),
		L(16, 62, 2, 88, "ink", 2),
		L(16, 62, 30, 88, "ink", 2),
		L(84, 38, 70, 64, "ink", 2),
		L(84, 38, 98, 64, "ink", 2),
		L(16, 62, 84, 38, "brown", 6),
		C(50, 50, 4, "ink"),
		P("M0 88 L32 88 Q16 100 0 88 Z", "yellow"),
		P("M68 64 L100 64 Q84 76 68 64 Z", "yellow"),
		...fitInto(part(heavy, lookup), { x: 4, y: 66, w: 24, h: 22 }, "bottom"),
		...fitInto(part(light, lookup), { x: 72, y: 44, w: 24, h: 20 }, "bottom"),
	]
}

/** A board-game road, squares 1 to n, with a car at the start. */
function road(n: number, lookup: PictureLookup): Prim[] {
	const half = Math.ceil(n / 2)
	const step = 80 / Math.max(half - 1, 1)
	const spots: [number, number][] = []
	for (let i = 0; i < n; i++) {
		const top = i < half
		const k = top ? i : i - half
		spots.push([top ? 10 + k * step : 90 - k * step, top ? 40 : 80])
	}
	const out: Prim[] = [P("M2 40 L90 40 Q99 40 99 60 Q99 80 90 80 L2 80", "none", 20, "gray")]
	spots.forEach(([x, y], i) => {
		out.push(rr(x - 8, y - 8, 16, 16, 3, i === 0 ? "lightgreen" : "yellow", 2))
		out.push(...textAt(String(i + 1), x, y, 9, "ink", 1.8))
	})
	out.push(...fitInto(part("car", lookup), { x: 2, y: 10, w: 20, h: 20 }, "bottom"))
	return out
}

/** One square of the road game with its number. */
function roadSquare(n: number): Prim[] {
	return [
		P("M0 50 L100 50", "none", 52, "gray"),
		rr(22, 22, 56, 56, 8, "yellow", 3),
		...textAt(String(n), 50, 50, 34, "ink", 5),
	]
}

/** A card with one big letter; a green dot marks where the pen starts. */
function letterCard(letter: string, ink: Paint, startDot: boolean): Prim[] {
	const h = 56
	const w = textWidth(letter, h)
	const x = 50 - w / 2
	const y = 22
	const out: Prim[] = [rr(14, 8, 72, 84, 10, "white", 3), ...text(letter, x, y, h, ink, 7)]
	if (startDot) {
		const [sx, sy] = glyphStart(letter, x, y, h)
		out.push(C(sx, sy, 5, "green", 1.5))
	}
	return out
}

/** A sheet of paper. */
const PAGE: Prim = rr(14, 4, 72, 92, 4, "white", 3)

function openBook(left: Prim[], right: Prim[]): Prim[] {
	return [
		P("M4 20 L48 24 L50 90 L6 84 Z", "blue"),
		P("M96 20 L52 24 L50 90 L94 84 Z", "blue"),
		P("M8 16 Q30 14 50 22 L50 86 Q30 78 8 80 Z", "white"),
		P("M92 16 Q70 14 50 22 L50 86 Q70 78 92 80 Z", "white"),
		...left,
		...right,
	]
}

function bookFront(lookup: PictureLookup): Prim[] {
	return [
		P("M14 8 L84 8 L84 92 L14 92 Z", "blue"),
		P("M14 8 L24 8 L24 92 L14 92 Z", "purple"),
		rr(32, 30, 44, 48, 4, "white", 2.5),
		...fitInto(part("sun", lookup), { x: 36, y: 34, w: 36, h: 40 }),
		...textAt("BOOK", 54, 19, 9, "white", 2.2),
	]
}

function bookBack(): Prim[] {
	return [
		P("M16 8 L86 8 L86 92 L16 92 Z", "blue"),
		P("M76 8 L86 8 L86 92 L76 92 Z", "purple"),
		L(26, 24, 66, 24, "white", 3),
		L(26, 34, 62, 34, "white", 3),
		L(26, 44, 66, 44, "white", 3),
		P("M26 66 L52 66 L52 84 L26 84 Z", "white", 2),
		...[30, 33, 37, 39, 43, 46, 48].map((x) => L(x, 69, x, 81, "ink", 1.2)),
	]
}

function bookUpright(lookup: PictureLookup): Prim[] {
	return openBook(fitInto(part("house", lookup), { x: 12, y: 26, w: 34, h: 46 }), [
		...textAt("MY", 71, 38, 8, "ink", 2),
		...textAt("HOUSE", 71, 54, 7, "ink", 1.8),
	])
}

/** Lines of words on a page, from `y`. */
function lines(rows: string[], x: number, y: number, h: number, gap: number): Prim[] {
	return rows.flatMap((r, i) => text(r, x, y + i * gap, h, "ink", h / 4.5))
}

const SENTENCE = ["THE", "BIG", "DOG"]

/** A line of three words with the first or the last one lit up. */
function readingLine(which: "first" | "last"): Prim[] {
	const h = 10
	const gap = 6
	const widths = SENTENCE.map((w) => textWidth(w, h))
	const total = widths.reduce((sum, w) => sum + w, 0) + gap * (SENTENCE.length - 1)
	let x = 50 - total / 2
	const out: Prim[] = [rr(2, 16, 96, 68, 4, "white", 3)]
	const lit = which === "first" ? 0 : SENTENCE.length - 1
	const words: Prim[] = []
	SENTENCE.forEach((word, i) => {
		if (i === lit) out.push(rr(x - 3, 27, widths[i]! + 6, h + 8, 4, "yellow", 2))
		words.push(...text(word, x, 31, h, "ink", 2.4))
		x += widths[i]! + gap
	})
	out.push(...words, ...lines(["IT CAN RUN", "IT CAN SIT"], 50 - total / 2, 54, 7, 13))
	return out
}

function pointer(x: number, y: number): Prim[] {
	return [
		P(
			`M${x} ${y} L${x + 4} ${y + 8} L${x + 2} ${y + 8} L${x + 2} ${y + 16} L${x - 2} ${y + 16} L${x - 2} ${y + 8} L${x - 4} ${y + 8} Z`,
			"tan",
			2,
		),
	]
}

function arrowRight(x1: number, x2: number, y: number, stroke: Paint = "green"): Prim[] {
	return [
		L(x1, y, x2, y, stroke, 3),
		P(`M${x2 - 5} ${y - 4} L${x2 + 1} ${y} L${x2 - 5} ${y + 4}`, "none", 3, stroke),
	]
}

function bookPage(lookup: PictureLookup): Prim[] {
	return [
		rr(6, 6, 88, 88, 4, "white", 3),
		...fitInto(part("girl", lookup), { x: 16, y: 12, w: 40, h: 50 }, "bottom"),
		...fitInto(part("ball", lookup), { x: 58, y: 40, w: 22, h: 22 }, "bottom"),
		L(12, 63, 88, 63, "green", 2),
		...text("SEE IT GO", 20, 70, 9, "ink", 2),
		...pointer(23, 82),
		...arrowRight(34, 72, 88),
	]
}

function clap(): Prim[] {
	return [
		P("M50 86 L50 34 Q50 20 40 22 Q30 24 30 38 L30 70 Q30 86 50 86 Z", "tan"),
		P("M50 86 L50 34 Q50 20 60 22 Q70 24 70 38 L70 70 Q70 86 50 86 Z", "tan"),
		L(50, 8, 50, 16, "orange", 3),
		L(30, 14, 35, 20, "orange", 3),
		L(70, 14, 65, 20, "orange", 3),
	]
}

function stomp(): Prim[] {
	return [
		P("M34 8 L56 8 L56 58 L82 66 Q90 68 90 78 L90 86 L34 86 Z", "red"),
		L(12, 94, 92, 94, "ink", 3),
		L(18, 70, 26, 70, "orange", 3),
		L(14, 80, 24, 80, "orange", 3),
	]
}

function catFromShapes(): Prim[] {
	return [
		P("M74 66 L84 66 L84 96 L74 96 Z", "orange"),
		E(56, 82, 28, 14, "purple"),
		P("M24 34 L30 6 L46 24 Z", "red"),
		P("M76 34 L70 6 L54 24 Z", "red"),
		C(50, 42, 26, "yellow"),
		eye(41, 38, 3.5),
		eye(59, 38, 3.5),
		P("M45 48 L55 48 L50 55 Z", "pink", 2),
		L(14, 48, 34, 50, "ink", 2),
		L(66, 50, 86, 48, "ink", 2),
	]
}

/** A turtle drawn so the puzzle's four cuts fall between its parts. */
const TURTLE_SPOTS: [number, number][] = [
	[38, 40],
	[62, 40],
	[38, 60],
	[62, 60],
]
function turtleBoard(): Prim[] {
	return [
		P("M0 0 L100 0 L100 100 L0 100 Z", "sky"),
		E(28, 30, 9, 7, "lightgreen"),
		E(72, 30, 9, 7, "lightgreen"),
		E(28, 72, 9, 7, "lightgreen"),
		P("M22 54 L8 60 L22 62 Z", "lightgreen", 2),
		C(86, 40, 9, "lightgreen"),
		eye(89, 38, 1.8),
		E(50, 50, 30, 22, "green"),
		...TURTLE_SPOTS.map(([x, y]) => C(x, y, 4, "lightgreen", 2)),
	]
}
function turtlePiece(): Prim[] {
	return [
		P("M50 50 L100 50 L100 100 L50 100 Z", "sky"),
		E(72, 72, 9, 7, "lightgreen"),
		P("M50 50 L80 50 A30 22 0 0 1 50 72 Z", "green"),
		C(62, 60, 4, "lightgreen", 2),
	]
}
function turtlePuzzle(): Prim[] {
	const s = 0.64
	const board = transform(
		[
			...turtleBoard(),
			P("M50 50 L100 50 L100 100 L50 100 Z", "yellow"),
			L(50, 0, 50, 100, "ink", 2),
			L(0, 50, 100, 50, "ink", 2),
			P("M0 0 L100 0 L100 100 L0 100 Z", "none", 4),
		],
		{ sx: s, sy: s, dx: 2, dy: 2 },
	)
	const piece = transform([...turtlePiece(), P("M50 50 L100 50 L100 100 L50 100 Z", "none", 4)], {
		sx: s,
		sy: s,
		dx: 66 - 50 * s,
		dy: 66 - 50 * s,
	})
	return [
		...board,
		...piece,
		P("M74 62 Q72 52 62 52", "none", 3, "orange"),
		P("M66 48 L61 52 L66 56", "none", 3, "orange"),
	]
}

function rocketOutline(): Prim[] {
	return [
		P("M30 54 L14 80 L30 74 Z", "white"),
		P("M70 54 L86 80 L70 74 Z", "white"),
		P("M50 6 Q74 26 70 74 L30 74 Q26 26 50 6 Z", "white"),
		P("M38 74 L62 74 L58 86 L42 86 Z", "white"),
		C(50, 40, 11, "white", 4),
	]
}

function thumbsDown(lookup: PictureLookup): Prim[] {
	const up = lookup("thumbs-up")
	if (up && up.length) return halfTurn(up)
	return [
		P("M32 4 L72 4 L72 18 L32 18 Z", "blue"),
		P("M28 24 Q28 16 36 16 L70 16 Q78 16 78 24 L78 58 Q78 66 70 66 L36 66 Q28 66 28 58 Z", "tan"),
		L(40, 30, 72, 30, "ink", 2),
		L(40, 42, 72, 42, "ink", 2),
		L(40, 54, 72, 54, "ink", 2),
		P("M36 58 L36 88 Q36 96 44 96 Q52 96 52 88 L52 58 Z", "tan"),
	]
}

function bellRing(lookup: PictureLookup): Prim[] {
	return [
		...fitInto(part("bell", lookup), { x: 22, y: 10, w: 56, h: 80 }),
		P("M16 34 Q8 50 16 66", "none", 3, "orange"),
		P("M8 26 Q-2 50 8 74", "none", 3, "orange"),
		P("M84 34 Q92 50 84 66", "none", 3, "orange"),
		P("M92 26 Q102 50 92 74", "none", 3, "orange"),
	]
}

function bears(lookup: PictureLookup): Prim[] {
	const bear = part("bear", lookup)
	return [
		L(2, 92, 98, 92, "green", 3),
		...fitInto(bear, { x: 2, y: 64, w: 24, h: 28 }, "bottom"),
		rr(28, 30, 40, 66, 6, "yellow", 2),
		...fitInto(bear, { x: 30, y: 46, w: 36, h: 46 }, "bottom"),
		...fitInto(bear, { x: 68, y: 26, w: 30, h: 66 }, "bottom"),
	]
}

/** A line straight down or across, with an arrow showing which way it goes. */
function strokeLine(dir: "down" | "across", arrow: boolean, stroke: Paint): Prim[] {
	if (dir === "down")
		return [
			L(50, 10, 50, 88, stroke, 9),
			...(arrow ? [P("M40 76 L50 92 L60 76", "none", 5, stroke)] : []),
		]
	return [
		L(10, 50, 88, 50, stroke, 9),
		...(arrow ? [P("M76 40 L92 50 L76 60", "none", 5, stroke)] : []),
	]
}

function stopSign(): Prim[] {
	const pts = Array.from({ length: 8 }, (_, i) => {
		const a = Math.PI / 8 + (i * Math.PI) / 4
		return `${r2(50 + Math.cos(a) * 34)} ${r2(40 + Math.sin(a) * 34)}`
	})
	return [
		P("M46 70 L54 70 L54 98 L46 98 Z", "gray"),
		P(`M${pts.join(" L")} Z`, "red"),
		...textAt("STOP", 50, 40, 14, "white", 3.5),
	]
}

// ------------------------------------------------------------------ the key parser

interface Scene {
	draw: (lookup: PictureLookup) => Prim[]
	label: string
}

const NUMBER_WORDS: Record<string, number> = {
	zero: 0,
	one: 1,
	two: 2,
	three: 3,
	four: 4,
	five: 5,
	six: 6,
	seven: 7,
	eight: 8,
	nine: 9,
	ten: 10,
}
const num = (s: string): number | undefined => (/^\d+$/.test(s) ? Number(s) : NUMBER_WORDS[s])
const MAX_COUNT = 20

const SPECIAL: Record<string, Scene> = {
	book: { draw: bookFront, label: "a book" },
	"book-front-cover": { draw: bookFront, label: "the front cover of a book" },
	"book-back-cover": { draw: bookBack, label: "the back cover of a book" },
	"book-upright": { draw: bookUpright, label: "a book the right way up" },
	"book-upside-down": { draw: (l) => halfTurn(bookUpright(l)), label: "a book upside down" },
	"book-page-girl-with-ball": {
		draw: bookPage,
		label: "a book page: a girl with a ball, and words",
	},
	"page-words": {
		draw: () => [PAGE, ...lines(["I SEE A", "BIG RED", "BALL IT", "CAN GO"], 22, 14, 9, 20)],
		label: "a page of words",
	},
	"page-picture": {
		draw: (l) => [PAGE, ...fitInto(part("cat", l), { x: 20, y: 18, w: 60, h: 64 })],
		label: "a page with a picture",
	},
	"page-corner": {
		draw: (l) => [
			...openBook(
				fitInto(part("tree", l), { x: 14, y: 26, w: 30, h: 44 }),
				lines(["I SEE", "A TREE"], 58, 36, 6, 12),
			),
			P("M92 80 L76 78 Q82 70 92 62 Z", "yellow", 3),
		],
		label: "the corner of a page",
	},
	words: { draw: () => [PAGE, ...lines(["I LIKE", "MY DOG"], 22, 28, 11, 28)], label: "words" },
	letter: { draw: () => letterCard("A", "blue", false), label: "a letter" },
	"letter-first": { draw: () => letterCard("A", "red", true), label: "your letter" },
	"letter-first-initial": { draw: () => letterCard("A", "red", false), label: "your letter" },
	"letter-other": { draw: () => letterCard("T", "blue", false), label: "a letter" },
	"letter-other-1": { draw: () => letterCard("M", "blue", false), label: "a letter" },
	"decoy-letter": { draw: () => letterCard("X", "blue", false), label: "a letter" },
	"first-word-left": { draw: () => readingLine("first"), label: "the first word, on the left" },
	"last-word-right": { draw: () => readingLine("last"), label: "the last word, on the right" },
	"print-line": {
		draw: () => [
			rr(2, 30, 96, 32, 6, "white", 3),
			...textAt("I SEE YOU", 50, 46, 11, "ink", 2.6),
			...arrowRight(16, 82, 74),
		],
		label: "a line of words",
	},
	"sign-letters": { draw: stopSign, label: "a sign with letters" },
	"line-down": { draw: () => strokeLine("down", true, "blue"), label: "a line going down" },
	"line-across": { draw: () => strokeLine("across", true, "red"), label: "a line going across" },
	"line-horizontal": { draw: () => strokeLine("across", false, "brown"), label: "a straight line" },
	"body-pattern-clap-stomp": {
		draw: () =>
			[clap(), stomp(), clap(), stomp()].flatMap((pic, i) =>
				fitInto(pic, pad({ x: i * 25, y: 15, w: 25, h: 70 }, 0.92), "bottom"),
			),
		label: "clap, stomp, clap, stomp",
	},
	"cat-from-shapes": { draw: catFromShapes, label: "a cat made of shapes" },
	"turtle-piece-4": { draw: turtlePuzzle, label: "a turtle puzzle with one piece left" },
	"rocket-outline": { draw: rocketOutline, label: "a rocket with a round window" },
	"thumbs-down": { draw: thumbsDown, label: "thumbs down" },
	"bell-ring": { draw: bellRing, label: "a bell ringing" },
	"bear-medium": { draw: bears, label: "a little bear, a middle bear and a big bear" },
	"cars-garages-match": { draw: garages, label: "2 cars in 4 garages" },
	"plate-empty": { draw: () => [...PLATE], label: "an empty plate" },
	"road-1-to-10": { draw: (l) => road(10, l), label: "a road from 1 to 10" },
}

const PREPS: [string, Where, string][] = [
	["-in-front-of-", "in-front", "in front of"],
	["-in-front-", "in-front", "in front of"],
	["-next-to-", "next-to", "next to"],
	["-beside-", "next-to", "next to"],
	["-behind-", "behind", "behind"],
	["-under-", "under", "under"],
	["-on-", "on", "on"],
	["-in-", "in", "in"],
]

function interpret(raw: string): Scene | null {
	const key = raw
		.trim()
		.toLowerCase()
		.replace(/[_\s]+/g, "-")
	const special = SPECIAL[key]
	if (special) return special
	let m: RegExpMatchArray | null

	if ((m = key.match(/^square-(\d+)$/))) {
		const n = Number(m[1])
		return { draw: () => roadSquare(n), label: `square ${n}` }
	}
	if ((m = key.match(/^road-1-to-(\d+)$/))) {
		const n = Math.min(Number(m[1]), 12)
		return { draw: (l) => road(n, l), label: `a road from 1 to ${n}` }
	}
	if ((m = key.match(/^scale-([a-z]+)-([a-z]+)$/))) {
		const [, heavy, light] = m as unknown as [string, string, string]
		return {
			draw: (l) => scale(heavy, light, l),
			label: `a scale: the ${say(heavy)} is heavier than the ${say(light)}`,
		}
	}
	if (
		(m = key.match(/^plates-(\w+)-and-(\w+)(?:-([a-z-]+))?$/)) &&
		num(m[1]!) !== undefined &&
		num(m[2]!) !== undefined
	) {
		const a = num(m[1]!)!
		const b = num(m[2]!)!
		const thing = singular(m[3] ?? "apples")
		return {
			draw: (l) => [
				...place(plate(thing, a, l), 26, 50, 0.48),
				...place(plate(thing, b, l), 74, 50, 0.48),
			],
			label: `two plates: ${count(a, thing)} and ${count(b, thing)}`,
		}
	}
	if ((m = key.match(/^(plate|basket)-(\w+)-([a-z-]+)$/)) && num(m[2]!) !== undefined) {
		const n = Math.min(num(m[2]!)!, MAX_COUNT)
		const thing = singular(m[3]!)
		if (m[1] === "plate")
			return { draw: (l) => plate(thing, n, l), label: `${count(n, thing)} on a plate` }
		return { draw: (l) => basket(thing, n, l), label: `${count(n, thing)} in a basket` }
	}
	if ((m = key.match(/^pattern-([a-z]+)-([a-z]+)-(\d+)$/))) {
		const [, a, b] = m as unknown as [string, string, string]
		const n = Math.min(Number(m[3]), 12)
		const seq = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? a : b))
		return {
			draw: (l) =>
				grid(n, { x: 2, y: 2, w: 96, h: 96 }, 2).flatMap((c, i) =>
					fitInto(part(seq[i]!, l), pad(c, 0.86)),
				),
			label: seq.map(say).join(", "),
		}
	}
	if (
		(m = key.match(/^([a-z-]+?)-(\w+)-plus-(\w+)$/)) &&
		num(m[2]!) !== undefined &&
		num(m[3]!) !== undefined
	) {
		const thing = singular(m[1]!)
		const a = Math.min(num(m[2]!)!, MAX_COUNT)
		const b = Math.min(num(m[3]!)!, MAX_COUNT)
		return {
			draw: (l) => plusScene(thing, a, b, l),
			label: `${count(a, thing)} plus ${count(b, thing)}`,
		}
	}
	if ((m = key.match(/^([a-z-]+?)-(\w+)-line$/)) && num(m[2]!) !== undefined) {
		const thing = singular(m[1]!)
		const n = Math.min(num(m[2]!)!, 12)
		return {
			draw: (l) =>
				row(
					Array.from({ length: n }, () => thing),
					l,
				),
			label: `${count(n, thing)} in a line`,
		}
	}
	// "apples-3": in the lessons, a plate of apples.
	if ((m = key.match(/^apples?-(\w+)$/)) && num(m[1]!) !== undefined) {
		const n = Math.min(num(m[1]!)!, MAX_COUNT)
		return { draw: (l) => plate("apple", n, l), label: `${count(n, "apple")} on a plate` }
	}
	// "boats-4", "umbrella-3", "two-bells", "3-cars"
	if ((m = key.match(/^([a-z][a-z-]*?)-(\d+)$/)) || (m = key.match(/^(\w+)-([a-z][a-z-]*)$/))) {
		const [a, b] = num(m[2]!) !== undefined ? [m[1]!, m[2]!] : [m[2]!, m[1]!]
		const n = num(b)
		if (n !== undefined && !/\d/.test(a)) {
			const thing = singular(a)
			const k = Math.min(n, MAX_COUNT)
			return { draw: (l) => (k === 0 ? [] : many(thing, k, l)), label: count(k, thing) }
		}
	}
	for (const [sep, where, words] of PREPS) {
		const i = key.indexOf(sep)
		const a = key.slice(0, i)
		const b = key.slice(i + sep.length)
		// "car-on-3" is a car on a numbered space, not a scene.
		if (i > 0 && b && num(b) === undefined) {
			return { draw: (l) => position(a, where, b, l), label: `${say(a)} ${words} the ${say(b)}` }
		}
	}
	if ((m = key.match(/^([a-z]+(?:-[a-z]+)*?)-and-([a-z]+(?:-[a-z]+)*)$/))) {
		const [, a, b] = m as unknown as [string, string, string]
		const art = (w: string) => (/^[aeiou]/.test(w) ? "an" : "a")
		return {
			draw: (l) => [GROUND, ...sideBySide(part(a, l), part(b, l))],
			label: `${art(say(a))} ${say(a)} and ${art(say(b))} ${say(b)}`,
		}
	}
	return null
}

/**
 * Draw a compound picture key as a 100 x 100 scene, or null when the key isn't one this module knows.
 * `lookup` gives single pictures by name (null when there's none); missing parts become circles.
 */
export function scenePicture(key: string, lookup: PictureLookup): Prim[] | null {
	const scene = interpret(key)
	if (!scene) return null
	const prims = scene.draw(lookup)
	return prims.length ? prims : null
}

/** Plain spoken words for a scene key ("3 apples on a plate"), or null when it isn't a scene. */
export function sceneLabel(key: string): string | null {
	return interpret(key)?.label ?? null
}
