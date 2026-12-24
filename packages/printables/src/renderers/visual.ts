import {
	WORDS,
	faceArt,
	picture,
	shapeArt,
	type Paint,
	type PictureName,
	type Prim,
	type ShapeName,
} from "@playhouse/art"
import type { PatternKind } from "@playhouse/curriculum"
import { INK, START, box, cutLine, dashedRect, drawPrims, scissors, type Doc } from "../draw"
import {
	CONTENT_BOTTOM,
	CONTENT_TOP,
	CONTENT_W,
	MARGIN,
	PAGE_W,
	byPace,
	newPage,
	type PageCtx,
	kid,
} from "../page"
import { COLOR_HEX, int, pick, picturesInColor, rng, shuffle } from "../util"
import { cap, label, wordCentered, type Renderer } from "./common"

type Pt = [number, number]

function dashedPolyline(
	doc: Doc,
	pts: Pt[],
	opts: { lw?: number; color?: string; start?: boolean } = {},
): void {
	doc
		.save()
		.lineWidth(opts.lw ?? 5)
		.lineCap("round")
		.lineJoin("round")
		.dash(9, { space: 8 })
	doc.moveTo(pts[0]![0], pts[0]![1])
	for (const p of pts.slice(1)) doc.lineTo(p[0], p[1])
	doc.stroke(opts.color ?? "#A3ACB7").undash()
	if (opts.start !== false) doc.circle(pts[0]![0], pts[0]![1], 7).fill(START)
	doc.restore()
}

function sample(n: number, f: (t: number) => Pt): Pt[] {
	return Array.from({ length: n + 1 }, (_, i) => f(i / n))
}

// ------------------------------------------------------------------ lines (pre-writing)
const LINE_PAIRS: Record<string, [PictureName, PictureName]> = {
	horizontal: ["car", "house"],
	diagonal: ["ball", "box"],
	wavy: ["fish", "octopus"],
	zigzag: ["bee", "flower"],
	curve: ["frog", "leaf"],
	loops: ["butterfly", "flower"],
	vertical: ["cloud", "flower"],
	circle: ["ball", "ball"],
}

export const lines: Renderer<"lines"> = (ctx, spec) => {
	const { doc } = ctx
	const titles: Record<string, string> = {
		vertical: "Down, down, down",
		horizontal: "Across",
		diagonal: "Slide down",
		wavy: "Wavy lines",
		zigzag: "Zigzag",
		curve: "Hop along",
		loops: "Loop de loop",
		circle: "Round and round",
	}
	newPage(
		ctx,
		spec,
		titles[spec.line] ?? "Lines",
		"Start at the green dot. Trace with a finger, then a crayon, from the left picture to the right one. Go slowly; staying near the line is the goal.",
	)
	const [a, b] = LINE_PAIRS[spec.line] ?? ["car", "house"]
	if (spec.line === "vertical") {
		const cols = 6
		const cw = CONTENT_W / cols
		for (let i = 0; i < cols; i++) {
			const cx = MARGIN + cw * i + cw / 2
			drawPrims(doc, picture("cloud"), cx, CONTENT_TOP + 32, 76)
			drawPrims(doc, picture(i % 2 ? "flower" : "tree"), cx, CONTENT_BOTTOM - 40, 76)
			dashedPolyline(doc, [
				[cx, CONTENT_TOP + 72],
				[cx, CONTENT_BOTTOM - 86],
			])
		}
		return
	}
	if (spec.line === "circle") {
		const rows = 3
		const rh = (CONTENT_BOTTOM - CONTENT_TOP) / rows
		for (let i = 0; i < rows; i++) {
			for (let j = 0; j < 3; j++) {
				const cx = MARGIN + 90 + j * 180
				const cy = CONTENT_TOP + rh * i + rh / 2
				const rr = rh * 0.38
				dashedPolyline(
					doc,
					sample(48, (t) => [
						cx + rr * Math.cos(-Math.PI / 2 - t * 2 * Math.PI),
						cy + rr * Math.sin(-Math.PI / 2 - t * 2 * Math.PI),
					]),
				)
			}
		}
		return
	}
	const rows = byPace(ctx, 4, 5, 5)
	const rh = (CONTENT_BOTTOM - CONTENT_TOP) / rows
	for (let i = 0; i < rows; i++) {
		const cy = CONTENT_TOP + rh * i + rh / 2
		const size = Math.min(rh * 0.7, 64)
		drawPrims(doc, picture(a), MARGIN + size / 2, cy, size)
		drawPrims(doc, picture(b), PAGE_W - MARGIN - size / 2, cy, size)
		const x0 = MARGIN + size + 14
		const x1 = PAGE_W - MARGIN - size - 14
		const w = x1 - x0
		const amp = rh * 0.28
		let pts: Pt[]
		switch (spec.line) {
			case "horizontal":
				pts = [
					[x0, cy],
					[x1, cy],
				]
				break
			case "diagonal":
				pts = [
					[x0, cy - amp],
					[x1, cy + amp],
				]
				break
			case "wavy":
				pts = sample(80, (t) => [x0 + w * t, cy + amp * Math.sin(t * Math.PI * 6)])
				break
			case "zigzag":
				pts = sample(8, (t) => [x0 + w * t, cy + (Math.round(t * 8) % 2 ? -amp : amp)])
				break
			case "curve":
				pts = sample(90, (t) => [
					x0 + w * t,
					cy + amp - Math.abs(Math.sin(t * Math.PI * 3)) * amp * 2,
				])
				break
			case "loops":
				pts = sample(160, (t) => [
					x0 + w * t + amp * 0.7 * Math.sin(t * Math.PI * 10),
					cy - amp * 0.7 * Math.cos(t * Math.PI * 10) + amp * 0.3,
				])
				break
			default:
				pts = [
					[x0, cy],
					[x1, cy],
				]
		}
		dashedPolyline(doc, pts)
	}
}

