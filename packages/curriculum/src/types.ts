import type { DiagramName, PictureName } from "@playhouse/art"
import type { Visual } from "./course"

/**
 * The levels of the program: K1 to K3 (age 3 to 6, K3 ends at the Common Core Kindergarten standards), then
 * G1 to G8, one per grade (G1 to G5 elementary, G6 to G8 middle school). LEVEL_IDS in levels.ts lists them in order.
 */
export type LevelId = "k1" | "k2" | "k3" | "g1" | "g2" | "g3" | "g4" | "g5" | "g6" | "g7" | "g8"

/** Developmental areas every unit touches. */
export type Area = "literacy" | "math" | "science" | "history" | "motor" | "social" | "world"

/** A Common Core State Standards code, e.g. "RF.K.1a" or "K.CC.4b". See standards.ts. */
export type StandardCode = string

export type Color =
	| "red"
	| "blue"
	| "yellow"
	| "green"
	| "orange"
	| "purple"
	| "pink"
	| "brown"
	| "black"
	| "white"
export type Shape =
	| "circle"
	| "square"
	| "triangle"
	| "rectangle"
	| "oval"
	| "star"
	| "heart"
	| "diamond"
	| "hexagon"
	| "sphere"
	| "cube"
	| "cylinder"
	| "cone"
export type Mood = "happy" | "sad" | "angry" | "scared" | "calm" | "surprised"
export type PatternKind = "AB" | "AAB" | "ABB" | "ABC"
/** Printable manipulatives the printables package can make. */
export type ManipulativeKind =
	| "ten-frame-mat"
	| "five-frame-mat"
	| "number-cards"
	| "dot-cards"
	| "letter-tiles"
	| "word-cards"
	| "counters"
	| "pattern-blocks"
	| "shape-cards"
	| "number-line"
	| "hundred-chart"
	| "dice-net"
	| "feelings-wheel"
	| "story-sequence-cards"
	| "picture-sort-cards"
	| "part-part-whole-mat"
	| "sound-boxes"

export type LineKind =
	| "vertical"
	| "horizontal"
	| "diagonal"
	| "wavy"
	| "zigzag"
	| "curve"
	| "loops"
	| "circle"

export interface Standard {
	code: StandardCode
	subject: "ELA" | "Math" | "Science" | "Social studies" | "Program"
	domain: string
	/** A short, plain wording for parents. It must keep every requirement of the official text. */
	text: string
}

export interface Milestone {
	id: string
	area: Area
	/** What a child at the end of this level can usually do. */
	skill: string
	/** How a parent can check it in play, in one sentence. */
	check: string
	standards: StandardCode[]
}

/** A quick check for understanding: something to ask or watch for, and what to do next. */
export interface CheckItem {
	id: string
	/** What the grown-up says or sets up, e.g. "Put 7 bears out. Ask: how many?" */
	prompt: string
	/** What success looks like, e.g. "Touches each bear once and says 7 without recounting." */
	lookFor: string
	/** What to do if she isn't there yet (a smaller step, more practice). */
	ifNotYet: string
	/** Optional stretch if it's easy. */
	ifEasy?: string
	milestone?: string
	/** Skill ids this item checks (see CourseLesson.skills). */
	skills?: string[]
	standards: StandardCode[]
}

/** Where the child answers a question on paper. */
export type AnswerSpace = "line" | "box" | "lines" | "work" | "none"

/** One thing on a page of questions, from the top down. */
export type PageItem =
	/** Words to read, or directions. */
	| { type: "text"; text: string }
	/** A question, with a picture or math tool if it needs one, and room to answer. */
	| { type: "problem"; text: string; show?: Visual; space?: AnswerSpace; answer?: string }
	/** Circle the right one. `answer` is its place, from 0. */
	| { type: "choice"; text: string; show?: Visual; choices: Visual[]; answer?: number }
	/** Short problems side by side, each with a line to answer on ("7 × 8 ="). */
	| { type: "sums"; sums: string[]; answers?: string[] }
	/** Lines to write on, or a frame to draw in and lines under it. */
	| { type: "write"; prompt: string; lines: number; draw?: boolean }
	/** Words to trace with a pencil. */
	| { type: "trace"; words: string[] }

/** New problems for one math skill (fresh.ts). The same skill, step and seed always print the same page. */
export interface FreshPage {
	kind: "fresh"
	skill: string
	/** 1 easier, 2 like the lesson, 3 harder. */
	step: 1 | 2 | 3
	seed: number
	/** How many problems; 10 when left out. */
	count?: number
}

/** A diagram or map with numbered parts to name, a word bank and an answer page. */
export interface LabelPage {
	kind: "label"
	diagram: DiagramName
	/** Ask only these parts; all of them when left out. */
	parts?: string[]
	/** Leave out the word bank with false, which is harder. */
	bank?: boolean
}

/** A crossword from words and their clues (crossword.ts), with an answer page. The same page always prints the same puzzle. */
export interface CrosswordPage {
	kind: "crossword"
	title: string
	words: { word: string; clue: string }[]
	/** Print the words in a box to choose from, which is easier. */
	bank?: boolean
}

