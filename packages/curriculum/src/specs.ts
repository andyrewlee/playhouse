/**
 * Effect Schemas for the two small "spec" languages the program draws from: `PrintableSpec` (one
 * worksheet page, drawn by @playhouse/printables) and `LessonSpec` (one practice game in the lessons app).
 * Course files keep the level teams' printable specs as written (`printableSpec`, unchecked); these
 * schemas check the specs a family adds through `family.ts`, so a page or game that can't be drawn
 * or played is refused before it is saved. `schema.types.ts` proves they match the types.
 */
import {
	DIAGRAM_NAMES,
	DIAGRAMS,
	PICTURES,
	type DiagramName,
	type PictureName,
} from "@playhouse/art"
import * as Schema from "effect/Schema"
import {
	CROSSWORD_SIZE,
	CROSSWORD_WORDS,
	crosswordLetters,
	givesAway,
	layCrossword,
	type CrosswordWord,
} from "./crossword"
import { FRESH_COUNT, freshSkill, MAX_FRESH } from "./fresh"
import { VisualSchema } from "./visual"
import type { PlaySpec } from "./play"
import type { LessonKind, LessonSpec, PrintableKind, PrintableSpec } from "./types"

export const PICTURE_NAMES = Object.keys(PICTURES) as [PictureName, ...PictureName[]]
const mut = <S extends Schema.Top>(s: S) => Schema.mutable(Schema.Array(s))
const opt = Schema.optionalKey

/** A whole number from `min` to `max`. */
const whole = (min: number, max: number) =>
	Schema.Finite.check(
		Schema.makeFilter((n: number) =>
			Number.isInteger(n) && n >= min && n <= max
				? undefined
				: `must be a whole number from ${min} to ${max}`,
		),
	)
/** One letter a to z (either case). */
const letter = Schema.String.check(
	Schema.makeFilter((s: string) => (/^[a-zA-Z]$/.test(s) ? undefined : `"${s}" is not one letter`)),
)
/** A word or short line of plain text, not empty. */
const line = (max: number) =>
	Schema.String.check(
		Schema.makeFilter((s: string) =>
			s.trim() && s.length <= max ? undefined : `must be 1 to ${max} characters`,
		),
	)
/** A list of `min` to `max` items. */
const list = <S extends Schema.Top>(s: S, min: number, max: number) =>
	mut(s).check(
		Schema.makeFilter((a: readonly unknown[]) =>
			a.length >= min && a.length <= max ? undefined : `needs ${min} to ${max} items`,
		),
	)

export const PictureNameSchema = Schema.Literals(PICTURE_NAMES)
export const ColorSchema = Schema.Literals([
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
])
export const ShapeSchema = Schema.Literals([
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
])
export const MoodSchema = Schema.Literals(["happy", "sad", "angry", "scared", "calm", "surprised"])
export const PatternKindSchema = Schema.Literals(["AB", "AAB", "ABB", "ABC"])
export const ManipulativeKindSchema = Schema.Literals([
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
])
const LineKindSchema = Schema.Literals([
	"vertical",
	"horizontal",
	"diagonal",
	"wavy",
	"zigzag",
	"curve",
	"loops",
	"circle",
])
const Case = Schema.Literals(["upper", "lower"])
const pair = Schema.mutable(Schema.Tuple([PictureNameSchema, PictureNameSchema]))

const kind = <K extends string, F extends Schema.Struct.Fields>(k: K, fields: F) =>
	Schema.Struct({ kind: Schema.Literal(k), ...fields })