// ------------------------------------------------------------------ shape-trace
const OTHER_SHAPES: ShapeName[] = [
	"circle",
	"square",
	"triangle",
	"rectangle",
	"oval",
	"hexagon",
	"heart",
	"diamond",
]

export const shapeTrace: Renderer<"shape-trace"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + spec.shape)
	const shape = spec.shape as ShapeName
	newPage(
		ctx,
		spec,
		cap(spec.shape),
		`Trace the big ${spec.shape} with a finger, then a crayon. Count its sides or corners together. Then color only the ${spec.shape}s, even the turned and tiny ones.`,
	)
	drawPrims(doc, shapeArt(shape), PAGE_W / 2, CONTENT_TOP + 105, 210, { dashed: true })
	const small = byPace(ctx, 3, 4, 5)
	for (let i = 0; i < small; i++) {
		const cx = MARGIN + (CONTENT_W / small) * (i + 0.5)
		drawPrims(doc, shapeArt(shape), cx, CONTENT_TOP + 275, 82, { dashed: true })
	}
	label(doc, `Color the ${spec.shape}s`, MARGIN, CONTENT_TOP + 335, 28, {
		width: CONTENT_W,
		align: "center",
	})
	const n = 10
	const targets = 4
	const others = OTHER_SHAPES.filter((s) => s !== shape)
	const items = shuffle(r, [
		...Array(targets).fill(shape),
		...Array.from({ length: n - targets }, () => pick(r, others)),
	]) as ShapeName[]
	const top = CONTENT_TOP + 385
	const cw = CONTENT_W / 5
	const ch = (CONTENT_BOTTOM - top) / 2
	items.forEach((s, i) => {
		const cx = MARGIN + cw * (i % 5) + cw / 2
		const cy = top + ch * Math.floor(i / 5) + ch / 2
		const size = Math.min(cw, ch) * (0.55 + r() * 0.35)
		drawPrims(doc, shapeArt(s), cx, cy, size, {
			lineArt: true,
			rotate: s === "circle" ? 0 : int(r, -30, 30),
		})
	})
}

// ------------------------------------------------------------------ sorting (cut and paste)
function sortPage(
	ctx: PageCtx,
	spec: { kind: string },
	title: string,
	tip: string,
	headers: ((doc: Doc, cx: number, y: number) => void)[],
	items: ((doc: Doc, cx: number, cy: number, size: number) => void)[],
): void {
	const { doc } = ctx
	newPage(ctx, spec, title, tip)
	const n = headers.length
	const gap = 10
	const bw = (CONTENT_W - gap * (n - 1)) / n
	const bh = 268
	headers.forEach((h, i) => {
		const x = MARGIN + i * (bw + gap)
		box(doc, x, CONTENT_TOP, bw, bh, { lw: 2.5, stroke: "#6B7280" })
		h(doc, x + bw / 2, CONTENT_TOP + 8)
	})
	const cutY = CONTENT_TOP + bh + 26
	cutLine(doc, cutY)
	const per = 6
	const tile = (CONTENT_W - 5 * 8) / per
	items.forEach((draw, i) => {
		const x = MARGIN + (i % per) * (tile + 8)
		const y = cutY + 18 + Math.floor(i / per) * (tile + 10)
		if (y + tile > CONTENT_BOTTOM + 6) return
		dashedRect(doc, x, y, tile, tile, "#8A9099", 6)
		draw(doc, x + tile / 2, y + tile / 2, tile * 0.8)
	})
}

