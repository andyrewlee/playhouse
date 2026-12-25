import {
	PICTURES,
	WORDS,
	faceArt,
	picture,
	shapeArt,
	type MoodName,
	type PictureName,
	type Prim,
	type ShapeName,
} from "@playhouse/art"
import type { ManipulativeKind } from "@playhouse/curriculum"
import {
	GUIDE,
	INK,
	MUTED,
	box,
	cutLine,
	cutLineV,
	dotPattern,
	drawPrims,
	scissors,
	tenFrame,
	type Doc,
} from "../draw"
import {
	CHILD_MIN_PT,
	CONTENT_W,
	MARGIN,
	PAGE_W,
	childMin,
	kid,
	newPage,
	type PageCtx,
} from "../page"
import { chunk, fitU, label, wordCentered, type Renderer, type SpecOf } from "./common"
import { pictureByKey, pictureName, pictureWord } from "../util"

type Spec = SpecOf<"manipulative">

const TOP = 104
const BOTTOM = 712
/** Most numbers on one number line page (one left-to-right line, never wrapped into rows). */
const LINE_STEPS = 20

/** Friendly page titles for each manipulative. */
export const MANIPULATIVE_TITLES: Record<ManipulativeKind, string> = {
	"ten-frame-mat": "Ten frame mat",
	"five-frame-mat": "Five frame mat",
	"number-cards": "Number cards",
	"dot-cards": "Dot cards",
	"letter-tiles": "Letter tiles",
	"word-cards": "Word cards",
	counters: "Counters",
	"pattern-blocks": "Pattern blocks",
	"shape-cards": "Shape cards",
	"number-line": "Number line",
	"hundred-chart": "Hundred chart",
	"dice-net": "Make a die",
	"feelings-wheel": "Feelings wheel",
	"story-sequence-cards": "First, next, last",
	"picture-sort-cards": "Sorting cards",
	"part-part-whole-mat": "Part, part, whole",
	"sound-boxes": "Sound boxes",
}

/** The "For grown-ups" line for each manipulative. */
export const MANIPULATIVE_TIPS: Record<ManipulativeKind, string> = {
	"ten-frame-mat":
		"Slip the mat into a page protector or laminate it. Fill the top row first, left to right, with counters, buttons or cereal. Ask: how many? How many more make 10?",
	"five-frame-mat":
		"Fill the boxes left to right with small toys. Ask: how many? How many empty boxes? Seeing 5 as a group helps your child see how many without counting.",
	"number-cards":
		"Cut out the cards. Put them in order, match each card to that many toys, play Which is more, or turn two over and say the bigger one.",
	"dot-cards":
		"Cut out the cards. Flash a card for 2 seconds and ask how many, without counting one by one. Then count together to check.",
	"letter-tiles":
		"Cut out the tiles (red are vowels). Spell your child's name, find letters you call out, or build words: say a word slowly and push one tile per sound.",
	"word-cards":
		"Cut out the cards. Hide them around the room, read them in a silly voice, or lay out three and ask your child to hand you one.",
	counters:
		"Cut out the counters (or use buttons or cereal instead). Use them with the ten frame, part-part-whole mat and sound boxes.",
	"pattern-blocks":
		"Print on card stock and cut out. Build pictures, copy and continue patterns, and find which shapes fit together to make another shape.",
	"shape-cards":
		"Cut out the cards. Each shape comes big, small and turned. Ask: is it still a triangle when it's turned? Sort them by shape, not size.",
	"number-line":
		"Cut out the strips and tape them end to end. Hop a toy along to count on and back. Start from any number, not just 0.",
	"hundred-chart":
		"Use with a counter to count to 100, color the tens column, or cover a number and ask what's hiding.",
	"dice-net":
		"Print on card stock. Cut on the solid lines, fold on the dashed lines, glue the tabs. Roll it in counting and race games.",
	"feelings-wheel":
		"Cut out the wheel and the arrow. Attach the arrow at the center with a paper fastener. Each day ask: how do you feel? What helps?",
	"story-sequence-cards":
		"Cut out the cards and mix them up. Your child puts them in order and tells the story with first, next, last.",
	"picture-sort-cards":
		"Cut out the cards. Sort them into the groups on the top cards, then count each group and say which has more.",
	"part-part-whole-mat":
		"Put counters in the big circle, then split them into the two small circles. Say: 5 is 2 and 3. Find another way to split it.",
	"sound-boxes":
		"Say the word slowly. Push one counter into a box for each sound you hear. Then point to each box and say the sounds again.",
}

