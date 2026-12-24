import { LETTER_PICTURES, WORDS, type PictureName } from "@playhouse/art"

export const ALPHABET = "abcdefghijklmnopqrstuvwxyz".split("")

/**
 * Spoken approximations of each letter's most common sound. Speech synthesis can't say
 * pure phonemes, so each one is paired with a keyword ("b, buh, as in ball").
 * Grown-ups should model the real sound out loud.
 */
export const LETTER_SOUNDS: Record<string, string> = {
	a: "aah",
	b: "buh",
	c: "kuh",
	d: "duh",
	e: "eh",
	f: "fff",
	g: "guh",
	h: "huh",
	i: "ih",
	j: "juh",
	k: "kuh",
	l: "lull",
	m: "mmm",
	n: "nnn",
	o: "ah",
	p: "puh",
	q: "kwuh",
	r: "rrr",
	s: "sss",
	t: "tuh",
	u: "uh",
	v: "vvv",
	w: "wuh",
	x: "ks",
	y: "yuh",
	z: "zzz",
}

/** How speech synthesis should say a letter's name (some voices misread a lone letter). */
export const LETTER_NAMES: Record<string, string> = {
	a: "A",
	b: "B",
	c: "C",
	d: "D",
	e: "E",
	f: "F",
	g: "G",
	h: "H",
	i: "I",
	j: "J",
	k: "K",
	l: "L",
	m: "M",
	n: "N",
	o: "O",
	p: "P",
	q: "Q",
	r: "R",
	s: "S",
	t: "T",
	u: "U",
	v: "V",
	w: "double-you",
	x: "X",
	y: "Y",
	z: "Z",
}

export function letterKey(letter: string): string {
	return (
		letter
			.toLowerCase()
			.replace(/[^a-z]/g, "")
			.slice(0, 1) || "a"
	)
}

export function keywordPicture(letter: string): PictureName {
	return LETTER_PICTURES[letterKey(letter)] ?? "apple"
}

export function keyword(letter: string): string {
	return WORDS[keywordPicture(letter)].word
}

/** "B. B says buh, as in ball." */
export function sayLetterSound(letter: string): string {
	const k = letterKey(letter)
	if (k === "x") return `X. X says ks, at the end of box.`
	return `${LETTER_NAMES[k]}. ${LETTER_NAMES[k]} says ${LETTER_SOUNDS[k]}, as in ${keyword(k)}.`
}

/** Split a simple word into its letter sounds for blending ("cat" -> "kuh, aah, tuh"). */
export function soundOut(word: string): string {
	return word
		.toLowerCase()
		.split("")
		.filter((c) => LETTER_SOUNDS[c])
		.map((c) => LETTER_SOUNDS[c])
		.join(", ")
}

/** Find a picture for a written word, if there is one. */
export function pictureForWord(word: string): PictureName | undefined {
	const w = word.toLowerCase().trim()
	return (Object.keys(WORDS) as PictureName[]).find((p) => WORDS[p].word === w)
}

export const COMMON_SIGHT_WORDS = [
	"a",
	"and",
	"away",
	"big",
	"blue",
	"can",
	"come",
	"down",
	"find",
	"for",
	"funny",
	"go",
	"help",
	"here",
	"I",
	"in",
	"is",
	"it",
	"jump",
	"little",
	"look",
	"make",
	"me",
	"my",
	"not",
	"one",
	"play",
	"red",
	"run",
	"said",
	"see",
	"the",
	"three",
	"to",
	"two",
	"up",
	"we",
	"where",
	"yellow",
	"you",
	"like",
	"he",
	"she",
	"at",
	"on",
	"have",
	"no",
	"yes",
	"are",
	"was",
]

/** Short-vowel CVC words used as distractors when blending. */
export const CVC_WORDS = [
	"cat",
	"hat",
	"bat",
	"mat",
	"sat",
	"can",
	"van",
	"fan",
	"jam",
	"map",
	"pig",
	"wig",
	"big",
	"dig",
	"pin",
	"fin",
	"sit",
	"hit",
	"lid",
	"bib",
	"dog",
	"log",
	"hop",
	"mop",
	"pot",
	"dot",
	"box",
	"fox",
	"sun",
	"run",
	"bus",
	"cup",
	"pup",
	"rug",
	"bug",
	"hug",
	"bed",
	"red",
	"pen",
	"hen",
	"ten",
	"net",
	"jet",
	"web",
	"leg",
	"wet",
]

/**
 * Which tiles, in order, spell the word. Tiles can be single letters or digraphs ("sh", "ch",
 * "th"), each used once; longer tiles are tried first, and a dead end backtracks, so "fish" from
 * f, i, sh, s gives f-i-sh, not f-i-s. Returns the tile indexes, or null if the tiles can't spell it.
 */
export function spellWithTiles(word: string, tiles: readonly string[]): number[] | null {
	const w = word.toLowerCase()
	const labels = tiles.map((t) => t.toLowerCase())
	const byLength = labels.map((_, i) => i).sort((a, b) => labels[b]!.length - labels[a]!.length)
	const used = new Set<number>()
	const go = (pos: number): number[] | null => {
		if (pos === w.length) return []
		for (const i of byLength) {
			const t = labels[i]!
			if (used.has(i) || !t || !w.startsWith(t, pos)) continue
			used.add(i)
			const rest = go(pos + t.length)
			if (rest) return [i, ...rest]
			used.delete(i)
		}
		return null
	}
	return go(0)
}
