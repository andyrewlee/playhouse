/**
 * More pictures, for words starting p to z. Same rules as index.ts: a 100 x 100 box, y runs down,
 * bold simple shapes a 3-year-old can name, and a WORDS entry for each picture.
 */
import type { Paint } from "./paint"
import { C, E, L, P, eye, starPath, type Prim } from "./prims"

const n1 = (v: number): string => (Math.round(v * 10) / 10).toString()

const wheel = (x: number, y: number, r = 9): Prim[] => [
	C(x, y, r, "ink"),
	C(x, y, r * 0.4, "gray", 2),
]

/** A raindrop with its tip at the top. */
const drop = (x: number, y: number, s = 1, fill: Paint = "blue"): Prim =>
	P(
		`M${n1(x)} ${n1(y - 8 * s)} C${n1(x + 6 * s)} ${n1(y)} ${n1(x + 6 * s)} ${n1(y + 6 * s)} ${n1(x)} ${n1(y + 6 * s)} C${n1(x - 6 * s)} ${n1(y + 6 * s)} ${n1(x - 6 * s)} ${n1(y)} ${n1(x)} ${n1(y - 8 * s)} Z`,
		fill,
		2,
	)

/** A small pointed leaf lying on its side. */
const leaf = (x: number, y: number, fill: Paint, s = 1): Prim =>
	P(
		`M${n1(x - 9 * s)} ${n1(y)} Q${n1(x)} ${n1(y - 9 * s)} ${n1(x + 9 * s)} ${n1(y)} Q${n1(x)} ${n1(y + 9 * s)} ${n1(x - 9 * s)} ${n1(y)} Z`,
		fill,
		2,
	)

/** A blobby paint splat with round lobes. */
function splatPath(cx: number, cy: number): string {
	const lobes = [36, 30, 38, 28, 34, 31, 37, 29]
	const n = lobes.length
	const inner = 22
	const at = (a: number, r: number): string =>
		`${n1(cx + Math.cos(a) * r)} ${n1(cy + Math.sin(a) * r)}`
	const step = (2 * Math.PI) / n
	let d = `M${at(-step / 2, inner)}`
	for (let i = 0; i < n; i++) {
		const a = i * step
		const R = lobes[i] ?? 32
		d += ` C${at(a - step * 0.45, R * 1.12)} ${at(a + step * 0.45, R * 1.12)} ${at(a + step / 2, inner)}`
	}
	return `${d} Z`
}
const splat = (fill: Paint): Prim[] => [
	P(splatPath(48, 50), fill),
	C(86, 20, 5, fill, 2),
	C(14, 84, 4, fill, 2),
	C(88, 80, 3.5, fill, 2),
	C(16, 18, 3, fill, 2),
]

/** A bumpy, woolly outline around an ellipse (sheep wool, curly hair). */
function scallopPath(cx: number, cy: number, rx: number, ry: number, n: number): string {
	const pt = (i: number): [number, number] => {
		const a = (i * 2 * Math.PI) / n
		return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]
	}
	const [x0, y0] = pt(0)
	let d = `M${n1(x0)} ${n1(y0)}`
	for (let i = 1; i <= n; i++) {
		const [xa, ya] = pt(i - 1)
		const [xb, yb] = pt(i)
		const r = Math.hypot(xb - xa, yb - ya) * 0.6
		d += ` A${n1(r)} ${n1(r)} 0 0 1 ${n1(xb)} ${n1(yb)}`
	}
	return `${d} Z`
}

/** Pointed petals around a centre, as one path. */
function petalsPath(cx: number, cy: number, n: number, r0: number, r1: number): string {
	const at = (a: number, r: number): string =>
		`${n1(cx + Math.cos(a) * r)} ${n1(cy + Math.sin(a) * r)}`
	const parts: string[] = []
	for (let i = 0; i < n; i++) {
		const a = (i * 2 * Math.PI) / n
		const w = Math.PI / n
		const mid = (r0 + r1) / 2
		parts.push(`M${at(a, r0)} Q${at(a - w, mid)} ${at(a, r1)} Q${at(a + w, mid)} ${at(a, r0)} Z`)
	}
	return parts.join(" ")
}

/** A rounded finger pointing up, tilted by `t` at the top. */
const finger = (x: number, top: number, bottom: number, w: number, t: number): Prim =>
	P(
		`M${n1(x - w / 2)} ${bottom} L${n1(x - w / 2 + t)} ${n1(top + w / 2)} A${w / 2} ${w / 2} 0 0 1 ${n1(x + w / 2 + t)} ${n1(top + w / 2)} L${n1(x + w / 2)} ${bottom} Z`,
		"tan",
	)

/** A thick rounded band along a line of points, as a filled outline (keeps line art colourable). */
type Pt = [number, number]
function bandPath(pts: Pt[], hw: number): string {
	const left: Pt[] = []
	const right: Pt[] = []
	pts.forEach((p, i) => {
		const a = pts[Math.max(0, i - 1)] ?? p
		const b = pts[Math.min(pts.length - 1, i + 1)] ?? p
		const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
		const nx = (-(b[1] - a[1]) / len) * hw
		const ny = ((b[0] - a[0]) / len) * hw
		left.push([p[0] + nx, p[1] + ny])
		right.push([p[0] - nx, p[1] - ny])
	})
	const f = (p: Pt): string => `${n1(p[0])} ${n1(p[1])}`
	const back = [...right].reverse()
	return `M${left.map(f).join(" L")} A${hw} ${hw} 0 0 0 ${f(back[0] ?? [0, 0])} L${back.map(f).join(" L")} A${hw} ${hw} 0 0 0 ${f(left[0] ?? [0, 0])} Z`
}

/** Points along a quadratic curve, without its first point. */
function quad(p0: Pt, c: Pt, p1: Pt, n = 8): Pt[] {
	const out: Pt[] = []
	for (let i = 1; i <= n; i++) {
		const t = i / n
		const u = 1 - t
		out.push([
			u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0],
			u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1],
		])
	}
	return out
}

const questionLine: Pt[] = [
	[32, 32],
	...quad([32, 32], [32, 12], [50, 12]),
	...quad([50, 12], [70, 12], [70, 30]),
	...quad([70, 30], [70, 42], [58, 48]),
	...quad([58, 48], [50, 52], [50, 62]),
	[50, 66],
]

/** A coil of rope: a spiral band, plus the twists drawn across it. */
const ROPE_HW = 3.6
function ropeLine(): Pt[] {
	const pts: Pt[] = []
	for (let t = 0; t <= 12.9; t += 0.25) {
		const r = 5 + 2.4 * t
		pts.push([46 + Math.cos(t) * r, 46 + Math.sin(t) * r])
	}
	const last = pts[pts.length - 1] ?? [80, 56]
	return [...pts, ...quad(last, [86, 80], [72, 94], 6)]
}
function ropeTwists(): string {
	const parts: string[] = []
	for (let t = 2; t <= 12.6; t += 0.7) {
		const r = 5 + 2.4 * t
		const a = [46 + Math.cos(t) * (r - ROPE_HW), 46 + Math.sin(t) * (r - ROPE_HW)]
		const b = [46 + Math.cos(t + 0.12) * (r + ROPE_HW), 46 + Math.sin(t + 0.12) * (r + ROPE_HW)]
		parts.push(`M${n1(a[0] ?? 0)} ${n1(a[1] ?? 0)} L${n1(b[0] ?? 0)} ${n1(b[1] ?? 0)}`)
	}
	return parts.join(" ")
}

/** A six-armed snowflake as filled shapes: the branches, then the arms on top. */
function snowflakeArms(): string {
	const hw = 4.5
	const at = (a: number, r: number): string =>
		`${n1(50 + Math.cos(a) * r)} ${n1(50 + Math.sin(a) * r)}`
	let d = ""
	for (let i = 0; i < 6; i++) {
		const a = -Math.PI / 2 + (i * Math.PI) / 3
		const tip = 42
		const side = (s: number): string =>
			`${n1(50 + Math.cos(a) * tip + Math.cos(a + (s * Math.PI) / 2) * hw)} ${n1(50 + Math.sin(a) * tip + Math.sin(a + (s * Math.PI) / 2) * hw)}`
		d += `${i === 0 ? "M" : " L"}${at(a - Math.PI / 6, 2 * hw)} L${side(-1)} A${hw} ${hw} 0 0 1 ${side(1)}`
	}
	return `${d} Z`
}
function snowflakeBranches(): string {
	const parts: string[] = []
	const pt = (a: number, r: number): Pt => [50 + Math.cos(a) * r, 50 + Math.sin(a) * r]
	for (let i = 0; i < 6; i++) {
		const a = -Math.PI / 2 + (i * Math.PI) / 3
		const base = pt(a, 22)
		for (const s of [-1, 1]) {
			const b = a + (s * Math.PI) / 2
			const end: Pt = [
				base[0] + Math.cos(a) * 10 + Math.cos(b) * 11,
				base[1] + Math.sin(a) * 10 + Math.sin(b) * 11,
			]
			parts.push(bandPath([base, end], 3.2))
		}
	}
	return parts.join(" ")
}

/** Zipper teeth: little blocks that take turns from each side. */
function zipTeeth(): string {
	const parts: string[] = []
	for (let y = 58; y < 94; y += 4) {
		const left = (y / 4) % 2 === 0
		const x0 = left ? 44 : 50
		parts.push(`M${x0} ${y} L${x0 + 6} ${y} L${x0 + 6} ${y + 4} L${x0} ${y + 4} Z`)
	}
	return parts.join(" ")
}

