import { picture, type PictureName } from "@playhouse/art"
import {
	ACCENT,
	INK,
	MUTED,
	box,
	dashedRect,
	drawGuides,
	drawPrims,
	drawWord,
	tenFrame,
} from "../draw"
import {
	CONTENT_BOTTOM,
	CONTENT_TOP,
	CONTENT_W,
	MARGIN,
	PAGE_W,
	byPace,
	kid,
	newPage,
	type PageCtx,
} from "../page"
import { countPicture, int, rng, shuffle } from "../util"
import { chunk, label, rowHeight, wordCentered, writingRow, type Renderer } from "./common"

const NUMBER_WORDS = [
	"zero",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
	"eleven",
	"twelve",
	"thirteen",
	"fourteen",
	"fifteen",
	"sixteen",
	"seventeen",
	"eighteen",
	"nineteen",
	"twenty",
]

/** Lay out n pictures inside a box (rows of up to 5). */
export function pictureGroup(
	ctx: PageCtx,
	pic: PictureName,
	n: number,
	x: number,
	y: number,
	w: number,
	h: number,
	opts: { lineArt?: boolean; crossed?: number; sizeFor?: number } = {},
): void {
	const { doc } = ctx
	if (n <= 0) return
	const perRow = n <= 5 ? n : 5
	const rows = Math.ceil(n / perRow)
	// sizeFor: draw items at the size a group of that many would get, so two groups match.
	const ref = Math.max(n, opts.sizeFor ?? 0)
	const refPer = ref <= 5 ? ref : 5
	const size = Math.min(w / refPer, h / Math.ceil(ref / refPer)) * 0.86
	for (let i = 0; i < n; i++) {
		const col = i % perRow
		const row = Math.floor(i / perRow)
		const cx = x + (w - perRow * (size / 0.86)) / 2 + (col + 0.5) * (size / 0.86)
		const cy = y + (h - rows * (size / 0.86)) / 2 + (row + 0.5) * (size / 0.86)
		drawPrims(doc, picture(pic, { lineArt: opts.lineArt }), cx, cy, size)
		if (opts.crossed && i >= n - opts.crossed) {
			doc.save().lineWidth(3).strokeColor("#E63946")
			doc
				.moveTo(cx - size * 0.4, cy - size * 0.4)
				.lineTo(cx + size * 0.4, cy + size * 0.4)
				.stroke()
			doc
				.moveTo(cx + size * 0.4, cy - size * 0.4)
				.lineTo(cx - size * 0.4, cy + size * 0.4)
				.stroke()
			doc.restore()
		}
	}
}

/** Draw a number with glyphs, centred. */
function numberCentered(
	ctx: PageCtx,
	n: number | string,
	cx: number,
	top: number,
	u: number,
	mode: "model" | "trace" = "model",
	color?: string,
): void {
	wordCentered(ctx.doc, String(n), cx, top, u, mode, false, color)
}

// ------------------------------------------------------------------ number-trace
export const numberTrace: Renderer<"number-trace"> = (ctx, spec) => {
	const { doc } = ctx
	const n = spec.number
	const s = String(n)
	const r = rng(ctx.seed + "n" + n)
	newPage(
		ctx,
		spec,
		`${s}  ${NUMBER_WORDS[n] ?? ""}`,
		`Trace ${s} starting at the green dot. Count the dots together, then color exactly ${s} of the pictures and count them again.`,
	)
	const top = CONTENT_TOP + 6
	const u = 52
	drawGuides(doc, MARGIN, top, 260, u)
	drawWord(doc, s, MARGIN + 30, top, u, "model", { hints: true })
	// quantity
	if (n <= 10) tenFrame(doc, 330, top + 20, 46, n)
	else {
		tenFrame(doc, 312, top - 4, 25, 10)
		tenFrame(doc, 312, top + 54, 25, n - 10)
		label(doc, `10 + ${n - 10}`, 452, top + 30, 28)
	}
	// trace rows
	let y = top + 2 * u + 36
	const ru = 30
	writingRow(doc, MARGIN, y, CONTENT_W, ru, s, { models: 1 })
	y += rowHeight(ru, false) + 24
	writingRow(doc, MARGIN, y, CONTENT_W, ru, s, { models: 0, blankFrac: 0.5 })
	y += rowHeight(ru, false) + 28
	// color n
	label(doc, `Color ${s}`, MARGIN, y, 28)
	const pic = countPicture(ctx, undefined, r)
	const total = n <= 10 ? 10 : 20
	const gy = y + 44
	pictureGroup(ctx, pic, total, MARGIN, gy, CONTENT_W, CONTENT_BOTTOM - gy, { lineArt: true })
}