// ------------------------------------------------------------------ helpers
/** A grid of cut-out cards with dashed cut lines; draw each cell with `fn`. */
function cardGrid<T>(
	ctx: PageCtx,
	spec: Spec,
	items: T[],
	cols: number,
	rows: number,
	fn: (doc: Doc, item: T, x: number, y: number, w: number, h: number, index: number) => void,
	opts: { top?: number; bottom?: number; title?: string } = {},
): void {
	const pages = chunk(items, cols * rows)
	pages.forEach((page, p) => {
		const doc = newPage(
			ctx,
			spec,
			opts.title ?? MANIPULATIVE_TITLES[spec.item],
			MANIPULATIVE_TIPS[spec.item],
			{ noName: true, titleSize: 26 },
		)
		const top = opts.top ?? TOP
		const bottom = opts.bottom ?? BOTTOM
		const usedRows = Math.ceil(page.length / cols)
		const cw = CONTENT_W / cols
		const ch = (bottom - top) / rows
		for (let r = 0; r <= usedRows; r++) {
			doc
				.save()
				.lineWidth(1)
				.dash(5, { space: 5 })
				.moveTo(MARGIN, top + r * ch)
				.lineTo(PAGE_W - MARGIN, top + r * ch)
				.stroke("#A0A7B0")
				.undash()
				.restore()
		}
		for (let c = 0; c <= cols; c++) cutLineV(doc, MARGIN + c * cw, top, top + usedRows * ch)
		scissors(doc, MARGIN + 14, top - 12, 16)
		page.forEach((item, i) => {
			const x = MARGIN + (i % cols) * cw
			const y = top + Math.floor(i / cols) * ch
			fn(doc, item, x, y, cw, ch, p * cols * rows + i)
		})
	})
}

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i)

const COUNTER_COLORS = ["#E63946", "#2E86DE", "#FFC93C", "#43AA5B"]
const VOWELS = new Set(["a", "e", "i", "o", "u"])

function bigText(
	doc: Doc,
	text: string,
	x: number,
	y: number,
	w: number,
	h: number,
	size: number,
	color = INK,
): void {
	doc.save().font("Bold").fontSize(size).fillColor(color)
	let s = size
	while (s > childMin(doc) && doc.widthOfString(text) > w - 12) doc.fontSize(--s)
	doc.text(text, x, y + h / 2 - s * 0.6, { width: w, align: "center", lineBreak: false })
	doc.restore()
}

/** Dots for a card: die patterns up to 6, ten frames above that (one frame per ten). */
function dots(
	doc: Doc,
	n: number,
	cx: number,
	cy: number,
	w: number,
	h: number,
	color = "#2E86DE",
): void {
	if (n <= 6) return dotPattern(doc, cx, cy, Math.min(w, h) * 0.8, n, color)
	const frames = Math.max(1, Math.ceil(n / 10))
	const cell = Math.min((w * 0.86) / 5, (h * 0.8) / (frames * 2 + (frames - 1) * 0.4), 30)
	const fw = cell * 5
	const fh = cell * 2
	const total = frames * fh + (frames - 1) * cell * 0.4
	for (let f = 0; f < frames; f++) {
		tenFrame(
			doc,
			cx - fw / 2,
			cy - total / 2 + f * (fh + cell * 0.4),
			cell,
			Math.min(10, n - f * 10),
			{ dot: color },
		)
	}
}

// ------------------------------------------------------------------ mats
function frameMat(ctx: PageCtx, spec: Spec, cols: 5, rowsPerFrame: 1 | 2): void {
	const doc = newPage(ctx, spec, MANIPULATIVE_TITLES[spec.item], MANIPULATIVE_TIPS[spec.item], {
		noName: true,
		titleSize: 30,
	})
	const cell = 96
	const w = cell * cols
	const x = (PAGE_W - w) / 2
	const frames = rowsPerFrame === 2 ? 2 : 3
	const gap = rowsPerFrame === 2 ? 70 : 60
	const blockH = cell * rowsPerFrame
	const total = frames * blockH + (frames - 1) * gap
	let y = TOP + (BOTTOM - TOP - total) / 2
	for (let f = 0; f < frames; f++) {
		doc.save().lineWidth(4).strokeColor(INK)
		doc.rect(x, y, w, blockH).stroke()
		doc.lineWidth(2.5)
		for (let i = 1; i < cols; i++)
			doc
				.moveTo(x + i * cell, y)
				.lineTo(x + i * cell, y + blockH)
				.stroke()
		if (rowsPerFrame === 2)
			doc
				.moveTo(x, y + cell)
				.lineTo(x + w, y + cell)
				.stroke()
		doc.restore()
		y += blockH + gap
	}
}

function partPartWhole(ctx: PageCtx, spec: Spec): void {
	const doc = newPage(ctx, spec, MANIPULATIVE_TITLES[spec.item], MANIPULATIVE_TIPS[spec.item], {
		noName: true,
		titleSize: 30,
	})
	const whole = { x: PAGE_W / 2, y: 250, r: 120 }
	const parts = [
		{ x: PAGE_W / 2 - 140, y: 560, r: 105 },
		{ x: PAGE_W / 2 + 140, y: 560, r: 105 },
	]
	doc.save().lineWidth(4).strokeColor(GUIDE)
	for (const p of parts)
		doc
			.moveTo(whole.x, whole.y + whole.r)
			.lineTo(p.x, p.y - p.r)
			.stroke()
	doc.restore()
	doc.save().lineWidth(4).circle(whole.x, whole.y, whole.r).fillAndStroke("#FFF4D6", INK).restore()
	for (const p of parts)
		doc.save().lineWidth(4).circle(p.x, p.y, p.r).fillAndStroke("#EAF3FC", INK).restore()
	label(doc, "whole", whole.x - 60, whole.y - whole.r + 14, 18, {
		width: 120,
		align: "center",
		color: MUTED,
	})
	for (const p of parts)
		label(doc, "part", p.x - 60, p.y - p.r + 14, 18, { width: 120, align: "center", color: MUTED })
	const n = spec.numbers?.[0]
	if (n !== undefined) bigText(doc, String(n), whole.x - 60, whole.y + 10, 120, 60, 48, MUTED)
}

