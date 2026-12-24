import type { Color, LessonKind, LessonSpec, Mood, PatternKind, Shape } from "@playhouse/curriculum"
import { PICTURE_NAMES, WORDS, type PictureName } from "@playhouse/art"

export interface FreeForm {
	letters: string
	kase: "upper" | "lower" | "both"
	words: string
	max: number
	within: number
	colors: Color[]
	shapes: Shape[]
	moods: Mood[]
	pattern: PatternKind
	pictures: string
	pairs: string
	numbers: string
}

export const DEFAULT_FORM: FreeForm = {
	letters: "a, b, c",
	kase: "upper",
	words: "cat, sun, pig",
	max: 5,
	within: 5,
	colors: ["red", "blue", "yellow"],
	shapes: ["circle", "square", "triangle"],
	moods: ["happy", "sad", "angry", "calm"],
	pattern: "AB",
	pictures: "cat, apple, banana, butterfly",
	pairs: "cat-hat, dog-frog, bee-tree",
	numbers: "11, 12, 13, 14, 15",
}

export const ALL_COLORS: Color[] = [
	"red",
	"blue",
	"yellow",
	"green",
	"orange",
	"purple",
	"pink",
	"brown",
	"black",
	"white",
]
export const ALL_SHAPES: Shape[] = [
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
export const ALL_MOODS: Mood[] = ["happy", "sad", "angry", "scared", "calm", "surprised"]
export const ALL_PATTERNS: PatternKind[] = ["AB", "AAB", "ABB", "ABC"]

export function splitList(s: string): string[] {
	return s
		.split(/[,\s]+/)
		.map((x) => x.trim())
		.filter(Boolean)
}

export function letterList(s: string): string[] {
	return [...new Set(s.replace(/[^a-zA-Z]/g, "").split(""))]
}

export function toPicture(word: string): PictureName | undefined {
	const w = word.toLowerCase().trim()
	if ((PICTURE_NAMES as string[]).includes(w)) return w as PictureName
	return PICTURE_NAMES.find((p) => WORDS[p].word === w)
}

function clamp(n: number, lo: number, hi: number): number {
	return Math.max(lo, Math.min(hi, Number.isFinite(n) ? Math.round(n) : lo))
}

/** Turn the free-play form into a lesson spec. Words without a picture are dropped where a picture is needed. */
export function buildSpec(kind: LessonKind, f: FreeForm): LessonSpec {
	const letters = letterList(f.letters)
	const firstLetter = letters[0] ?? "a"
	const words = splitList(f.words)
	const pics = splitList(f.pictures)
		.map(toPicture)
		.filter((p): p is PictureName => !!p)
	const pairs = f.pairs
		.split(",")
		.map((p) => p.split(/[-/]/).map((x) => toPicture(x)))
		.filter((p): p is [PictureName, PictureName] => p.length === 2 && !!p[0] && !!p[1])
	const numbers = splitList(f.numbers)
		.map(Number)
		.filter((n) => n >= 11 && n <= 19)
	const upperOrLower = f.kase === "both" ? "upper" : f.kase
	switch (kind) {
		case "letter-intro":
			return { kind, letter: firstLetter, case: f.kase }
		case "find-letter":
			return { kind, letters: letters.length ? letters : ["a"], case: upperOrLower }
		case "letter-sound":
			return { kind, letters: letters.length ? letters : ["a"] }
		case "beginning-sound":
			return { kind, letters: letters.length ? letters : ["s", "a", "t"] }
		case "count":
			return { kind, max: clamp(f.max, 1, 20), ...(pics[0] ? { picture: pics[0] } : {}) }
		case "subitize":
			return { kind, max: clamp(f.max, 1, 10) }
		case "number-order":
			return { kind, max: clamp(f.max, 3, 100) }
		case "compare":
			return { kind, max: clamp(f.max, 2, 20) }
		case "find-color":
			return { kind, colors: f.colors.length ? f.colors : ["red", "blue"] }
		case "find-shape":
			return { kind, shapes: f.shapes.length ? f.shapes : ["circle", "square"] }
		case "big-small":
			return { kind }
		case "feelings":
			return { kind, moods: f.moods.length ? f.moods : ["happy", "sad"] }
		case "pattern":
			return { kind, pattern: f.pattern }
		case "rhyme":
			return { kind, pairs }
		case "syllables":
			return { kind, pictures: pics }
		case "cvc-blend":
			return { kind, words: words.length ? words : ["cat"] }
		case "sight-word":
			return { kind, words: words.length ? words : ["the"] }
		case "add":
			return { kind, within: clamp(f.within, 2, 20) }
		case "subtract":
			return { kind, within: clamp(f.within, 2, 20) }
		case "teen-numbers":
			return { kind, numbers: numbers.length ? numbers : [11, 12, 13] }
		case "count-by-tens":
			return { kind }
	}
}

/** Which form fields a lesson kind uses. */
export function fieldsFor(kind: LessonKind): (keyof FreeForm)[] {
	switch (kind) {
		case "letter-intro":
			return ["letters", "kase"]
		case "find-letter":
			return ["letters", "kase"]
		case "letter-sound":
		case "beginning-sound":
			return ["letters"]
		case "count":
			return ["max", "pictures"]
		case "subitize":
		case "number-order":
		case "compare":
			return ["max"]
		case "find-color":
			return ["colors"]
		case "find-shape":
			return ["shapes"]
		case "feelings":
			return ["moods"]
		case "pattern":
			return ["pattern"]
		case "rhyme":
			return ["pairs"]
		case "syllables":
			return ["pictures"]
		case "cvc-blend":
		case "sight-word":
			return ["words"]
		case "add":
		case "subtract":
			return ["within"]
		case "teen-numbers":
			return ["numbers"]
		case "big-small":
		case "count-by-tens":
			return []
	}
}
