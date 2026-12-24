/**
 * On-paper practice for the newer on-screen activities, one file per level that uses them:
 *
 *   out/print/<level>/<level>-practice-pages.pdf
 *
 * - Missing-number equations (3 + ? = 5, ? + 2 = 5, 5 = 3 + ?), taken from the level's own equation
 *   screens, with the pictures the screen used: the part to find is drawn as an outline to count.
 * - Times and divided-by equations (3 × 4 = ?, 12 ÷ 3 = ?, any slot missing) from the grade levels' screens, on
 *   pages of their own, each drawn as rows of pictures (3 rows of 4; 12 shared into 3 rows) when it fits.
 * - A double ten frame mat, when a lesson builds numbers to 20 on one.
 * - Two-colour counters to fold, glue and cut, and a "shake and spill" mat, when a lesson splits a
 *   number into red and yellow parts.
 * - The computing screens (computing.ts): arrow cards and grids for "program", "find the wrong step"
 *   strips for "debug", sorting mats and cards for "teach-robot", and finish-the-line cards for "next-word".
 *
 * A level that uses none of these gets no file.
 */
import {
	LEVEL_NAMES,
	EQUATION_SIGNS,
	equationResult,
	type CourseLevel,
	type EquationOp,
	type LearnerProfile,
	type Screen,
} from "@playhouse/curriculum"
import { ACCENT, INK, MUTED, cutLine, dashedRect, drawPrims, scissors, tenFrame } from "./draw"
import {
	CONTENT_BOTTOM,
	CONTENT_TOP,
	CONTENT_W,
	MARGIN,
	PAGE_W,
	createDoc,
	kid,
	newPage,
	type PageCtx,
} from "./page"
import {
	computingPages,
	computingPractice,
	hasComputing,
	type ComputingPractice,
} from "./computing"
import { lessonsInOrder } from "./course"
import { finish } from "./pack"
import { equation } from "./renderers/math"
import { COUNTABLE, pictureByKey, pictureName } from "./util"

type EquationScreen = Extract<Screen, { type: "equation" }>

export interface PracticeEquation {
	a: number
	b: number
	op: EquationOp
	unknown: "a" | "b" | "result"
	resultFirst: boolean
	picture?: string | undefined
	lessonId: string
	/** The lesson's math standards, for the page's codes (times and divided-by pages). */
	standards?: string[] | undefined
}

export interface LevelPractice {
	equations: PracticeEquation[]
	doubleTenFrame: boolean
	twoColor: boolean
	computing: ComputingPractice
}

/** Most equations taken from one lesson, so the pages sample the whole level. */
const PER_LESSON = 3
const ROWS = 4

const RED = "#E63946"
const YELLOW = "#FFC93C"

/** What the level's screens ask for on paper. Equations are the missing-number kinds only, without repeats. */
export function levelPractice(level: CourseLevel): LevelPractice {
	const equations: PracticeEquation[] = []
	const seen = new Set<string>()
	let doubleTenFrame = false
	let twoColor = false
	for (const unit of level.units) {
		for (const lesson of lessonsInOrder(unit)) {
			let taken = 0
			for (const s of lesson.interactive?.screens ?? []) {
				if (s.type === "build") {
					if (s.container === "double-ten-frame") doubleTenFrame = true
					if (s.twoColor) twoColor = true
				}
				if (s.type !== "equation") continue
				const e = s as EquationScreen
				const unknown = e.unknown ?? "result"
				// Plain 3 + 2 = ? is already on the add pages; times and divided by have no other page, so they all come.
				if (unknown === "result" && !e.resultFirst && (e.op === "+" || e.op === "-")) continue
				const key = [e.a, e.op, e.b, unknown, e.resultFirst ? 1 : 0].join(" ")
				if (seen.has(key) || taken >= PER_LESSON) continue
				seen.add(key)
				taken++
				equations.push({
					a: e.a,
					b: e.b,
					op: e.op,
					unknown,
					resultFirst: !!e.resultFirst,
					picture: e.picture,
					lessonId: lesson.id,
					...(e.op === "×" || e.op === "÷"
						? { standards: lesson.standards.filter((c) => /^[1-8]\.(OA|NBT|NF)\./.test(c)) }
						: {}),
				})
			}
		}
	}
	return { equations, doubleTenFrame, twoColor, computing: computingPractice(level) }
}

/** The equation as printed parts, with "?" for the box to fill in. */
export function equationParts(e: PracticeEquation): string[] {
	const result = equationResult(e)
	const show = (slot: "a" | "b" | "result", n: number) => (e.unknown === slot ? "?" : String(n))
	const op = EQUATION_SIGNS[e.op]
	const left = [show("a", e.a), op, show("b", e.b)]
	return e.resultFirst
		? [show("result", result), "=", ...left]
		: [...left, "=", show("result", result)]
}

/** A countable single picture for an equation: the screen's own, else one of the easy ones. */
function countable(e: PracticeEquation, i: number): string {
	const p = e.picture ? pictureName(e.picture) : undefined
	return p ?? COUNTABLE[i % COUNTABLE.length]!
}