function numberLine(ctx: PageCtx, spec: Spec): void {
	const nums = spec.numbers?.length ? [...spec.numbers].sort((a, b) => a - b) : range(0, 20)
	const from = nums[0] ?? 0
	const to = Math.max(nums[nums.length - 1] ?? 20, from + 1)
	// One unbroken line per page, left to right, on a landscape page. The spacing leaves room for the
	// widest number at the level's text size; a range longer than one page carries on on the next page
	// from the number this one ends on, so the pages tape end to end into one line.
	const usable = 792 - MARGIN * 2 - 80
	const { doc: d0 } = ctx
	d0.font("Bold").fontSize(CHILD_MIN_PT[ctx.level])
	const minStep = Math.max(...[from, to].map((n) => d0.widthOfString(String(n)))) + 12
	const perPage = Math.max(5, Math.min(LINE_STEPS, Math.floor(usable / minStep)))
	const pages: [number, number][] = []
	for (let a = from; a < to; a += perPage) pages.push([a, Math.min(a + perPage, to)])
	const step = usable / Math.min(perPage, to - from)
	pages.forEach(([a, b], pi) => {
		const tip =
			pages.length > 1
				? `Page ${pi + 1} of ${pages.length} of one long line: tape the pages end to end, in order. Hop a toy along to count on and back.`
				: MANIPULATIVE_TIPS["number-line"]
		const doc = newPage(ctx, spec, MANIPULATIVE_TITLES[spec.item], tip, {
			noName: true,
			titleSize: 30,
			landscape: true,
		})
		const H = doc.page.height
		const steps = b - a
		const x0 = MARGIN + 40
		const x1 = x0 + steps * step
		const ly = H / 2 - 10
		const size = kid(doc, step >= 60 ? 34 : 26)
		doc.save().lineCap("round").lineJoin("round").lineWidth(5).strokeColor(INK)
		// The line and its arrow ends are one path from left to right.
		const left = pi === 0 ? x0 - 26 : x0
		const right = pi === pages.length - 1 ? x1 + 26 : x1 + step * 0.5
		doc.moveTo(left, ly).lineTo(right, ly).stroke()
		if (pi === 0)
			doc
				.moveTo(left + 12, ly - 11)
				.lineTo(left, ly)
				.lineTo(left + 12, ly + 11)
				.stroke()
		doc
			.moveTo(right - 12, ly - 11)
			.lineTo(right, ly)
			.lineTo(right - 12, ly + 11)
			.stroke()
		for (let i = 0; i <= steps; i++) {
			const x = x0 + i * step
			const n = a + i
			doc
				.lineWidth(n % 5 === 0 ? 4 : 3)
				.moveTo(x, ly - (n % 5 === 0 ? 20 : 14))
				.lineTo(x, ly + (n % 5 === 0 ? 20 : 14))
				.stroke(INK)
			let fs = size
			doc
				.font("Bold")
				.fontSize(fs)
				.fillColor(n % 5 === 0 ? "#2E86DE" : INK)
			while (doc.widthOfString(String(n)) > step - 4 && fs > childMin(doc)) doc.fontSize(--fs)
			doc.text(String(n), x - step / 2, ly + 30, { width: step, align: "center", lineBreak: false })
		}
		doc.restore()
	})
}

function hundredChartMat(ctx: PageCtx, spec: Spec): void {
	const doc = newPage(ctx, spec, MANIPULATIVE_TITLES[spec.item], MANIPULATIVE_TIPS[spec.item], {
		noName: true,
		titleSize: 30,
	})
	const show = spec.numbers?.length ? new Set(spec.numbers) : null
	const cell = 52
	const x0 = (PAGE_W - cell * 10) / 2
	const y0 = TOP + 20
	doc.save().lineWidth(1.5).strokeColor(INK)
	for (let n = 1; n <= 100; n++) {
		const col = (n - 1) % 10
		const row = Math.floor((n - 1) / 10)
		const x = x0 + col * cell
		const y = y0 + row * cell
		if (col === 9) doc.rect(x, y, cell, cell).fillAndStroke("#FFF4D6", INK)
		else doc.rect(x, y, cell, cell).stroke()
		if (!show || show.has(n)) {
			doc
				.font("Bold")
				.fontSize(kid(doc, 18))
				.fillColor(col === 9 ? "#B45309" : INK)
				.text(String(n), x, y + cell / 2 - kid(doc, 18) * 0.6, {
					width: cell,
					align: "center",
					lineBreak: false,
				})
		}
	}
	doc.restore()
}

