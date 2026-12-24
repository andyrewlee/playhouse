/**
 * More pictures, for words starting a to f. Same rules as index.ts: a 100 x 100 box, y runs down,
 * bold simple shapes a 3-year-old can name, and a WORDS entry for each picture.
 */
import type { Paint } from "./paint"
import { C, E, L, P, eye, starPath, type Prim } from "./prims"

type Pt = readonly [number, number]

/** Move every point of a path made of M, L, Q, C and Z commands (absolute coordinates only). */
const mapPath = (d: string, f: (x: number, y: number) => Pt): string => {
	const out: string[] = []
	let nums: number[] = []
	const flush = () => {
		for (let i = 0; i + 1 < nums.length; i += 2) {
			const [x, y] = f(nums[i] as number, nums[i + 1] as number)
			out.push(`${Number(x.toFixed(2))} ${Number(y.toFixed(2))}`)
		}
		nums = []
	}
	for (const tok of d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? []) {
		if (/[A-Za-z]/.test(tok)) {
			flush()
			out.push(tok)
		} else nums.push(Number(tok))
	}
	flush()
	return out.join(" ")
}

/** Turn a path about (cx, cy) by deg degrees (clockwise on screen). */
const turn = (d: string, deg: number, cx = 50, cy = 50): string => {
	const a = (deg * Math.PI) / 180
	return mapPath(d, (x, y) => [
		cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a),
		cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a),
	])
}

/** Mirror a path left to right. */
const flip = (d: string): string => mapPath(d, (x, y) => [100 - x, y])

const wheel = (x: number, y: number, r = 9): Prim[] => [
	C(x, y, r, "ink"),
	C(x, y, r * 0.4, "gray", 2),
]

const pts = (p: readonly Pt[]) => `M${p.map(([x, y]) => `${x} ${y}`).join(" L")}`

/** A small child seen from the front: arms and legs are lists of points from the shoulder or hip. */
const kid = (o: {
	la: readonly Pt[]
	ra: readonly Pt[]
	ll: readonly Pt[]
	rl: readonly Pt[]
	shirt: Paint
}): Prim[] => {
	const lh = o.la[o.la.length - 1] ?? [40, 50]
	const rh = o.ra[o.ra.length - 1] ?? [60, 50]
	const lf = o.ll[o.ll.length - 1] ?? [44, 90]
	const rf = o.rl[o.rl.length - 1] ?? [56, 90]
	return [
		P(pts([[46, 60], ...o.ll]), "none", 6),
		P(pts([[54, 60], ...o.rl]), "none", 6),
		P(pts([[43, 40], ...o.la]), "none", 5),
		P(pts([[57, 40], ...o.ra]), "none", 5),
		P("M41 36 L59 36 L61 64 L39 64 Z", o.shirt),
		C(lh[0], lh[1], 4, "tan", 2),
		C(rh[0], rh[1], 4, "tan", 2),
		E(lf[0], lf[1], 5, 3, "ink", 1),
		E(rf[0], rf[1], 5, 3, "ink", 1),
		C(50, 24, 12, "tan"),
		P("M38 23 Q37 10 50 10 Q63 10 62 23 Q57 16 50 17 Q43 16 38 23 Z", "brown", 2.5),
		eye(45.5, 24, 1.8),
		eye(54.5, 24, 1.8),
		P("M45 29 Q50 33 55 29", "none", 2),
	]
}

/** Head and shoulders of a person; extra prims (hair, hats, tools) go on top. */
const bust = (shirt: Paint, top: Prim[], mouth = "M42 54 Q50 61 58 54"): Prim[] => [
	P("M12 98 Q12 70 50 70 Q88 70 88 98 Z", shirt),
	C(26, 44, 5, "tan", 2.5),
	C(74, 44, 5, "tan", 2.5),
	C(50, 44, 24, "tan"),
	eye(41, 42),
	eye(59, 42),
	P(mouth, "none", 3),
	...top,
]

const shortHair = P("M26 42 Q24 16 50 16 Q76 16 74 42 Q70 28 50 28 Q30 28 26 42 Z", "brown")

const elephant: Prim[] = [
	P("M72 56 Q88 60 90 76", "none", 3),
	P("M34 64 L34 90 L48 90 L48 64 Z", "gray"),
	P("M62 64 L62 90 L76 90 L76 64 Z", "gray"),
	E(58, 54, 30, 22, "gray"),
	P("M20 40 Q4 52 8 78 Q10 86 16 84 Q20 82 16 74 Q16 60 28 52 Z", "gray"),
	C(28, 40, 18, "gray"),
	E(42, 44, 12, 17, "gray"),
	eye(22, 36, 2.6),
	P("M20 54 Q22 62 30 62", "none", 4, "white"),
]

const bicycle = (frame: Paint): Prim[] => [
	C(24, 66, 18, "none", 4),
	C(76, 66, 18, "none", 4),
	P("M24 66 L48 66 L38 40 Z M38 40 L70 40 L48 66 M70 40 L76 66", "none", 5, frame),
	P("M70 40 L66 28 L76 26", "none", 4),
	E(37, 37, 8, 3.5, "ink", 1),
	C(48, 66, 4.5, "gray", 2),
	C(24, 66, 3, "gray", 2),
	C(76, 66, 3, "gray", 2),
]

const bowl = (fill: Paint): Prim[] => [
	P("M38 82 L62 82 L60 90 L40 90 Z", fill),
	P("M8 44 L92 44 Q90 84 50 86 Q10 84 8 44 Z", fill),
	E(50, 44, 42, 9, "white"),
]

const note = (x: number, y: number): Prim[] => [
	P(`M${x + 4} ${y} L${x + 4} ${y - 16} Q${x + 12} ${y - 12} ${x + 11} ${y - 4}`, "none", 2.5),
	E(x, y, 5, 4, "ink", 0.5),
]

/** A cube seen from the front and above, each face its own colour. */
const cube = (front: Paint, topFace: Paint, side: Paint): Prim[] => [
	P("M14 34 L62 34 L62 86 L14 86 Z", front),
	P("M14 34 L36 14 L84 14 L62 34 Z", topFace),
	P("M62 34 L84 14 L84 66 L62 86 Z", side),
]

const block = (x: number, y: number, s: number, fill: Paint): Prim[] => [
	P(`M${x} ${y} L${x + s} ${y} L${x + s} ${y + s} L${x} ${y + s} Z`, fill),
	P(
		`M${x + 5} ${y + 5} L${x + s - 5} ${y + 5} L${x + s - 5} ${y + s - 5} L${x + 5} ${y + s - 5} Z`,
		"none",
		2,
	),
]

const mitten = "M23 92 L23 46 Q23 28 34 28 Q45 28 45 46 L45 92 Z M23 70 Q12 66 12 56 Q14 48 23 54"

const crayonBody = "M42 26 L50 6 L58 26 Z M42 26 L58 26 L58 92 L42 92 Z"