/** Up to 10 a row. `style(i)` says how to draw item i. */
function itemRow(
	ctx: PageCtx,
	pic: string,
	n: number,
	x: number,
	y: number,
	w: number,
	h: number,
	style: (i: number) => "solid" | "outline" | "crossed",
): void {
	if (n <= 0) return
	const perRow = Math.min(n, 10)
	const rows = Math.ceil(n / 10)
	const cell = Math.min(w / perRow, h / rows)
	const size = cell * 0.84
	const solid = pictureByKey(pic)!
	const outline = pictureByKey(pic, { lineArt: true })!
	for (let i = 0; i < n; i++) {
		const cx = x + (w - perRow * cell) / 2 + ((i % perRow) + 0.5) * cell
		const cy = y + (h - rows * cell) / 2 + (Math.floor(i / perRow) + 0.5) * cell
		const st = style(i)
		drawPrims(ctx.doc, st === "outline" ? outline : solid, cx, cy, size)
		if (st === "crossed") {
			const d = size * 0.4
			ctx.doc.save().lineWidth(3).strokeColor(RED)
			ctx.doc
				.moveTo(cx - d, cy - d)
				.lineTo(cx + d, cy + d)
				.stroke()
			ctx.doc
				.moveTo(cx + d, cy - d)
				.lineTo(cx - d, cy + d)
				.stroke()
			ctx.doc.restore()
		}
	}
}

/** The most pictures a times or divided-by row draws; a bigger fact is printed without pictures. */
const MAX_ARRAY = 50

/** `rows` rows of `cols` pictures, centred in the box, when they fit (at most 10 a row and MAX_ARRAY in all). */
function pictureRows(
	ctx: PageCtx,
	pic: string,
	rows: number,
	cols: number,
	x: number,
	y: number,
	w: number,
	h: number,
): void {
	if (rows < 1 || cols < 1 || cols > 10 || rows > 10 || rows * cols > MAX_ARRAY) return
	const cell = Math.min(w / cols, h / rows)
	const size = cell * 0.84
	const solid = pictureByKey(pic)!
	for (let r = 0; r < rows; r++)
		for (let c = 0; c < cols; c++)
			drawPrims(
				ctx.doc,
				solid,
				x + (w - cols * cell) / 2 + (c + 0.5) * cell,
				y + (h - rows * cell) / 2 + (r + 0.5) * cell,
				size,
			)
}

function missingNumberPages(ctx: PageCtx, all: PracticeEquation[]): void {
	const addTake = all.filter((e) => e.op === "+" || e.op === "-")
	const timesShare = all.filter((e) => e.op === "×" || e.op === "÷")
	if (addTake.length)
		equationPages(
			ctx,
			addTake,
			"Read each one aloud, saying 'equals' for =. The outlined pictures are the ones hiding: count them, check with counters, then write the number in the box.",
			["K.OA.1", "K.OA.2", "K.OA.3", "K.OA.4"],
		)
	if (timesShare.length)
		equationPages(
			ctx,
			timesShare,
			"Read each one aloud, saying 'times' for × and 'divided by' for ÷. Count the rows and how many are in each row, check with counters, then write the number in the box.",
			[...new Set(timesShare.flatMap((e) => e.standards ?? []))].slice(0, 4),
		)
}

function equationPages(ctx: PageCtx, eqs: PracticeEquation[], tip: string, codes: string[]): void {
	for (let p = 0; p < eqs.length; p += ROWS) {
		newPage(ctx, null, "Find the missing number", tip, { codes })
		const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / ROWS
		eqs.slice(p, p + ROWS).forEach((e, i) => {
			const y = CONTENT_TOP + rowH * i
			const gh = rowH - 64
			const pic = countable(e, p + i)
			dashedRect(ctx.doc, MARGIN, y + 4, CONTENT_W, gh)
			if (e.op === "+") {
				// The unknown part is drawn as outlines; when the total is the unknown both parts are solid.
				const n = e.a + e.b
				itemRow(ctx, pic, n, MARGIN + 8, y + 8, CONTENT_W - 16, gh - 8, (k) =>
					(e.unknown === "a" && k < e.a) || (e.unknown === "b" && k >= e.a) ? "outline" : "solid",
				)
			} else if (e.op === "-") {
				itemRow(ctx, pic, e.a, MARGIN + 8, y + 8, CONTENT_W - 16, gh - 8, (k) =>
					k >= e.a - e.b ? "crossed" : "solid",
				)
			} else {
				// 3 × 4: 3 rows of 4. 12 ÷ 3 = 4: 12 shared into 3 rows of 4.
				const [rows, cols] = e.op === "×" ? [e.a, e.b] : [e.b, equationResult(e)]
				pictureRows(ctx, pic, rows, cols, MARGIN + 8, y + 8, CONTENT_W - 16, gh - 8)
			}
			const parts = equationParts(e)
			ctx.doc.font("Bold").fontSize(34)
			const width =
				parts.reduce((a, s) => a + (s === "?" ? 66 : ctx.doc.widthOfString(s) + 14), 0) - 14
			equation(ctx, parts, PAGE_W / 2 - width / 2, y + gh + 14)
		})
	}
}