// ------------------------------------------------------------------ dice net
function diceNet(ctx: PageCtx, spec: Spec): void {
	const doc = newPage(ctx, spec, MANIPULATIVE_TITLES[spec.item], MANIPULATIVE_TIPS[spec.item], {
		noName: true,
		titleSize: 30,
	})
	const f = 118
	const x0 = PAGE_W / 2 - f * 1.5
	const y0 = TOP + 14
	// Cross net: column of 4 in the middle, one face left and right of the second.
	const faces: [number, number][] = [
		[1, 0],
		[0, 1],
		[1, 1],
		[2, 1],
		[1, 2],
		[1, 3],
	]
	const labels: string[] = spec.letters?.length
		? spec.letters
		: spec.words?.length
			? spec.words
			: (spec.numbers?.length ? spec.numbers : [1, 2, 3, 4, 5, 6]).map(String)
	// Glue tabs (drawn first, light).
	const tab = (x: number, y: number, w: number, h: number, dir: "l" | "r" | "t" | "b") => {
		const t = 22
		doc.save().lineWidth(1.5).fillColor("#F3F4F6").strokeColor(INK)
		if (dir === "l") doc.polygon([x, y], [x - t, y + t], [x - t, y + h - t], [x, y + h])
		if (dir === "r")
			doc.polygon([x + w, y], [x + w + t, y + t], [x + w + t, y + h - t], [x + w, y + h])
		if (dir === "t") doc.polygon([x, y], [x + t, y - t], [x + w - t, y - t], [x + w, y])
		if (dir === "b")
			doc.polygon([x, y + h], [x + t, y + h + t], [x + w - t, y + h + t], [x + w, y + h])
		doc.fillAndStroke()
		doc.restore()
	}
	tab(x0 + f, y0, f, f, "l")
	tab(x0 + f, y0, f, f, "r")
	tab(x0, y0 + f, f, f, "b")
	tab(x0 + 2 * f, y0 + f, f, f, "b")
	tab(x0 + f, y0 + 3 * f, f, f, "l")
	tab(x0 + f, y0 + 3 * f, f, f, "r")
	tab(x0, y0 + f, f, f, "t")
	faces.forEach(([c, r], i) => {
		const x = x0 + c * f
		const y = y0 + r * f
		doc.save().lineWidth(1).rect(x, y, f, f).fill("#FFFFFF").restore()
		const lab = labels[i % labels.length] ?? String(i + 1)
		const n = Number(lab)
		if (
			Number.isInteger(n) &&
			n >= 1 &&
			n <= 6 &&
			!spec.letters?.length &&
			!spec.words?.length &&
			!spec.numbers?.length
		) {
			dotPattern(doc, x + f / 2, y + f / 2, f * 0.85, n, "#222222")
		} else {
			bigText(doc, lab, x, y, f, f, 54)
		}
	})
	// Fold lines (dashed) between joined faces, outline (solid) is the cut line.
	doc.save().lineWidth(1.5).dash(6, { space: 4 }).strokeColor(MUTED)
	doc
		.moveTo(x0 + f, y0 + f)
		.lineTo(x0 + 2 * f, y0 + f)
		.stroke()
	doc
		.moveTo(x0 + f, y0 + 2 * f)
		.lineTo(x0 + 2 * f, y0 + 2 * f)
		.stroke()
	doc
		.moveTo(x0 + f, y0 + 3 * f)
		.lineTo(x0 + 2 * f, y0 + 3 * f)
		.stroke()
	doc
		.moveTo(x0 + f, y0 + f)
		.lineTo(x0 + f, y0 + 2 * f)
		.stroke()
	doc
		.moveTo(x0 + 2 * f, y0 + f)
		.lineTo(x0 + 2 * f, y0 + 2 * f)
		.stroke()
	for (const [c, r] of faces) {
		const x = x0 + c * f
		const y = y0 + r * f
		if (c === 1 && r === 0) {
			doc
				.moveTo(x, y)
				.lineTo(x, y + f)
				.moveTo(x + f, y)
				.lineTo(x + f, y + f)
				.stroke()
		}
		if (c === 0) {
			doc
				.moveTo(x, y)
				.lineTo(x + f, y)
				.moveTo(x, y + f)
				.lineTo(x + f, y + f)
				.stroke()
		}
		if (c === 2) {
			doc
				.moveTo(x, y + f)
				.lineTo(x + f, y + f)
				.stroke()
		}
		if (c === 1 && r === 3) {
			doc
				.moveTo(x, y)
				.lineTo(x, y + f)
				.moveTo(x + f, y)
				.lineTo(x + f, y + f)
				.stroke()
		}
	}
	doc.undash().restore()
	// Solid cut outline around the cross.
	doc.save().lineWidth(3).strokeColor(INK)
	doc
		.polygon(
			[x0 + f, y0],
			[x0 + 2 * f, y0],
			[x0 + 2 * f, y0 + f],
			[x0 + 3 * f, y0 + f],
			[x0 + 3 * f, y0 + 2 * f],
			[x0 + 2 * f, y0 + 2 * f],
			[x0 + 2 * f, y0 + 4 * f],
			[x0 + f, y0 + 4 * f],
			[x0 + f, y0 + 2 * f],
			[x0, y0 + 2 * f],
			[x0, y0 + f],
			[x0 + f, y0 + f],
		)
		.stroke()
	doc.restore()
	scissors(doc, x0 + f - 30, y0 - 4, 18)
}