export const colorSort: Renderer<"color-sort"> = (ctx, spec) => {
	const r = rng(ctx.seed + spec.colors.join())
	const colors = spec.colors.slice(0, 4)
	const each = Math.min(byPace(ctx, 2, 3, 3), Math.floor(12 / colors.length))
	const headers = colors.map((c) => (doc: Doc, cx: number, y: number) => {
		doc
			.save()
			.circle(cx - 46, y + 24, 18)
			.fillAndStroke(COLOR_HEX[c], INK)
			.restore()
		doc
			.font("Bold")
			.fontSize(kid(doc, colors.length > 3 ? 22 : 28))
			.fillColor(INK)
			.text(c, cx - 22, y + 10, { lineBreak: false })
	})
	const items = shuffle(
		r,
		colors.flatMap((c) => picturesInColor(c, each, r)),
	).map(
		({ name, recolor }) =>
			(doc: Doc, cx: number, cy: number, size: number) =>
				drawPrims(doc, picture(name), cx, cy, size, { recolor }),
	)
	sortPage(
		ctx,
		spec,
		"Sort by color",
		"Cut out the pictures on the dotted lines (help with scissors). Name each color, then glue each picture into the box with the same color.",
		headers,
		items,
	)
}

const RAINBOW: Paint[] = ["red", "blue", "yellow", "green", "orange", "purple"]
export const shapeSort: Renderer<"shape-sort"> = (ctx, spec) => {
	const r = rng(ctx.seed + spec.shapes.join())
	const shapes = spec.shapes.slice(0, 4) as ShapeName[]
	const each = Math.min(byPace(ctx, 2, 3, 3), Math.floor(12 / shapes.length))
	const headers = shapes.map((s) => (doc: Doc, cx: number, y: number) => {
		drawPrims(doc, shapeArt(s, "white"), cx, y + 34, 56)
		doc
			.font("Bold")
			.fontSize(kid(doc, shapes.length > 3 ? 18 : 22))
			.fillColor(INK)
			.text(s, cx - 70, y + 68, { width: 140, align: "center", lineBreak: false })
	})
	const items = shuffle(
		r,
		shapes.flatMap((s) => Array.from({ length: each }, () => s)),
	).map(
		(s) => (doc: Doc, cx: number, cy: number, size: number) =>
			drawPrims(doc, shapeArt(s, pick(r, RAINBOW)), cx, cy, size * (0.65 + r() * 0.35), {
				rotate: s === "circle" ? 0 : int(r, -40, 40),
			}),
	)
	sortPage(
		ctx,
		spec,
		"Sort by shape",
		"Cut out the shapes. Name each one (a triangle is still a triangle when it is turned or small) and glue it under the matching shape.",
		headers,
		items,
	)
}

// ------------------------------------------------------------------ size-match
const SIZE_PICS: PictureName[] = [
	"apple",
	"teddy",
	"duck",
	"fish",
	"house",
	"tree",
	"ball",
	"car",
	"cat",
]
export const sizeMatch: Renderer<"size-match"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + "size")
	newPage(
		ctx,
		spec,
		"Big and small",
		"Name each big picture, then find its small twin. Draw a line from big to small. Use the words big, small, bigger, smaller.",
	)
	const n = byPace(ctx, 3, 4, 5)
	const pics = shuffle(r, SIZE_PICS).slice(0, n)
	const right = shuffle(r, pics)
	const rh = (CONTENT_BOTTOM - CONTENT_TOP) / n
	pics.forEach((p, i) => {
		const cy = CONTENT_TOP + rh * i + rh / 2
		drawPrims(doc, picture(p), MARGIN + 75, cy, Math.min(rh * 0.92, 140))
		doc.circle(MARGIN + 170, cy, 7).fill(INK)
		drawPrims(doc, picture(right[i]!), PAGE_W - MARGIN - 75, cy, Math.min(rh * 0.36, 50))
		doc.circle(PAGE_W - MARGIN - 150, cy, 7).fill(INK)
	})
}