/** A page (or more) of a family's own questions, on anything, for any level. */
export interface QuestionPage {
	kind: "questions"
	title: string
	/** One line for the grown-up, at the foot of the page. */
	tip?: string
	items: PageItem[]
	/** Print a page of answers after it. Left out, there is one when any item has an answer. */
	answerPage?: boolean
}

/** One printable worksheet page. The printables package knows how to draw each kind. */
export type PrintableSpec =
	| {
			kind: "letter-trace"
			letter: string
			case: "upper" | "lower" | "both"
			picture?: PictureName
			word?: string
	  }
	| { kind: "letter-find"; letter: string; case: "upper" | "lower" }
	| { kind: "beginning-sound"; letters: string[] }
	| { kind: "number-trace"; number: number }
	| { kind: "count-circle"; max: number; picture?: PictureName }
	| { kind: "ten-frame"; numbers: number[] }
	| { kind: "lines"; line: LineKind }
	| { kind: "shape-trace"; shape: Shape }
	| { kind: "color-sort"; colors: Color[] }
	| { kind: "shape-sort"; shapes: Shape[] }
	| { kind: "size-match" }
	| { kind: "pattern"; pattern: PatternKind }
	| { kind: "feelings"; moods: Mood[] }
	| { kind: "coloring"; pictures: PictureName[] }
	| { kind: "name-trace" }
	| { kind: "rhyme-match"; pairs: [PictureName, PictureName][] }
	| { kind: "syllable-clap"; pictures: PictureName[] }
	| { kind: "cvc-build"; words: string[] }
	| { kind: "sight-words"; words: string[] }
	| { kind: "read-sentences"; sentences: string[] }
	| { kind: "add"; within: number }
	| { kind: "subtract"; within: number }
	| { kind: "compare"; max: number }
	| { kind: "teen-numbers"; numbers: number[] }
	| { kind: "hundred-chart"; upTo: 50 | 100 }
	| { kind: "measure"; compare: "length" | "height" | "weight" }
	| { kind: "draw-write"; prompt: string; starter?: string }
	| { kind: "cutting"; line: "straight" | "zigzag" | "wavy" | "curve" }
	| { kind: "draw-me" }
	| {
			kind: "manipulative"
			item: ManipulativeKind
			numbers?: number[]
			letters?: string[]
			words?: string[]
	  }
	| {
			kind: "flashcards"
			set:
				| "letters-upper"
				| "letters-lower"
				| "numbers"
				| "shapes"
				| "colors"
				| "feelings"
				| "sight-words"
			items?: string[]
	  }
	| QuestionPage
	| FreshPage
	| LabelPage
	| CrosswordPage

export type PrintableKind = PrintableSpec["kind"]

/** One practice game in the lessons app (engine/rounds.ts makes its rounds; course/practice.ts picks games from the course lessons). */
export type LessonSpec =
	| { kind: "letter-intro"; letter: string; case: "upper" | "lower" | "both" }
	| { kind: "find-letter"; letters: string[]; case: "upper" | "lower" }
	| { kind: "letter-sound"; letters: string[] }
	| { kind: "count"; max: number; picture?: PictureName; includeZero?: boolean }
	| { kind: "subitize"; max: number }
	| { kind: "number-order"; max: number }
	| { kind: "find-color"; colors: Color[] }
	| { kind: "find-shape"; shapes: Shape[] }
	| { kind: "big-small" }
	| { kind: "feelings"; moods: Mood[] }
	| { kind: "pattern"; pattern: PatternKind }
	| { kind: "rhyme"; pairs: [PictureName, PictureName][] }
	| { kind: "syllables"; pictures: PictureName[] }
	| { kind: "beginning-sound"; letters: string[] }
	| { kind: "cvc-blend"; words: string[] }
	| { kind: "sight-word"; words: string[] }
	| { kind: "add"; within: number }
	| { kind: "subtract"; within: number }
	| { kind: "compare"; max: number }
	| { kind: "teen-numbers"; numbers: number[] }
	| { kind: "count-by-tens" }

export type LessonKind = LessonSpec["kind"]

/** A learner profile used to personalize printables and lessons. Stays on the family's own computer. */
export interface LearnerProfile {
	/** First name to print on name-tracing pages and to say in lessons. Optional. */
	name?: string
	level: LevelId
	/** Favorite things, used to swap themes and pictures (e.g. "dinosaurs", "trucks"). */
	interests: string[]
	/** Pictures to prefer when a page needs one. */
	favoritePictures?: PictureName[]
	/** "gentle" lowers the default difficulty, "stretch" raises it. */
	pace: "gentle" | "steady" | "stretch"
	/** Letters the child already knows well, so practice can skip ahead. */
	knownLetters?: string[]
	/** Spoken voice settings for lessons. */
	voice?: { rate?: number; pitch?: number; lang?: string }
}