/** The words a page is asked to show, each looked up: one it can't show stops the page and is named. */
function each<T>(
	words: readonly string[] | undefined,
	find: (word: string) => T | null | undefined,
): T[] {
	return (words ?? []).map((word) => {
		const found = find(word)
		if (found === null || found === undefined) throw new Error(`there is no picture "${word}"`)
		return found
	})
}

// ------------------------------------------------------------------ feelings wheel
function feelingsWheel(ctx: PageCtx, spec: Spec): void {
	const doc = newPage(ctx, spec, MANIPULATIVE_TITLES[spec.item], MANIPULATIVE_TIPS[spec.item], {
		noName: true,
		titleSize: 30,
	})
	const moods: MoodName[] = (
		spec.words?.filter((w) =>
			["happy", "sad", "angry", "scared", "calm", "surprised"].includes(w),
		) as MoodName[] | undefined
	)?.length
		? (spec.words as MoodName[])
		: ["happy", "sad", "angry", "scared", "calm", "surprised"]
	const cx = PAGE_W / 2
	const cy = 330
	const R = 215
	const fills = ["#FFF4D6", "#EAF3FC", "#FDE2E4", "#EEE5FA", "#E6F6EC", "#FFE8D6"]
	const n = moods.length
	moods.forEach((m, i) => {
		const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / n
		const a1 = a0 + (2 * Math.PI) / n
		doc.save().lineWidth(2.5).moveTo(cx, cy)
		const steps = 24
		for (let s = 0; s <= steps; s++) {
			const a = a0 + ((a1 - a0) * s) / steps
			doc.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R)
		}
		doc
			.closePath()
			.fillAndStroke(fills[i % fills.length]!, INK)
			.restore()
		const am = (a0 + a1) / 2
		drawPrims(doc, faceArt(m), cx + Math.cos(am) * R * 0.62, cy + Math.sin(am) * R * 0.62 - 8, 82)
		label(doc, m, cx + Math.cos(am) * R * 0.62 - 66, cy + Math.sin(am) * R * 0.62 + 36, 15, {
			width: 132,
			align: "center",
		})
	})
	doc.save().circle(cx, cy, 7).fillAndStroke("#FFFFFF", INK).restore()
	// Arrow to cut out.
	const ay = 640
	cutLine(doc, ay - 50)
	doc.save().lineWidth(2.5).fillColor("#2E86DE").strokeColor(INK)
	doc
		.polygon(
			[PAGE_W / 2 - 130, ay - 10],
			[PAGE_W / 2 + 80, ay - 10],
			[PAGE_W / 2 + 80, ay - 26],
			[PAGE_W / 2 + 130, ay],
			[PAGE_W / 2 + 80, ay + 26],
			[PAGE_W / 2 + 80, ay + 10],
			[PAGE_W / 2 - 130, ay + 10],
		)
		.fillAndStroke()
	doc.circle(PAGE_W / 2 - 110, ay, 5).fillAndStroke("#FFFFFF", INK)
	doc.restore()
}

// ------------------------------------------------------------------ pattern blocks
function patternBlocks(ctx: PageCtx, spec: Spec): void {
	const doc = newPage(ctx, spec, MANIPULATIVE_TITLES[spec.item], MANIPULATIVE_TIPS[spec.item], {
		noName: true,
		titleSize: 30,
	})
	const s = 66 // side length
	const h = (s * Math.sqrt(3)) / 2
	const poly = (pts: [number, number][], fill: string) => {
		doc.save().lineWidth(2).fillColor(fill).strokeColor(INK)
		doc.polygon(...pts).fillAndStroke()
		doc.restore()
	}
	const hex = (x: number, y: number) =>
		poly(
			Array.from(
				{ length: 6 },
				(_, i) =>
					[x + s * Math.cos((Math.PI / 3) * i), y + s * Math.sin((Math.PI / 3) * i)] as [
						number,
						number,
					],
			),
			"#FFC93C",
		)
	const trap = (x: number, y: number) =>
		poly(
			[
				[x, y + h],
				[x + 2 * s, y + h],
				[x + 1.5 * s, y],
				[x + 0.5 * s, y],
			],
			"#E63946",
		)
	const rhombus = (x: number, y: number) =>
		poly(
			[
				[x, y + h],
				[x + s, y + h],
				[x + 1.5 * s, y],
				[x + 0.5 * s, y],
			],
			"#2E86DE",
		)
	const tri = (x: number, y: number) =>
		poly(
			[
				[x, y + h],
				[x + s, y + h],
				[x + s / 2, y],
			],
			"#43AA5B",
		)
	const square = (x: number, y: number) =>
		poly(
			[
				[x, y],
				[x + s, y],
				[x + s, y + s],
				[x, y + s],
			],
			"#F7882F",
		)
	const thin = (x: number, y: number) => {
		const a = (30 * Math.PI) / 180
		poly(
			[
				[x, y + s * Math.sin(a)],
				[x + s, y + s * Math.sin(a)],
				[x + s + s * Math.cos(a), y],
				[x + s * Math.cos(a), y],
			],
			"#E8C39E",
		)
	}
	let y = TOP + 8
	hex(MARGIN + 80, y + h)
	hex(MARGIN + 240, y + h)
	hex(MARGIN + 400, y + h)
	y += 2 * h + 22
	trap(MARGIN + 10, y)
	trap(MARGIN + 180, y)
	trap(MARGIN + 350, y)
	y += h + 22
	rhombus(MARGIN + 10, y)
	rhombus(MARGIN + 130, y)
	rhombus(MARGIN + 250, y)
	rhombus(MARGIN + 370, y)
	y += h + 22
	for (let i = 0; i < 7; i++) tri(MARGIN + 10 + i * 74, y)
	y += h + 22
	for (let i = 0; i < 6; i++) square(MARGIN + 10 + i * 86, y)
	y += s + 22
	for (let i = 0; i < 4; i++) thin(MARGIN + 10 + i * 128, y)
}

