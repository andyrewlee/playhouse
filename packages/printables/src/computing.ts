/**
 * Paper versions of the four computing screens, for a level's practice pages:
 *
 * - program:     arrow cards to cut out (and repeat cards when a lesson uses loops), and grids with the
 *                character, the goal and any rocks, over a row of boxes to lay the arrow cards in.
 * - debug:       "find the wrong step" strips: the steps in boxes, one of them wrong, and an empty box
 *                to draw the fix. A strip from a grid screen shows the grid beside its arrows.
 * - teach-robot: a two-group sorting mat and the cards to sort, for playing "teach the robot".
 * - next-word:   finish-the-line cards: a familiar line with its last word missing, and pictures to choose.
 *
 * Everything is taken from the level's own screens, sampled across its lessons and without repeats.
 */
import type {
	CourseLevel,
	DebugStep,
	Direction,
	GridCell,
	ProgramGrid,
	RobotItem,
	Visual,
} from "@playhouse/curriculum"
import {
	ACCENT,
	GUIDE,
	INK,
	MUTED,
	arrow,
	box,
	cutLine,
	cutLineV,
	dashedRect,
	drawPrims,
	scissors,
	type Doc,
} from "./draw"
import {
	CONTENT_BOTTOM,
	CONTENT_TOP,
	CONTENT_W,
	MARGIN,
	PAGE_W,
	newPage,
	tipFits,
	type PageCtx,
} from "./page"
import { lessonsInOrder } from "./course"
import { label } from "./renderers/common"
import { pictureByKey, pictureWord } from "./util"
import { DX, captionOf, drawVisual, visualWord } from "./visuals"

export { drawVisual, visualWord } from "./visuals"

export interface ProgramPuzzle {
	grid: ProgramGrid
	loops: boolean
	steps: Direction[]
	lessonId: string
}
export interface DebugStrip {
	steps: DebugStep[]
	wrong: number
	fix?: DebugStep | undefined
	grid?: ProgramGrid | undefined
	lessonId: string
}
export interface RobotSort {
	groups: Visual[]
	items: RobotItem[]
	lessonId: string
}
export interface NextWordCard {
	words: string
	options: Visual[]
	answer: number
	lessonId: string
}

export interface ComputingPractice {
	programs: ProgramPuzzle[]
	debugs: DebugStrip[]
	robots: RobotSort[]
	nextWords: NextWordCard[]
	/** Some program screen uses the repeat block. */
	loops: boolean
}

/** At most this many of each kind from one lesson, and in all, so the pages sample the whole level. */
export const COMPUTING_LIMITS = {
	perLesson: 2,
	programs: 8,
	debugs: 12,
	robots: 3,
	nextWords: 10,
} as const

const STEP: Record<Direction, [number, number]> = {
	up: [-1, 0],
	down: [1, 0],
	left: [0, -1],
	right: [0, 1],
}

/** The shortest path from start to goal around the rocks, as arrows, or null when there is none. */
export function shortestPath(grid: ProgramGrid): Direction[] | null {
	const key = (c: GridCell) => `${c.row},${c.col}`
	const rocks = new Set((grid.rocks ?? []).map(key))
	const seen = new Map<string, Direction[]>([[key(grid.start), []]])
	const queue: GridCell[] = [grid.start]
	while (queue.length) {
		const c = queue.shift()!
		const path = seen.get(key(c))!
		if (c.row === grid.goal.row && c.col === grid.goal.col) return path
		for (const d of ["right", "down", "left", "up"] as Direction[]) {
			const n = { row: c.row + STEP[d][0], col: c.col + STEP[d][1] }
			if (
				n.row < 0 ||
				n.col < 0 ||
				n.row >= grid.size ||
				n.col >= grid.size ||
				rocks.has(key(n)) ||
				seen.has(key(n))
			)
				continue
			seen.set(key(n), [...path, d])
			queue.push(n)
		}
	}
	return null
}

const visualKey = (v: Visual & { arrow?: string; name?: string }) =>
	[v.arrow, v.picture, v.shape, v.token, v.letter, v.numeral, v.dots, v.text]
		.map((x) => x ?? "")
		.join("|")
const gridKey = (g: ProgramGrid) =>
	JSON.stringify([g.size, g.start, g.goal, g.rocks ?? [], g.character ?? "", g.goalPicture ?? ""])