function doubleTenFrameMat(ctx: PageCtx): void {
	const doc = newPage(
		ctx,
		null,
		"Double ten frame",
		"Fill the top frame first: that is one ten. The rest go in the bottom frame. Say: 14 is ten and four more. Slip it in a page protector to use again.",
		{
			codes: ["K.NBT.1", "K.CC.5", "K.CC.3"],
			noName: true,
		},
	)
	const cell = 92
	const x = (PAGE_W - cell * 5) / 2
	tenFrame(doc, x, CONTENT_TOP + 20, cell, 0, { empty: true })
	doc
		.font("Bold")
		.fontSize(kid(doc, 22))
		.fillColor(ACCENT)
		.text("10", x - 52, CONTENT_TOP + 20 + cell - 14, {
			width: 44,
			align: "right",
			lineBreak: false,
		})
	tenFrame(doc, x, CONTENT_TOP + 20 + cell * 2 + 34, cell, 0, { empty: true })
	const y = CONTENT_TOP + 20 + cell * 4 + 80
	doc
		.font("Bold")
		.fontSize(kid(doc, 30))
		.fillColor(INK)
		.text("10  and  ____  make  ____", MARGIN, y, {
			width: CONTENT_W,
			align: "center",
			lineBreak: false,
		})
}

function twoColorCounters(ctx: PageCtx): void {
	const doc = newPage(
		ctx,
		null,
		"Two-color counters",
		"Fold on the middle line so the colors are back to back, glue, then cut out the circles: red on one side, yellow on the other. Buttons or coins work too.",
		{
			codes: ["K.OA.1", "K.OA.3"],
			noName: true,
		},
	)
	const fold = (CONTENT_TOP + CONTENT_BOTTOM) / 2
	const cols = 6
	const rows = 3
	const cell = CONTENT_W / cols
	const r = 30
	scissors(doc, MARGIN + 6, CONTENT_TOP - 4, 16)
	for (let row = 0; row < rows; row++) {
		for (let c = 0; c < cols; c++) {
			const cx = MARGIN + (c + 0.5) * cell
			const dy = (row + 0.5) * ((fold - CONTENT_TOP - 10) / rows)
			// Each yellow circle mirrors a red one across the fold, so they line up when folded.
			doc
				.save()
				.lineWidth(2)
				.circle(cx, fold - dy, r)
				.fillAndStroke(RED, INK)
				.restore()
			doc
				.save()
				.lineWidth(2)
				.circle(cx, fold + dy, r)
				.fillAndStroke(YELLOW, INK)
				.restore()
		}
	}
	doc
		.save()
		.lineWidth(1.2)
		.dash(8, { space: 5 })
		.moveTo(MARGIN, fold)
		.lineTo(PAGE_W - MARGIN, fold)
		.stroke(MUTED)
		.undash()
		.restore()
}

function shakeAndSpill(ctx: PageCtx): void {
	const doc = newPage(
		ctx,
		null,
		"Shake and spill",
		"Shake some two-color counters in a cup and spill them. Put them in the ten frame, red first, then yellow. Write how many of each and how many in all.",
		{
			codes: ["K.OA.1", "K.OA.3", "K.CC.5"],
		},
	)
	const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / 3
	for (let i = 0; i < 3; i++) {
		const y = CONTENT_TOP + rowH * i
		const cell = 46
		tenFrame(doc, MARGIN + 6, y + 10, cell, 0, { empty: true })
		const tx = MARGIN + 6 + cell * 5 + 24
		doc
			.font("Bold")
			.fontSize(kid(doc, 22))
			.fillColor(RED)
			.text("red ____", tx, y + 18, { lineBreak: false })
		doc.fillColor("#B7791F").text("yellow ____", tx, y + 56, { lineBreak: false })
		doc.fillColor(INK).text("in all ____", tx, y + 94, { lineBreak: false })
		if (i < 2) cutLine(doc, y + rowH - 6)
	}
}

/** The level's practice pages, or null when its screens use none of the newer kinds. */
export async function renderPracticePages(
	level: CourseLevel,
	profile?: LearnerProfile,
): Promise<Buffer | null> {
	const practice = levelPractice(level)
	if (
		!practice.equations.length &&
		!practice.doubleTenFrame &&
		!practice.twoColor &&
		!hasComputing(practice.computing)
	)
		return null
	const lv = LEVEL_NAMES[level.id]
	const doc = createDoc(`${lv} practice pages`)
	const ctx: PageCtx = {
		doc,
		level: level.id,
		profile,
		seed: `${level.id}-practice`,
		label: `${lv} · Practice pages`,
	}
	if (practice.doubleTenFrame) doubleTenFrameMat(ctx)
	if (practice.twoColor) {
		twoColorCounters(ctx)
		shakeAndSpill(ctx)
	}
	if (practice.equations.length) missingNumberPages(ctx, practice.equations)
	computingPages(ctx, practice.computing)
	return finish(doc)
}

export function practicePagesPath(level: CourseLevel): string {
	return `${level.id}-practice-pages.pdf`
}