// ------------------------------------------------------------------ story sequence
type Seq = { title: string; frames: Prim[][]; words: [string, string, string] }

function seedFrame(stage: number): Prim[] {
	const soil: Prim = { t: "path", d: "M8 78 L92 78 L92 94 L8 94 Z", fill: "brown" }
	if (stage === 0) return [soil, { t: "ellipse", cx: 50, cy: 74, rx: 6, ry: 4, fill: "tan" }]
	if (stage === 1)
		return [
			{ t: "line", x1: 50, y1: 78, x2: 50, y2: 52, stroke: "green", sw: 4 },
			{ t: "ellipse", cx: 40, cy: 54, rx: 10, ry: 5, fill: "green" },
			{ t: "ellipse", cx: 60, cy: 54, rx: 10, ry: 5, fill: "green" },
			soil,
		]
	return [...(PICTURES.flower as Prim[]).map((p) => shift(p, 0, -14)), soil]
}

function appleFrame(stage: number): Prim[] {
	const apple = PICTURES.apple as Prim[]
	if (stage === 0) return apple
	if (stage === 1) return [...apple, { t: "circle", cx: 80, cy: 40, r: 13, fill: "white", sw: 0 }]
	return [
		{ t: "path", d: "M40 30 C48 40 48 60 40 72 L60 72 C52 60 52 40 60 30 Z", fill: "tan" },
		{ t: "path", d: "M38 28 Q50 22 62 28 L58 34 Q50 30 42 34 Z", fill: "red" },
		{ t: "path", d: "M38 74 Q50 80 62 74 L58 68 Q50 72 42 68 Z", fill: "red" },
		{ t: "line", x1: 50, y1: 26, x2: 52, y2: 14, stroke: "brown", sw: 4 },
	]
}

function balloonFrame(stage: number): Prim[] {
	const scale = [0.45, 0.75, 1][stage] ?? 1
	return (PICTURES.balloon as Prim[]).map((p) => scalePrim(p, scale, 50, 90))
}

function shift(p: Prim, dx: number, dy: number): Prim {
	if (p.t === "circle" || p.t === "ellipse") return { ...p, cx: p.cx + dx, cy: p.cy + dy }
	if (p.t === "line") return { ...p, x1: p.x1 + dx, y1: p.y1 + dy, x2: p.x2 + dx, y2: p.y2 + dy }
	return {
		...p,
		d: p.d.replace(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g, (_, x, y) => `${+x + dx} ${+y + dy}`),
	}
}

function scalePrim(p: Prim, k: number, ox: number, oy: number): Prim {
	const X = (x: number) => ox + (x - ox) * k
	const Y = (y: number) => oy + (y - oy) * k
	if (p.t === "circle") return { ...p, cx: X(p.cx), cy: Y(p.cy), r: p.r * k }
	if (p.t === "ellipse") return { ...p, cx: X(p.cx), cy: Y(p.cy), rx: p.rx * k, ry: p.ry * k }
	if (p.t === "line") return { ...p, x1: X(p.x1), y1: Y(p.y1), x2: X(p.x2), y2: Y(p.y2) }
	return {
		...p,
		d: p.d.replace(
			/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g,
			(_, x, y) => `${X(+x).toFixed(2)} ${Y(+y).toFixed(2)}`,
		),
	}
}

const SEQUENCES: Seq[] = [
	{ title: "A seed grows", frames: [0, 1, 2].map(seedFrame), words: ["plant", "sprout", "flower"] },
	{ title: "Eating an apple", frames: [0, 1, 2].map(appleFrame), words: ["apple", "bite", "core"] },
	{
		title: "Blowing up a balloon",
		frames: [0, 1, 2].map(balloonFrame),
		words: ["small", "bigger", "biggest"],
	},
]