/** What the level's computing screens ask for on paper. */
export function computingPractice(level: CourseLevel): ComputingPractice {
	const out: ComputingPractice = {
		programs: [],
		debugs: [],
		robots: [],
		nextWords: [],
		loops: false,
	}
	const seen = new Set<string>()
	const L = COMPUTING_LIMITS
	for (const unit of level.units) {
		for (const lesson of lessonsInOrder(unit)) {
			const taken = { program: 0, debug: 0, robot: 0, next: 0 }
			for (const s of lesson.interactive?.screens ?? []) {
				if (s.type === "program") {
					if (s.loops) out.loops = true
					const steps = shortestPath(s.grid)
					const k = `p:${gridKey(s.grid)}`
					if (
						!steps ||
						seen.has(k) ||
						taken.program >= L.perLesson ||
						out.programs.length >= L.programs
					)
						continue
					seen.add(k)
					taken.program++
					out.programs.push({ grid: s.grid, loops: !!s.loops, steps, lessonId: lesson.id })
				} else if (s.type === "debug") {
					const k = `d:${s.steps.map(visualKey).join(";")}:${s.grid ? gridKey(s.grid) : ""}`
					if (
						!s.steps[s.wrong] ||
						seen.has(k) ||
						taken.debug >= L.perLesson ||
						out.debugs.length >= L.debugs
					)
						continue
					seen.add(k)
					taken.debug++
					out.debugs.push({
						steps: s.steps,
						wrong: s.wrong,
						fix: s.fix,
						grid: s.grid,
						lessonId: lesson.id,
					})
				} else if (s.type === "teach-robot") {
					const k = `r:${s.groups.map(visualKey).join(";")}`
					if (
						s.groups.length < 2 ||
						seen.has(k) ||
						taken.robot >= L.perLesson ||
						out.robots.length >= L.robots
					)
						continue
					seen.add(k)
					taken.robot++
					const items: RobotItem[] = []
					const itemKeys = new Set<string>()
					for (const it of [...s.examples, ...s.tests]) {
						const ik = `${visualKey(it)}|${it.name ?? ""}`
						if (!itemKeys.has(ik)) {
							itemKeys.add(ik)
							items.push(it)
						}
					}
					out.robots.push({ groups: s.groups.slice(0, 2), items, lessonId: lesson.id })
				} else if (s.type === "next-word") {
					const k = `n:${s.words.trim().toLowerCase()}`
					if (
						!s.options.length ||
						seen.has(k) ||
						taken.next >= L.perLesson ||
						out.nextWords.length >= L.nextWords
					)
						continue
					seen.add(k)
					taken.next++
					out.nextWords.push({
						words: s.words,
						options: s.options,
						answer: s.answer,
						lessonId: lesson.id,
					})
				}
			}
		}
	}
	return out
}

export function hasComputing(p: ComputingPractice): boolean {
	return !!(p.programs.length || p.debugs.length || p.robots.length || p.nextWords.length)
}

// ------------------------------------------------------------------ grids and arrow cards
/** A program grid with its character, goal and rocks. */
export function drawGrid(doc: Doc, grid: ProgramGrid, x: number, y: number, cell: number): void {
	const n = grid.size
	doc.save().lineWidth(2).strokeColor(INK)
	doc.rect(x, y, cell * n, cell * n).stroke()
	doc.lineWidth(1).strokeColor(GUIDE)
	for (let i = 1; i < n; i++) {
		doc
			.moveTo(x + i * cell, y)
			.lineTo(x + i * cell, y + cell * n)
			.stroke()
		doc
			.moveTo(x, y + i * cell)
			.lineTo(x + cell * n, y + i * cell)
			.stroke()
	}
	doc.restore()
	const at = (c: GridCell, key: string) => {
		const prims = pictureByKey(key)
		const cx = x + (c.col + 0.5) * cell
		const cy = y + (c.row + 0.5) * cell
		if (!prims) throw new Error(`there is no drawing for "${key}" on a grid`)
		drawPrims(doc, prims, cx, cy, cell * 0.8)
	}
	for (const r of grid.rocks ?? []) at(r, "rock")
	at(grid.goal, grid.goalPicture ?? "carrot")
	at(grid.start, grid.character ?? "rabbit")
}

/** Draw what a screen shows, or stop the build: a child can't answer from an empty box, or read the word for it. */
function mustDraw(
	doc: Doc,
	v: Parameters<typeof drawVisual>[1],
	cx: number,
	cy: number,
	size: number,
): void {
	const missing = v.picture !== undefined && !pictureByKey(v.picture)
	if (missing || !drawVisual(doc, v, cx, cy, size))
		throw new Error(`there is no drawing for ${JSON.stringify(v)}`)
}