const words = line(600)
const PageItemSchema = Schema.Union([
	Schema.Struct({ type: Schema.Literal("text"), text: line(1500) }),
	Schema.Struct({
		type: Schema.Literal("problem"),
		text: words,
		show: opt(VisualSchema),
		space: opt(Schema.Literals(["line", "box", "lines", "work", "none"])),
		answer: opt(line(200)),
	}),
	Schema.Struct({
		type: Schema.Literal("choice"),
		text: words,
		show: opt(VisualSchema),
		choices: list(VisualSchema, 2, 6),
		answer: opt(whole(0, 5)),
	}).check(
		Schema.makeFilter((item) =>
			item.answer === undefined || item.answer < item.choices.length
				? undefined
				: `answer ${item.answer} isn't one of its ${item.choices.length} choices (the first is 0)`,
		),
	),
	Schema.Struct({
		type: Schema.Literal("sums"),
		sums: list(line(40), 1, 30),
		answers: opt(list(line(20), 1, 30)),
	}).check(
		Schema.makeFilter((item) =>
			item.answers === undefined || item.answers.length === item.sums.length
				? undefined
				: `${item.sums.length} sums need ${item.sums.length} answers, not ${item.answers.length}`,
		),
	),
	Schema.Struct({
		type: Schema.Literal("write"),
		prompt: words,
		lines: whole(0, 12),
		draw: opt(Schema.Boolean),
	}),
	Schema.Struct({ type: Schema.Literal("trace"), words: list(line(24), 1, 8) }),
])

/** What is wrong with a crossword's words, so a puzzle that can't be made is refused with the reason. */
function wrongIn(words: readonly CrosswordWord[]): string | undefined {
	const seen = new Set<string>()
	for (const w of words) {
		const letters = crosswordLetters(w.word)
		if (!letters)
			return `"${w.word}" can't go in squares: use 3 to ${CROSSWORD_SIZE} letters and no digits`
		if (seen.has(letters)) return `"${w.word}" is there twice`
		seen.add(letters)
		if (givesAway(w.word, w.clue))
			return `the clue for "${w.word}" says the word: write it another way`
	}
	const { left } = layCrossword(words)
	return left.length === 0
		? undefined
		: `these words don't cross the others: ${left.map((w) => w.word).join(", ")}. Take them out, or add words that share letters with them`
}

/** One worksheet page (`PrintableSpec` in types.ts). */
export const PrintableSpecSchema = Schema.Union([
	kind("letter-trace", {
		letter,
		case: Schema.Literals(["upper", "lower", "both"]),
		picture: opt(PictureNameSchema),
		word: opt(line(12)),
	}),
	kind("letter-find", { letter, case: Case }),
	kind("beginning-sound", { letters: list(letter, 1, 6) }),
	kind("number-trace", { number: whole(0, 20) }),
	kind("count-circle", { max: whole(1, 20), picture: opt(PictureNameSchema) }),
	kind("ten-frame", { numbers: list(whole(0, 20), 1, 8) }),
	kind("lines", { line: LineKindSchema }),
	kind("shape-trace", { shape: ShapeSchema }),
	kind("color-sort", { colors: list(ColorSchema, 2, 4) }),
	kind("shape-sort", { shapes: list(ShapeSchema, 2, 4) }),
	kind("size-match", {}),
	kind("pattern", { pattern: PatternKindSchema }),
	kind("feelings", { moods: list(MoodSchema, 1, 6) }),
	kind("coloring", { pictures: list(PictureNameSchema, 1, 6) }),
	kind("name-trace", {}),
	kind("rhyme-match", { pairs: list(pair, 2, 6) }),
	kind("syllable-clap", { pictures: list(PictureNameSchema, 2, 8) }),
	kind("cvc-build", { words: list(line(8), 1, 8) }),
	kind("sight-words", { words: list(line(12), 1, 10) }),
	kind("read-sentences", { sentences: list(line(80), 1, 8) }),
	kind("add", { within: whole(2, 100) }),
	kind("subtract", { within: whole(2, 100) }),
	kind("compare", { max: whole(2, 100) }),
	kind("teen-numbers", { numbers: list(whole(10, 20), 1, 10) }),
	kind("hundred-chart", { upTo: Schema.Literals([50, 100]) }),
	kind("measure", { compare: Schema.Literals(["length", "height", "weight"]) }),
	kind("draw-write", { prompt: line(120), starter: opt(line(60)) }),
	kind("cutting", { line: Schema.Literals(["straight", "zigzag", "wavy", "curve"]) }),
	kind("draw-me", {}),
	kind("questions", {
		title: line(60),
		tip: opt(line(160)),
		items: list(PageItemSchema, 1, 30),
		answerPage: opt(Schema.Boolean),
	}),
	kind("fresh", {
		skill: Schema.String.check(
			Schema.makeFilter((id: string) =>
				freshSkill(id) ? undefined : `there is no skill "${id}": get_lesson gives a lesson's own`,
			),
		),
		step: Schema.Literals([1, 2, 3]),
		seed: whole(1, 999_999),
		count: opt(whole(1, MAX_FRESH)),
	}),
	kind("label", {
		diagram: Schema.Literals(DIAGRAM_NAMES),
		parts: opt(list(line(40), 2, 12)),
		bank: opt(Schema.Boolean),
	}).check(
		Schema.makeFilter((page: { diagram: DiagramName; parts?: readonly string[] }) => {
			const names = DIAGRAMS[page.diagram].parts.map((p) => p.name)
			const wrong = page.parts?.find((p, i, all) => !names.includes(p) || all.indexOf(p) !== i)
			return wrong === undefined
				? undefined
				: `"${wrong}" is not a part, or is there twice: ${page.diagram} has ${names.join(", ")}`
		}),
	),
	kind("crossword", {
		title: line(60),
		words: list(
			Schema.Struct({ word: line(20), clue: line(120) }),
			CROSSWORD_WORDS.min,
			CROSSWORD_WORDS.max,
		),
		bank: opt(Schema.Boolean),
	}).check(Schema.makeFilter((page: { words: readonly CrosswordWord[] }) => wrongIn(page.words))),
	kind("manipulative", {
		item: ManipulativeKindSchema,
		numbers: opt(list(whole(0, 100), 1, 30)),
		letters: opt(list(letter, 1, 26)),
		words: opt(list(line(14), 1, 30)),
	}),
	kind("flashcards", {
		set: Schema.Literals([
			"letters-upper",
			"letters-lower",
			"numbers",
			"shapes",
			"colors",
			"feelings",
			"sight-words",
		]),
		items: opt(list(line(14), 1, 30)),
	}),
])