// ------------------------------------------------------------------ count-circle
export const countCircle: Renderer<"count-circle"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + "count" + spec.max)
	const pic = countPicture(ctx, spec.picture, r)
	newPage(
		ctx,
		spec,
		"Count and circle",
		"Touch each picture once as you count out loud. The last number you say is how many. Circle that number.",
	)
	const rows = byPace(ctx, 3, 4, 5)
	const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / rows
	const used = new Set<number>()
	for (let i = 0; i < rows; i++) {
		let k = int(r, 1, spec.max)
		for (let t = 0; t < 5 && used.has(k); t++) k = int(r, 1, spec.max)
		used.add(k)
		const y = CONTENT_TOP + rowH * i
		dashedRect(doc, MARGIN, y + 8, 300, rowH - 16)
		pictureGroup(ctx, pic, k, MARGIN + 6, y + 12, 288, rowH - 24, {
			sizeFor: Math.min(spec.max, 10),
		})
		const opts = new Set([k])
		while (opts.size < 3) {
			const d = Math.max(0, Math.min(Math.max(spec.max, 3), k + int(r, -2, 2)))
			if (d !== k || opts.size === 0) opts.add(d === 0 ? k + 1 + opts.size : d)
		}
		shuffle(r, [...opts]).forEach((o, j) => {
			const cx = PAGE_W - MARGIN - 34 - (2 - j) * 76
			const cy = y + rowH / 2
			doc.save().lineWidth(2).circle(cx, cy, 32).stroke("#B0B8C2").restore()
			const u = o >= 10 ? 13 : 17
			numberCentered(ctx, o, cx, cy - u, u)
		})
	}
}

// ------------------------------------------------------------------ ten-frame
export const tenFramePage: Renderer<"ten-frame"> = (ctx, spec) => {
	const { doc } = ctx
	for (const nums of chunk(spec.numbers, 4)) {
		newPage(
			ctx,
			spec,
			"Fill the ten frame",
			"Read the number, then color that many boxes, starting at the top left. How many more make 10?",
		)
		const slot = (CONTENT_BOTTOM - CONTENT_TOP) / 4
		nums.forEach((n, i) => {
			const y = CONTENT_TOP + slot * i
			const u = 22
			numberCentered(ctx, n, MARGIN + 50, y + slot / 2 - u, u)
			if (n <= 10) tenFrame(doc, MARGIN + 130, y + (slot - 100) / 2, 50, 0, { empty: true })
			else {
				tenFrame(doc, MARGIN + 110, y + (slot - 76) / 2, 38, 0, { empty: true })
				tenFrame(doc, MARGIN + 320, y + (slot - 76) / 2, 38, 0, { empty: true })
			}
		})
	}
}

// ------------------------------------------------------------------ add / subtract
export function equation(ctx: PageCtx, parts: string[], x: number, y: number): void {
	const { doc } = ctx
	doc.font("Bold").fontSize(34).fillColor(INK)
	let cx = x
	for (const p of parts) {
		if (p === "?") {
			box(doc, cx, y - 4, 54, 50, { r: 8 })
			cx += 66
		} else {
			doc.text(p, cx, y, { lineBreak: false })
			cx += doc.widthOfString(p) + 14
		}
	}
}

/** Draw `n` number pairs, avoiding repeats where the range allows. */
function uniqueFacts(n: number, make: () => [number, number]): [number, number][] {
	const out: [number, number][] = []
	const seen = new Set<string>()
	for (let tries = 0; out.length < n && tries < 200; tries++) {
		const f = make()
		const key = f.join(",")
		if (seen.has(key) && tries < 150) continue
		seen.add(key)
		out.push(f)
	}
	return out
}

export const addPage: Renderer<"add"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + "add" + spec.within)
	const pic = countPicture(ctx, undefined, r)
	newPage(
		ctx,
		spec,
		"Put together",
		"Count each group, then count them all together. Write how many in the box. Use real toys to act it out first.",
	)
	const rows = byPace(ctx, 3, 4, 4)
	const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / rows
	const facts = uniqueFacts(rows, () => {
		const sum = int(r, 2, spec.within)
		const a = int(r, 1, sum - 1)
		return [a, sum - a]
	})
	for (let i = 0; i < rows; i++) {
		const [a, b] = facts[i]!
		const y = CONTENT_TOP + rowH * i
		const gh = rowH - 66
		dashedRect(doc, MARGIN, y + 4, 230, gh)
		pictureGroup(ctx, pic, a, MARGIN + 4, y + 8, 222, gh - 8)
		ctx.doc
			.font("Bold")
			.fontSize(40)
			.fillColor(ACCENT)
			.text("+", MARGIN + 242, y + gh / 2 - 22, { lineBreak: false })
		dashedRect(doc, MARGIN + 280, y + 4, 230, gh)
		pictureGroup(ctx, pic, b, MARGIN + 284, y + 8, 222, gh - 8)
		equation(ctx, [String(a), "+", String(b), "=", "?"], MARGIN + 150, y + gh + 12)
	}
}