// ------------------------------------------------------------------ pattern
const PATTERN_ITEMS: { prims: () => Prim[] }[][] = [
	[
		{ prims: () => picture("apple") },
		{ prims: () => picture("banana") },
		{ prims: () => picture("strawberry") },
	],
	[
		{ prims: () => shapeArt("circle", "red") },
		{ prims: () => shapeArt("square", "blue") },
		{ prims: () => shapeArt("triangle", "yellow") },
	],
	[
		{ prims: () => picture("sun") },
		{ prims: () => picture("heart") },
		{ prims: () => picture("moon") },
	],
	[
		{ prims: () => picture("cat") },
		{ prims: () => picture("dog") },
		{ prims: () => picture("fish") },
	],
	[
		{ prims: () => shapeArt("circle", "green") },
		{ prims: () => shapeArt("circle", "orange") },
		{ prims: () => shapeArt("circle", "purple") },
	],
]
const UNIT: Record<PatternKind, number[]> = {
	AB: [0, 1],
	AAB: [0, 0, 1],
	ABB: [0, 1, 1],
	ABC: [0, 1, 2],
}

export const pattern: Renderer<"pattern"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + spec.pattern)
	newPage(
		ctx,
		spec,
		"What comes next?",
		`Read each row out loud ("apple, banana, apple, banana..."). Cut out the pieces and glue the ones that come next in the empty boxes. This row is an ${spec.pattern} pattern.`,
	)
	const rows = 3
	const unit = UNIT[spec.pattern]
	const len = 8
	const blanks = 2
	const tile = 58
	const gap = 8
	const missing: { prims: () => Prim[] }[] = []
	const sets = shuffle(r, PATTERN_ITEMS).slice(0, rows)
	sets.forEach((set, i) => {
		const y = CONTENT_TOP + i * 104
		const startX = MARGIN + (CONTENT_W - (len * tile + (len - 1) * gap)) / 2
		for (let k = 0; k < len; k++) {
			const item = set[unit[k % unit.length]!]!
			const x = startX + k * (tile + gap)
			if (k >= len - blanks) {
				dashedRect(doc, x, y, tile, tile, "#6B7280", 6)
				missing.push(item)
			} else drawPrims(doc, item.prims(), x + tile / 2, y + tile / 2, tile * 0.86)
		}
	})
	const cutY = CONTENT_TOP + rows * 104 + 16
	cutLine(doc, cutY)
	const pieces = shuffle(r, missing)
	const px = MARGIN + (CONTENT_W - (pieces.length * (tile + 12) - 12)) / 2
	pieces.forEach((p, i) => {
		const x = px + i * (tile + 12)
		dashedRect(doc, x, cutY + 22, tile, tile, "#8A9099", 6)
		drawPrims(doc, p.prims(), x + tile / 2, cutY + 22 + tile / 2, tile * 0.86)
	})
	// A make-your-own row
	const y = cutY + 22 + tile + 40
	label(doc, "Make your own", MARGIN, y, 26)
	for (let k = 0; k < 8; k++)
		dashedRect(
			doc,
			MARGIN + k * (tile + gap) + (CONTENT_W - (8 * tile + 7 * gap)) / 2,
			y + 44,
			tile,
			tile,
			"#B0B8C2",
			6,
		)
}

// ------------------------------------------------------------------ feelings
export const feelings: Renderer<"feelings"> = (ctx, spec) => {
	const { doc } = ctx
	newPage(
		ctx,
		spec,
		"Feelings",
		"Name each face and make it together in a mirror. Ask: when do you feel this way? What helps? Then draw how you feel today.",
	)
	const moods = spec.moods.slice(0, 6)
	const cols = moods.length <= 2 ? moods.length : moods.length === 4 ? 2 : 3
	const rows = Math.ceil(moods.length / cols)
	const drawArea = moods.length <= 4 ? 200 : 0
	const areaH = CONTENT_BOTTOM - CONTENT_TOP - drawArea
	const cw = CONTENT_W / cols
	const ch = areaH / rows
	moods.forEach((m, i) => {
		const cx = MARGIN + cw * (i % cols) + cw / 2
		const cy = CONTENT_TOP + ch * Math.floor(i / cols)
		const size = Math.min(cw, ch - 44) * 0.82
		drawPrims(doc, faceArt(m), cx, cy + size / 2 + 4, size)
		label(doc, m, cx - cw / 2, cy + size + 10, 28, { width: cw, align: "center" })
	})
	if (drawArea) {
		const y = CONTENT_BOTTOM - drawArea + 10
		label(doc, "Today I feel", MARGIN, y, 28)
		box(doc, MARGIN + 230, y - 6, CONTENT_W - 230, drawArea - 16, { lw: 2, stroke: "#9AA5B1" })
	}
}