/** One practice game (`LessonSpec` in types.ts). */
export const LessonSpecSchema = Schema.Union([
	kind("letter-intro", { letter, case: Schema.Literals(["upper", "lower", "both"]) }),
	kind("find-letter", { letters: list(letter, 1, 8), case: Case }),
	kind("letter-sound", { letters: list(letter, 1, 8) }),
	kind("count", {
		max: whole(1, 20),
		picture: opt(PictureNameSchema),
		includeZero: opt(Schema.Boolean),
	}),
	kind("subitize", { max: whole(1, 10) }),
	kind("number-order", { max: whole(2, 100) }),
	kind("find-color", { colors: list(ColorSchema, 2, 6) }),
	kind("find-shape", { shapes: list(ShapeSchema, 2, 6) }),
	kind("big-small", {}),
	kind("feelings", { moods: list(MoodSchema, 2, 6) }),
	kind("pattern", { pattern: PatternKindSchema }),
	kind("rhyme", { pairs: list(pair, 2, 8) }),
	kind("syllables", { pictures: list(PictureNameSchema, 2, 10) }),
	kind("beginning-sound", { letters: list(letter, 1, 8) }),
	kind("cvc-blend", { words: list(line(8), 1, 12) }),
	kind("sight-word", { words: list(line(12), 1, 12) }),
	kind("add", { within: whole(2, 100) }),
	kind("subtract", { within: whole(2, 100) }),
	kind("compare", { max: whole(2, 100) }),
	kind("teen-numbers", { numbers: list(whole(10, 20), 1, 10) }),
	kind("count-by-tens", {}),
])