const brushParts = {
	handle: "M45 94 L55 94 L57 46 L43 46 Z",
	ferrule: "M42 46 L58 46 L58 34 L42 34 Z",
	bristles: "M42 34 Q40 18 50 6 Q60 18 58 34 Z",
	paint: "M45 18 Q50 8 50 6 Q50 8 55 18 Q50 22 45 18 Z",
}

const fanBlade = "M50 40 Q38 22 46 12 Q58 10 56 24 Q54 32 50 40 Z"

const claw = "M24 26 Q8 26 10 12 Q14 4 24 10 L18 18 L28 18 Q32 24 24 26 Z"

export const MORE_PICTURES_A = {
	airplane: [
		P("M44 44 L58 44 L48 22 L38 22 Z", "blue"),
		P("M10 46 L6 22 L18 22 L32 44 Z", "red"),
		P("M8 52 Q8 42 22 42 L78 42 Q92 42 95 51 Q92 60 78 60 L22 60 Q8 60 8 52 Z", "white"),
		P("M80 44 Q88 45 92 50 L80 50 Z", "sky", 2),
		C(40, 50, 3.2, "sky", 2),
		C(52, 50, 3.2, "sky", 2),
		C(64, 50, 3.2, "sky", 2),
		P("M42 54 L60 54 L46 84 L34 84 Z", "blue"),
	],
	alligator: [
		P("M30 60 L28 76 L40 76 L42 60 Z", "green"),
		P("M58 60 L56 76 L68 76 L70 60 Z", "green"),
		P("M4 58 Q24 44 50 46 L74 46 Q92 46 96 54 Q94 62 80 62 L50 66 Q26 70 4 58 Z", "green"),
		P("M20 50 L24 44 L28 49 L32 43 L36 48 L40 42 L44 47", "none", 2.5),
		P("M74 56 L95 56", "none", 2),
		P("M77 56 L79 60.5 L81 56 Z M85 56 L87 60 L89 56 Z", "white", 1.5),
		C(70, 45, 6, "green"),
		eye(71, 44, 2.4),
		C(92, 51, 1.3, "ink", 0.5),
	],
	angry: [
		C(50, 50, 42, "red"),
		eye(36, 44, 4),
		eye(64, 44, 4),
		P("M24 28 L44 37 M76 28 L56 37", "none", 5),
		P("M34 72 Q50 62 66 72", "none", 4),
	],
	ant: [
		P("M46 56 L38 64 L32 80", "none", 3),
		P("M52 58 L52 68 L48 82", "none", 3),
		P("M58 56 L66 66 L72 80", "none", 3),
		P("M80 37 Q84 22 92 20 M74 36 Q72 22 78 14", "none", 2.5),
		E(26, 54, 17, 13, "brown"),
		E(52, 52, 10, 8, "brown"),
		C(76, 46, 11, "brown"),
		eye(80, 44, 2.4),
	],
	baby: [
		C(18, 54, 6, "tan"),
		C(82, 54, 6, "tan"),
		C(50, 54, 32, "tan"),
		P("M48 23 Q40 12 50 10 Q58 11 54 18", "none", 3),
		eye(40, 50),
		eye(60, 50),
		C(31, 62, 5, "pink", 0),
		C(69, 62, 5, "pink", 0),
		P("M43 66 Q50 72 57 66", "none", 3),
	],
	bag: [
		P("M34 40 Q34 14 50 14 Q66 14 66 40", "none", 5),
		P("M20 36 L80 36 L86 90 L14 90 Z", "orange"),
		P("M20 46 L80 46", "none", 2),
	],
	"baseball-bat": [
		C(19, 87, 5, "tan"),
		P("M17 84 L43 56 L74 15 Q82 9 87 18 Q88 22 86 25 L47 60 L22 88 Z", "tan"),
		C(30, 30, 13, "white"),
		P("M22 21 Q28 30 22 39 M38 21 Q32 30 38 39", "none", 2, "red"),
	],
	basket: [
		P("M24 46 Q24 10 50 10 Q76 10 76 46", "none", 5, "brown"),
		P("M16 48 L84 48 L74 88 L26 88 Z", "brown"),
		P("M20 62 L80 62 M23 75 L77 75 M38 48 L41 88 M62 48 L59 88", "none", 2),
		P("M12 42 L88 42 L88 50 L12 50 Z", "tan"),
	],
	bath: [
		P("M84 46 L84 20 Q84 14 78 14 L70 14 L70 20 L78 20 L78 46 Z", "gray"),
		C(30, 40, 8, "sky", 2),
		C(45, 35, 10, "sky", 2),
		C(60, 40, 8, "sky", 2),
		C(52, 22, 4, "sky", 2),
		L(26, 80, 22, 90, "ink", 5),
		L(74, 80, 78, 90, "ink", 5),
		P("M6 46 L94 46 L92 54 Q88 80 70 80 L30 80 Q12 80 8 54 Z", "white"),
	],
	beach: [
		C(80, 20, 11, "yellow"),
		P("M2 54 Q14 48 26 54 Q38 60 50 54 Q62 48 74 54 Q86 60 98 54 L98 74 L2 74 Z", "blue"),
		P("M2 72 Q50 62 98 72 L98 96 L2 96 Z", "tan"),
		L(37, 30, 31, 88, "ink", 3.5),
		P("M10 42 Q34 6 64 32 Q52 30 46 36 Q38 30 28 38 Q20 34 10 42 Z", "red"),
		P("M64 88 L80 88 L78 74 L66 74 Z", "blue"),
	],
	bear: [
		C(24, 24, 11, "brown"),
		C(76, 24, 11, "brown"),
		C(24, 24, 5, "tan", 2),
		C(76, 24, 5, "tan", 2),
		C(50, 54, 34, "brown"),
		E(50, 66, 14, 11, "tan"),
		E(50, 60, 6, 4, "ink", 1),
		P("M44 70 Q50 75 56 70", "none", 2.5),
		eye(37, 47),
		eye(63, 47),
	],
	"bee-honey": [
		P("M24 40 Q8 90 50 90 Q92 90 76 40 Z", "yellow"),
		P("M20 30 L80 30 L80 42 L20 42 Z", "brown"),
		P("M30 42 Q30 56 35 56 Q40 56 40 42 Z M58 42 Q58 62 63 62 Q68 62 68 42 Z", "orange", 2),
		E(77, 13, 5, 4, "sky", 2),
		E(80, 20, 9, 6, "yellow"),
		L(80, 14.5, 80, 25.5, "ink", 2.5),
		eye(86, 19, 1.5),
	],
	bell: [
		C(50, 12, 6, "none", 3),
		C(50, 80, 8, "gray"),
		P("M50 17 Q26 18 26 50 L22 70 L78 70 L74 50 Q74 18 50 17 Z", "yellow"),
		P("M14 70 L86 70 L86 78 L14 78 Z", "yellow"),
		P("M14 36 L6 30 M86 36 L94 30", "none", 2.5),
	],
	bench: [
		L(20, 24, 20, 58, "gray", 5),
		L(80, 24, 80, 58, "gray", 5),
		L(18, 62, 16, 88, "ink", 5),
		L(82, 62, 84, 88, "ink", 5),
		P("M10 22 L90 22 L90 31 L10 31 Z", "brown"),
		P("M10 36 L90 36 L90 45 L10 45 Z", "brown"),
		P("M6 54 L94 54 L94 64 L6 64 Z", "brown"),
	],
	bicycle: bicycle("red"),
	"big-elephant": elephant,
	bike: bicycle("blue"),
	bird: [
		P("M28 52 L6 42 L10 62 Z", "blue"),
		L(44, 72, 42, 88, "orange", 3),
		L(56, 72, 58, 88, "orange", 3),
		E(48, 56, 26, 20, "blue"),
		C(70, 38, 14, "blue"),
		P("M83 34 L96 39 L83 44 Z", "orange", 2.5),
		eye(74, 35, 2.6),
		P("M30 52 Q46 40 60 54 Q44 66 30 52 Z", "sky", 2.5),
	],
	block: [
		...cube("red", "yellow", "blue"),
		P("M20 40 L56 40 L56 80 L20 80 Z", "none", 2),
		P("M28 76 L38 44 L48 76 M31.2 66 L44.8 66", "none", 5, "white"),
	],
	blocks: [
		...block(12, 58, 36, "red"),
		...block(52, 58, 36, "blue"),
		...block(32, 22, 36, "yellow"),
	],
	boat: [
		L(50, 62, 50, 8, "ink", 3),
		P("M53 10 L84 56 L53 56 Z", "white"),
		P("M47 18 L20 56 L47 56 Z", "red"),
		P("M50 8 L64 12 L50 16 Z", "yellow", 2),
		P("M8 60 L92 60 L78 82 L22 82 Z", "brown"),
		P(
			"M4 90 Q14 84 24 90 Q34 96 44 90 Q54 84 64 90 Q74 96 84 90 Q90 86 96 90",
			"none",
			3.5,
			"blue",
		),
	],
	bone: [
		C(22, 38, 10, "tan"),
		C(22, 62, 10, "tan"),
		C(78, 38, 10, "tan"),
		C(78, 62, 10, "tan"),
		P("M22 45 L78 45 L78 55 L22 55 Z", "tan", 0),
		L(29, 45, 71, 45, "ink", 3),
		L(29, 55, 71, 55, "ink", 3),
	],
	boot: [
		P("M30 10 L60 10 L60 58 Q86 58 90 76 L90 86 L26 86 L26 20 Z", "red"),
		P("M26 10 L64 10 L64 20 L26 20 Z", "red"),
		P("M24 84 L92 84 L92 94 L24 94 Z", "brown"),
	],
	bowl: bowl("blue"),
	"bowl-red": bowl("red"),
	"bowl-yellow": bowl("yellow"),
	boy: bust("blue", [shortHair]),
	bread: [
		P("M20 90 L20 48 Q6 42 12 28 Q22 12 50 12 Q78 12 88 28 Q94 42 80 48 L80 90 Z", "brown"),
		P("M27 84 L27 44 Q16 40 20 31 Q28 19 50 19 Q72 19 80 31 Q84 40 73 44 L73 84 Z", "tan", 2),
	],
	brush: [
		P(turn(brushParts.handle, 35), "red"),
		P(turn(brushParts.ferrule, 35), "gray"),
		P(turn(brushParts.bristles, 35), "brown"),
		P(turn(brushParts.paint, 35), "blue", 2),
	],
	bucket: [
		P("M20 36 Q50 -20 80 36", "none", 3.5),
		P("M22 32 L78 32 L70 88 L30 88 Z", "red"),
		P("M17 28 L83 28 L83 38 L17 38 Z", "red"),
		P("M25 56 L75 56 L73 68 L27 68 Z", "yellow", 2),
	],
	bug: [
		P(
			"M30 42 L12 32 M28 58 L10 58 M30 74 L14 86 M70 42 L88 32 M72 58 L90 58 M70 74 L86 86",
			"none",
			3,
		),
		P("M44 20 Q38 8 30 6 M56 20 Q62 8 70 6", "none", 2.5),
		C(50, 26, 12, "black"),
		E(50, 60, 26, 32, "green"),
		L(50, 30, 50, 92, "ink", 2.5),
		E(40, 46, 4, 6, "lightgreen", 0),
	],
	bun: [
		P("M10 72 Q10 30 50 30 Q90 30 90 72 Z", "tan"),
		P("M10 72 L90 72 Q90 84 78 84 L22 84 Q10 84 10 72 Z", "tan"),
		E(36, 48, 2.5, 4, "white", 1.5),
		E(50, 42, 2.5, 4, "white", 1.5),
		E(64, 48, 2.5, 4, "white", 1.5),
		E(44, 58, 2.5, 4, "white", 1.5),
		E(58, 58, 2.5, 4, "white", 1.5),
	],
	cactus: [
		P(
			"M22 54 L22 36 Q22 28 28 28 Q34 28 34 36 L34 50 L42 50 L42 66 L28 66 Q22 66 22 54 Z",
			"green",
		),
		P(
			"M78 44 L78 28 Q78 20 72 20 Q66 20 66 28 L66 42 L58 42 L58 58 L72 58 Q78 58 78 44 Z",
			"green",
		),
		P("M38 74 L38 20 Q38 8 50 8 Q62 8 62 20 L62 74 Z", "green"),
		P("M44 24 L48 28 M54 40 L58 44 M44 52 L48 56", "none", 2),
		C(50, 9, 5, "pink", 2),
		P("M28 72 L72 72 L66 94 L34 94 Z", "orange"),
	],
	calendar: [
		P("M14 18 L86 18 L86 90 L14 90 Z", "white"),
		P("M14 18 L86 18 L86 36 L14 36 Z", "red"),
		L(32, 10, 32, 24, "ink", 4),
		L(68, 10, 68, 24, "ink", 4),
		P("M14 54 L86 54 M14 72 L86 72 M32 36 L32 90 M50 36 L50 90 M68 36 L68 90", "none", 2),
		P("M54 58 L64 58 L64 68 L54 68 Z", "yellow", 2),
	],
	camera: [
		P("M34 28 L40 18 L60 18 L66 28 Z", "gray"),
		P(
			"M10 28 L90 28 Q94 28 94 34 L94 80 Q94 86 88 86 L12 86 Q6 86 6 80 L6 34 Q6 28 10 28 Z",
			"gray",
		),
		C(50, 57, 21, "black"),
		C(50, 57, 12, "sky"),
		C(45, 52, 3.5, "white", 0.5),
		P("M72 34 L86 34 L86 42 L72 42 Z", "yellow", 2),
	],
	can: [
		P("M24 22 L24 82 Q50 94 76 82 L76 22 Z", "gray"),
		P("M24 36 Q50 44 76 36 L76 68 Q50 76 24 68 Z", "red"),
		E(50, 22, 26, 8, "gray"),
		E(50, 22, 21, 5, "gray", 2),
	],
	candle: [
		P("M44 30 L44 22", "none", 2.5),
		P("M44 20 Q34 10 44 0 Q54 10 44 20 Z", "orange", 2.5),
		P("M44 18 Q40 12 44 7 Q48 12 44 18 Z", "yellow", 1.5),
		P("M32 30 L56 30 L56 82 L32 82 Z", "blue"),
		P("M32 30 L56 30 L56 34 Q52 46 49 34 L44 34 Q40 40 37 34 L32 34 Z", "white", 2),
		E(44, 84, 30, 8, "yellow"),
		P("M74 80 Q90 80 90 70 Q90 62 80 64", "none", 4),
	],
	cap: [
		P("M60 60 Q92 56 98 68 L60 70 Z", "blue"),
		P("M10 66 Q10 26 44 24 Q76 24 78 66 Z", "blue"),
		P("M44 24 Q36 40 34 66 M44 24 Q58 40 60 66", "none", 2),
		C(44, 24, 4, "red", 2),
	],
	cape: [
		P("M34 14 L66 14 Q74 50 92 90 Q50 80 8 90 Q26 50 34 14 Z", "red"),
		P(starPath(50, 54, 14, 6), "yellow", 2),
		P("M30 12 Q50 22 70 12", "none", 4),
		C(50, 17, 5, "yellow"),
	],
	carrot: [
		P("M50 22 Q38 6 30 10 Q40 14 46 24 Z", "green", 2.5),
		P("M50 22 Q62 6 70 10 Q60 14 54 24 Z", "green", 2.5),
		P("M50 22 L50 4", "none", 4, "green"),
		P("M30 26 Q50 18 70 26 Q66 50 50 96 Q34 50 30 26 Z", "orange"),
		P("M38 40 L46 40 M52 54 L60 54 M42 66 L50 66", "none", 2.5),
	],
	caterpillar: [
		P("M14 70 L14 80 M30 70 L30 80 M46 70 L46 80 M62 70 L62 80", "none", 3),
		C(14, 62, 11, "lightgreen"),
		C(30, 58, 12, "green"),
		C(46, 62, 12, "lightgreen"),
		C(62, 58, 12, "green"),
		P("M78 30 L72 14 M86 30 L92 14", "none", 2.5),
		C(80, 44, 15, "red"),
		eye(75, 41, 2.4),
		eye(86, 41, 2.4),
		P("M75 50 Q80 55 86 50", "none", 2.5),
	],
	chair: [
		L(30, 60, 30, 84, "ink", 5),
		L(70, 60, 70, 84, "ink", 5),
		P("M28 10 L72 10 L72 52 L28 52 Z", "brown"),
		P("M34 18 L66 18 L66 44 L34 44 Z", "tan", 2),
		P("M28 50 L72 50 L80 64 L20 64 Z", "brown"),
		L(22, 64, 22, 94, "ink", 6),
		L(78, 64, 78, 94, "ink", 6),
	],
	cheese: [
		P("M8 58 L72 24 L94 44 Z", "yellow"),
		P("M8 58 L94 44 L94 76 L8 86 Z", "orange"),
		E(30, 70, 6, 5, "yellow", 2),
		E(60, 64, 8, 6, "yellow", 2),
		E(82, 60, 5, 4, "yellow", 2),
		E(50, 42, 6, 3, "orange", 2),
	],
	cherry: [
		P("M30 64 Q38 30 60 10 M70 60 Q64 30 60 10", "none", 3, "green"),
		P("M60 10 Q76 4 86 14 Q72 20 60 10 Z", "green", 2.5),
		C(28, 70, 18, "red"),
		C(72, 68, 18, "red"),
		E(22, 64, 3, 5, "white", 0.5),
		E(66, 62, 3, 5, "white", 0.5),
	],
	chef: bust("white", [
		P("M28 26 Q14 14 26 4 Q36 -2 42 4 Q50 -4 58 4 Q64 -2 74 4 Q86 14 72 26 Z", "white"),
		P("M28 20 L72 20 L72 30 L28 30 Z", "white"),
		P("M38 70 L50 82 L62 70 Z", "red", 2.5),
		C(50, 88, 2.5, "ink", 0.5),
	]),
	chick: [
		L(42, 78, 40, 90, "orange", 3),
		L(58, 78, 60, 90, "orange", 3),
		C(50, 48, 26, "yellow"),
		P("M50 22 Q44 10 50 6 M50 22 Q56 12 62 12", "none", 2.5),
		eye(42, 42, 3),
		eye(58, 42, 3),
		P("M44 50 L50 58 L56 50 Z", "orange", 2),
		P(
			"M18 66 L28 58 L36 66 L44 56 L52 66 L60 58 L68 66 L76 58 L82 66 Q82 94 50 94 Q18 94 18 66 Z",
			"white",
		),
	],
	chicken: [
		P("M76 52 L92 28 L94 56 Z", "white"),
		L(46, 80, 44, 94, "orange", 3),
		L(60, 80, 62, 94, "orange", 3),
		E(54, 60, 30, 22, "white"),
		P("M20 26 Q20 14 28 20 Q30 12 38 22 Z", "red", 2.5),
		C(30, 36, 13, "white"),
		P("M18 33 L8 37 L18 41 Z", "yellow", 2),
		E(20, 46, 3, 5, "red", 2),
		eye(27, 33, 2.4),
		P("M44 58 Q60 48 74 60 Q58 74 44 58 Z", "white", 2.5),
	],
	chin: [
		C(16, 42, 6, "tan"),
		C(76, 42, 6, "tan"),
		C(46, 42, 30, "tan"),
		P("M18 36 Q18 10 46 10 Q74 10 74 36 Q64 22 46 22 Q28 22 18 36 Z", "brown"),
		eye(36, 40),
		eye(56, 40),
		P("M38 54 Q46 60 54 54", "none", 3),
		E(46, 66, 10, 4, "pink", 0),
		P("M92 92 L64 74", "none", 5, "red"),
		P("M58 70 L70 70 L64 80 Z", "red", 2.5),
	],
	clap: [
		P(turn(mitten, 6, 34, 92), "tan"),
		P(turn(flip(mitten), -6, 66, 92), "tan"),
		P("M50 6 L50 18 M34 12 L40 22 M66 12 L60 22", "none", 3),
	],
	climb: [
		L(28, 4, 28, 98, "brown", 5),
		L(72, 4, 72, 98, "brown", 5),
		P("M28 16 L72 16 M28 34 L72 34 M28 52 L72 52 M28 70 L72 70 M28 88 L72 88", "none", 4, "brown"),
		...kid({
			la: [
				[34, 32],
				[30, 16],
			],
			ra: [
				[66, 44],
				[68, 34],
			],
			ll: [
				[38, 76],
				[40, 87],
			],
			rl: [
				[64, 64],
				[60, 69],
			],
			shirt: "green",
		}),
	],
	clock: [
		C(50, 50, 42, "red"),
		C(50, 50, 34, "white"),
		P("M50 20 L50 25 M80 50 L75 50 M50 80 L50 75 M20 50 L25 50", "none", 3),
		L(50, 50, 50, 28, "ink", 4),
		L(50, 50, 66, 58, "ink", 4),
		C(50, 50, 3.5, "ink", 0.5),
	],
	coin: [
		C(50, 50, 40, "yellow"),
		C(50, 50, 31, "yellow", 2),
		P(starPath(50, 51, 18, 8), "orange", 2),
	],
	cold: [
		C(50, 56, 30, "sky"),
		eye(40, 60, 3),
		eye(60, 60, 3),
		P("M38 72 L62 72 L62 80 L38 80 Z", "white", 2.5),
		P("M44 72 L44 80 M50 72 L50 80 M56 72 L56 80", "none", 1.5),
		P("M18 52 Q18 14 50 14 Q82 14 82 52 Z", "red"),
		P("M16 44 L84 44 L84 54 L16 54 Z", "white"),
		C(50, 12, 7, "white"),
		P("M12 56 L4 60 L12 64 L4 68 M88 56 L96 60 L88 64 L96 68", "none", 2.5),
	],
	cone: [
		P("M40 14 L60 14 L78 82 L22 82 Z", "orange"),
		P("M34.7 34 L65.3 34 L69 48 L31 48 Z", "white", 2),
		P("M27.8 60 L72.2 60 L75.4 72 L24.6 72 Z", "white", 2),
		P("M10 82 L90 82 L90 92 L10 92 Z", "orange"),
	],
	cook: [
		P("M30 96 Q50 74 70 96 Z", "orange", 2.5),
		P("M44 96 Q50 84 56 96 Z", "yellow", 2),
		P("M64 40 L86 8", "none", 5, "brown"),
		P("M10 44 L22 44 M78 44 L90 44", "none", 5),
		P("M18 40 L82 40 L76 84 L24 84 Z", "gray"),
		E(50, 40, 32, 6, "gray"),
		P("M38 30 Q32 22 38 14 Q44 6 38 0 M56 30 Q50 22 56 14 Q62 6 56 0", "none", 2.5),
	],
	cookie: [
		C(50, 50, 40, "tan"),
		E(34, 36, 5, 4, "brown", 1.5),
		E(58, 30, 5, 4, "brown", 1.5),
		E(66, 54, 5, 4, "brown", 1.5),
		E(40, 62, 5, 4, "brown", 1.5),
		E(56, 74, 5, 4, "brown", 1.5),
		E(26, 52, 4, 3, "brown", 1.5),
	],
	corn: [
		P("M50 12 Q30 20 32 50 Q34 78 50 88 Q66 78 68 50 Q70 20 50 12 Z", "yellow"),
		P(
			"M38 30 L62 30 M35 44 L65 44 M35 58 L65 58 M38 72 L62 72 M44 16 L44 84 M56 16 L56 84",
			"none",
			2,
		),
		P("M50 96 Q16 80 18 34 Q32 56 44 88 Z", "green"),
		P("M50 96 Q84 80 82 34 Q68 56 56 88 Z", "green"),
	],
	cot: [
		P("M22 66 L40 90 M40 66 L22 90 M60 66 L78 90 M78 66 L60 90", "none", 4, "gray"),
		P("M8 56 L92 56 L92 66 L8 66 Z", "green"),
		E(24, 50, 12, 6, "white", 2.5),
		P("M40 56 Q42 44 60 44 L88 44 Q92 44 92 56 Z", "blue"),
	],
	counter: [
		P("M30 36 L30 46 Q30 58 60 58 Q90 58 90 46 L90 36 Z", "yellow"),
		E(60, 36, 30, 12, "yellow"),
		P("M10 58 L10 68 Q10 80 40 80 Q70 80 70 68 L70 58 Z", "red"),
		E(40, 58, 30, 12, "red"),
	],
	cow: [
		P("M30 30 Q16 30 10 40 Q20 46 32 40 Z M70 30 Q84 30 90 40 Q80 46 68 40 Z", "white"),
		P("M34 22 Q30 8 22 8 M66 22 Q70 8 78 8", "none", 5, "tan"),
		E(50, 46, 26, 30, "white"),
		P("M58 20 Q70 22 72 36 Q62 38 58 30 Z", "black", 2),
		E(50, 72, 22, 14, "pink"),
		E(43, 72, 3, 4, "ink", 0.5),
		E(57, 72, 3, 4, "ink", 0.5),
		eye(40, 44),
		eye(60, 44),
	],
	crab: [
		P("M24 60 L8 72 M26 68 L12 84 M76 60 L92 72 M74 68 L88 84", "none", 4),
		P("M34 44 L24 26 M66 44 L76 26", "none", 4),
		P(claw, "red", 2.5),
		P(flip(claw), "red", 2.5),
		E(50, 62, 30, 20, "red"),
		L(42, 44, 40, 34, "ink", 2.5),
		L(58, 44, 60, 34, "ink", 2.5),
		C(40, 32, 4.5, "white", 2),
		C(60, 32, 4.5, "white", 2),
		P("M42 66 Q50 72 58 66", "none", 2.5),
	],
	crayon: [
		P(turn(crayonBody, 40), "blue"),
		P(turn("M42 40 L58 40 M42 78 L58 78", 40), "none", 2.5),
	],
	cry: [
		C(50, 50, 42, "yellow"),
		P("M26 34 L42 28 M74 34 L58 28", "none", 3.5),
		P("M28 44 Q36 38 44 44 M56 44 Q64 38 72 44", "none", 3.5),
		P("M34 48 Q26 64 34 70 Q42 64 34 48 Z", "blue", 2),
		P("M66 48 Q58 64 66 70 Q74 64 66 48 Z", "blue", 2),
		P("M38 80 Q50 58 62 80 Z", "darkpink", 3),
	],
	cub: [
		P("M34 64 L34 84 L44 84 L44 64 Z M64 64 L64 84 L74 84 L74 64 Z", "brown"),
		E(50, 58, 30, 18, "brown"),
		C(76, 30, 6, "brown"),
		C(76, 44, 15, "brown"),
		E(88, 50, 7, 6, "tan", 2.5),
		E(92, 47, 2.5, 2, "ink", 0.5),
		eye(80, 40, 2.4),
	],
	cube: cube("orange", "yellow", "red"),
	"cup-tea": [
		P("M40 30 Q34 22 40 14 Q46 6 40 0 M58 30 Q52 22 58 14 Q64 6 58 0", "none", 2.5),
		P("M76 44 Q92 44 90 56 Q88 68 70 64", "none", 5),
		E(50, 80, 42, 8, "pink"),
		P("M18 38 L82 38 Q80 76 50 76 Q20 76 18 38 Z", "pink"),
		E(50, 38, 32, 6, "brown"),
		C(50, 56, 6, "white", 2),
	],
	cupcake: [
		P("M24 54 L76 54 L68 92 L32 92 Z", "blue"),
		P("M38 54 L42 92 M50 54 L50 92 M62 54 L58 92", "none", 2),
		P(
			"M20 56 Q12 42 26 38 Q24 24 40 26 Q44 14 56 18 Q70 16 70 30 Q86 32 80 46 Q88 56 76 58 Z",
			"pink",
		),
		C(54, 14, 8, "red"),
		P("M54 6 Q58 0 64 0", "none", 2.5),
	],
	dad: bust("green", [
		shortHair,
		P("M30 52 Q32 74 50 74 Q68 74 70 52 Q64 62 50 62 Q36 62 30 52 Z", "brown"),
		P("M44 62 Q50 66 56 62", "none", 2.5),
		P("M46 72 L54 72 L58 92 L50 98 L42 92 Z", "red", 2.5),
	]),
	dance: [
		...note(76, 26),
		...note(16, 58),
		...kid({
			la: [
				[34, 30],
				[28, 14],
			],
			ra: [
				[70, 46],
				[82, 38],
			],
			ll: [
				[44, 76],
				[40, 90],
			],
			rl: [
				[66, 70],
				[78, 64],
			],
			shirt: "purple",
		}),
	],
	deer: [
		P("M38 28 L30 6 M34 16 L22 12 M62 28 L70 6 M66 16 L78 12", "none", 4, "brown"),
		E(24, 40, 14, 7, "brown"),
		E(76, 40, 14, 7, "brown"),
		P("M30 34 Q30 22 50 22 Q70 22 70 34 Q70 60 60 80 Q50 90 40 80 Q30 60 30 34 Z", "brown"),
		E(50, 78, 12, 9, "tan"),
		E(50, 74, 5, 3.5, "ink", 1),
		eye(41, 44),
		eye(59, 44),
	],
	dice: [
		...cube("red", "red", "red"),
		C(26, 46, 4, "white", 1.5),
		C(50, 46, 4, "white", 1.5),
		C(38, 60, 4, "white", 1.5),
		C(26, 74, 4, "white", 1.5),
		C(50, 74, 4, "white", 1.5),
		E(49, 24, 6, 3, "white", 1.5),
		E(69, 36, 2.5, 4, "white", 1.5),
		E(77, 60, 2.5, 4, "white", 1.5),
	],
	dig: [
		C(80, 26, 4, "brown", 2),
		C(88, 38, 3, "brown", 2),
		C(72, 14, 3, "brown", 2),
		P("M6 92 Q50 44 94 92 Z", "brown"),
		L(70, 6, 50, 52, "brown", 6),
		P("M62 4 L80 12", "none", 6),
		P("M40 50 L60 58 L52 80 Q42 84 36 74 Z", "gray"),
	],
	dime: [
		C(50, 50, 34, "gray"),
		C(50, 50, 27, "gray", 2),
		P("M38 42 L44 38 L44 64", "none", 4),
		E(59, 51, 7, 12, "none", 4),
	],
	dinosaur: [
		P("M24 58 Q10 62 2 80 Q14 72 26 72 Z", "green"),
		P("M30 66 L30 88 L42 88 L42 66 Z M54 66 L54 88 L66 88 L66 66 Z", "green"),
		P("M60 54 Q72 40 74 18 L86 18 Q86 46 70 70 Z", "green"),
		E(46, 62, 28, 17, "green"),
		E(84, 16, 11, 7, "green"),
		eye(86, 13, 2),
		C(38, 54, 4, "lightgreen", 2),
		C(52, 52, 4, "lightgreen", 2),
		C(46, 64, 3.5, "lightgreen", 2),
	],
	dish: [E(50, 56, 44, 26, "blue"), E(50, 56, 30, 17, "white", 2.5)],
	doctor: bust("white", [
		shortHair,
		P("M38 70 L50 84 L62 70", "none", 2.5),
		P("M34 72 Q32 92 50 92 Q68 92 66 72", "none", 3.5, "gray"),
		C(50, 92, 4.5, "gray", 2),
		P(
			"M68 80 L72 80 L72 76 L76 76 L76 80 L80 80 L80 84 L76 84 L76 88 L72 88 L72 84 L68 84 Z",
			"red",
			1.5,
		),
	]),
	doll: [
		P("M42 60 L32 72 M58 60 L68 72", "none", 5),
		L(44, 82, 42, 94, "ink", 5),
		L(56, 82, 58, 94, "ink", 5),
		C(30, 22, 8, "orange"),
		C(70, 22, 8, "orange"),
		P("M40 46 L60 46 L76 86 L24 86 Z", "pink"),
		C(50, 30, 16, "tan"),
		P("M34 28 Q34 12 50 12 Q66 12 66 28 Q58 20 50 20 Q42 20 34 28 Z", "orange"),
		eye(44, 31, 2.4),
		eye(56, 31, 2.4),
		P("M45 37 Q50 41 55 37", "none", 2),
		C(46, 64, 3, "white", 1.5),
		C(56, 72, 3, "white", 1.5),
	],
	door: [
		P("M20 6 L80 6 L80 94 L20 94 Z", "brown"),
		P("M30 16 L70 16 L70 44 L30 44 Z M30 54 L70 54 L70 84 L30 84 Z", "none", 2.5),
		C(66, 50, 4.5, "yellow", 2),
	],
	dress: [
		P("M36 8 L44 8 Q50 16 56 8 L64 8 L66 32 L60 40 L84 92 L16 92 L40 40 L34 32 Z", "purple"),
		P("M38 38 L62 38 L62 44 L38 44 Z", "pink", 2.5),
		C(44, 60, 3, "white", 1.5),
		C(58, 70, 3, "white", 1.5),
		C(36, 80, 3, "white", 1.5),
		C(64, 84, 3, "white", 1.5),
	],
	drop: [
		P("M50 6 Q20 50 22 66 Q24 92 50 92 Q76 92 78 66 Q80 50 50 6 Z", "blue"),
		E(36, 64, 4, 9, "white", 0.5),
	],
	drum: [
		L(30, 6, 46, 30, "brown", 4),
		L(72, 6, 56, 30, "brown", 4),
		P("M14 36 L14 78 Q50 96 86 78 L86 36 Z", "red"),
		P("M14 40 L32 82 L50 44 L68 84 L86 40", "none", 2.5, "white"),
		E(50, 36, 36, 10, "white"),
		C(30, 6, 4, "brown", 2),
		C(72, 6, 4, "brown", 2),
	],
	ear: [
		P(
			"M38 92 Q24 88 28 74 Q32 62 28 50 Q20 28 34 16 Q48 4 64 10 Q84 18 80 44 Q78 58 66 66 Q56 72 54 82 Q52 96 38 92 Z",
			"tan",
		),
		P("M42 52 Q36 34 46 26 Q58 20 66 30 Q70 40 62 48", "none", 3),
		P("M50 38 Q56 44 50 54", "none", 3),
	],
	eat: [
		C(44, 50, 36, "tan"),
		eye(32, 40),
		eye(54, 40),
		E(46, 64, 9, 8, "ink", 2),
		P("M58 70 L94 94", "none", 6, "gray"),
		E(60, 66, 10, 6, "gray"),
		E(60, 63, 7, 3, "yellow", 1.5),
	],
	"egg-fried": [
		P(
			"M30 14 Q52 6 66 18 Q90 14 92 40 Q96 64 78 74 Q68 94 44 88 Q16 92 12 66 Q2 44 16 30 Q20 16 30 14 Z",
			"white",
		),
		C(50, 48, 15, "yellow"),
		E(45, 43, 3, 4, "white", 0.5),
	],
	elephant,
	elf: [
		P("M26 40 L8 26 L28 52 Z", "tan"),
		P("M74 40 L92 26 L72 52 Z", "tan"),
		P("M28 98 Q28 72 50 72 Q72 72 72 98 Z", "green"),
		P("M30 72 L38 80 L44 72 L50 80 L56 72 L62 80 L70 72 Z", "red", 2.5),
		C(50, 48, 22, "tan"),
		eye(42, 48),
		eye(58, 48),
		P("M42 58 Q50 64 58 58", "none", 3),
		P("M26 38 Q34 14 60 6 Q82 0 92 12 Q74 10 74 38 Z", "green"),
		P("M24 32 L76 32 L76 40 L24 40 Z", "red"),
		C(92, 13, 5, "yellow"),
	],
	envelope: [
		P("M8 24 L92 24 L92 80 L8 80 Z", "white"),
		P("M8 80 L40 52 M92 80 L60 52", "none", 2.5),
		P("M8 24 L50 58 L92 24", "none", 3),
		P("M70 32 L84 32 L84 46 L70 46 Z", "red", 2),
	],
	eye: [
		P("M28 30 L22 20 M42 24 L40 12 M58 24 L60 12 M72 30 L78 20", "none", 3),
		P("M6 50 Q50 12 94 50 Q50 88 6 50 Z", "white"),
		C(50, 50, 18, "blue"),
		C(50, 50, 8, "ink", 0.5),
		C(56, 44, 3.5, "white", 0.5),
	],
	family: [
		P("M14 52 L34 52 L36 80 L12 80 Z", "blue"),
		P("M18 80 L18 96 M30 80 L30 96", "none", 5),
		C(24, 36, 12, "tan"),
		P("M12 36 Q12 22 24 22 Q36 22 36 36 Q32 28 24 29 Q16 28 12 36 Z", "brown", 2.5),
		P("M64 52 L84 52 L94 82 L54 82 Z", "red"),
		P("M68 82 L68 96 M80 82 L80 96", "none", 5),
		P("M62 36 Q62 18 74 18 Q86 18 86 36 L88 50 L60 50 Z", "brown"),
		C(74, 36, 12, "tan"),
		P("M34 58 L42 64 M54 64 L62 58", "none", 4),
		P("M42 64 L58 64 L58 84 L42 84 Z", "yellow"),
		P("M46 84 L46 96 M54 84 L54 96", "none", 5),
		C(50, 54, 9, "tan"),
	],
	fan: [
		E(50, 90, 22, 6, "gray"),
		L(50, 70, 50, 86, "ink", 6),
		C(50, 40, 32, "sky"),
		P(fanBlade, "blue"),
		P(turn(fanBlade, 120, 50, 40), "blue"),
		P(turn(fanBlade, 240, 50, 40), "blue"),
		C(50, 40, 6, "gray"),
	],
	farm: [
		P("M0 88 L100 88 L100 98 L0 98 Z", "green", 0),
		P("M16 88 L16 46 L84 46 L84 88 Z", "red"),
		P("M10 50 L26 26 L50 12 L74 26 L90 50 Z", "brown"),
		P("M38 88 L38 60 L62 60 L62 88 Z", "white"),
		P("M38 60 L62 88 M62 60 L38 88", "none", 2.5),
		C(50, 34, 7, "white", 2.5),
		L(0, 88, 100, 88, "ink", 3),
	],
	farmer: bust("red", [
		P("M28 98 L28 80 L72 80 L72 98 Z", "blue"),
		P("M34 80 L30 70 M66 80 L70 70", "none", 4),
		E(50, 24, 40, 8, "yellow"),
		P("M30 24 Q30 4 50 4 Q70 4 70 24 Z", "yellow"),
		P("M30 18 L70 18 L70 24 L30 24 Z", "red", 2),
	]),
	"fast-cheetah": [
		P("M6 36 L22 36 M2 48 L20 48 M8 60 L22 60", "none", 3),
		P("M24 44 Q10 38 16 22", "none", 5, "yellow"),
		P("M30 54 L10 70 L14 76 L38 60 Z", "yellow"),
		P("M70 56 L94 70 L90 76 L64 62 Z", "yellow"),
		E(50, 48, 30, 13, "yellow"),
		C(78, 29, 4, "yellow", 2),
		C(89, 29, 4, "yellow", 2),
		C(84, 38, 11, "yellow"),
		eye(88, 36, 2.2),
		P("M88 39 L86 46", "none", 2),
		C(40, 44, 2.5, "black", 1),
		C(52, 50, 2.5, "black", 1),
		C(62, 42, 2.5, "black", 1),
	],
	feather: [
		P("M20 86 Q20 52 46 30 Q66 14 88 10 Q86 34 70 54 Q50 80 20 86 Z", "purple"),
		P("M12 94 Q44 60 84 14", "none", 3),
		P("M42 46 L32 44 M56 54 L66 50", "none", 2),
	],
	fin: [
		P("M28 72 Q46 42 64 14 Q66 44 78 72 Z", "gray"),
		P("M2 70 Q14 62 26 70 Q38 78 50 70 Q62 62 74 70 Q86 78 98 70 L98 96 L2 96 Z", "blue"),
	],
	fire: [
		P(turn("M12 76 L88 76 L88 86 L12 86 Z", 12, 50, 81), "brown"),
		P(turn("M12 76 L88 76 L88 86 L12 86 Z", -12, 50, 81), "brown"),
		P(
			"M50 78 Q18 74 26 46 Q30 34 36 26 Q40 40 46 40 Q42 22 54 6 Q58 26 68 36 Q80 50 74 66 Q70 78 50 78 Z",
			"orange",
		),
		P("M50 76 Q34 72 38 56 Q42 50 46 56 Q48 44 56 38 Q60 52 64 58 Q66 74 50 76 Z", "yellow"),
	],
	firetruck: [
		P("M6 74 L6 36 L62 36 L62 74 Z", "red"),
		P("M62 74 L62 30 L80 30 L94 52 L94 74 Z", "red"),
		P("M66 36 L78 36 L88 52 L66 52 Z", "sky", 2.5),
		P(
			"M8 26 L58 26 L58 32 L8 32 Z M16 26 L16 32 M26 26 L26 32 M36 26 L36 32 M46 26 L46 32",
			"white",
			2,
		),
		P("M68 22 L76 22 L76 30 L68 30 Z", "blue", 2),
		L(6, 56, 94, 56, "white", 3),
		...wheel(24, 76),
		...wheel(76, 76),
	],
	foot: [
		P(
			"M30 30 Q24 50 30 66 Q34 80 34 86 Q38 96 52 94 Q64 92 66 78 Q68 66 74 52 Q80 40 72 32 Q60 24 46 26 Q34 26 30 30 Z",
			"tan",
		),
		C(36, 20, 8, "tan"),
		C(50, 15, 6, "tan"),
		C(61, 17, 5.5, "tan"),
		C(70, 23, 5, "tan"),
		C(76, 32, 4.5, "tan"),
	],
	fork: [
		P(
			"M34 8 L39 8 L39 30 L43 30 L43 8 L48 8 L48 30 L52 30 L52 8 L57 8 L57 30 L61 30 L61 8 L66 8 L66 34 Q66 48 55 50 L55 90 Q50 96 45 90 L45 50 Q34 48 34 34 Z",
			"gray",
			2,
		),
	],
} satisfies Record<string, Prim[]>