const snailArt = (ox: number): Prim[] => [
	L(ox + 70, 58, ox + 66, 42, "ink", 2.5),
	L(ox + 76, 58, ox + 80, 42, "ink", 2.5),
	C(ox + 66, 42, 3.2, "ink", 0.5),
	C(ox + 80, 42, 3.2, "ink", 0.5),
	P(
		`M${ox} 82 Q${ox} 74 ${ox + 10} 74 L${ox + 62} 74 Q${ox + 62} 56 ${ox + 72} 54 Q${ox + 82} 54 ${ox + 82} 66 Q${ox + 82} 82 ${ox + 68} 82 Z`,
		"yellow",
	),
	C(ox + 36, 52, 24, "orange"),
	P(
		`M${ox + 36} 52 a4 4 0 0 1 8 0 a8 8 0 0 1 -16 0 a12 12 0 0 1 24 0 a16 16 0 0 1 -32 0`,
		"none",
		3,
	),
	eye(ox + 76, 66, 1.8),
]

const bell = (cx: number): Prim[] => [
	C(cx, 74, 5, "brown", 2),
	C(cx, 30, 4, "none", 3),
	P(
		`M${cx - 15} 68 Q${cx - 16} 34 ${cx} 33 Q${cx + 16} 34 ${cx + 15} 68 L${cx + 20} 74 L${cx - 20} 74 Z`,
		"yellow",
	),
]

const littleDog = (cx: number, cy: number, head: Paint, ears: Paint): Prim[] => [
	E(cx - 14, cy, 5, 11, ears),
	E(cx + 14, cy, 5, 11, ears),
	C(cx, cy, 15, head),
	eye(cx - 6, cy - 3, 2.2),
	eye(cx + 6, cy - 3, 2.2),
	E(cx, cy + 5, 3.5, 2.6, "ink", 1),
]

const littleDuck = (ox: number, oy: number): Prim[] => [
	E(ox + 4, oy + 8, 17, 11, "yellow"),
	C(ox - 7, oy - 7, 9, "yellow"),
	P(`M${ox - 15} ${oy - 9} L${ox - 24} ${oy - 6} L${ox - 15} ${oy - 3} Z`, "orange", 2),
	eye(ox - 8, oy - 9, 1.8),
]

const thumbsUp: Prim[] = [
	P("M6 46 L28 46 L28 90 L6 90 Z", "blue"),
	P("M32 50 L32 18 Q32 8 41 8 Q50 8 50 18 L50 46 Z", "tan"),
	P("M28 48 Q28 42 34 42 L74 42 Q82 42 82 50 L82 84 Q82 92 74 92 L34 92 Q28 92 28 86 Z", "tan"),
	P("M50 54 L82 54 M50 66 L82 66 M50 78 L82 78", "none", 2.5),
]