/** What each worksheet kind draws, with an example spec: the menu a family's agent picks from. */
export const PRINTABLE_KINDS: {
	[K in PrintableKind]: { about: string; example: Extract<PrintableSpec, { kind: K }> }
} = {
	"letter-trace": {
		about: "Trace a letter, with a picture that starts with its sound.",
		example: { kind: "letter-trace", letter: "d", case: "both", picture: "dog" },
	},
	"letter-find": {
		about: "Find and circle one letter among others.",
		example: { kind: "letter-find", letter: "m", case: "lower" },
	},
	"beginning-sound": {
		about: "Match pictures to the letter their name starts with.",
		example: { kind: "beginning-sound", letters: ["b", "s", "m"] },
	},
	"number-trace": {
		about: "Trace a numeral and count that many.",
		example: { kind: "number-trace", number: 7 },
	},
	"count-circle": {
		about: "Count pictures and circle the number.",
		example: { kind: "count-circle", max: 10, picture: "fish" },
	},
	"ten-frame": {
		about: "Show numbers on ten frames.",
		example: { kind: "ten-frame", numbers: [3, 6, 9] },
	},
	lines: { about: "Pre-writing lines to trace.", example: { kind: "lines", line: "zigzag" } },
	"shape-trace": {
		about: "Trace and name a shape.",
		example: { kind: "shape-trace", shape: "triangle" },
	},
	"color-sort": {
		about: "Sort pictures by color.",
		example: { kind: "color-sort", colors: ["red", "blue", "yellow"] },
	},
	"shape-sort": {
		about: "Sort shapes into groups.",
		example: { kind: "shape-sort", shapes: ["circle", "square", "triangle"] },
	},
	"size-match": { about: "Match big and small.", example: { kind: "size-match" } },
	pattern: { about: "Finish a pattern.", example: { kind: "pattern", pattern: "AB" } },
	feelings: {
		about: "Name feelings from faces.",
		example: { kind: "feelings", moods: ["happy", "sad", "calm"] },
	},
	coloring: {
		about: "Pictures to color.",
		example: { kind: "coloring", pictures: ["cat", "dog"] },
	},
	"name-trace": {
		about: "Trace the child's first name (from the learner profile).",
		example: { kind: "name-trace" },
	},
	"rhyme-match": {
		about: "Draw lines between pictures that rhyme.",
		example: {
			kind: "rhyme-match",
			pairs: [
				["cat", "hat"],
				["fox", "box"],
				["bee", "tree"],
			],
		},
	},
	"syllable-clap": {
		about: "Clap and count the syllables in picture names.",
		example: { kind: "syllable-clap", pictures: ["butterfly", "cat", "rabbit"] },
	},
	"cvc-build": {
		about: "Build and read short words.",
		example: { kind: "cvc-build", words: ["cat", "dog", "sun"] },
	},
	"sight-words": {
		about: "Read and trace sight words.",
		example: { kind: "sight-words", words: ["the", "and", "see"] },
	},
	"read-sentences": {
		about: "Read short sentences and draw.",
		example: { kind: "read-sentences", sentences: ["I see a cat.", "The dog can run."] },
	},
	add: { about: "Addition problems within a number.", example: { kind: "add", within: 10 } },
	subtract: {
		about: "Subtraction problems within a number.",
		example: { kind: "subtract", within: 10 },
	},
	compare: { about: "Compare two groups or numbers.", example: { kind: "compare", max: 10 } },
	"teen-numbers": {
		about: "Ten and some more.",
		example: { kind: "teen-numbers", numbers: [12, 15, 18] },
	},
	"hundred-chart": {
		about: "A hundred chart to fill in.",
		example: { kind: "hundred-chart", upTo: 100 },
	},
	measure: {
		about: "Compare length, height or weight.",
		example: { kind: "measure", compare: "length" },
	},
	"draw-write": {
		about: "Draw a picture and write about it.",
		example: { kind: "draw-write", prompt: "Draw your favorite animal.", starter: "I like" },
	},
	cutting: { about: "Scissor practice on a line.", example: { kind: "cutting", line: "wavy" } },
	"draw-me": { about: "Draw a picture of yourself.", example: { kind: "draw-me" } },
	questions: {
		about: `Your own questions, on anything, for any level: the kind to use to change one of the course's pages. Items go down the page and on to more pages as needed. A problem gets one short line to answer on; space gives it more: "lines" is three lines across the page, "box" a frame to draw in, "work" a frame to work in and a line, "none" nothing. For a sentence, a story or a drawing use a "write" item and say how many lines (a sentence 2, a paragraph 6 to 8); draw true adds a frame above them. The pages print on both sides of the paper and the answers print last, so never write "on the back": ask for the space on the page.`,
		example: {
			kind: "questions",
			title: "Rex's fractions",
			tip: "Let your child fold a paper strip if the first one is hard.",
			items: [
				{ type: "text", text: "Rex shares his dinosaur cookies." },
				{
					type: "problem",
					text: "What part is colored?",
					show: { model: { kind: "fraction", parts: 4, shaded: 3 } },
					answer: "3/4",
				},
				{
					type: "choice",
					text: "Which is the same as 1/2?",
					choices: [{ text: "2/4" }, { text: "1/4" }, { text: "2/3" }],
					answer: 0,
				},
				{ type: "sums", sums: ["6 × 7 =", "6 × 8 ="], answers: ["42", "48"] },
				{ type: "write", prompt: "How do you know?", lines: 3 },
			],
		},
	},
	fresh: {
		about: `New math problems with an answer page, made and worked out by the app: the kind to use for more of a lesson's own math. "skill" is freshSkill in get_lesson; a lesson without one has none. step 1 is easier, 2 is like the lesson, 3 is harder. seed is any whole number from 1 to 999999: the same one always prints the same page, another one gives new problems. count is 1 to ${MAX_FRESH}, or ${FRESH_COUNT} when left out.`,
		example: { kind: "fresh", skill: "g5-add-mixed", step: 2, seed: 41 },
	},
	label: {
		about: `A diagram or map with numbered blanks, a word bank and an answer page that says what each part is or does. diagram is one of: ${DIAGRAM_NAMES.map((d) => `${d} (${DIAGRAMS[d].parts.map((p) => p.name).join(", ")})`).join("; ")}. parts asks only some of them, by name, to make it easier. bank false leaves out the word bank, to make it harder.`,
		example: { kind: "label", diagram: "plant-parts" },
	},
	crossword: {
		about: `A crossword with clues and an answer page, laid out by the app. words is ${CROSSWORD_WORDS.min} to ${CROSSWORD_WORDS.max} words, each with a short clue that doesn't say the word; get_unit gives a unit's own words with their meanings to use as clues. A word is 3 to ${CROSSWORD_SIZE} letters with no digits; a space or hyphen is left out of the squares, and the clue then says how many words there are. bank true prints the words in a box, which is easier. For Grade 2 and up.`,
		example: {
			kind: "crossword",
			title: "Plant words",
			bank: true,
			words: [
				{ word: "roots", clue: "They take in water from the soil" },
				{ word: "stem", clue: "It holds the plant up" },
				{ word: "petals", clue: "The bright parts around a flower" },
				{ word: "seed", clue: "A new plant can grow from this" },
				{ word: "pollen", clue: "The powder a bee carries from flower to flower" },
			],
		},
	},
	manipulative: {
		about:
			"A cut-out manipulative: mats, cards, tiles, counters, number lines and more (item lists them all).",
		example: { kind: "manipulative", item: "letter-tiles", letters: ["c", "a", "t"] },
	},
	flashcards: {
		about: "Flashcards from a set, or from your own items.",
		example: { kind: "flashcards", set: "sight-words", items: ["the", "is"] },
	},
}