// ------------------------------------------------------------------ coloring
export const coloring: Renderer<"coloring"> = (ctx, spec) => {
	const { doc } = ctx
	const pics = spec.pictures.slice(0, 4)
	newPage(
		ctx,
		spec,
		"Color me!",
		"Name each picture and talk about its colors. Hold the crayon with fingers and thumb (not a fist). Coloring outside the lines is fine.",
	)
	const n = pics.length
	const cols = n <= 2 ? 1 : 2
	const rows = Math.ceil(n / cols)
	const cw = CONTENT_W / cols
	const ch = (CONTENT_BOTTOM - CONTENT_TOP) / rows
	pics.forEach((p, i) => {
		const cx = MARGIN + cw * (i % cols) + cw / 2
		const top = CONTENT_TOP + ch * Math.floor(i / cols)
		const size = Math.min(cw, ch - 44) * 0.92
		drawPrims(doc, picture(p, { lineArt: true }), cx, top + size / 2 + 4, size)
		label(doc, WORDS[p].word, cx - cw / 2, top + size + 6, 28, { width: cw, align: "center" })
	})
}

// ------------------------------------------------------------------ cutting
export const cutting: Renderer<"cutting"> = (ctx, spec) => {
	const { doc } = ctx
	newPage(
		ctx,
		spec,
		"Snip snip",
		"Use child-safe scissors with a grown-up close by. Thumb on top. Cut along the dashed line from the scissors to the picture. Cut the strips apart first if that is easier.",
	)
	const rows = byPace(ctx, 4, 5, 6)
	const rh = (CONTENT_BOTTOM - CONTENT_TOP) / rows
	const ends: PictureName[] = ["house", "flower", "sun", "heart", "apple", "tree"]
	for (let i = 0; i < rows; i++) {
		const cy = CONTENT_TOP + rh * i + rh / 2
		if (i > 0)
			doc
				.save()
				.lineWidth(0.6)
				.moveTo(MARGIN, cy - rh / 2)
				.lineTo(PAGE_W - MARGIN, cy - rh / 2)
				.stroke("#E5E7EB")
				.restore()
		scissors(doc, MARGIN + 12, cy, 26)
		const x0 = MARGIN + 40
		const x1 = PAGE_W - MARGIN - 70
		const w = x1 - x0
		const amp = rh * 0.25
		let pts: Pt[]
		switch (spec.line) {
			case "zigzag":
				pts = sample(8, (t) => [x0 + w * t, cy + (Math.round(t * 8) % 2 ? -amp : amp)])
				break
			case "wavy":
				pts = sample(80, (t) => [x0 + w * t, cy + amp * Math.sin(t * Math.PI * 4)])
				break
			case "curve":
				pts = sample(80, (t) => [
					x0 + w * t,
					cy + amp - Math.abs(Math.sin(t * Math.PI * 2)) * amp * 2,
				])
				break
			default:
				pts = [
					[x0, cy],
					[x1, cy],
				]
		}
		doc.save().lineWidth(2.5).dash(8, { space: 6 }).moveTo(pts[0]![0], pts[0]![1])
		for (const p of pts.slice(1)) doc.lineTo(p[0], p[1])
		doc.stroke(INK).undash().restore()
		drawPrims(
			doc,
			picture(ends[i % ends.length]!),
			PAGE_W - MARGIN - 32,
			cy,
			Math.min(56, rh * 0.7),
		)
	}
}

// ------------------------------------------------------------------ draw-me
export const drawMe: Renderer<"draw-me"> = (ctx, spec) => {
	const { doc } = ctx
	newPage(
		ctx,
		spec,
		"This is me!",
		"Ask your child to draw themselves: head, body, arms, legs. Talk about each part. Write down what they tell you about the picture, word for word.",
	)
	box(doc, MARGIN, CONTENT_TOP, CONTENT_W, 440, { lw: 4, stroke: "#F7882F", r: 18 })
	const y = CONTENT_TOP + 470
	label(doc, "I am", MARGIN, y + 20, 30)
	;[3, 4, 5, 6].forEach((n, i) => {
		const cx = MARGIN + 122 + i * 74
		doc
			.save()
			.lineWidth(2)
			.circle(cx, y + 36, 30)
			.stroke("#B0B8C2")
			.restore()
		wordCentered(doc, String(n), cx, y + 36 - 18, 18, "model")
	})
	label(doc, "years old", MARGIN + 122 + 3 * 74 + 44, y + 20, 28)
}
