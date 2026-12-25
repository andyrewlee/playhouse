import {
	PRINTABLE_KINDS,
	type CheckItem,
	type ManipulativeKind,
	type Milestone,
	type PrintableSpec,
} from "@playhouse/curriculum"
import type { LevelSheet } from "../src/pack"

/** One spec of every PrintableSpec kind. The type below fails to compile if a kind is missing. */
export const ALL_SPECS = {
	"letter-trace": {
		kind: "letter-trace",
		letter: "B",
		case: "both",
		picture: "ball",
		word: "ball",
	},
	"letter-find": { kind: "letter-find", letter: "b", case: "lower" },
	"beginning-sound": { kind: "beginning-sound", letters: ["b", "m", "s"] },
	"number-trace": { kind: "number-trace", number: 5 },
	"count-circle": { kind: "count-circle", max: 6 },
	"ten-frame": { kind: "ten-frame", numbers: [3, 7, 10] },
	lines: { kind: "lines", line: "zigzag" },
	"shape-trace": { kind: "shape-trace", shape: "triangle" },
	"color-sort": { kind: "color-sort", colors: ["red", "yellow", "green"] },
	"shape-sort": { kind: "shape-sort", shapes: ["circle", "square", "triangle"] },
	"size-match": { kind: "size-match" },
	pattern: { kind: "pattern", pattern: "AB" },
	feelings: { kind: "feelings", moods: ["happy", "sad", "angry", "scared"] },
	coloring: { kind: "coloring", pictures: ["apple", "fish"] },
	"name-trace": { kind: "name-trace" },
	"rhyme-match": {
		kind: "rhyme-match",
		pairs: [
			["cat", "hat"],
			["dog", "frog"],
			["bee", "tree"],
		],
	},
	"syllable-clap": { kind: "syllable-clap", pictures: ["cat", "apple", "butterfly", "banana"] },
	"cvc-build": { kind: "cvc-build", words: ["cat", "dog", "sun"] },
	"sight-words": { kind: "sight-words", words: ["the", "I", "see", "a"] },
	"read-sentences": { kind: "read-sentences", sentences: ["I see a cat.", "The dog can run."] },
	add: { kind: "add", within: 5 },
	subtract: { kind: "subtract", within: 5 },
	compare: { kind: "compare", max: 8 },
	"teen-numbers": { kind: "teen-numbers", numbers: [11, 14, 17] },
	"hundred-chart": { kind: "hundred-chart", upTo: 100 },
	measure: { kind: "measure", compare: "length" },
	"draw-write": { kind: "draw-write", prompt: "Draw your favorite animal.", starter: "I like" },
	cutting: { kind: "cutting", line: "wavy" },
	"draw-me": { kind: "draw-me" },
	questions: PRINTABLE_KINDS.questions.example,
	fresh: PRINTABLE_KINDS.fresh.example,
	label: PRINTABLE_KINDS.label.example,
	crossword: PRINTABLE_KINDS.crossword.example,
	flashcards: { kind: "flashcards", set: "letters-upper" },
	manipulative: { kind: "manipulative", item: "ten-frame-mat" },
} satisfies { [K in PrintableSpec["kind"]]: Extract<PrintableSpec, { kind: K }> }

/** Every manipulative, with a few custom contents so both paths get drawn. */
export const ALL_MANIPULATIVES: Extract<PrintableSpec, { kind: "manipulative" }>[] = (
	[
		"ten-frame-mat",
		"five-frame-mat",
		"number-cards",
		"dot-cards",
		"letter-tiles",
		"word-cards",
		"counters",
		"pattern-blocks",
		"shape-cards",
		"number-line",
		"hundred-chart",
		"dice-net",
		"feelings-wheel",
		"story-sequence-cards",
		"picture-sort-cards",
		"part-part-whole-mat",
		"sound-boxes",
	] satisfies ManipulativeKind[]
).map((item) => ({ kind: "manipulative", item }))

export const CUSTOM_MANIPULATIVES: Extract<PrintableSpec, { kind: "manipulative" }>[] = [
	{ kind: "manipulative", item: "number-cards", numbers: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20] },
	{ kind: "manipulative", item: "letter-tiles", letters: ["s", "a", "t", "p", "i", "n"] },
	{ kind: "manipulative", item: "word-cards", words: ["the", "and", "you", "like"] },
	{ kind: "manipulative", item: "sound-boxes", words: ["cat", "fish", "sun"] },
	{ kind: "manipulative", item: "dice-net", numbers: [0, 1, 2, 3, 4, 5] },
	{ kind: "manipulative", item: "part-part-whole-mat", numbers: [5] },
]

export const check = (id: string, prompt: string, standards: string[] = []): CheckItem => ({
	id,
	prompt,
	lookFor: "Answers without help and can show how they know.",
	ifNotYet: "Go back to a smaller number and do it together tomorrow.",
	ifEasy: "Try a bigger number or ask them to teach you.",
	standards,
})

const milestone = (
	id: string,
	area: Milestone["area"],
	skill: string,
	check: string,
	standards: string[],
): Milestone => ({ id, area, skill, check, standards })

/** A level for the flashcards and progress checklist, with a milestone in every area. */
export const FIXTURE_SHEET: LevelSheet = {
	id: "k1",
	name: "Fixture Level",
	summary: "A test level that uses every worksheet kind.",
	milestones: [
		milestone(
			"m1",
			"literacy",
			"Names some upper case letters",
			"Point to letters on a cereal box and ask which ones they know.",
			["RF.K.1d"],
		),
		milestone(
			"m2",
			"literacy",
			"Hears rhymes",
			"Say cat and hat, then cat and dog. Ask which ones sound the same.",
			["RF.K.2a"],
		),
		milestone(
			"m3",
			"math",
			"Counts up to 10 things",
			"Count snack crackers together and ask how many.",
			["K.CC.4b"],
		),
		milestone(
			"m4",
			"math",
			"Names circle, square and triangle",
			"Go on a shape hunt around the house.",
			["K.G.2"],
		),
		milestone("m5", "motor", "Holds a crayon with fingers", "Watch the grip while drawing.", [
			"PK.MOTOR",
		]),
		milestone("m6", "social", "Names happy, sad and mad", "Make faces in a mirror and name them.", [
			"PK.SEL",
		]),
		milestone("m7", "world", "Sorts things by color", "Sort socks or blocks into color piles.", [
			"K.MD.3",
		]),
	],
}