/** What each practice game plays, with an example spec. */
export const GAME_KINDS: {
	[K in LessonKind]: { about: string; example: Extract<LessonSpec, { kind: K }> }
} = {
	"letter-intro": {
		about: "Meet a letter: its name, sound and shape.",
		example: { kind: "letter-intro", letter: "s", case: "both" },
	},
	"find-letter": {
		about: "Tap the letter that is said.",
		example: { kind: "find-letter", letters: ["s", "a", "t"], case: "lower" },
	},
	"letter-sound": {
		about: "Tap the letter for a sound.",
		example: { kind: "letter-sound", letters: ["m", "s", "t"] },
	},
	count: { about: "Count pictures.", example: { kind: "count", max: 10, picture: "fish" } },
	subitize: { about: "See how many at a glance.", example: { kind: "subitize", max: 5 } },
	"number-order": { about: "Put numbers in order.", example: { kind: "number-order", max: 20 } },
	"find-color": {
		about: "Find a color.",
		example: { kind: "find-color", colors: ["red", "blue", "green"] },
	},
	"find-shape": {
		about: "Find a shape.",
		example: { kind: "find-shape", shapes: ["circle", "square", "triangle"] },
	},
	"big-small": { about: "Big or small?", example: { kind: "big-small" } },
	feelings: {
		about: "Which feeling is this?",
		example: { kind: "feelings", moods: ["happy", "sad", "angry"] },
	},
	pattern: { about: "What comes next?", example: { kind: "pattern", pattern: "AB" } },
	rhyme: {
		about: "Find the picture that rhymes.",
		example: {
			kind: "rhyme",
			pairs: [
				["cat", "hat"],
				["fox", "box"],
			],
		},
	},
	syllables: {
		about: "Clap the syllables.",
		example: { kind: "syllables", pictures: ["butterfly", "cat"] },
	},
	"beginning-sound": {
		about: "Which letter does it start with?",
		example: { kind: "beginning-sound", letters: ["b", "s", "m"] },
	},
	"cvc-blend": {
		about: "Blend sounds into a word.",
		example: { kind: "cvc-blend", words: ["cat", "sun", "dog"] },
	},
	"sight-word": {
		about: "Find the word that is said.",
		example: { kind: "sight-word", words: ["the", "and", "see"] },
	},
	add: { about: "Add within a number.", example: { kind: "add", within: 10 } },
	subtract: { about: "Subtract within a number.", example: { kind: "subtract", within: 10 } },
	compare: { about: "Which is more?", example: { kind: "compare", max: 10 } },
	"teen-numbers": {
		about: "Ten and some more.",
		example: { kind: "teen-numbers", numbers: [11, 14, 17] },
	},
	"count-by-tens": { about: "Count by tens.", example: { kind: "count-by-tens" } },
}