export const subtractPage: Renderer<"subtract"> = (ctx, spec) => {
	const r = rng(ctx.seed + "sub" + spec.within)
	const pic = countPicture(ctx, undefined, r)
	const gentle = (ctx.profile?.pace ?? "steady") === "gentle"
	newPage(
		ctx,
		spec,
		"Take away",
		gentle
			? "The red X shows the ones that go away. Count what is left and write it in the box."
			: "Read the problem. Cross out the ones that go away, then count what is left and write it in the box.",
	)
	const rows = byPace(ctx, 3, 4, 4)
	const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / rows
	const facts = uniqueFacts(rows, () => {
		const a = int(r, 2, spec.within)
		return [a, int(r, 1, a - 1)]
	})
	for (let i = 0; i < rows; i++) {
		const [a, b] = facts[i]!
		const y = CONTENT_TOP + rowH * i
		const gh = rowH - 66
		dashedRect(ctx.doc, MARGIN, y + 4, CONTENT_W, gh)
		pictureGroup(ctx, pic, a, MARGIN + 10, y + 8, CONTENT_W - 20, gh - 8, {
			crossed: gentle ? b : 0,
		})
		equation(ctx, [String(a), "−", String(b), "=", "?"], MARGIN + 150, y + gh + 12)
	}
}

// ------------------------------------------------------------------ compare
export const comparePage: Renderer<"compare"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + "cmp" + spec.max)
	const pic = countPicture(ctx, undefined, r)
	newPage(
		ctx,
		spec,
		"Which has more?",
		"Count both groups. Circle the group with MORE. On number rows, circle the bigger number. Ask: how do you know?",
	)
	const groupRows = spec.max >= 5 ? 3 : 4
	const numRows = spec.max >= 5 ? 2 : 0
	const gh = 118
	for (let i = 0; i < groupRows; i++) {
		const y = CONTENT_TOP + i * (gh + 14)
		let a = int(r, 1, spec.max)
		let b = int(r, 1, spec.max)
		if (a === b) b = a === spec.max ? a - 1 : a + 1
		if (b < 1) [a, b] = [2, 1]
		box(doc, MARGIN, y, 260, gh, { lw: 2, stroke: "#B0B8C2" })
		pictureGroup(ctx, pic, a, MARGIN + 6, y + 6, 248, gh - 12, { sizeFor: Math.max(a, b) })
		box(doc, PAGE_W - MARGIN - 260, y, 260, gh, { lw: 2, stroke: "#B0B8C2" })
		pictureGroup(ctx, pic, b, PAGE_W - MARGIN - 254, y + 6, 248, gh - 12, {
			sizeFor: Math.max(a, b),
		})
	}
	let y = CONTENT_TOP + groupRows * (gh + 14) + 10
	for (let i = 0; i < numRows; i++) {
		let a = int(r, 1, Math.min(10, spec.max))
		let b = int(r, 1, Math.min(10, spec.max))
		if (a === b) b = a === 1 ? 2 : a - 1
		;[a, b].forEach((n, j) => {
			const cx = j === 0 ? MARGIN + 130 : PAGE_W - MARGIN - 130
			doc
				.save()
				.lineWidth(2)
				.circle(cx, y + 36, 36)
				.stroke("#B0B8C2")
				.restore()
			numberCentered(ctx, n, cx, y + 36 - 20, 20)
		})
		y += 86
	}
}

// ------------------------------------------------------------------ teen numbers
export const teenNumbers: Renderer<"teen-numbers"> = (ctx, spec) => {
	const { doc } = ctx
	for (const nums of chunk(spec.numbers, 3)) {
		newPage(
			ctx,
			spec,
			"Ten and some more",
			"A teen number is one full ten and some ones. Count the full frame (10), then the extra ones, and write the number.",
		)
		const slot = (CONTENT_BOTTOM - CONTENT_TOP) / 3
		nums.forEach((n, i) => {
			const y = CONTENT_TOP + slot * i + 6
			tenFrame(doc, MARGIN, y, 40, 10, { dot: "#2E86DE" })
			tenFrame(doc, MARGIN + 270, y, 40, n - 10)
			doc
				.font("Bold")
				.fontSize(34)
				.fillColor(INK)
				.text(`10 + ${n - 10} =`, MARGIN + 60, y + 100, { lineBreak: false })
			box(doc, MARGIN + 270, y + 94, 80, 52, { r: 8 })
		})
	}
}