/** The words under a picture, when they say more than it does. */
function under(
	doc: Doc,
	v: Parameters<typeof captionOf>[0],
	cx: number,
	y: number,
	width: number,
): void {
	const words = captionOf(v)
	if (words) label(doc, words, cx - width / 2, y, 20, { width, align: "center" })
}

/** A curved "repeat" arrow centered at (cx, cy). */
function loopMark(doc: Doc, cx: number, cy: number, r: number): void {
	doc
		.save()
		.lineWidth(Math.max(2, r * 0.16))
		.lineCap("round")
		.strokeColor(ACCENT)
	doc.path(`M ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`).stroke()
	const w = r * 0.45
	doc
		.moveTo(cx + w * 0.9, cy - r)
		.lineTo(cx - w * 0.2, cy - r - w * 0.8)
		.lineTo(cx - w * 0.2, cy - r + w * 0.8)
		.closePath()
		.fill(ACCENT)
	doc.restore()
}

function cardGrid(doc: Doc, cols: number, rows: number): { cw: number; ch: number; top: number } {
	const top = CONTENT_TOP
	const cw = CONTENT_W / cols
	const ch = (CONTENT_BOTTOM - CONTENT_TOP) / rows
	for (let c = 0; c <= cols; c++) cutLineV(doc, MARGIN + c * cw, top, top + rows * ch)
	for (let r = 0; r <= rows; r++) {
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
	scissors(doc, MARGIN + 12, top, 16)
	return { cw, ch, top }
}

/** Arrow cards: four of each arrow, or three of each and four repeat cards when the level uses loops. */
export function arrowCards(ctx: PageCtx, loops: boolean): void {
	const doc = newPage(
		ctx,
		null,
		"Arrow cards",
		`Cut out the cards. Your child lays them in the boxes under a grid to plan the path, then moves a toy one square for each card.${loops ? " A repeat card means: do the next card that many times." : ""}`,
		{ codes: ["PK.CS", "K.G.A.1"], noName: true },
	)
	const { cw, ch, top } = cardGrid(doc, 4, 4)
	const dirs: Direction[] = ["up", "down", "left", "right"]
	const cards: (Direction | 2 | 3)[] = loops
		? [...dirs, ...dirs, ...dirs, 2, 2, 3, 3]
		: [...dirs, ...dirs, ...dirs, ...dirs]
	cards.forEach((c, i) => {
		const cx = MARGIN + ((i % 4) + 0.5) * cw
		const y = top + Math.floor(i / 4) * ch
		if (typeof c === "number") {
			loopMark(doc, cx, y + ch * 0.38, ch * 0.18)
			label(doc, `${c} times`, cx - cw / 2, y + ch * 0.66, 24, { width: cw, align: "center" })
		} else {
			arrow(doc, cx, y + ch * 0.4, DX[c][0], DX[c][1], Math.min(cw, ch) * 0.5, ACCENT)
			label(doc, c, cx - cw / 2, y + ch * 0.68, 24, { width: cw, align: "center" })
		}
	})
}

/** Two grids a page, each over a row of boxes, one box for each step of the shortest path. */
export function programPages(ctx: PageCtx, puzzles: ProgramPuzzle[]): void {
	for (let p = 0; p < puzzles.length; p += 2) {
		const doc = newPage(
			ctx,
			null,
			"Program the path",
			"Your child plans the path to the goal: one arrow card in each box (or draw the arrows). Then move a toy square by square to test it. Go around rocks. If it misses, find the wrong step and fix it.",
			{ codes: ["PK.CS", "K.G.A.1"] },
		)
		const half = (CONTENT_BOTTOM - CONTENT_TOP) / 2
		puzzles.slice(p, p + 2).forEach((pz, i) => {
			const y0 = CONTENT_TOP + half * i
			const n = pz.grid.size
			const cell = Math.min(56, (half - 104) / n)
			drawGrid(doc, pz.grid, PAGE_W / 2 - (cell * n) / 2, y0 + 6, cell)
			const k = pz.steps.length
			const bw = Math.min(56, (CONTENT_W - 8 * (k - 1)) / k)
			const bx = PAGE_W / 2 - (k * bw + 8 * (k - 1)) / 2
			const by = y0 + 6 + cell * n + 18
			for (let j = 0; j < k; j++)
				box(doc, bx + j * (bw + 8), by, bw, bw, { lw: 1.6, r: 6, stroke: MUTED })
			if (i === 0 && p + 1 < puzzles.length) cutLine(doc, y0 + half - 4)
		})
	}
}

// ------------------------------------------------------------------ find the wrong step
/** The tip with as much of the answer key as fits the two footer lines. */
function answerTip(doc: Doc, base: string, answers: string[], short: string[]): string {
	for (const list of [answers, short]) {
		if (!list.length) continue
		const tip = `${base} Answers: ${list.join("; ")}.`
		if (tipFits(doc, tip)) return tip
	}
	return base
}

/** Three strips a page: the steps in boxes, the wrong one to circle, and an empty box for the fix. */
export function debugPages(ctx: PageCtx, strips: DebugStrip[]): void {
	const per = 3
	for (let p = 0; p < strips.length; p += per) {
		const page = strips.slice(p, p + per)
		const ord = (n: number) =>
			["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][n] ?? `${n + 1}th`
		const answers = page.map(
			(s, i) => `${i + 1}) ${ord(s.wrong)} step${s.fix ? `, fix: ${visualWord(s.fix)}` : ""}`,
		)
		const short = page.map((s, i) => `${i + 1}) ${ord(s.wrong)}`)
		const doc = newPage(
			ctx,
			null,
			"Find the wrong step",
			answerTip(
				ctx.doc,
				"Read each row of steps aloud. Your child circles the wrong step, then draws the right one in the empty box.",
				answers,
				short,
			),
			{ codes: ["PK.CS"] },
		)
		const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / per
		page.forEach((s, i) => {
			const y0 = CONTENT_TOP + rowH * i
			label(doc, `${i + 1}`, MARGIN, y0 + rowH / 2 - 18, 24)
			let x = MARGIN + 34
			if (s.grid) {
				const cell = Math.min(30, (rowH - 30) / s.grid.size)
				drawGrid(doc, s.grid, x, y0 + (rowH - cell * s.grid.size) / 2 - 6, cell)
				x += cell * s.grid.size + 18
			}
			const k = s.steps.length + 1
			const gap = 10
			const bw = Math.min(92, rowH - 50, (PAGE_W - MARGIN - x - gap * (k - 1) - 16) / k)
			const by = y0 + (rowH - bw) / 2 - 6
			s.steps.forEach((st, j) => {
				const bx = x + j * (bw + gap)
				box(doc, bx, by, bw, bw, { lw: 2, r: 8 })
				mustDraw(doc, st, bx + bw / 2, by + bw / 2, bw * 0.78)
				under(doc, st, bx + bw / 2, by + bw - 1, bw + gap)
			})
			const fx = x + s.steps.length * (bw + gap) + 16
			dashedRect(doc, fx, by, bw, bw, ACCENT, 8)
			if (i < page.length - 1) {
				doc
					.save()
					.lineWidth(0.8)
					.dash(4, { space: 4 })
					.moveTo(MARGIN, y0 + rowH - 4)
					.lineTo(PAGE_W - MARGIN, y0 + rowH - 4)
					.stroke(GUIDE)
					.undash()
					.restore()
			}
		})
	}
}

// ------------------------------------------------------------------ teach the robot
/** A sorting mat with the two groups, then a page of cards to sort. */
export function robotPages(ctx: PageCtx, sorts: RobotSort[]): void {
	for (const s of sorts) {
		const doc = newPage(
			ctx,
			null,
			"Teach the robot: sorting mat",
			"Cut out the cards on the next page. Your child sorts a few to teach you, the robot. Then you play the robot: guess where a new card goes (get some wrong) and let your child check and fix it.",
			{ codes: ["PK.CS", "K.MD.B.3"], noName: true },
		)
		const colW = CONTENT_W / 2
		s.groups.forEach((g, i) => {
			const x = MARGIN + i * colW
			const head = visualWord({ ...g, text: undefined }) !== ""
			if (head) mustDraw(doc, { ...g, text: undefined }, x + colW / 2, CONTENT_TOP + 44, 76)
			else if (!g.text) throw new Error("a sorting group has no picture and no name")
			if (g.text)
				label(doc, g.text, x + 8, CONTENT_TOP + (head ? 92 : 30), 28, {
					width: colW - 16,
					align: "center",
				})
			dashedRect(
				doc,
				x + 10,
				CONTENT_TOP + 150,
				colW - 20,
				CONTENT_BOTTOM - CONTENT_TOP - 160,
				GUIDE,
				14,
			)
		})
		doc
			.save()
			.lineWidth(2)
			.moveTo(PAGE_W / 2, CONTENT_TOP)
			.lineTo(PAGE_W / 2, CONTENT_BOTTOM)
			.stroke(INK)
			.restore()

		const cards = newPage(
			ctx,
			null,
			"Cards to sort",
			"Cut out the cards. Show the first few as examples, then keep the rest face down for the robot to guess.",
			{ codes: ["PK.CS", "K.MD.B.3"], noName: true },
		)
		const items = s.items.slice(0, 12)
		const cols = items.length > 9 ? 4 : 3
		const { cw, ch, top } = cardGrid(
			cards,
			cols,
			Math.min(3, Math.max(2, Math.ceil(items.length / cols))),
		)
		items.forEach((it, i) => {
			const cx = MARGIN + ((i % cols) + 0.5) * cw
			const cy = top + (Math.floor(i / cols) + 0.5) * ch
			const size = Math.min(cw, ch) * 0.7
			mustDraw(cards, it, cx, cy, size)
			under(cards, it, cx, cy + size / 2, cw - 12)
		})
	}
}

// ------------------------------------------------------------------ finish the line
/** Two cards a page: the line without its last word, then the pictures to choose from. */
export function nextWordPages(ctx: PageCtx, cards: NextWordCard[]): void {
	for (let p = 0; p < cards.length; p += 2) {
		const page = cards.slice(p, p + 2)
		const answers = page.map((c, i) => `${i + 1}) ${visualWord(c.options[c.answer] ?? {})}`)
		const doc = newPage(
			ctx,
			null,
			"Finish the line",
			answerTip(
				ctx.doc,
				"Read the line and stop at the gap. Your child picks the next word and says why. Talking computers guess next words too, and can be wrong.",
				answers,
				[],
			),
			{ codes: ["PK.CS", "RF.K.2.a"] },
		)
		const half = (CONTENT_BOTTOM - CONTENT_TOP) / 2
		page.forEach((c, i) => {
			const y0 = CONTENT_TOP + half * i
			label(doc, `${i + 1}`, MARGIN, y0 + 6, 24)
			label(doc, `${c.words.trim().replace(/[.…\s]+$/, "")} ...`, MARGIN + 34, y0 + 6, 26, {
				width: CONTENT_W - 34,
			})
			const opts = c.options.slice(0, 4)
			const size = Math.min(110, (CONTENT_W - 20 * opts.length) / opts.length)
			const slot = CONTENT_W / opts.length
			opts.forEach((o, j) => {
				const cx = MARGIN + (j + 0.5) * slot
				const cy = y0 + half - size / 2 - 70
				if (o.picture) {
					mustDraw(doc, { ...o, text: undefined }, cx, cy, size)
					label(doc, o.text ?? pictureWord(o.picture), cx - slot / 2, y0 + half - 58, 24, {
						width: slot,
						align: "center",
					})
				} else {
					// A word to read: big, in a box to circle.
					box(doc, cx - size / 2, cy - size * 0.35, size, size * 0.7, {
						lw: 1.6,
						r: 10,
						stroke: MUTED,
					})
					label(doc, visualWord(o), cx - size / 2, cy - 22, 36, { width: size, align: "center" })
				}
			})
			if (i === 0 && page.length > 1) cutLine(doc, y0 + half - 4)
		})
	}
}

/** All the computing pages, in screen order: program, debug, teach-robot, next-word. Returns pages added. */
export function computingPages(ctx: PageCtx, p: ComputingPractice): number {
	const before = pageCount(ctx.doc)
	if (p.programs.length) {
		arrowCards(ctx, p.loops)
		programPages(ctx, p.programs)
	} else if (p.debugs.some((d) => d.grid)) arrowCards(ctx, false)
	if (p.debugs.length) debugPages(ctx, p.debugs)
	if (p.robots.length) robotPages(ctx, p.robots)
	if (p.nextWords.length) nextWordPages(ctx, p.nextWords)
	return pageCount(ctx.doc) - before
}

const PAGES = new WeakMap<Doc, number>()
function pageCount(doc: Doc): number {
	if (!PAGES.has(doc)) {
		PAGES.set(doc, 0)
		doc.on("pageAdded", () => PAGES.set(doc, (PAGES.get(doc) ?? 0) + 1))
	}
	return PAGES.get(doc)!
}