/** One worksheet or game in plain words, for a parent: what it is, then its details. */
export function describeSpec(spec: PrintableSpec | LessonSpec | PlaySpec): string {
	if (spec.kind === "play") return `Moving game: ${spec.title}`
	if (spec.kind === "questions") {
		const asked = spec.items.reduce(
			(n, item) => n + (item.type === "text" ? 0 : item.type === "sums" ? item.sums.length : 1),
			0,
		)
		return `${spec.title} (${asked} ${asked === 1 ? "question" : "questions"})`
	}
	if (spec.kind === "fresh") {
		const step = { 1: ", easier", 2: "", 3: ", harder" }[spec.step]
		const count = spec.count ?? FRESH_COUNT
		return `${freshSkill(spec.skill)?.name ?? "More practice"}${step} (${count} new ${count === 1 ? "problem" : "problems"})`
	}
	if (spec.kind === "crossword") return `Crossword: ${spec.title} (${spec.words.length} words)`
	if (spec.kind === "label") {
		const count = spec.parts?.length ?? DIAGRAMS[spec.diagram].parts.length
		return `${DIAGRAMS[spec.diagram].title} (${count} parts to name${spec.bank === false ? ", no word bank" : ""})`
	}
	const about =
		(PRINTABLE_KINDS as Record<string, { about: string }>)[spec.kind]?.about ??
		(GAME_KINDS as Record<string, { about: string }>)[spec.kind]?.about ??
		spec.kind
	const details = Object.entries(spec)
		.filter(([k]) => k !== "kind")
		.map(
			([k, v]) =>
				`${k} ${Array.isArray(v) ? v.map((x) => (Array.isArray(x) ? x.join("/") : String(x))).join(", ") : String(v)}`,
		)
	return details.length ? `${about} (${details.join("; ")})` : about
}