export const MORE_PICTURES_C = {
	paint: [
		P(
			"M50 14 C78 14 94 34 90 56 C86 74 70 70 64 80 C58 90 44 92 30 86 C12 78 6 58 10 42 C14 24 30 14 50 14 Z",
			"tan",
		),
		C(52, 64, 7, "white", 2.5),
		C(28, 40, 7, "red"),
		C(48, 30, 7, "yellow"),
		C(70, 34, 7, "blue"),
		C(76, 54, 7, "green"),
		C(28, 62, 7, "purple"),
	],
	pan: [
		P("M72 46 L96 38 Q99 43 96 48 L74 56 Z", "black"),
		P("M8 48 Q10 76 30 78 L54 78 Q74 76 76 48 Z", "gray"),
		E(42, 48, 34, 10, "black"),
		E(30, 64, 6, 3, "white", 0),
	],
	park: [
		P("M0 78 L100 78 L100 100 L0 100 Z", "lightgreen"),
		C(84, 16, 9, "yellow"),
		P("M22 80 L22 46 L32 46 L32 80 Z", "brown"),
		C(27, 32, 20, "green"),
		L(52, 57, 52, 64, "ink", 3),
		L(88, 57, 88, 64, "ink", 3),
		P("M48 48 L92 48 L92 57 L48 57 Z", "brown"),
		P("M44 64 L96 64 L96 70 L44 70 Z", "brown"),
		L(50, 70, 50, 84, "ink", 4),
		L(90, 70, 90, 84, "ink", 4),
	],
	path: [
		P("M0 32 L100 32 L100 100 L0 100 Z", "lightgreen"),
		C(16, 42, 10, "green"),
		C(86, 46, 11, "green"),
		P(
			"M26 100 C34 80 72 78 64 60 C58 48 40 46 46 32 L54 32 C52 42 70 46 74 60 C84 82 54 84 66 100 Z",
			"tan",
		),
		E(46, 90, 5, 3, "gray", 2),
		E(66, 66, 4, 2.5, "gray", 2),
		E(51, 42, 3, 2, "gray", 2),
		P("M40 33 L40 20 L60 20 L60 33 Z", "yellow"),
		P("M36 21 L50 8 L64 21 Z", "red"),
	],
	peach: [
		P(
			"M50 28 C66 18 88 30 86 54 C84 76 66 90 50 88 C34 90 16 76 14 54 C12 30 34 18 50 28 Z",
			"orange",
		),
		E(34, 60, 10, 13, "pink", 0),
		P("M50 30 Q38 56 50 86", "none", 2.5),
		L(50, 28, 52, 16, "brown", 4),
		P("M52 20 C58 8 74 10 74 16 C68 24 60 24 52 20 Z", "green"),
	],
	pear: [
		L(50, 22, 48, 8, "brown", 4),
		P(
			"M50 20 C58 20 60 30 61 40 C74 48 82 64 76 78 C70 92 30 92 24 78 C18 64 26 48 39 40 C40 30 42 20 50 20 Z",
			"yellow",
		),
		P("M50 14 C56 4 70 6 70 10 C64 18 56 18 50 14 Z", "green"),
		E(38, 66, 4, 9, "white", 0),
	],
	peas: [
		P("M92 42 Q98 34 94 26", "none", 3),
		P("M8 54 C24 36 70 30 92 42 C76 64 30 74 8 54 Z", "green"),
		P("M16 52 C30 42 66 38 84 44 C70 58 34 64 16 52 Z", "lightgreen", 2),
		C(28, 52, 7, "green", 2),
		C(42, 49, 7.5, "green", 2),
		C(57, 47, 7.5, "green", 2),
		C(71, 46, 6.5, "green", 2),
	],
	pencil: [
		P("M7 36 Q2 50 7 64 L16 64 L16 36 Z", "pink"),
		P("M16 36 L26 36 L26 64 L16 64 Z", "gray"),
		P("M26 36 L76 36 L76 64 L26 64 Z", "yellow"),
		P("M26 45 L76 45 M26 55 L76 55", "none", 1.5),
		P("M76 36 L96 50 L76 64 Z", "tan"),
		P("M89 45.1 L96 50 L89 54.9 Z", "ink", 1),
	],
	penguin: [
		E(40, 92, 9, 4, "orange"),
		E(60, 92, 9, 4, "orange"),
		P("M26 44 Q10 62 18 78 Q26 68 28 56 Z", "black"),
		P("M74 44 Q90 62 82 78 Q74 68 72 56 Z", "black"),
		E(50, 54, 28, 38, "black"),
		E(50, 62, 18, 28, "white"),
		E(42, 32, 7, 8, "white", 2),
		E(58, 32, 7, 8, "white", 2),
		eye(43, 33, 2.6),
		eye(57, 33, 2.6),
		P("M44 40 L56 40 L50 48 Z", "orange", 2),
	],
	pet: [
		E(24, 40, 9, 18, "brown"),
		E(76, 40, 9, 18, "brown"),
		C(50, 44, 26, "white"),
		eye(41, 40),
		eye(59, 40),
		E(50, 50, 5, 3.5, "ink", 1),
		P("M44 56 Q50 61 56 56", "none", 2.5),
		P("M28 66 Q50 78 72 66 L72 74 Q50 86 28 74 Z", "red"),
		P(
			"M50 96 C42 90 40 86 44 83 C47 81 50 83 50 85 C50 83 53 81 56 83 C60 86 58 90 50 96 Z",
			"yellow",
			2,
		),
	],
	phone: [
		P(
			"M30 6 L70 6 Q78 6 78 14 L78 86 Q78 94 70 94 L30 94 Q22 94 22 86 L22 14 Q22 6 30 6 Z",
			"black",
		),
		P("M28 18 L72 18 L72 80 L28 80 Z", "sky", 2),
		L(44, 12, 56, 12, "gray", 2),
		C(50, 87, 3.5, "gray", 1.5),
		P("M33 26 L45 26 L45 38 L33 38 Z", "red", 1.5),
		P("M55 26 L67 26 L67 38 L55 38 Z", "yellow", 1.5),
		P("M33 46 L45 46 L45 58 L33 58 Z", "green", 1.5),
		P("M55 46 L67 46 L67 58 L55 58 Z", "purple", 1.5),
	],
	pie: [
		P("M40 26 Q36 20 40 14 M50 22 Q46 16 50 10 M60 26 Q56 20 60 14", "none", 2.5),
		P("M10 60 L90 60 L82 82 L18 82 Z", "gray"),
		P("M8 60 C12 28 88 28 92 60 Z", "tan"),
		P(
			"M8 60 Q14 66 20 60 Q26 66 32 60 Q38 66 44 60 Q50 66 56 60 Q62 66 68 60 Q74 66 80 60 Q86 66 92 60",
			"none",
			2.5,
		),
		P("M36 44 L40 50 M50 38 L50 48 M64 44 L60 50", "none", 3),
	],
	pine: [
		P("M44 78 L56 78 L56 94 L44 94 Z", "brown"),
		P("M12 80 L88 80 L50 40 Z", "green"),
		P("M20 60 L80 60 L50 24 Z", "green"),
		P("M28 40 L72 40 L50 8 Z", "green"),
	],
	pizza: [
		P("M50 94 L12 22 Q50 6 88 22 Z", "yellow"),
		P("M12 22 Q50 6 88 22 L84 30 Q50 16 16 30 Z", "orange"),
		C(38, 40, 6.5, "red"),
		C(62, 42, 6.5, "red"),
		C(50, 62, 6, "red"),
		E(46, 78, 3, 2, "green", 1.5),
	],
	plant: [
		L(50, 60, 50, 22, "green", 4),
		P("M50 46 C36 30 20 36 16 42 C28 50 42 50 50 46 Z", "green"),
		P("M50 36 C64 20 80 26 84 32 C72 40 58 40 50 36 Z", "green"),
		P("M50 26 C42 16 46 6 50 4 C54 6 58 16 50 26 Z", "green"),
		P("M30 64 L70 64 L64 92 L36 92 Z", "orange"),
		P("M26 58 L74 58 L74 66 L26 66 Z", "orange"),
	],
	plate: [
		C(50, 52, 32, "sky"),
		C(50, 52, 22, "white", 2.5),
		L(10, 40, 10, 88, "gray", 5),
		P("M4 14 L4 32 Q4 40 10 40 Q16 40 16 32 L16 14 M10 14 L10 34", "none", 3),
		P("M90 14 Q99 30 94 50 L94 88 L88 88 L88 14 Z", "gray"),
	],
	police: [
		P("M38 24 L34 18 M62 24 L66 18 M50 22 L50 14", "none", 2.5),
		P("M42 36 L42 28 L50 28 L50 36 Z", "red", 2.5),
		P("M50 36 L50 28 L58 28 L58 36 Z", "blue", 2.5),
		P("M6 70 L6 56 L20 54 L32 36 L68 36 L80 54 L94 56 L94 70 Z", "white"),
		P("M6 58 L94 58 L94 64 L6 64 Z", "blue", 2),
		P("M35 40 L48 40 L48 53 L26 53 Z", "sky", 2.5),
		P("M52 40 L65 40 L74 53 L52 53 Z", "sky", 2.5),
		...wheel(26, 72),
		...wheel(74, 72),
	],
	pop: [
		P("M46 78 Q54 86 44 92 Q38 96 48 99", "none", 2),
		E(44, 46, 26, 32, "red"),
		P("M40 80 L48 80 L44 76 Z", "red", 2),
		E(34, 32, 4, 8, "white", 0),
		P(starPath(74, 24, 22, 10, 9), "yellow"),
		P("M80 56 L92 62 M86 46 L98 48 M58 10 L52 2", "none", 3),
	],
	popcorn: [
		C(30, 36, 10, "white"),
		C(46, 30, 11, "white"),
		C(62, 32, 10, "white"),
		C(74, 40, 8, "white"),
		C(38, 20, 9, "yellow"),
		C(56, 16, 9, "white"),
		P("M22 40 L78 40 L70 94 L30 94 Z", "white"),
		P("M34 40 L44 40 L43 94 L36 94 Z", "red", 2),
		P("M56 40 L66 40 L64 94 L57 94 Z", "red", 2),
	],
	potato: [
		P(
			"M16 50 C14 30 38 22 58 26 C78 28 90 42 86 60 C82 78 60 82 40 78 C22 76 18 64 16 50 Z",
			"tan",
		),
		C(34, 44, 2.2, "brown", 1),
		C(56, 38, 2.2, "brown", 1),
		C(72, 56, 2.2, "brown", 1),
		C(44, 64, 2.2, "brown", 1),
	],
	pumpkin: [
		E(32, 60, 20, 28, "orange"),
		E(68, 60, 20, 28, "orange"),
		E(50, 60, 18, 30, "orange"),
		P("M46 32 Q46 20 50 12 L56 14 Q52 22 54 32 Z", "brown"),
		P("M54 18 Q68 6 78 14 Q68 24 54 18 Z", "green"),
	],
	pup: [
		P("M68 80 Q86 78 84 60", "none", 4),
		E(50, 72, 22, 20, "tan"),
		E(40, 90, 8, 5, "tan"),
		E(60, 90, 8, 5, "tan"),
		C(50, 40, 20, "tan"),
		E(31, 40, 7, 15, "brown"),
		E(69, 40, 7, 15, "brown"),
		eye(43, 36),
		eye(57, 36),
		E(50, 49, 9, 6, "white", 2),
		E(50, 46, 3.5, 2.5, "ink", 1),
		E(50, 56, 3, 4, "pink", 1.5),
	],
	question: [P(bandPath(questionLine, 6.5), "purple"), C(50, 84, 8, "purple")],
	rabbit: [
		E(38, 24, 8, 20, "white"),
		E(62, 24, 8, 20, "white"),
		E(38, 26, 3.5, 13, "pink", 0),
		E(62, 26, 3.5, 13, "pink", 0),
		C(50, 60, 26, "white"),
		eye(40, 54),
		eye(60, 54),
		P("M46 62 L54 62 L50 67 Z", "pink", 2),
		P("M50 67 Q45 74 41 70 M50 67 Q55 74 59 70", "none", 2.5),
		P("M46 72 L46 80 L54 80 L54 72", "white", 2),
	],
	rain: [
		P(
			"M22 48 L78 48 C92 48 92 26 78 26 C78 8 56 4 50 18 C44 8 26 10 28 26 C14 26 12 48 22 48 Z",
			"gray",
		),
		drop(30, 64),
		drop(50, 70),
		drop(70, 64),
		drop(40, 88),
		drop(62, 88),
	],
	raindrop: [
		P("M50 8 C70 36 80 52 80 66 C80 84 66 94 50 94 C34 94 20 84 20 66 C20 52 30 36 50 8 Z", "blue"),
		E(34, 64, 4, 9, "white", 0),
		eye(42, 64),
		eye(58, 64),
		P("M42 74 Q50 82 58 74", "none", 2.5),
	],
	rake: [
		L(46, 60, 68, 6, "brown", 5),
		P("M20 60 L72 60 L72 66 L20 66 Z", "gray"),
		P("M24 66 L24 80 M34 66 L34 80 M44 66 L44 80 M54 66 L54 80 M64 66 L64 80", "none", 3),
		leaf(16, 90, "orange"),
		leaf(40, 92, "red"),
		leaf(64, 90, "yellow"),
		leaf(86, 84, "orange"),
	],
	ram: [
		C(26, 44, 13, "brown"),
		C(74, 44, 13, "brown"),
		C(26, 44, 6, "tan", 2.5),
		C(74, 44, 6, "tan", 2.5),
		E(50, 58, 16, 26, "tan"),
		C(42, 32, 8, "white"),
		C(58, 32, 8, "white"),
		C(50, 28, 9, "white"),
		eye(43, 52),
		eye(57, 52),
		P("M45 74 Q50 78 55 74", "none", 2.5),
	],
	rat: [
		P("M24 66 Q6 70 8 84 Q10 94 28 90", "none", 3),
		E(46, 64, 28, 18, "gray"),
		P("M64 50 Q90 56 94 66 Q86 74 64 76 Z", "gray"),
		C(66, 46, 9, "pink"),
		eye(78, 60, 2.4),
		C(94, 66, 3, "pink", 1.5),
		L(36, 80, 34, 88, "ink", 3),
		L(58, 80, 60, 88, "ink", 3),
	],
	read: [
		P("M6 30 L6 88 Q30 82 50 92 Q70 82 94 88 L94 30 Q70 24 50 34 Q30 24 6 30 Z", "red"),
		P("M50 32 Q32 18 12 24 L12 80 Q32 76 50 86 Z", "white"),
		P("M50 32 Q68 18 88 24 L88 80 Q68 76 50 86 Z", "white"),
		P(
			"M20 36 L42 40 M20 48 L42 52 M20 60 L42 64 M58 40 L80 36 M58 52 L80 48 M58 64 L80 60",
			"none",
			2,
		),
	],
	red: splat("red"),
	"red-block": [
		P("M18 38 L62 38 L62 84 L18 84 Z", "red"),
		P("M18 38 L36 22 L80 22 L62 38 Z", "red"),
		P("M62 38 L80 22 L80 68 L62 84 Z", "red"),
		P(starPath(40, 62, 14, 6), "yellow", 2),
	],
	ride: [
		C(22, 74, 16, "none", 4),
		C(78, 74, 16, "none", 4),
		P("M22 74 L46 74 L38 50 L22 74 M38 50 L66 50 L46 74 M66 50 L78 74", "none", 4, "red"),
		L(66, 50, 62, 38, "ink", 4),
		L(32, 46, 44, 46, "ink", 4),
		P("M58 38 L48 30 M40 44 L52 58 L46 74", "none", 4),
		L(50, 26, 40, 44, "blue", 9),
		C(54, 16, 9, "tan"),
		eye(57, 14, 1.8),
	],
	ring: [
		E(50, 64, 30, 26, "yellow"),
		E(50, 64, 20, 16, "white"),
		P("M50 46 L36 30 L42 22 L58 22 L64 30 Z", "sky"),
		P("M36 30 L64 30 M44 22 L50 30 L56 22 M50 30 L50 46", "none", 1.5),
		P(starPath(80, 18, 8, 2.5, 4), "yellow", 1.5),
	],
	robe: [
		P(
			"M30 14 L42 10 L50 30 L58 10 L70 14 L92 40 L82 50 L72 40 L74 92 L26 92 L28 40 L18 50 L8 40 Z",
			"purple",
		),
		P("M42 10 L50 30 L58 10", "none", 3),
		P("M50 30 L44 92", "none", 2.5),
		P("M27 54 L73 54 L73 61 L27 61 Z", "pink", 2.5),
		P("M48 61 L42 76 M54 61 L58 76", "none", 3),
	],
	robot: [
		L(50, 8, 50, 20, "ink", 3),
		C(50, 7, 4, "red", 2),
		L(26, 58, 12, 74, "gray", 6),
		L(74, 58, 88, 74, "gray", 6),
		P("M34 84 L44 84 L44 96 L34 96 Z", "gray"),
		P("M56 84 L66 84 L66 96 L56 96 Z", "gray"),
		P("M30 20 L70 20 L70 46 L30 46 Z", "gray"),
		C(41, 31, 5, "yellow", 2),
		C(59, 31, 5, "yellow", 2),
		P("M40 40 L60 40", "none", 3),
		P("M26 50 L74 50 L74 86 L26 86 Z", "blue"),
		C(50, 66, 7, "red", 2),
	],
	rock: [
		P("M10 82 C8 62 22 40 40 34 C54 28 74 34 84 50 C94 62 92 80 88 82 Z", "gray"),
		P("M50 34 L56 50 L68 54 M30 82 L36 66", "none", 2),
		E(34, 50, 6, 3, "white", 0),
	],
	rocket: [
		P("M38 70 L62 70 L56 84 L50 96 L44 84 Z", "orange"),
		P("M44 70 L56 70 L50 86 Z", "yellow", 2),
		P("M34 52 L18 74 L35 70 Z", "red"),
		P("M66 52 L82 74 L65 70 Z", "red"),
		P("M50 6 C66 20 68 46 66 70 L34 70 C32 46 34 20 50 6 Z", "white"),
		P("M50 6 C57 12 61 19 63 26 L37 26 C39 19 43 12 50 6 Z", "red"),
		C(50, 44, 8, "sky", 3),
	],
	rope: [P(bandPath(ropeLine(), ROPE_HW), "tan", 2.5), P(ropeTwists(), "none", 1.5)],
	rose: [
		L(50, 54, 50, 94, "green", 5),
		P("M50 76 C40 62 26 64 22 70 C30 78 42 80 50 76 Z", "green"),
		P("M50 70 C60 56 74 58 78 64 C70 72 58 74 50 70 Z", "green"),
		P("M28 32 Q28 10 50 10 Q72 10 72 32 Q72 54 50 56 Q28 54 28 32 Z", "red"),
		P("M42 30 Q50 18 58 30 Q60 42 48 42 Q40 40 44 32", "none", 2.5),
		P("M30 38 Q40 52 50 46 M70 38 Q60 52 50 46", "none", 2.5),
	],
	run: [
		P("M10 30 L24 30 M6 44 L20 44 M10 58 L22 58", "none", 3),
		P("M54 34 L40 40 L32 32 M54 34 L70 42 L80 34", "none", 4),
		P("M48 56 L36 70 L22 68 M48 56 L62 68 L58 86", "none", 4),
		L(56, 30, 48, 56, "red", 10),
		C(60, 18, 10, "tan"),
		eye(64, 16, 1.8),
	],
	sad: [
		C(50, 50, 42, "sky"),
		eye(36, 42, 4),
		eye(64, 42, 4),
		P("M30 30 L42 26 M70 30 L58 26", "none", 3.5),
		P("M32 72 Q50 58 68 72", "none", 4),
		E(68, 54, 3, 5, "blue", 1.5),
	],
	sailboat: [
		P("M0 86 Q12 80 25 86 Q37 92 50 86 Q62 80 75 86 Q87 92 100 86 L100 100 L0 100 Z", "sky"),
		L(50, 66, 50, 8, "brown", 4),
		P("M50 8 L60 11 L50 14 Z", "red", 1.5),
		P("M54 14 L54 60 L86 60 Z", "white"),
		P("M46 20 L46 60 L18 60 Z", "red"),
		P("M10 64 L90 64 L76 84 L24 84 Z", "brown"),
	],
	/** Laid flat from side to side, to compare how long two are. */
	"long-scarf": [
		P("M4 40 L96 40 L96 60 L4 60 Z", "red"),
		P("M18 40 L28 40 L28 60 L18 60 Z M72 40 L82 40 L82 60 L72 60 Z", "yellow", 2),
	],
	scarf: [
		P("M60 46 L72 46 L76 86 L62 86 Z", "red"),
		P("M20 30 Q50 44 80 30 L82 42 Q50 58 18 42 Z", "red"),
		P("M61 58 L72.7 58 L73.3 64 L61.6 64 Z", "yellow", 2),
		P("M62.4 72 L74.1 72 L74.7 78 L63 78 Z", "yellow", 2),
		P("M64 86 L63 94 M69 86 L69 94 M74 86 L75 94", "none", 2.5),
		P("M28 38 Q50 48 72 38", "none", 2),
	],
	school: [
		L(50, 24, 50, 6, "ink", 3),
		P("M50 6 L64 10 L50 14 Z", "blue", 1.5),
		P("M12 46 L88 46 L88 92 L12 92 Z", "red"),
		P("M6 48 L50 22 L94 48 Z", "gray"),
		C(50, 38, 5, "yellow", 2.5),
		P("M42 92 L42 72 Q50 62 58 72 L58 92 Z", "brown"),
		P("M20 56 L32 56 L32 68 L20 68 Z", "sky", 2.5),
		P("M68 56 L80 56 L80 68 L68 68 Z", "sky", 2.5),
		P("M20 74 L32 74 L32 86 L20 86 Z", "sky", 2.5),
		P("M68 74 L80 74 L80 86 L68 86 Z", "sky", 2.5),
	],
	scissors: [
		P("M36 76 L50 56 L86 8 L90 12 L56 60 L44 80 Z", "gray"),
		P("M64 76 L50 56 L14 8 L10 12 L44 60 L56 80 Z", "gray"),
		C(32, 82, 12, "red"),
		C(68, 82, 12, "red"),
		C(32, 82, 6, "white", 2.5),
		C(68, 82, 6, "white", 2.5),
		C(50, 56, 3, "ink", 0.5),
	],
	seal: [
		C(78, 12, 10, "red"),
		P("M78 2 Q74 12 78 22 M68 12 L88 12", "none", 2),
		P("M20 94 Q10 80 22 70 L34 78 Z", "gray"),
		P(
			"M26 94 C16 70 26 46 44 34 C52 26 66 24 74 30 C82 36 78 46 68 46 C60 50 58 64 66 94 Z",
			"gray",
		),
		P("M56 66 Q70 74 78 88 Q64 86 54 76 Z", "gray"),
		eye(62, 34, 2.6),
		C(77, 34, 3, "ink", 0.5),
		P("M70 40 L84 38 M70 42 L84 44", "none", 1.5),
	],
	seed: [
		P("M0 72 L100 72 L100 100 L0 100 Z", "brown"),
		P("M50 26 C66 34 70 56 60 66 C54 72 46 72 40 66 C30 56 34 34 50 26 Z", "tan"),
		P("M50 30 Q44 48 50 68", "none", 2),
		E(26, 84, 6, 4, "tan", 2),
		E(76, 86, 6, 4, "tan", 2),
	],
	shark: [
		P("M40 40 L52 14 L62 40 Z", "gray"),
		P("M8 54 C20 34 56 32 78 46 L94 28 L90 54 L94 78 L78 62 C56 74 20 72 8 54 Z", "gray"),
		P("M10 58 C26 62 50 62 72 58 C56 70 24 70 10 58 Z", "white", 2),
		P("M42 62 L34 80 L54 64 Z", "gray"),
		eye(24, 48, 2.6),
		P("M34 44 Q32 50 34 56 M40 44 Q38 50 40 56", "none", 2),
	],
	sheep: [
		L(30, 66, 30, 90, "ink", 5),
		L(44, 68, 44, 90, "ink", 5),
		L(58, 68, 58, 90, "ink", 5),
		L(70, 66, 70, 90, "ink", 5),
		P(scallopPath(48, 54, 32, 20, 12), "white"),
		E(70, 34, 7, 4, "gray"),
		E(80, 42, 11, 13, "gray"),
		eye(84, 40, 2.4),
	],
	shell: [
		P("M40 84 L60 84 L56 94 L44 94 Z", "pink"),
		P(
			"M50 88 L14 48 Q12 38 20 34 Q22 24 32 22 Q38 12 50 12 Q62 12 68 22 Q78 24 80 34 Q88 38 86 48 Z",
			"pink",
		),
		P("M50 88 L20 36 M50 88 L34 22 M50 88 L50 14 M50 88 L66 22 M50 88 L80 36", "none", 2.5),
	],
	ship: [
		P("M0 88 Q12 82 25 88 Q37 94 50 88 Q62 82 75 88 Q87 94 100 88 L100 100 L0 100 Z", "sky"),
		C(44, 12, 5, "gray", 2),
		C(56, 8, 4, "gray", 2),
		P("M34 22 L46 22 L46 44 L34 44 Z", "yellow"),
		P("M54 22 L66 22 L66 44 L54 44 Z", "yellow"),
		P("M22 42 L78 42 L78 60 L22 60 Z", "white"),
		C(34, 51, 3.5, "sky", 2),
		C(50, 51, 3.5, "sky", 2),
		C(66, 51, 3.5, "sky", 2),
		P("M4 58 L96 58 L84 84 L16 84 Z", "red"),
	],
	shirt: [
		P("M34 14 Q50 24 66 14 L90 30 L80 46 L70 40 L70 90 L30 90 L30 40 L20 46 L10 30 Z", "blue"),
		P("M36 15 Q50 30 64 15", "none", 3),
		P(starPath(50, 60, 12, 5), "yellow", 2),
	],
	shoe: [
		P("M10 74 L10 52 Q12 44 22 44 L40 44 Q46 54 58 56 L84 62 Q94 66 92 74 Z", "red"),
		P("M8 74 L94 74 Q94 84 86 84 L14 84 Q8 84 8 74 Z", "white"),
		P("M36 48 L46 44 M40 54 L50 49 M46 59 L56 53", "none", 2.5),
		P("M76 60 Q84 66 84 74", "none", 2),
	],
	shovel: [
		L(50, 10, 50, 58, "brown", 6),
		P("M38 6 L62 6 L62 13 L38 13 Z", "black"),
		P("M34 56 L66 56 L66 74 Q66 90 50 96 Q34 90 34 74 Z", "gray"),
		P("M45 52 L55 52 L55 60 L45 60 Z", "gray", 2),
	],
	sit: [
		L(42, 66, 42, 92, "brown", 4),
		L(74, 66, 74, 92, "brown", 4),
		P("M70 26 L77 26 L77 66 L70 66 Z", "brown"),
		P("M38 60 L77 60 L77 66 L38 66 Z", "brown"),
		P("M52 32 L66 32 L66 58 L52 58 Z", "blue"),
		P("M34 50 L66 50 L66 60 L34 60 Z", "purple"),
		L(37, 60, 37, 84, "ink", 5),
		L(37, 85, 28, 85, "ink", 5),
		L(57, 38, 44, 50, "ink", 4),
		C(59, 20, 10, "tan"),
		eye(55, 19, 1.8),
	],
	six: [
		P(
			"M70 14 Q36 10 26 42 C20 58 22 72 30 80 C42 94 72 94 78 74 C84 54 68 40 50 42 C46 42 43 43 41 45 Q46 28 70 30 Z",
			"green",
		),
		E(52, 66, 10, 10, "white"),
	],
	sled: [
		P("M0 84 L100 84 L100 100 L0 100 Z", "white"),
		L(24, 56, 24, 72, "ink", 3),
		L(50, 56, 50, 72, "ink", 3),
		L(74, 56, 74, 72, "ink", 3),
		P("M8 72 L84 72 Q96 72 94 60", "none", 4),
		P("M14 46 L82 46 L82 56 L14 56 Z", "red"),
		P("M82 50 Q94 40 90 30", "none", 2),
	],
	sleep: [
		P("M8 34 L16 34 L16 84 L8 84 Z", "brown"),
		E(30, 56, 13, 7, "white", 2.5),
		C(30, 47, 9, "tan"),
		P("M26 47 Q29 50 32 47", "none", 2),
		P("M36 76 L36 58 Q38 50 50 50 L86 52 Q92 54 92 62 L92 76 Z", "blue"),
		P("M16 76 L92 76 L92 84 L16 84 Z", "brown"),
		L(88, 84, 88, 92, "ink", 4),
		L(12, 84, 12, 92, "ink", 4),
		P("M52 12 L64 12 L52 24 L64 24", "none", 3),
		P("M70 26 L78 26 L70 34 L78 34", "none", 3),
	],
	sleepy: [
		C(46, 56, 38, "yellow"),
		P("M26 54 Q34 60 42 54 M50 54 Q58 60 66 54", "none", 3.5),
		E(46, 76, 5, 6, "white", 3),
		P("M72 6 L86 6 L72 20 L86 20", "none", 3.5),
		P("M88 26 L96 26 L88 34 L96 34", "none", 3),
	],
	slide: [
		L(20, 32, 14, 92, "blue", 4),
		L(36, 32, 30, 92, "blue", 4),
		P("M19 44 L35 44 M18 56 L34 56 M16 68 L32 68 M15 80 L31 80", "none", 3),
		P("M16 26 L42 26 L42 32 L16 32 Z", "blue"),
		P("M40 26 Q52 26 64 56 Q74 80 94 80 L94 88 Q68 88 58 60 Q48 34 40 34 Z", "yellow"),
	],
	"slow-snail": [P("M2 84 L6 84 M9 84 L12 84", "none", 3), ...snailArt(14)],
	"small-mouse": [
		P("M64 84 Q84 90 82 72", "none", 2.5),
		E(50, 74, 16, 16, "gray"),
		C(34, 38, 10, "gray"),
		C(66, 38, 10, "gray"),
		C(34, 38, 5.5, "pink", 1.5),
		C(66, 38, 5.5, "pink", 1.5),
		C(50, 52, 16, "gray"),
		eye(44, 50, 2.4),
		eye(56, 50, 2.4),
		C(50, 58, 2.5, "pink", 1.5),
		P("M30 56 L44 58 M30 62 L44 60 M70 56 L56 58 M70 62 L56 60", "none", 1.5),
	],
	snail: snailArt(8),
	snowball: [
		P("M4 40 L16 40 M2 54 L14 54 M4 68 L16 68", "none", 3),
		C(52, 54, 34, "white"),
		P("M28 78 A34 34 0 0 0 84 66 A30 30 0 0 1 28 78 Z", "sky", 0),
		C(40, 44, 3, "sky", 0),
		C(62, 62, 2.5, "sky", 0),
		C(52, 34, 2, "sky", 0),
		P("M86 12 L86 24 M80 18 L92 18 M82 14 L90 22 M90 14 L82 22", "none", 2),
	],
	snowflake: [
		P(snowflakeBranches(), "sky", 2.5),
		P(snowflakeArms(), "sky", 2.5),
		C(50, 50, 7, "white", 2.5),
	],
	snowman: [
		L(36, 48, 20, 36, "brown", 3),
		L(64, 48, 80, 36, "brown", 3),
		C(50, 78, 20, "white"),
		C(50, 50, 15, "white"),
		C(50, 28, 11, "white"),
		P("M43 6 L57 6 L57 19 L43 19 Z", "black"),
		P("M37 18 L63 18 L63 22 L37 22 Z", "black"),
		eye(46, 26, 1.8),
		eye(54, 26, 1.8),
		P("M50 29 L62 31 L50 33 Z", "orange", 1.5),
		C(50, 47, 2, "ink", 0.5),
		C(50, 55, 2, "ink", 0.5),
	],
	soap: [
		C(30, 30, 9, "sky", 2),
		C(48, 20, 6, "sky", 2),
		C(66, 28, 11, "sky", 2),
		P("M16 56 Q16 46 26 46 L74 46 Q84 46 84 56 L84 76 Q84 84 74 84 L26 84 Q16 84 16 76 Z", "pink"),
		E(32, 56, 8, 3, "white", 0),
	],
	spider: [
		L(50, 2, 50, 30, "ink", 1.5),
		P(
			"M42 50 L26 36 L14 46 M42 54 L22 52 L12 64 M42 58 L24 66 L18 80 M44 62 L32 76 L30 92 M58 50 L74 36 L86 46 M58 54 L78 52 L88 64 M58 58 L76 66 L82 80 M56 62 L68 76 L70 92",
			"none",
			3.5,
		),
		C(50, 58, 14, "black"),
		C(50, 38, 9, "black"),
		C(46, 38, 3, "white", 1),
		C(54, 38, 3, "white", 1),
		eye(46, 38.5, 1.4),
		eye(54, 38.5, 1.4),
	],
	spoon: [
		P("M46 46 L54 46 L56 90 Q50 96 44 90 Z", "gray"),
		E(50, 28, 16, 22, "gray"),
		E(45, 22, 4, 8, "white", 0),
	],
	sprout: [
		P("M50 80 Q48 64 50 50", "none", 4),
		P("M50 54 C40 38 24 40 18 46 C26 56 42 58 50 54 Z", "green"),
		P("M50 50 C60 34 76 36 82 42 C74 52 58 54 50 50 Z", "green"),
		P("M8 86 Q50 66 92 86 L92 92 L8 92 Z", "brown"),
	],
	sunflower: [
		L(50, 60, 50, 96, "green", 5),
		P("M50 84 C40 70 26 72 22 78 C30 86 42 88 50 84 Z", "green"),
		P(petalsPath(50, 38, 12, 14, 34), "yellow"),
		C(50, 38, 15, "brown"),
		C(45, 34, 1.8, "ink", 0.5),
		C(55, 36, 1.8, "ink", 0.5),
		C(48, 44, 1.8, "ink", 0.5),
	],
	swim: [
		C(36, 48, 11, "tan"),
		P("M25 46 A11 11 0 0 1 47 46 Z", "red"),
		eye(40, 50, 1.8),
		L(54, 56, 72, 32, "ink", 5),
		C(74, 29, 5, "tan"),
		P("M0 56 Q12 50 25 56 Q37 62 50 56 Q62 50 75 56 Q87 62 100 56 L100 100 L0 100 Z", "sky"),
		drop(84, 46, 0.6, "sky"),
		drop(62, 40, 0.5, "sky"),
		P("M10 72 Q20 66 30 72 M60 80 Q70 74 80 80", "none", 2),
	],
	tag: [
		P("M4 30 L14 30 M2 42 L12 42", "none", 3),
		P("M28 32 L48 36 M28 32 L18 44 M24 56 L34 70 L30 88 M24 56 L14 72 L4 76", "none", 4),
		L(28, 28, 24, 56, "blue", 9),
		C(30, 16, 9, "tan"),
		P("M70 36 L84 28 M70 36 L56 42 M68 60 L80 72 L92 70 M68 60 L60 76 L64 90", "none", 4),
		L(68, 30, 68, 60, "red", 9),
		C(72, 18, 9, "tan"),
		eye(34, 15, 1.7),
		eye(76, 16, 1.7),
	],
	tape: [
		P("M44 66 L94 66 L88 72 L94 78 L44 78 Z", "sky"),
		C(44, 44, 34, "sky"),
		C(44, 44, 20, "tan"),
		C(44, 44, 14, "white", 2.5),
	],
	teacher: [
		P("M38 10 L96 10 L96 60 L38 60 Z", "green"),
		P(
			"M46 46 L52 22 L58 46 M48.5 38 L55.5 38 M66 22 L66 46 M66 22 Q76 22 76 28 Q76 34 66 34 Q78 34 78 40 Q78 46 66 46 M92 26 A9 12 0 1 0 92 42",
			"none",
			3,
			"white",
		),
		P("M8 50 L32 50 L36 92 L4 92 Z", "purple"),
		C(20, 34, 11, "tan"),
		P("M9 32 Q10 20 20 20 Q30 20 31 32 Q26 26 20 26 Q14 26 9 32 Z", "brown"),
		eye(16, 35, 1.8),
		eye(24, 35, 1.8),
		P("M17 40 Q20 43 23 40", "none", 2),
		L(30, 56, 46, 44, "brown", 3),
	],
	"teddy bear": [
		C(33, 20, 9, "brown"),
		C(67, 20, 9, "brown"),
		E(50, 72, 23, 22, "brown"),
		E(50, 76, 12, 12, "tan", 2),
		C(50, 36, 19, "brown"),
		E(50, 43, 9, 6.5, "tan", 2),
		C(50, 41, 2.6, "ink", 0.5),
		eye(43, 32, 2.2),
		eye(57, 32, 2.2),
		P("M50 56 L38 50 L38 62 Z M50 56 L62 50 L62 62 Z", "red", 2),
		C(50, 56, 3, "red", 2),
	],
	teeth: [
		P("M14 44 Q50 30 86 44 Q80 82 50 84 Q20 82 14 44 Z", "red"),
		P("M20 46 Q50 38 80 46 Q74 76 50 78 Q26 76 20 46 Z", "darkpink", 2),
		P("M22 46 Q50 38 78 46 L76 58 Q50 62 24 58 Z", "white", 2),
		P("M36 44 L36 59 M50 42 L50 60 M64 44 L64 59", "none", 2),
		P("M30 70 Q50 64 70 70 L66 76 Q50 80 34 76 Z", "white", 2),
	],
	ten: [
		P("M14 30 L32 16 L42 16 L42 86 L28 86 L28 34 L20 40 Z", "red"),
		E(70, 51, 22, 36, "red"),
		E(70, 51, 9, 22, "white"),
	],
	tent: [
		L(4, 86, 96, 86, "ink", 3),
		L(50, 14, 50, 4, "ink", 3),
		P("M50 4 L60 7 L50 10 Z", "red", 1.5),
		P("M8 86 L50 14 L92 86 Z", "orange"),
		P("M50 40 L34 86 L66 86 Z", "brown"),
		P("M50 40 L44 86", "none", 2),
	],
	thumb: thumbsUp,
	"thumbs-up": [
		...thumbsUp,
		P(starPath(78, 16, 10, 4), "yellow", 2),
		P("M60 10 L64 20 M90 32 L80 34", "none", 2.5),
	],
	tiger: [
		C(24, 26, 11, "orange"),
		C(76, 26, 11, "orange"),
		C(50, 54, 34, "orange"),
		P(
			"M50 20 L50 32 M40 22 L43 32 M60 22 L57 32 M16 48 L28 52 M16 60 L28 60 M84 48 L72 52 M84 60 L72 60",
			"none",
			4,
		),
		E(50, 68, 16, 12, "white", 2.5),
		P("M45 60 L55 60 L50 66 Z", "pink", 2),
		eye(38, 48),
		eye(62, 48),
		P("M50 66 Q45 74 41 70 M50 66 Q55 74 59 70", "none", 2.5),
	],
	tomato: [
		E(50, 58, 38, 32, "red"),
		E(34, 48, 5, 8, "white", 0),
		P(starPath(50, 28, 16, 6), "green", 2.5),
		L(50, 28, 50, 16, "green", 4),
	],
	tooth: [
		P(
			"M26 20 Q38 12 50 20 Q62 12 74 20 Q86 30 80 50 Q76 64 74 84 Q72 92 66 88 L58 66 Q50 60 42 66 L34 88 Q28 92 26 84 Q24 64 20 50 Q14 30 26 20 Z",
			"white",
		),
		eye(40, 40),
		eye(60, 40),
		P("M42 50 Q50 56 58 50", "none", 2.5),
		P(starPath(84, 14, 8, 3, 4), "yellow", 1.5),
	],
	toothbrush: [
		P("M6 64 Q6 58 12 58 L90 58 Q96 58 96 64 Q96 70 90 70 L12 70 Q6 70 6 64 Z", "blue"),
		P("M62 36 L90 36 L90 58 L62 58 Z", "white"),
		P("M67 36 L67 58 M72.5 36 L72.5 58 M78 36 L78 58 M83.5 36 L83.5 58", "none", 2),
		P("M60 36 Q60 26 70 28 Q78 20 86 26 Q94 28 92 36 Z", "sky", 2.5),
	],
	top: [
		P("M4 74 Q14 82 24 78 M76 78 Q86 82 96 74", "none", 2.5),
		P("M45 10 L55 10 L55 34 L45 34 Z", "blue"),
		P("M12 46 Q50 24 88 46 Q80 64 50 90 Q20 64 12 46 Z", "red"),
		P("M13 48 Q50 64 87 48 L79 58 Q50 72 21 58 Z", "yellow", 2),
		C(50, 9, 5, "blue"),
	],
	tractor: [
		P("M40 48 L88 48 L88 72 L40 72 Z", "green"),
		L(78, 48, 78, 28, "ink", 4),
		P("M22 24 L50 24 L50 72 L22 72 Z", "green"),
		P("M18 18 L54 18 L54 24 L18 24 Z", "red"),
		P("M28 30 L44 30 L44 46 L28 46 Z", "sky", 2.5),
		C(34, 74, 20, "ink"),
		C(34, 74, 9, "yellow", 2.5),
		C(78, 80, 12, "ink"),
		C(78, 80, 5, "yellow", 2),
	],
	train: [
		C(26, 10, 6, "gray", 2),
		P("M20 22 L32 22 L30 44 L22 44 Z", "black"),
		P("M14 44 L56 44 L56 74 L14 74 Z", "blue"),
		P("M52 20 L90 20 L90 28 L86 28 L86 74 L56 74 L56 28 L52 28 Z", "red"),
		P("M64 36 L78 36 L78 50 L64 50 Z", "sky", 2.5),
		...wheel(24, 80, 8),
		...wheel(46, 80, 8),
		...wheel(74, 78, 11),
	],
	troll: [
		P("M22 46 L4 30 L24 38 Z", "green"),
		P("M78 46 L96 30 L76 38 Z", "green"),
		C(50, 54, 30, "green"),
		P("M24 38 L28 16 L36 30 L42 10 L50 28 L58 10 L64 30 L72 16 L76 38 Q50 26 24 38 Z", "orange"),
		P("M34 40 L44 44 M66 40 L56 44", "none", 3.5),
		eye(40, 50),
		eye(60, 50),
		E(50, 60, 9, 8, "lightgreen"),
		P("M34 72 Q50 84 66 72", "none", 3),
		P("M40 74 L42 80 L46 76 Z M54 76 L58 80 L60 74 Z", "white", 1.5),
	],
	truck: [
		P("M6 24 L62 24 L62 72 L6 72 Z", "yellow"),
		P("M62 38 L84 38 L94 54 L94 72 L62 72 Z", "red"),
		P("M68 43 L82 43 L89 54 L68 54 Z", "sky", 2.5),
		...wheel(22, 74),
		...wheel(78, 74),
	],
	tub: [
		C(24, 42, 8, "white"),
		C(38, 36, 10, "white"),
		C(56, 38, 9, "white"),
		C(72, 42, 8, "white"),
		C(62, 24, 5, "white", 2),
		P("M84 46 L84 30 Q84 24 90 24 L94 24", "none", 4),
		L(22, 82, 18, 94, "ink", 4),
		L(78, 82, 82, 94, "ink", 4),
		P("M8 46 L92 46 L92 52 Q90 82 70 84 L30 84 Q10 82 8 52 Z", "sky"),
	],
	tube: [
		P("M76 44 Q88 38 94 44 Q98 52 88 56 Q82 58 76 56 Z", "white", 2.5),
		P("M68 42 L78 42 L78 58 L68 58 Z", "white"),
		P("M16 30 L60 38 L68 42 L68 58 L60 62 L16 70 Z", "blue"),
		P("M24 44 L56 46 L56 54 L24 56 Z", "white", 2),
		P("M8 28 L16 30 L16 70 L8 72 Z", "gray"),
	],
	tulip: [
		L(50, 58, 50, 94, "green", 5),
		P("M50 88 Q30 80 26 58 Q40 66 50 80 Z", "green"),
		P("M50 84 Q70 76 76 54 Q62 62 50 76 Z", "green"),
		P("M30 24 L40 36 L50 20 L60 36 L70 24 Q76 50 62 58 Q50 64 38 58 Q24 50 30 24 Z", "pink"),
	],
	turtle: [
		E(28, 78, 8, 7, "lightgreen"),
		E(70, 78, 8, 7, "lightgreen"),
		P("M10 72 L2 76 L10 78 Z", "lightgreen", 2),
		C(86, 60, 10, "lightgreen"),
		eye(89, 57, 2.2),
		P("M12 72 Q14 30 50 30 Q86 30 88 72 Z", "green"),
		P("M30 72 L36 52 L50 44 L64 52 L70 72 M36 52 L50 60 L64 52 M50 44 L50 32", "none", 2),
		P("M8 70 L92 70 L92 76 L8 76 Z", "yellow"),
	],
	"two-bells": [
		P("M28 26 Q50 36 72 26", "none", 3),
		...bell(28),
		...bell(72),
		P("M50 30 L40 22 L40 38 Z M50 30 L60 22 L60 38 Z", "red", 2),
	],
	"two-dogs": [...littleDog(26, 50, "tan", "brown"), ...littleDog(74, 50, "white", "black")],
	"two-ducks": [
		...littleDuck(30, 54),
		...littleDuck(76, 54),
		P("M0 66 Q12 60 25 66 Q37 72 50 66 Q62 60 75 66 Q87 72 100 66 L100 100 L0 100 Z", "sky"),
	],
	"umbrella-rain": [
		P("M50 50 L50 82 Q50 90 42 90 Q36 90 36 84", "none", 4),
		P("M12 50 C12 18 88 18 88 50 Q79 43 69 50 Q59 43 50 50 Q41 43 31 50 Q21 43 12 50 Z", "purple"),
		drop(10, 14, 0.7),
		drop(30, 8, 0.7),
		drop(90, 14, 0.7),
		drop(14, 72, 0.7),
		drop(86, 74, 0.7),
	],
	unicorn: [
		P("M30 92 L34 54 Q32 30 50 24 Q66 20 76 34 L88 52 Q92 60 84 64 L70 60 Q60 66 58 92 Z", "white"),
		P("M46 26 L44 12 L54 22 Z", "white"),
		P("M54 24 L66 2 L62 28 Z", "yellow"),
		P("M57 18 L63 16 M56 22 L62 21", "none", 1.5),
		P("M42 22 Q30 22 30 32 Q20 36 26 46 Q16 52 24 60 Q16 68 26 74 L34 56 Q32 34 46 26 Z", "purple"),
		eye(64, 40),
		C(84, 56, 1.6, "ink", 0.5),
	],
	up: [P("M50 8 L88 48 L64 48 L64 92 L36 92 L36 48 L12 48 Z", "green")],
	vase: [
		L(44, 44, 34, 20, "green", 3),
		L(50, 44, 50, 14, "green", 3),
		L(56, 44, 66, 20, "green", 3),
		C(34, 18, 7, "red"),
		C(50, 12, 7, "yellow"),
		C(66, 18, 7, "pink"),
		P("M36 46 L64 46 Q62 54 70 66 Q76 80 64 92 L36 92 Q24 80 30 66 Q38 54 36 46 Z", "blue"),
		P("M32 42 L68 42 L68 48 L32 48 Z", "blue"),
		P("M29 70 L36 64 L43 70 L50 64 L57 70 L64 64 L71 70", "none", 3),
	],
	vest: [
		P("M28 12 L40 12 L48 42 L48 90 L18 90 L18 40 Q28 34 28 12 Z", "orange"),
		P("M72 12 L60 12 L52 42 L52 90 L82 90 L82 40 Q72 34 72 12 Z", "orange"),
		P("M18 60 L48 60 L48 67 L18 67 Z", "yellow", 2),
		P("M52 60 L82 60 L82 67 L52 67 Z", "yellow", 2),
	],
	vet: [
		E(22, 54, 9, 18, "brown"),
		E(78, 54, 9, 18, "brown"),
		C(50, 56, 28, "tan"),
		P("M24 42 Q50 26 76 42 L74 50 Q50 36 26 50 Z", "white", 2.5),
		eye(40, 56),
		eye(60, 56),
		E(50, 70, 12, 9, "white", 2.5),
		E(50, 66, 5, 3.5, "ink", 1),
		C(84, 16, 12, "white", 2.5),
		P(
			"M81 7 L87 7 L87 13 L93 13 L93 19 L87 19 L87 25 L81 25 L81 19 L75 19 L75 13 L81 13 Z",
			"red",
			1.5,
		),
	],
	volcano: [
		C(42, 16, 9, "gray"),
		C(56, 10, 9, "gray"),
		C(66, 20, 7, "gray"),
		P("M42 32 Q40 20 50 16 Q60 20 58 32 Z", "red"),
		P("M6 90 L36 30 L64 30 L94 90 Z", "brown"),
		P("M36 30 L64 30 L60 42 Q56 50 53 40 Q50 54 46 42 Q42 50 40 38 Z", "orange"),
	],
	walk: [
		L(10, 94, 90, 94, "green", 3),
		P("M50 32 L42 46 L40 54 M50 32 L58 46 L64 52", "none", 4),
		P("M50 58 L42 74 L38 90 L32 90 M50 58 L58 74 L62 90 L68 90", "none", 4),
		L(50, 28, 50, 58, "green", 10),
		C(50, 16, 10, "tan"),
		eye(54, 14, 1.8),
	],
	watch: [
		P("M38 4 L62 4 L62 96 L38 96 Z", "brown"),
		P("M76 46 L82 46 L82 54 L76 54 Z", "yellow", 2),
		C(50, 50, 27, "yellow"),
		C(50, 50, 20, "white", 2.5),
		L(50, 50, 50, 37, "ink", 3),
		L(50, 50, 60, 55, "ink", 3),
	],
	water: [
		P("M0 58 Q12 50 25 58 Q37 66 50 58 Q62 50 75 58 Q87 66 100 58 L100 100 L0 100 Z", "blue"),
		P("M0 76 Q12 68 25 76 Q37 84 50 76 Q62 68 75 76 Q87 84 100 76 L100 100 L0 100 Z", "sky"),
		drop(50, 26, 2.2),
	],
	wave: [
		finger(36, 22, 60, 11, -6),
		finger(48, 12, 60, 11, -2),
		finger(60, 14, 60, 11, 2),
		finger(71, 24, 62, 10, 6),
		P("M30 62 Q14 56 12 46 Q12 40 18 42 Q26 48 34 52 Z", "tan"),
		P("M30 54 L78 54 Q80 78 66 88 L42 88 Q30 80 30 54 Z", "tan"),
		P("M84 20 Q92 30 88 42 M90 12 Q100 28 94 48", "none", 2.5),
	],
	whale: [
		P("M38 28 Q34 14 26 12 M38 28 Q40 12 48 10 M38 28 Q44 18 54 18", "none", 3),
		P(
			"M10 56 Q12 30 46 30 Q76 30 80 52 L94 36 Q98 50 92 58 Q98 66 94 78 L80 64 Q70 82 42 80 Q12 78 10 56 Z",
			"blue",
		),
		P("M14 64 Q40 72 72 66 Q60 80 40 78 Q20 76 14 64 Z", "white", 2),
		eye(26, 50, 2.6),
		P("M14 58 Q22 64 32 60", "none", 2.5),
		P("M44 66 Q50 76 58 70", "none", 2),
	],
	wig: [
		P(scallopPath(50, 50, 38, 36, 14), "purple"),
		C(50, 58, 22, "tan"),
		P(scallopPath(50, 32, 20, 8, 8), "purple", 2.5),
		eye(42, 58),
		eye(58, 58),
		P("M42 68 Q50 74 58 68", "none", 2.5),
	],
	wind: [
		P("M8 34 L58 34 Q74 34 74 22 Q74 12 64 12 Q56 12 56 20", "none", 5),
		P("M4 54 L76 54 Q92 54 92 66 Q92 78 80 78 Q70 78 70 70", "none", 5),
		P("M14 74 L46 74", "none", 5),
		leaf(84, 30, "orange", 0.8),
		leaf(56, 88, "green", 0.8),
	],
	window: [
		P("M16 12 L84 12 L84 84 L16 84 Z", "brown"),
		P("M22 18 L78 18 L78 78 L22 78 Z", "sky", 2.5),
		P("M50 18 L50 78 M22 48 L78 48", "none", 4),
		P("M28 30 L36 24 M30 40 L42 30", "none", 2),
		P("M10 84 L90 84 L90 92 L10 92 Z", "brown"),
	],
	worm: [
		C(14, 76, 8, "darkpink"),
		C(25, 72, 9, "darkpink"),
		C(37, 70, 9.5, "darkpink"),
		C(49, 72, 10, "darkpink"),
		C(61, 74, 10, "darkpink"),
		C(72, 68, 10.5, "darkpink"),
		C(78, 52, 14, "darkpink"),
		eye(73, 49, 2.4),
		eye(84, 49, 2.4),
		P("M73 58 Q78 62 84 58", "none", 2.5),
	],
	write: [
		P("M10 14 L70 14 L70 90 L10 90 Z", "white"),
		P("M18 30 L60 30 M18 44 L60 44 M18 58 L40 58", "none", 2, "gray"),
		P("M18 76 Q22 66 26 76 Q30 86 34 76 Q38 66 42 76 Q46 84 48 80", "none", 3, "blue"),
		P("M48 80 L60.8 71.7 L50.8 65.1 Z", "tan"),
		P("M60.8 71.7 L86.3 33.4 L76.3 26.8 L50.8 65.1 Z", "yellow"),
		P("M86.3 33.4 L89.6 28.4 L79.6 21.8 L76.3 26.8 Z", "gray"),
		P("M89.6 28.4 Q94 21 90 17 Q86 13 79.6 21.8 Z", "pink"),
		P("M48 80 L52.6 77 L49.4 74.8 Z", "ink", 1),
	],
	yarn: [
		P("M72 70 Q90 78 82 90 Q76 98 94 96", "none", 3),
		C(46, 50, 32, "pink"),
		P(
			"M20 34 Q46 46 70 24 M16 52 Q46 66 76 38 M22 70 Q50 80 78 56 M34 20 Q24 50 40 80",
			"none",
			2.5,
		),
	],
	yellow: splat("yellow"),
	yawn: [
		C(50, 52, 40, "yellow"),
		P("M24 42 Q32 34 40 42 M60 42 Q68 34 76 42", "none", 3.5),
		E(80, 50, 2.6, 4, "sky", 1.5),
		E(50, 70, 13, 16, "darkpink", 3),
		P("M40 78 Q50 72 60 78 Q58 86 50 86 Q42 86 40 78 Z", "pink", 2),
	],
	"yo-yo": [
		P("M50 32 L50 8 Q50 2 44 4 Q40 8 46 10", "none", 2),
		C(50, 62, 30, "blue"),
		C(50, 62, 18, "sky", 2.5),
		C(50, 62, 6, "yellow", 2),
		P("M14 78 Q8 64 14 50 M86 78 Q92 64 86 50", "none", 2.5),
	],
	zebra: [
		P("M34 22 L30 4 L44 16 Z", "white"),
		P("M66 22 L70 4 L56 16 Z", "white"),
		P("M42 14 L46 4 L50 12 L54 4 L58 14 Z", "black"),
		P("M32 30 Q32 14 50 14 Q68 14 68 30 L64 68 Q50 72 36 68 Z", "white"),
		P(
			"M33 30 L44 34 M67 30 L56 34 M33 42 L43 45 M67 42 L57 45 M35 54 L44 55 M65 54 L56 55 M50 16 L50 28",
			"none",
			4,
		),
		E(50, 74, 17, 15, "gray"),
		eye(41, 38),
		eye(59, 38),
		E(44, 76, 2.5, 3.5, "ink", 0.5),
		E(56, 76, 2.5, 3.5, "ink", 0.5),
	],
	zero: [E(50, 50, 30, 42, "blue"), E(50, 50, 13, 26, "white")],
	zip: [
		P("M8 6 L36 6 L50 54 L50 96 L8 96 Z", "blue"),
		P("M92 6 L64 6 L50 54 L50 96 L92 96 Z", "blue"),
		P(zipTeeth(), "gray", 1.5),
		P(
			"M38 12 L44 12 M40 20 L46 20 M42 28 L48 28 M62 12 L56 12 M60 20 L54 20 M58 28 L52 28",
			"none",
			3,
		),
		P("M41 40 L59 40 L56 58 L44 58 Z", "gray"),
		P("M45 56 L55 56 L57 80 Q50 88 43 80 Z", "yellow"),
		C(50, 76, 3, "white", 2),
	],
} satisfies Record<string, Prim[]>

