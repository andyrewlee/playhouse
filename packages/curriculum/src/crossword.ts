/**
 * Crosswords from words and their meanings: how the words cross, and which of a unit's own words
 * make a good puzzle. The same words and seed always make the same puzzle, so the app's page, the
 * printed page and its answers agree, and a puzzle that can't be made is refused before it is saved.
 */
import type { CourseUnit, UnitWord } from "./course"
import { Dice } from "./fresh/kit"
import { LEVEL_IDS } from "./levels"

export interface CrosswordWord {
	word: string
	clue: string
}

export interface PlacedWord extends CrosswordWord {
	/** The word as the squares hold it: capitals, with no spaces or hyphens. */
	letters: string
	number: number
	row: number
	col: number
	across: boolean
}

export interface Crossword {
	rows: number
	cols: number
	/** In the order of their numbers, across before down. */
	words: PlacedWord[]
	/** Words that found no place. */
	left: CrosswordWord[]
}

/** The widest and tallest a puzzle gets, so its squares stay big enough to write in. */
export const CROSSWORD_SIZE = 15
export const CROSSWORD_WORDS = { min: 4, max: 14 } as const

/** What goes in the squares, or undefined when a word has something a square can't hold. */
export function crosswordLetters(word: string): string | undefined {
	// "mis-" and "-able" are parts of words
	if (/^\s*-|-\s*$/.test(word)) return undefined
	const plain = word
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.replace(/[\s'’-]/g, "")
		.toUpperCase()
	return /^[A-Z]{3,15}$/.test(plain) ? plain : undefined
}

/** Words of a phrase or clue, in small letters. */
const tokens = (text: string) => text.toLowerCase().match(/[a-z]+/g) ?? []

/** The part of a word that its other forms share: "evaporation" and "evaporates". */
const stem = (t: string) => t.slice(0, Math.max(4, t.length - 4))

/** The words of `word` that its clue says, in some form. */
function said(word: string, clue: string): { said: number; of: number } {
	const main = tokens(word).filter((t) => t.length > 2)
	const inClue = tokens(clue)
	return {
		said: main.filter((t) => inClue.some((c) => c === t || (t.length > 3 && c.startsWith(stem(t)))))
			.length,
		of: main.length,
	}
}

/** Whether a clue says its own answer. */
export function givesAway(word: string, clue: string): boolean {
	const s = said(word, clue)
	return s.of > 0 && s.said === s.of
}

/** Whether a meaning makes a fair clue: it may say half of a phrase ("ratio table"), never a word by itself. */
export const fairClue = (word: string, clue: string): boolean => {
	const s = said(word, clue)
	return s.of > 0 && s.said * 2 <= s.of
}

/** How many orders are tried; the best puzzle is kept. More are tried while a word has no place. */
const TURNS = 16
const MOST_TURNS = 80

const SPAN = CROSSWORD_SIZE * 2 + 3
const at = (row: number, col: number) => row * SPAN + col

interface Spot {
	entry: Entry
	row: number
	col: number
	across: boolean
}
interface Entry {
	from: CrosswordWord
	letters: string
}
interface Box {
	top: number
	left: number
	bottom: number
	right: number
}

const boxWith = (box: Box | undefined, s: Spot): Box => {
	const bottom = s.across ? s.row : s.row + s.entry.letters.length - 1
	const right = s.across ? s.col + s.entry.letters.length - 1 : s.col
	return box
		? {
				top: Math.min(box.top, s.row),
				left: Math.min(box.left, s.col),
				bottom: Math.max(box.bottom, bottom),
				right: Math.max(box.right, right),
			}
		: { top: s.row, left: s.col, bottom, right }
}
const tall = (b: Box) => b.bottom - b.top + 1
const wide = (b: Box) => b.right - b.left + 1

/** How many letters a word would share at a spot, or 0 when it can't go there. */
function crossings(grid: Map<number, string>, s: Spot): number {
	const [dr, dc] = s.across ? [0, 1] : [1, 0]
	const { letters } = s.entry
	if (grid.has(at(s.row - dr, s.col - dc))) return 0
	if (grid.has(at(s.row + dr * letters.length, s.col + dc * letters.length))) return 0
	let shared = 0
	for (let i = 0; i < letters.length; i++) {
		const r = s.row + dr * i
		const c = s.col + dc * i
		const here = grid.get(at(r, c))
		if (here === letters[i]) shared++
		else if (here !== undefined) return 0
		// a new letter beside another word would make letters run together that spell nothing
		else if (grid.has(at(r + dc, c + dr)) || grid.has(at(r - dc, c - dr))) return 0
	}
	// all shared: the word lies on top of a longer one
	return shared === letters.length ? 0 : shared
}

interface Try {
	placed: Spot[]
	box: Box
	shared: number
}

/** Places the words one after another, each where it crosses most and the puzzle stays small,
 * and wider than tall with `wideFirst`. */
function place(entries: readonly Entry[], want: number, wideFirst: boolean): Try {
	const [first, ...others] = entries
	const start: Spot = { entry: first!, row: CROSSWORD_SIZE, col: CROSSWORD_SIZE, across: true }
	const grid = new Map<number, string>()
	const placed: Spot[] = []
	let box: Box | undefined
	let total = 0
	const put = (s: Spot) => {
		for (let i = 0; i < s.entry.letters.length; i++)
			grid.set(at(s.row + (s.across ? 0 : i), s.col + (s.across ? i : 0)), s.entry.letters[i]!)
		placed.push(s)
		box = boxWith(box, s)
	}
	put(start)
	let waiting = others
	for (let again = true; again && placed.length < want;) {
		again = false
		const still: Entry[] = []
		for (const entry of waiting) {
			let best: { spot: Spot; score: number; shared: number } | undefined
			if (placed.length < want)
				for (const p of placed)
					for (let i = 0; i < p.entry.letters.length; i++)
						for (let j = 0; j < entry.letters.length; j++) {
							if (p.entry.letters[i] !== entry.letters[j]) continue
							const spot: Spot = p.across
								? { entry, row: p.row - j, col: p.col + i, across: false }
								: { entry, row: p.row + i, col: p.col - j, across: true }
							if (spot.row < 1 || spot.col < 1) continue
							const next = boxWith(box, spot)
							if (tall(next) > CROSSWORD_SIZE || wide(next) > CROSSWORD_SIZE) continue
							const shared = crossings(grid, spot)
							if (shared === 0) continue
							const score =
								shared * 40 -
								tall(next) * wide(next) -
								(wideFirst
									? Math.max(0, tall(next) - wide(next) + 3) * 4
									: Math.abs(tall(next) - wide(next)) * 3)
							if (!best || score > best.score) best = { spot, score, shared }
						}
			if (best) {
				put(best.spot)
				total += best.shared
				again = true
			} else still.push(entry)
		}
		waiting = still
	}
	return { placed, box: box!, shared: total }
}

/**
 * Crosses the words. `want` stops at that many, for picking a puzzle out of a longer list; without
 * it every word is tried, and `left` has the ones that found no place.
 */
export function layCrossword(
	words: readonly CrosswordWord[],
	seed = 1,
	want = words.length,
): Crossword {
	const seen = new Set<string>()
	const entries: Entry[] = []
	for (const from of words) {
		const letters = crosswordLetters(from.word)
		if (!letters || seen.has(letters)) continue
		seen.add(letters)
		entries.push({ from, letters })
	}
	if (entries.length === 0) return { rows: 0, cols: 0, words: [], left: [...words] }
	const dice = new Dice(seed)
	let best: { made: Try; score: number } | undefined
	const all = Math.min(want, entries.length)
	for (let turn = 0; turn < MOST_TURNS; turn++) {
		if (turn >= TURNS && best!.made.placed.length >= all) break
		// long words first, in a different order each time
		const order = entries
			.map((entry) => ({ entry, key: entry.letters.length + dice.next() * (turn === 0 ? 0.5 : 6) }))
			.toSorted((a, b) => b.key - a.key)
			.map((e) => e.entry)
		const made = place(order, want, turn < TURNS)
		// few rows leave room for the clues under the puzzle
		const score =
			made.placed.length * 1000 +
			made.shared * 12 -
			tall(made.box) * wide(made.box) -
			tall(made.box) * 14
		if (!best || score > best.score) best = { made, score }
	}
	const { placed, box } = best!.made
	const starts = [...new Set(placed.map((s) => at(s.row, s.col)))].toSorted((a, b) => a - b)
	const used = new Set(placed.map((s) => s.entry.from))
	return {
		rows: tall(box),
		cols: wide(box),
		words: placed
			.map((s) => ({
				word: s.entry.from.word,
				clue: s.entry.from.clue,
				letters: s.entry.letters,
				number: starts.indexOf(at(s.row, s.col)) + 1,
				row: s.row - box.top,
				col: s.col - box.left,
				across: s.across,
			}))
			.toSorted((a, b) => a.number - b.number || Number(b.across) - Number(a.across)),
		left: words.filter((w) => !used.has(w)),
	}
}

export interface CrosswordSquare {
	row: number
	col: number
	letter: string
	/** The number of the word or words that start here. */
	number?: number
}

/** The squares that hold a letter, row by row. */
export function crosswordSquares(puzzle: Crossword): CrosswordSquare[] {
	const squares = new Map<number, CrosswordSquare>()
	for (const w of puzzle.words)
		for (let i = 0; i < w.letters.length; i++) {
			const row = w.row + (w.across ? 0 : i)
			const col = w.col + (w.across ? i : 0)
			const s = squares.get(at(row, col)) ?? { row, col, letter: w.letters[i]! }
			if (i === 0) s.number = w.number
			squares.set(at(row, col), s)
		}
	return [...squares.values()].toSorted((a, b) => a.row - b.row || a.col - b.col)
}

/** A clue as it is printed: with how many words the answer has, when it is more than one. */
export function clueText(w: CrosswordWord): string {
	const clue = w.clue.trim().replace(/(?<!\.)[.;,]$/, "")
	const said = clue.charAt(0).toUpperCase() + clue.slice(1)
	const parts = w.word.trim().split(/[\s-]+/).length
	return parts > 1 ? `${said} (${parts} words)` : said
}

/** Crosswords start in Grade 2, when children can read the clues and spell the answers. */
const FROM = LEVEL_IDS.indexOf("g2")
/** Longer meanings make a clue that is hard to hold in mind, and don't fit beside the squares. */
const LONGEST_CLUE = 110

/** What a puzzle needs to know about a unit. */
export type CrosswordUnit = Pick<CourseUnit, "level" | "words" | "lessons">

/** The unit's words that make fair clues: still in a lesson, spelled with letters, and not given away by their own clue. */
export function unitClues(unit: CrosswordUnit): CrosswordWord[] {
	if (LEVEL_IDS.indexOf(unit.level) < FROM) return []
	const taught = new Set(unit.lessons.flatMap((l) => l.vocabulary.map((w) => w.toLowerCase())))
	const most = unit.level === "g2" || unit.level === "g3" ? 11 : 13
	return (unit.words ?? [])
		.filter(
			(w: UnitWord) =>
				taught.has(w.word.toLowerCase()) &&
				// "either and or" is two words that work together, not one to find
				!/ and /i.test(w.word) &&
				(crosswordLetters(w.word)?.length ?? 99) <= most &&
				w.meaning.length <= LONGEST_CLUE &&
				fairClue(w.word, w.meaning),
		)
		.map((w) => ({ word: w.word, clue: w.meaning }))
}

/** A puzzle needs this many words to be worth printing. */
const FEWEST = 6
/** This many print on one page with their clues, at the size a child reads. */
const WANTED = 8

/** Words for one puzzle, in an order the seed picks, with a few to spare for those that don't cross. */
function pickClues(unit: CrosswordUnit, seed: number): CrosswordWord[] {
	const dice = new Dice(seed)
	const pool = unitClues(unit)
		.map((w) => ({ w, key: dice.next() }))
		.toSorted((a, b) => a.key - b.key)
	const picked: CrosswordWord[] = []
	for (const { w } of pool) {
		const a = crosswordLetters(w.word)!
		// two forms of one word ("ratio", "ratios") would be the same question twice
		const same = picked.some((p) => {
			const b = crosswordLetters(p.word)!
			return a.startsWith(b) || b.startsWith(a) || p.clue === w.clue
		})
		if (!same) picked.push(w)
		if (picked.length === WANTED + 4) break
	}
	return picked
}

/** Whether the unit has words enough for a crossword. */
export const hasCrossword = (unit: CrosswordUnit): boolean => pickClues(unit, 1).length >= FEWEST

/** A puzzle from a unit's own words, or undefined when it has too few. Another seed picks other words. */
export function unitCrossword(unit: CrosswordUnit, seed: number): Crossword | undefined {
	if (!hasCrossword(unit)) return undefined
	for (let turn = 0; turn < 6; turn++) {
		const puzzle = layCrossword(pickClues(unit, seed + turn), seed + turn, WANTED)
		if (puzzle.words.length >= FEWEST) return puzzle
	}
	return undefined
}