function storySequence(ctx: PageCtx, spec: Spec): void {
	// Each row is one story, cards in shuffled order so she can put them back.
	const order = [
		[1, 2, 0],
		[2, 0, 1],
		[0, 2, 1],
	]
	const items: { frame: Prim[]; word: string }[] = []
	SEQUENCES.forEach((s, si) =>
		(order[si] ?? [0, 1, 2]).forEach((k) => items.push({ frame: s.frames[k]!, word: s.words[k]! })),
	)
	cardGrid(ctx, spec, items, 3, 3, (doc, item, x, y, w, h) => {
		drawPrims(doc, item.frame, x + w / 2, y + h / 2 - 16, Math.min(w, h) * 0.66)
		label(doc, item.word, x, y + h - 38, 14, {
			width: w,
			align: "center",
			font: "Regular",
			color: MUTED,
		})
		doc
			.save()
			.lineWidth(1.5)
			.roundedRect(x + 8, y + 8, 26, 26, 4)
			.stroke(GUIDE)
			.restore()
	})
}

// ------------------------------------------------------------------ picture sort
const SORT_GROUPS: { title: string; pictures: PictureName[] }[] = [
	{ title: "Animals", pictures: ["cat", "dog", "fish", "duck", "pig", "frog"] },
	{ title: "Food", pictures: ["apple", "banana", "strawberry", "cake", "watermelon", "egg"] },
	// Uneven groups on purpose, so "which group has more?" has an answer.
	{ title: "Toys", pictures: ["ball", "kite", "balloon", "teddy", "yoyo"] },
]

function pictureSort(ctx: PageCtx, spec: Spec): void {
	// Custom cards may name any picture key, a new single picture or a scene ("plate-3-apples").
	const custom = each(spec.words, (key) => {
		const art = pictureByKey(key)
		return art && { art, word: pictureWord(key) }
	})
	type Card = { header?: string; art?: Prim[]; word?: string }
	const cards: Card[] = custom.length
		? custom
		: [
				...SORT_GROUPS.map((g) => ({ header: g.title })),
				...SORT_GROUPS.flatMap((g) => g.pictures)
					.sort()
					.map((pic) => ({ art: picture(pic), word: WORDS[pic].word })),
			]
	cardGrid(ctx, spec, cards, 3, 4, (doc, card, x, y, w, h) => {
		if (card.header) {
			box(doc, x + 10, y + 10, w - 20, h - 20, { fill: "#FFF4D6", stroke: "#FFC93C", r: 12, lw: 3 })
			bigText(doc, card.header, x + 14, y, w - 28, h, 24)
			return
		}
		drawPrims(doc, card.art!, x + w / 2, y + h / 2 - 12, Math.min(w, h) * 0.6)
		label(doc, card.word!, x, y + h - 34, 14, {
			width: w,
			align: "center",
			font: "Regular",
			color: MUTED,
		})
	})
}

// ------------------------------------------------------------------ sound boxes
function soundBoxes(ctx: PageCtx, spec: Spec): void {
	const doc = newPage(ctx, spec, MANIPULATIVE_TITLES[spec.item], MANIPULATIVE_TIPS[spec.item], {
		noName: true,
		titleSize: 30,
	})
	const fromWords = each(spec.words, pictureName)
	const [pics = ["cat", "sun", "pig", "dog", "bus"], ...more] = chunk<PictureName>(fromWords, 5)
	const rowH = 96
	let y = TOP + 6
	for (const p of pics) {
		const word = WORDS[p].word.replace(/[^a-z]/g, "")
		const sounds = Math.max(2, Math.min(5, countSounds(word)))
		drawPrims(doc, picture(p), MARGIN + 46, y + rowH / 2 - 4, 76)
		const bw = 82
		const bx = MARGIN + 120
		for (let i = 0; i < sounds; i++) {
			doc
				.save()
				.lineWidth(3)
				.rect(bx + i * bw, y + 8, bw, rowH - 24)
				.stroke(INK)
				.restore()
		}
		y += rowH
	}
	// Counters to cut out along the bottom.
	y += 4
	cutLine(doc, y)
	const r = 17
	for (let i = 0; i < 12; i++) {
		const cx = MARGIN + 36 + i * 44
		doc
			.save()
			.lineWidth(2)
			.circle(cx, y + 36, r)
			.fillAndStroke(COUNTER_COLORS[i % 2 === 0 ? 1 : 0]!, INK)
			.restore()
	}
	if (more.length > 0) soundBoxes(ctx, { ...spec, words: more.flat() })
}

/** Rough sound count for a short word: letters minus common digraphs and silent final e. */
export function countSounds(word: string): number {
	let w = word.toLowerCase()
	w = w.replace(/(sh|ch|th|ck|ng|ee|oo|ay|ai|oa|ow|ou)/g, "#")
	if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1)
	return w.length
}