export const MORE_WORDS_C: Record<
	keyof typeof MORE_PICTURES_C,
	{ word: string; syllables: number }
> = {
	paint: { word: "paint", syllables: 1 },
	pan: { word: "pan", syllables: 1 },
	park: { word: "park", syllables: 1 },
	path: { word: "path", syllables: 1 },
	peach: { word: "peach", syllables: 1 },
	pear: { word: "pear", syllables: 1 },
	peas: { word: "peas", syllables: 1 },
	pencil: { word: "pencil", syllables: 2 },
	penguin: { word: "penguin", syllables: 2 },
	pet: { word: "pet", syllables: 1 },
	phone: { word: "phone", syllables: 1 },
	pie: { word: "pie", syllables: 1 },
	pine: { word: "pine", syllables: 1 },
	pizza: { word: "pizza", syllables: 2 },
	plant: { word: "plant", syllables: 1 },
	plate: { word: "plate", syllables: 1 },
	police: { word: "police", syllables: 2 },
	pop: { word: "pop", syllables: 1 },
	popcorn: { word: "popcorn", syllables: 2 },
	potato: { word: "potato", syllables: 3 },
	pumpkin: { word: "pumpkin", syllables: 2 },
	pup: { word: "pup", syllables: 1 },
	question: { word: "question", syllables: 2 },
	rabbit: { word: "rabbit", syllables: 2 },
	rain: { word: "rain", syllables: 1 },
	raindrop: { word: "raindrop", syllables: 2 },
	rake: { word: "rake", syllables: 1 },
	ram: { word: "ram", syllables: 1 },
	rat: { word: "rat", syllables: 1 },
	read: { word: "read", syllables: 1 },
	red: { word: "red", syllables: 1 },
	"red-block": { word: "red block", syllables: 2 },
	ride: { word: "ride", syllables: 1 },
	ring: { word: "ring", syllables: 1 },
	robe: { word: "robe", syllables: 1 },
	robot: { word: "robot", syllables: 2 },
	rock: { word: "rock", syllables: 1 },
	rocket: { word: "rocket", syllables: 2 },
	rope: { word: "rope", syllables: 1 },
	rose: { word: "rose", syllables: 1 },
	run: { word: "run", syllables: 1 },
	sad: { word: "sad", syllables: 1 },
	sailboat: { word: "sailboat", syllables: 2 },
	"long-scarf": { word: "scarf", syllables: 1 },
	scarf: { word: "scarf", syllables: 1 },
	school: { word: "school", syllables: 1 },
	scissors: { word: "scissors", syllables: 2 },
	seal: { word: "seal", syllables: 1 },
	seed: { word: "seed", syllables: 1 },
	shark: { word: "shark", syllables: 1 },
	sheep: { word: "sheep", syllables: 1 },
	shell: { word: "shell", syllables: 1 },
	ship: { word: "ship", syllables: 1 },
	shirt: { word: "shirt", syllables: 1 },
	shoe: { word: "shoe", syllables: 1 },
	shovel: { word: "shovel", syllables: 2 },
	sit: { word: "sit", syllables: 1 },
	six: { word: "six", syllables: 1 },
	sled: { word: "sled", syllables: 1 },
	sleep: { word: "sleep", syllables: 1 },
	sleepy: { word: "sleepy", syllables: 2 },
	slide: { word: "slide", syllables: 1 },
	"slow-snail": { word: "snail", syllables: 1 },
	"small-mouse": { word: "mouse", syllables: 1 },
	snail: { word: "snail", syllables: 1 },
	snowball: { word: "snowball", syllables: 2 },
	snowflake: { word: "snowflake", syllables: 2 },
	snowman: { word: "snowman", syllables: 2 },
	soap: { word: "soap", syllables: 1 },
	spider: { word: "spider", syllables: 2 },
	spoon: { word: "spoon", syllables: 1 },
	sprout: { word: "sprout", syllables: 1 },
	sunflower: { word: "sunflower", syllables: 3 },
	swim: { word: "swim", syllables: 1 },
	tag: { word: "tag", syllables: 1 },
	tape: { word: "tape", syllables: 1 },
	teacher: { word: "teacher", syllables: 2 },
	"teddy bear": { word: "teddy bear", syllables: 3 },
	teeth: { word: "teeth", syllables: 1 },
	ten: { word: "ten", syllables: 1 },
	tent: { word: "tent", syllables: 1 },
	thumb: { word: "thumb", syllables: 1 },
	"thumbs-up": { word: "thumbs up", syllables: 2 },
	tiger: { word: "tiger", syllables: 2 },
	tomato: { word: "tomato", syllables: 3 },
	tooth: { word: "tooth", syllables: 1 },
	toothbrush: { word: "toothbrush", syllables: 2 },
	top: { word: "top", syllables: 1 },
	tractor: { word: "tractor", syllables: 2 },
	train: { word: "train", syllables: 1 },
	troll: { word: "troll", syllables: 1 },
	truck: { word: "truck", syllables: 1 },
	tub: { word: "tub", syllables: 1 },
	tube: { word: "tube", syllables: 1 },
	tulip: { word: "tulip", syllables: 2 },
	turtle: { word: "turtle", syllables: 2 },
	"two-bells": { word: "two bells", syllables: 2 },
	"two-dogs": { word: "two dogs", syllables: 2 },
	"two-ducks": { word: "two ducks", syllables: 2 },
	"umbrella-rain": { word: "umbrella", syllables: 3 },
	unicorn: { word: "unicorn", syllables: 3 },
	up: { word: "up", syllables: 1 },
	vase: { word: "vase", syllables: 1 },
	vest: { word: "vest", syllables: 1 },
	vet: { word: "vet", syllables: 1 },
	volcano: { word: "volcano", syllables: 3 },
	walk: { word: "walk", syllables: 1 },
	watch: { word: "watch", syllables: 1 },
	water: { word: "water", syllables: 2 },
	wave: { word: "wave", syllables: 1 },
	whale: { word: "whale", syllables: 1 },
	wig: { word: "wig", syllables: 1 },
	wind: { word: "wind", syllables: 1 },
	window: { word: "window", syllables: 2 },
	worm: { word: "worm", syllables: 1 },
	write: { word: "write", syllables: 1 },
	yarn: { word: "yarn", syllables: 1 },
	yellow: { word: "yellow", syllables: 2 },
	yawn: { word: "yawn", syllables: 1 },
	"yo-yo": { word: "yo-yo", syllables: 2 },
	zebra: { word: "zebra", syllables: 2 },
	zero: { word: "zero", syllables: 2 },
	zip: { word: "zip", syllables: 1 },
}
