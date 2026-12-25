import {
	clueText,
	crosswordSquares,
	layCrossword,
	type Crossword,
	type PlacedWord,
} from "@playhouse/curriculum"
import { INK, type Doc } from "../draw"
import {
	answerPages,
	childMin,
	CONTENT_BOTTOM,
	CONTENT_TOP,
	CONTENT_W,
	MARGIN,
	newPage,
} from "../page"
import type { Renderer } from "./common"

const TIP =
	"Read the clues aloud together. Start with one your child knows: its letters help with the words it crosses."
const FOOT = "For a word your child missed, say what it means and use it in a sentence today."
const GAP = 24
/** A phrase, and "(2 words)", stay on one line. */
const whole = (text: string) => text.replaceAll(" ", "\u00a0")
const clue = (w: PlacedWord) => clueText(w).replace(/\(\d+ words\)$/, whole)
const COL_W = (CONTENT_W - GAP) / 2

/** The squares, in the middle of the page: numbered and empty, or filled in for the answers. */
function squares(doc: Doc, puzzle: Crossword, y: number, size: number, letters: boolean): void {
	const x = MARGIN + (CONTENT_W - puzzle.cols * size) / 2
	for (const s of crosswordSquares(puzzle)) {
		const [sx, sy] = [x + s.col * size, y + s.row * size]
		doc.save().lineWidth(1.2).rect(sx, sy, size, size).fillAndStroke("#FFFFFF", INK).restore()
		const min = childMin(doc)
		if (letters) {
			const big = Math.max(min, size * 0.56)
			doc.font("Bold").fontSize(big).fillColor(INK)
			const x = sx + (size - doc.widthOfString(s.letter)) / 2
			doc.text(s.letter, x, sy + size / 2 - big * 0.58, { lineBreak: false })
		} else if (s.number !== undefined) {
			// tight in its corner, so the rest of the square is free to write in
			doc.font("Regular").fontSize(min).fillColor(INK)
			doc.text(String(s.number), sx + 2.5, sy + 2 - min * 0.18, { lineBreak: false })
		}
	}
}

/** One column of clues or answers under its heading; returns how tall it is. `draw` false only measures. */
function column(
	doc: Doc,
	heading: string,
	lines: readonly { number: number; text: string }[],
	x: number,
	top: number,
	draw: boolean,
): number {
	const size = childMin(doc)
	let y = top
	if (draw) {
		doc
			.font("Bold")
			.fontSize(size + 1)
			.fillColor("#1d6a70")
		doc.text(heading, x, y, { lineBreak: false })
	}
	y += size + 10
	for (const l of lines) {
		doc.font("Regular").fontSize(size).fillColor(INK)
		const h = doc.heightOfString(l.text, { width: COL_W - 28 })
		if (draw) {
			doc.text(l.text, x + 28, y, { width: COL_W - 28 })
			doc.font("Bold").text(`${l.number}.`, x, y, { lineBreak: false })
		}
		y += h + 5
	}
	return y - top
}

/** Across on the left, down on the right; returns the taller of the two. */
function clues(
	doc: Doc,
	puzzle: Crossword,
	say: (w: PlacedWord) => string,
	y: number,
	draw: boolean,
): number {
	const lines = (across: boolean) =>
		puzzle.words.filter((w) => w.across === across).map((w) => ({ number: w.number, text: say(w) }))
	return Math.max(
		column(doc, "Across", lines(true), MARGIN, y, draw),
		column(doc, "Down", lines(false), MARGIN + COL_W + GAP, y, draw),
	)
}

/** A crossword: the squares with the clues under them, or on a page of their own when they are long. */
export const crossword: Renderer<"crossword"> = (ctx, spec) => {
	const { doc } = ctx
	const puzzle = layCrossword(spec.words)
	if (puzzle.left.length > 0)
		throw new Error(`these words don't cross: ${puzzle.left.map((w) => w.word).join(", ")}`)

	newPage(ctx, spec, spec.title, TIP)
	const size = childMin(doc)
	const top = CONTENT_TOP + 4
	const room = CONTENT_BOTTOM - top
	doc.font("Bold").fontSize(size)
	const bank = spec.bank
		? spec.words
				.map((w) => whole(w.word))
				.toSorted((a, b) => a.localeCompare(b, "en"))
				.join("     ")
		: ""
	const bankH = bank ? doc.heightOfString(bank, { width: CONTENT_W - 24, align: "center" }) + 18 : 0
	const cluesH = clues(doc, puzzle, clue, 0, false)
	const beside = Math.min(34, CONTENT_W / puzzle.cols, (room - bankH - cluesH - 28) / puzzle.rows)
	// a square holds its number and a letter beside it, so long clues get their own page
	const apart = beside < size * 1.85
	const square = apart
		? Math.min(34, CONTENT_W / puzzle.cols, (room - bankH - 14) / puzzle.rows)
		: beside
	squares(doc, puzzle, top, square, false)
	let y = top + puzzle.rows * square + 14
	if (bank) {
		doc
			.save()
			.lineWidth(1.4)
			.roundedRect(MARGIN, y, CONTENT_W, bankH - 4, 8)
			.stroke("#9AA5B1")
			.restore()
		doc.font("Bold").fontSize(size).fillColor(INK)
		doc.text(bank, MARGIN + 12, y + 7, { width: CONTENT_W - 24, align: "center" })
		y += bankH + 6
	}
	if (apart) {
		newPage(ctx, spec, `Clues: ${spec.title}`, TIP, { noName: true })
		if (cluesH > room)
			throw new Error("the clues don't fit on a page: use fewer words or shorter clues")
		y = top
	}
	clues(doc, puzzle, clue, y, true)

	answerPages(ctx, () => {
		newPage(ctx, spec, `Answers: ${spec.title}`, FOOT, { noName: true })
		const small = Math.min(28, CONTENT_W / puzzle.cols, (room * 0.6) / puzzle.rows)
		squares(doc, puzzle, top, small, true)
		clues(doc, puzzle, (w) => w.word, top + puzzle.rows * small + 16, true)
	})
}