// ------------------------------------------------------------------ hundred chart
export const hundredChart: Renderer<"hundred-chart"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + "100" + spec.upTo)
	newPage(
		ctx,
		spec,
		`Count to ${spec.upTo}`,
		"Point and count each row. Write the missing numbers. Notice: each row starts with the next ten (11, 21, 31...). Then count by tens down the last column.",
	)
	const rows = spec.upTo / 10
	const cw = CONTENT_W / 10
	const ch = Math.min(cw * 1.08, (CONTENT_BOTTOM - CONTENT_TOP - 10) / rows)
	const missingFrac = byPace(ctx, 0.12, 0.22, 0.38)
	for (let i = 0; i < spec.upTo; i++) {
		const x = MARGIN + (i % 10) * cw
		const y = CONTENT_TOP + Math.floor(i / 10) * ch
		const tens = (i + 1) % 10 === 0
		doc.save().lineWidth(1.5).rect(x, y, cw, ch)
		if (tens) doc.fillAndStroke("#FFF4D6", INK)
		else doc.stroke(INK)
		doc.restore()
		const missing = i > 0 && r() < missingFrac
		if (!missing) {
			doc
				.font("Bold")
				.fontSize(kid(doc, i + 1 >= 100 ? 18 : 22))
				.fillColor(INK)
				.text(String(i + 1), x, y + ch / 2 - kid(doc, 20) * 0.6, {
					width: cw,
					align: "center",
					lineBreak: false,
				})
		}
	}
}

// ------------------------------------------------------------------ measure
const HEAVY_LIGHT: [PictureName, PictureName][] = [
	["bus", "leaf"],
	["car", "balloon"],
	["house", "egg"],
	["goat", "sock"],
	["van", "kite"],
	["pot", "butterfly"],
]

export const measure: Renderer<"measure"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + "m" + spec.compare)
	const title =
		spec.compare === "length"
			? "Which is longer?"
			: spec.compare === "height"
				? "Which is taller?"
				: "Which is heavier?"
	const tip =
		spec.compare === "weight"
			? "Talk about it: would it be heavy or light to carry? Circle the heavier one. Then try with real things in each hand."
			: `Line them up at the start (like the dotted line). Circle the ${spec.compare === "length" ? "longer" : "taller"} one. Then compare real things around the house.`
	newPage(ctx, spec, title, tip)
	const rows = byPace(ctx, 3, 4, 4)
	const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / rows
	for (let i = 0; i < rows; i++) {
		const y = CONTENT_TOP + rowH * i
		if (spec.compare === "length") {
			const colors = ["#E63946", "#2E86DE", "#43AA5B", "#F7882F", "#8E5CC5"]
			const lens = shuffle(r, [int(r, 200, 300), int(r, 380, 500)])
			doc
				.save()
				.lineWidth(1)
				.dash(3, { space: 4 })
				.moveTo(MARGIN + 20, y + 10)
				.lineTo(MARGIN + 20, y + rowH - 10)
				.stroke(MUTED)
				.undash()
				.restore()
			lens.forEach((len, j) => {
				const by = y + rowH * (0.3 + j * 0.38) - 14
				const c = colors[(i * 2 + j) % colors.length]!
				// a pencil
				doc.save().lineWidth(2.5).strokeColor(INK)
				doc.rect(MARGIN + 20, by, len - 40, 28).fillAndStroke(c, INK)
				doc
					.moveTo(MARGIN + 20 + len - 40, by)
					.lineTo(MARGIN + 20 + len, by + 14)
					.lineTo(MARGIN + 20 + len - 40, by + 28)
					.closePath()
					.fillAndStroke("#E8C39E", INK)
				doc.restore()
			})
		} else if (spec.compare === "height") {
			const pic = (["tree", "flower", "house"] as PictureName[])[i % 3]!
			const sizes = shuffle(r, [rowH * 0.45, rowH * 0.9])
			const base = y + rowH - 6
			doc
				.save()
				.lineWidth(1.5)
				.moveTo(MARGIN, base)
				.lineTo(PAGE_W - MARGIN, base)
				.stroke(MUTED)
				.restore()
			sizes.forEach((s, j) => drawPrims(doc, picture(pic), MARGIN + 140 + j * 260, base - s / 2, s))
		} else {
			const [heavy, light] = HEAVY_LIGHT[(i + int(r, 0, 5)) % HEAVY_LIGHT.length]!
			const order = shuffle(r, [heavy, light])
			order.forEach((p, j) =>
				drawPrims(doc, picture(p), MARGIN + 140 + j * 260, y + rowH / 2, Math.min(rowH * 0.8, 120)),
			)
		}
		if (i < rows - 1)
			doc
				.save()
				.lineWidth(0.8)
				.moveTo(MARGIN, y + rowH)
				.lineTo(PAGE_W - MARGIN, y + rowH)
				.stroke("#E5E7EB")
				.restore()
	}
}