export const MORE_WORDS_A: Record<
	keyof typeof MORE_PICTURES_A,
	{ word: string; syllables: number }
> = {
	airplane: { word: "airplane", syllables: 2 },
	alligator: { word: "alligator", syllables: 4 },
	angry: { word: "angry", syllables: 2 },
	ant: { word: "ant", syllables: 1 },
	baby: { word: "baby", syllables: 2 },
	bag: { word: "bag", syllables: 1 },
	"baseball-bat": { word: "baseball bat", syllables: 3 },
	basket: { word: "basket", syllables: 2 },
	bath: { word: "bath", syllables: 1 },
	beach: { word: "beach", syllables: 1 },
	bear: { word: "bear", syllables: 1 },
	"bee-honey": { word: "honey", syllables: 2 },
	bell: { word: "bell", syllables: 1 },
	bench: { word: "bench", syllables: 1 },
	bicycle: { word: "bicycle", syllables: 3 },
	"big-elephant": { word: "elephant", syllables: 3 },
	bike: { word: "bike", syllables: 1 },
	bird: { word: "bird", syllables: 1 },
	block: { word: "block", syllables: 1 },
	blocks: { word: "blocks", syllables: 1 },
	boat: { word: "boat", syllables: 1 },
	bone: { word: "bone", syllables: 1 },
	boot: { word: "boot", syllables: 1 },
	bowl: { word: "bowl", syllables: 1 },
	"bowl-red": { word: "bowl", syllables: 1 },
	"bowl-yellow": { word: "bowl", syllables: 1 },
	boy: { word: "boy", syllables: 1 },
	bread: { word: "bread", syllables: 1 },
	brush: { word: "brush", syllables: 1 },
	bucket: { word: "bucket", syllables: 2 },
	bug: { word: "bug", syllables: 1 },
	bun: { word: "bun", syllables: 1 },
	cactus: { word: "cactus", syllables: 2 },
	calendar: { word: "calendar", syllables: 3 },
	camera: { word: "camera", syllables: 3 },
	can: { word: "can", syllables: 1 },
	candle: { word: "candle", syllables: 2 },
	cap: { word: "cap", syllables: 1 },
	cape: { word: "cape", syllables: 1 },
	carrot: { word: "carrot", syllables: 2 },
	caterpillar: { word: "caterpillar", syllables: 4 },
	chair: { word: "chair", syllables: 1 },
	cheese: { word: "cheese", syllables: 1 },
	cherry: { word: "cherry", syllables: 2 },
	chef: { word: "chef", syllables: 1 },
	chick: { word: "chick", syllables: 1 },
	chicken: { word: "chicken", syllables: 2 },
	chin: { word: "chin", syllables: 1 },
	clap: { word: "clap", syllables: 1 },
	climb: { word: "climb", syllables: 1 },
	clock: { word: "clock", syllables: 1 },
	coin: { word: "coin", syllables: 1 },
	cold: { word: "cold", syllables: 1 },
	cone: { word: "cone", syllables: 1 },
	cook: { word: "cook", syllables: 1 },
	cookie: { word: "cookie", syllables: 2 },
	corn: { word: "corn", syllables: 1 },
	cot: { word: "cot", syllables: 1 },
	counter: { word: "counter", syllables: 2 },
	cow: { word: "cow", syllables: 1 },
	crab: { word: "crab", syllables: 1 },
	crayon: { word: "crayon", syllables: 2 },
	cry: { word: "cry", syllables: 1 },
	cub: { word: "cub", syllables: 1 },
	cube: { word: "cube", syllables: 1 },
	"cup-tea": { word: "tea", syllables: 1 },
	cupcake: { word: "cupcake", syllables: 2 },
	dad: { word: "dad", syllables: 1 },
	dance: { word: "dance", syllables: 1 },
	deer: { word: "deer", syllables: 1 },
	dice: { word: "dice", syllables: 1 },
	dig: { word: "dig", syllables: 1 },
	dime: { word: "dime", syllables: 1 },
	dinosaur: { word: "dinosaur", syllables: 3 },
	dish: { word: "dish", syllables: 1 },
	doctor: { word: "doctor", syllables: 2 },
	doll: { word: "doll", syllables: 1 },
	door: { word: "door", syllables: 1 },
	dress: { word: "dress", syllables: 1 },
	drop: { word: "drop", syllables: 1 },
	drum: { word: "drum", syllables: 1 },
	ear: { word: "ear", syllables: 1 },
	eat: { word: "eat", syllables: 1 },
	"egg-fried": { word: "fried egg", syllables: 2 },
	elephant: { word: "elephant", syllables: 3 },
	elf: { word: "elf", syllables: 1 },
	envelope: { word: "envelope", syllables: 3 },
	eye: { word: "eye", syllables: 1 },
	family: { word: "family", syllables: 3 },
	fan: { word: "fan", syllables: 1 },
	farm: { word: "farm", syllables: 1 },
	farmer: { word: "farmer", syllables: 2 },
	"fast-cheetah": { word: "cheetah", syllables: 2 },
	feather: { word: "feather", syllables: 2 },
	fin: { word: "fin", syllables: 1 },
	fire: { word: "fire", syllables: 1 },
	firetruck: { word: "fire truck", syllables: 2 },
	foot: { word: "foot", syllables: 1 },
	fork: { word: "fork", syllables: 1 },
}