// ------------------------------------------------------------------ main renderer
export const manipulative: Renderer<"manipulative"> = (ctx, spec) => {
	switch (spec.item) {
		case "ten-frame-mat":
			return frameMat(ctx, spec, 5, 2)
		case "five-frame-mat":
			return frameMat(ctx, spec, 5, 1)
		case "part-part-whole-mat":
			return partPartWhole(ctx, spec)
		case "number-line":
			return numberLine(ctx, spec)
		case "hundred-chart":
			return hundredChartMat(ctx, spec)
		case "dice-net":
			return diceNet(ctx, spec)
		case "feelings-wheel":
			return feelingsWheel(ctx, spec)
		case "pattern-blocks":
			return patternBlocks(ctx, spec)
		case "story-sequence-cards":
			return storySequence(ctx, spec)
		case "picture-sort-cards":
			return pictureSort(ctx, spec)
		case "sound-boxes":
			return soundBoxes(ctx, spec)
		case "number-cards": {
			const nums = spec.numbers?.length ? spec.numbers : range(0, 10)
			return cardGrid(ctx, spec, nums, 3, 4, (doc, n, x, y, w, h) =>
				bigText(doc, String(n), x, y, w, h, 84),
			)
		}
		case "dot-cards": {
			const nums = spec.numbers?.length ? spec.numbers : range(1, 10)
			return cardGrid(ctx, spec, nums, 3, 4, (doc, n, x, y, w, h) =>
				dots(doc, n, x + w / 2, y + h / 2, w, h),
			)
		}
		case "letter-tiles": {
			const letters = spec.letters?.length ? spec.letters : "abcdefghijklmnopqrstuvwxyz".split("")
			// A short list (letters of the week) repeats to fill the page, so there are enough to build words.
			const copies = letters.length < 42 ? Math.max(1, Math.floor(42 / letters.length)) : 1
			const tiles = letters.flatMap((l) => Array.from({ length: copies }, () => l))
			return cardGrid(ctx, spec, tiles, 6, 7, (doc, l, x, y, w, h) => {
				box(doc, x + 6, y + 6, w - 12, h - 12, { fill: "#FFFDF7", stroke: "#E5E7EB", r: 8, lw: 1 })
				bigText(doc, l, x, y, w, h, 46, VOWELS.has(l.toLowerCase()) ? "#E63946" : "#1F5FA8")
			})
		}
		case "word-cards": {
			const given = spec.words?.length
				? spec.words
				: ["I", "a", "the", "see", "can", "is", "go", "my"]
			// Fewer than a page of words: print each one more than once, for games like memory and hide-and-seek.
			const copies = given.length < 8 ? Math.floor(8 / given.length) : 1
			const words = given.flatMap((w) => Array.from({ length: copies }, () => w))
			return cardGrid(ctx, spec, words, 2, 4, (doc, word, x, y, w, h) => {
				const u = fitU(word, w - 40, 40)
				wordCentered(doc, word, x + w / 2, y + h / 2 - u * 1.1, u, "model")
			})
		}
		case "counters": {
			const n = spec.numbers?.[0] ?? 48
			const items = Array.from({ length: Math.min(n, 96) }, (_, i) => i)
			return cardGrid(ctx, spec, items, 6, 8, (doc, i, x, y, w, h) => {
				doc
					.save()
					.lineWidth(2)
					.circle(x + w / 2, y + h / 2, Math.min(w, h) * 0.38)
					.fillAndStroke(COUNTER_COLORS[Math.floor(i / 12) % 4]!, INK)
					.restore()
			})
		}
		case "shape-cards": {
			const base: ShapeName[] = (spec.words?.filter((w) => isShape(w)) as ShapeName[] | undefined)
				?.length
				? (spec.words as ShapeName[])
				: ["circle", "square", "triangle", "rectangle"]
			// Each shape three ways: big, small, turned, so the name doesn't depend on size or direction (K.G.2).
			const variants = base.flatMap((s) => [
				{ s, k: 0.78, rot: 0 },
				{ s, k: 0.42, rot: 0 },
				{ s, k: 0.62, rot: 35 },
			])
			return cardGrid(ctx, spec, variants, 3, 4, (doc, v, x, y, w, h, i) => {
				const fill = (["blue", "red", "green", "yellow", "orange", "purple"] as const)[
					Math.floor(i / 3) % 6
				]!
				drawPrims(doc, shapeArt(v.s, fill), x + w / 2, y + h / 2 - 10, Math.min(w, h) * v.k, {
					rotate: v.rot,
				})
				label(doc, v.s, x, y + h - 30, 13, {
					width: w,
					align: "center",
					font: "Regular",
					color: MUTED,
				})
			})
		}
	}
}

const SHAPES = [
	"circle",
	"square",
	"triangle",
	"rectangle",
	"oval",
	"star",
	"heart",
	"diamond",
	"hexagon",
	"sphere",
	"cube",
	"cylinder",
	"cone",
]
function isShape(w: string): boolean {
	return SHAPES.includes(w)
}

/** A one-line description of each manipulative for parent plans and teacher's editions. */
export function describeManipulative(spec: Spec): string {
	const t = MANIPULATIVE_TITLES[spec.item].toLowerCase()
	if (spec.numbers?.length)
		return `${t} (${spec.numbers.length > 6 ? `${spec.numbers[0]} to ${spec.numbers[spec.numbers.length - 1]}` : spec.numbers.join(", ")})`
	if (spec.letters?.length) return `${t} (${spec.letters.join(" ")})`
	if (spec.words?.length)
		return `${t} (${spec.words.slice(0, 6).join(", ")}${spec.words.length > 6 ? "…" : ""})`
	return t
}
