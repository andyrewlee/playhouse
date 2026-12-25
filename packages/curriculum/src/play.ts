/**
 * Moving games, put together from building blocks.
 *
 * Every game of this sort, on any machine, is the same few choices: how the player is in it (`you`),
 * what they do to a thing (`do`), how the things come (`things`), what counts as right (each
 * question's `aim`), where the questions come from (`ask`) and how it looks (`look`). A game is a
 * `PlaySpec`: those choices written down, with no code in it. Any `you` goes with any `aim`, so a new
 * game is a new mix, and a parent's agent makes one by writing the mix down.
 *
 * The app plays a spec with one engine (apps/app/src/play). `PLAY_BLOCKS` says what each block is, for
 * agents; `PLAY_STYLES` are ready mixes to start from; `problemsWith` says what doesn't fit together.
 */
import * as Schema from "effect/Schema"
import type { Visual } from "./course"
import { VisualSchema } from "./visual"
import type { LessonSpec } from "./types"
import { LessonSpecSchema } from "./specs"

export const YOU = ["hands", "slide", "steer", "hop", "body"] as const
export const DO = ["touch", "slice", "hold", "march"] as const
export const PATHS = ["still", "wander", "fall", "rise", "cross", "arc", "come", "orbit"] as const
export const MOVES = [
	"left",
	"right",
	"jump",
	"squat",
	"hands-up",
	"clap",
	"march",
	"freeze",
] as const
export const SPEEDS = ["slow", "steady", "fast"] as const
export const SIZES = ["small", "medium", "big"] as const
export const HOLDERS = ["bubble", "balloon", "card", "cloud", "star", "ball", "none"] as const
export const PLACES = ["meadow", "sky", "space", "sea", "snow", "night", "paper"] as const
export const AIMS = ["pick", "every", "order", "sort", "make", "do"] as const
export const NUMBER_RULES = [
	"multiples-of",
	"factors-of",
	"even",
	"odd",
	"prime",
	"more-than",
	"less-than",
	"makes",
] as const

export type You = (typeof YOU)[number]
export type Do = (typeof DO)[number]
export type Path = (typeof PATHS)[number]
export type Move = (typeof MOVES)[number]
export type Aim = (typeof AIMS)[number]
export type Holder = (typeof HOLDERS)[number]
export type PlayPlace = (typeof PLACES)[number]
export type NumberRule = (typeof NUMBER_RULES)[number]

/** One question of a game. `aim` is what counts as right. */
export type PlayRound =
	/** One of the choices is right. */
	| { aim: "pick"; say: string; show?: Visual; choices: Visual[]; answer: number }
	/** Get all that fit, and leave the others. */
	| { aim: "every"; say: string; fits: Visual[]; others: Visual[] }
	/** Get them in this order. */
	| { aim: "order"; say: string; items: Visual[] }
	/** Each thing goes to its place: `bin` is the place's index. */
	| { aim: "sort"; say: string; bins: Visual[]; items: (Visual & { bin: number })[] }
	/** Get numbers that add up to exactly the target. */
	| { aim: "make"; say: string; target: number; values: number[] }
	/** Do it `times` times, counting out loud from `from` (default: one step) by `by` (default 1). */
	| { aim: "do"; say: string; times: number; from?: number; by?: number; move?: Move }

export type Ask =
	/** The questions of the lesson the game is in, or of `lesson`. */
	| { from: "lesson"; lesson?: string }
	/** Fresh questions of one of the practice game kinds, such as rhyme or count. */
	| { from: "skill"; skill: LessonSpec }
	/** Fresh number facts: one table (`table` 6: 6 × 1 up to 6 × `upTo`), or answers up to `upTo`. */
	| { from: "facts"; op: "+" | "-" | "×" | "÷"; upTo: number; table?: number }
	/** Get every number that follows a rule, among `min` to `max`. */
	| { from: "numbers"; rule: NumberRule; of?: number; min: number; max: number }
	/** The family's own questions, word for word. */
	| { from: "mine"; rounds: PlayRound[] }

export interface PlaySpec {
	kind: "play"
	title: string
	you: You
	do?: Do
	things?: {
		path?: Path
		/** The most on screen together. */
		atOnce?: number
		speed?: (typeof SPEEDS)[number]
		size?: (typeof SIZES)[number]
	}
	ask: Ask
	/** Questions in one game. */
	rounds?: number
	look?: {
		/** Who the player is, when `you` is slide, steer or hop: any picture key, "my:rex" included. */
		hero?: string
		/** What each thing rides in. */
		on?: Holder
		place?: PlayPlace
		/** Any picture keys, scattered behind the game. */
		decor?: string[]
		/** What flies out when one is right. */
		burst?: string
	}
}

const opt = Schema.optionalKey
const mut = <S extends Schema.Top>(s: S) => Schema.mutable(Schema.Array(s))
const within = (min: number, max: number, whole = true) =>
	Schema.Finite.check(
		Schema.makeFilter((n: number) =>
			n >= min && n <= max && (!whole || Number.isInteger(n))
				? undefined
				: `must be a ${whole ? "whole " : ""}number from ${min} to ${max}`,
		),
	)
const words = (max: number) =>
	Schema.String.check(
		Schema.makeFilter((s: string) =>
			s.trim() !== "" && s.length <= max ? undefined : `must be 1 to ${max} characters`,
		),
	)
const some = <S extends Schema.Top>(s: S, min: number, max: number) =>
	mut(s).check(
		Schema.makeFilter((a: readonly unknown[]) =>
			a.length >= min && a.length <= max ? undefined : `needs ${min} to ${max} items`,
		),
	)
const say = words(160)

export const PlayRoundSchema = Schema.Union([
	Schema.Struct({
		aim: Schema.Literal("pick"),
		say,
		show: opt(VisualSchema),
		choices: some(VisualSchema, 2, 6),
		answer: within(0, 5),
	}),
	Schema.Struct({
		aim: Schema.Literal("every"),
		say,
		fits: some(VisualSchema, 1, 12),
		others: some(VisualSchema, 0, 12),
	}),
	Schema.Struct({ aim: Schema.Literal("order"), say, items: some(VisualSchema, 2, 8) }),
	Schema.Struct({
		aim: Schema.Literal("sort"),
		say,
		bins: some(VisualSchema, 2, 4),
		items: some(Schema.Struct({ ...VisualSchema.fields, bin: within(0, 3) }), 1, 12),
	}),
	Schema.Struct({
		aim: Schema.Literal("make"),
		say,
		target: within(1, 1000, false),
		values: some(within(0.001, 1000, false), 1, 8),
	}),
	Schema.Struct({
		aim: Schema.Literal("do"),
		say,
		times: within(1, 20),
		from: opt(within(-1000, 1000, false)),
		by: opt(within(-100, 100, false)),
		move: opt(Schema.Literals(MOVES)),
	}),
])

export const AskSchema = Schema.Union([
	Schema.Struct({ from: Schema.Literal("lesson"), lesson: opt(Schema.String) }),
	Schema.Struct({ from: Schema.Literal("skill"), skill: LessonSpecSchema }),
	Schema.Struct({
		from: Schema.Literal("facts"),
		op: Schema.Literals(["+", "-", "×", "÷"]),
		upTo: within(2, 100),
		table: opt(within(1, 20)),
	}),
	Schema.Struct({
		from: Schema.Literal("numbers"),
		rule: Schema.Literals(NUMBER_RULES),
		of: opt(within(1, 200)),
		min: within(0, 200),
		max: within(1, 200),
	}),
	Schema.Struct({ from: Schema.Literal("mine"), rounds: some(PlayRoundSchema, 1, 20) }),
])

export const PlaySpecSchema = Schema.Struct({
	kind: Schema.Literal("play"),
	title: words(60),
	you: Schema.Literals(YOU),
	do: opt(Schema.Literals(DO)),
	things: opt(
		Schema.Struct({
			path: opt(Schema.Literals(PATHS)),
			atOnce: opt(within(2, 8)),
			speed: opt(Schema.Literals(SPEEDS)),
			size: opt(Schema.Literals(SIZES)),
		}),
	),
	ask: AskSchema,
	rounds: opt(within(1, 12)),
	look: opt(
		Schema.Struct({
			hero: opt(words(60)),
			on: opt(Schema.Literals(HOLDERS)),
			place: opt(Schema.Literals(PLACES)),
			decor: opt(some(words(60), 1, 6)),
			burst: opt(words(60)),
		}),
	),
})

/** The paths things can take for each `you`; the first is what it does when none is given. */
export const PATHS_FOR: Readonly<Record<You, readonly Path[]>> = {
	hands: ["wander", "still", "fall", "rise", "cross", "arc", "come", "orbit"],
	slide: ["fall", "rise"],
	steer: ["wander", "still", "fall", "rise", "cross", "orbit"],
	hop: ["cross"],
	body: ["still"],
}
/** What can be done to a thing for each `you`; the first is what it does when none is given. */
export const DOES_FOR: Readonly<Record<You, readonly Do[]>> = {
	hands: ["touch", "slice", "hold"],
	slide: ["touch"],
	steer: ["touch", "hold"],
	hop: ["touch"],
	body: ["touch", "march"],
}

/** True when some mix of `values`, each as often as needed, adds up to `target`. */
export function reaches(target: number, values: readonly number[]): boolean {
	const scale = 1000
	const goal = Math.round(target * scale)
	const steps = values.map((v) => Math.round(v * scale)).filter((v) => v > 0)
	const seen = new Set<number>([0])
	const queue = [0]
	for (let at = queue.pop(); at !== undefined; at = queue.pop())
		for (const step of steps) {
			const next = at + step
			if (next === goal) return true
			if (next < goal && !seen.has(next)) {
				seen.add(next)
				queue.push(next)
			}
		}
	return false
}

const NEEDS_OF: ReadonlySet<NumberRule> = new Set([
	"multiples-of",
	"factors-of",
	"more-than",
	"less-than",
	"makes",
])

const isPrime = (n: number) => {
	if (n < 2) return false
	for (let d = 2; d * d <= n; d++) if (n % d === 0) return false
	return true
}
/** Whether a number follows a rule. "makes" asks for a partner, so it isn't one number's to follow. */
export function followsRule(rule: NumberRule, n: number, of = 1): boolean {
	switch (rule) {
		case "multiples-of":
			return n > 0 && n % of === 0
		case "factors-of":
			return n > 0 && of % n === 0
		case "even":
			return n % 2 === 0
		case "odd":
			return n % 2 === 1
		case "prime":
			return isPrime(n)
		case "more-than":
			return n > of
		case "less-than":
			return n < of
		case "makes":
			return false
	}
}

const range = (min: number, max: number) =>
	Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i)

/** What doesn't fit together in a game that has the right shape, in words an agent can act on. */
export function problemsWith(spec: PlaySpec): string[] {
	const out: string[] = []
	const path = spec.things?.path
	if (path !== undefined && !PATHS_FOR[spec.you].includes(path))
		out.push(
			`with you "${spec.you}" the path can be ${PATHS_FOR[spec.you].join(", ")}, not "${path}"`,
		)
	if (spec.do !== undefined && !DOES_FOR[spec.you].includes(spec.do))
		out.push(`with you "${spec.you}" do can be ${DOES_FOR[spec.you].join(", ")}, not "${spec.do}"`)
	const { ask } = spec
	if (ask.from === "numbers") {
		if (ask.min >= ask.max) out.push("ask: min must be less than max")
		if (NEEDS_OF.has(ask.rule) && ask.of === undefined)
			out.push(`ask: the rule "${ask.rule}" needs "of", such as 6`)
		else if (ask.rule === "makes") {
			if ((ask.of ?? 0) < 2) out.push('ask: "makes" needs an "of" of 2 or more')
		} else {
			const all = range(ask.min, ask.max)
			const fits = all.filter((n) => followsRule(ask.rule, n, ask.of))
			if (fits.length === 0) out.push("ask: no number from min to max follows the rule")
			if (fits.length === all.length) out.push("ask: every number from min to max follows the rule")
		}
	}
	if (
		ask.from === "facts" &&
		(ask.op === "÷" || ask.op === "×") &&
		ask.table === undefined &&
		ask.upTo < 4
	)
		out.push("ask: give a table, or an upTo of 4 or more")
	if (ask.from === "mine")
		ask.rounds.forEach((round, i) => {
			const no = (what: string) => out.push(`round ${i + 1}: ${what}`)
			if (round.aim === "pick" && round.answer >= round.choices.length)
				no(
					`answer ${round.answer} isn't one of its ${round.choices.length} choices (the first is 0)`,
				)
			if (round.aim === "sort") {
				if (round.items.some((item) => item.bin >= round.bins.length))
					no(`an item's bin isn't one of its ${round.bins.length} bins (the first is 0)`)
			}
			if (round.aim === "make" && !reaches(round.target, round.values))
				no(`no mix of ${round.values.join(", ")} adds up to ${round.target}`)
			if (round.aim === "do" && round.move !== undefined && spec.you !== "body")
				no('a move only counts when you is "body"')
			else if (
				round.aim === "do" &&
				spec.do === "march" &&
				round.move !== undefined &&
				round.move !== "march"
			)
				no('with do "march" every step counts, so leave move out')
		})
	return out
}

export interface PlayStyle {
	id: string
	name: string
	/** What the child does, in a few words. */
	about: string
	spec: Omit<PlaySpec, "ask">
}

/** Ready mixes. Each plays any lesson's questions; an agent can take one and change any part. */
export const PLAY_STYLES: readonly PlayStyle[] = [
	{
		id: "pop",
		name: "Bubble pop",
		about: "Pop the right bubble.",
		spec: { kind: "play", title: "Bubble pop", you: "hands", look: { on: "bubble", place: "sea" } },
	},
	{
		id: "slice",
		name: "Sky slice",
		about: "Swipe through the right one as it flies up.",
		spec: {
			kind: "play",
			title: "Sky slice",
			you: "hands",
			do: "slice",
			things: { path: "arc" },
			look: { on: "ball", place: "sky" },
		},
	},
	{
		id: "catch",
		name: "Catch it",
		about: "Step side to side to catch the right one.",
		spec: {
			kind: "play",
			title: "Catch it",
			you: "slide",
			look: { hero: "bear", on: "balloon", place: "meadow" },
		},
	},
	{
		id: "fly",
		name: "Star flight",
		about: "Fly to the right star.",
		spec: {
			kind: "play",
			title: "Star flight",
			you: "steer",
			look: { hero: "rocket", on: "star", place: "space" },
		},
	},
	{
		id: "hop",
		name: "Hop to it",
		about: "Jump for the right one as it passes.",
		spec: {
			kind: "play",
			title: "Hop to it",
			you: "hop",
			look: { hero: "rabbit", on: "cloud", place: "meadow" },
		},
	},
	{
		id: "moves",
		name: "Move to answer",
		about: "Jump, step or reach up to answer.",
		spec: {
			kind: "play",
			title: "Move to answer",
			you: "body",
			look: { on: "card", place: "paper" },
		},
	},
	{
		id: "hold",
		name: "Freeze and find",
		about: "Find the right one and hold still on it.",
		spec: {
			kind: "play",
			title: "Freeze and find",
			you: "hands",
			do: "hold",
			things: { path: "still" },
			look: { on: "card", place: "snow" },
		},
	},
	{
		id: "peek",
		name: "Peek and pat",
		about: "Pat the right one when it comes near.",
		spec: {
			kind: "play",
			title: "Peek and pat",
			you: "hands",
			things: { path: "come" },
			look: { on: "ball", place: "meadow" },
		},
	},
	{
		id: "orbit",
		name: "Round and round",
		about: "Catch the right one as it goes around.",
		spec: {
			kind: "play",
			title: "Round and round",
			you: "hands",
			things: { path: "orbit" },
			look: { on: "ball", place: "night" },
		},
	},
	{
		id: "march",
		name: "March and freeze",
		about: "March along, and freeze on the right one.",
		spec: {
			kind: "play",
			title: "March and freeze",
			you: "body",
			do: "march",
			look: { on: "card", place: "snow" },
		},
	},
]

/** What an agent needs to know to put a game together: every block, and what each choice does. */
export const PLAY_BLOCKS = {
	about:
		'A moving game, played by touch, mouse, keys or the camera. {"kind":"play"} with the blocks below. Any "you" goes with any aim. Start from a style and change what you like.',
	you: {
		hands: "reach out and get things with a hand or a finger",
		slide: "the hero goes left and right under things that fall or rise",
		steer: "the hero goes anywhere",
		hop: "the hero runs, and jumps for things that pass overhead",
		body: "answer with a whole move: step left or right, jump, squat, hands up, clap; or march and freeze",
	},
	do: {
		touch: "touch it (the default)",
		slice: "swipe through it fast (hands only)",
		hold: "stay on it for a moment (hands and steer)",
		march:
			'march on the spot while they come by one at a time, and freeze to get the one that\'s there (body only). In a "do" every step counts one, so it suits skip-counting',
	},
	things: {
		path: PATHS_FOR,
		atOnce: "2 to 8 on screen together",
		speed: SPEEDS,
		size: SIZES,
	},
	ask: {
		lesson: 'the lesson\'s own questions: {"from":"lesson"}',
		skill:
			'fresh questions of a practice game kind: {"from":"skill","skill":{"kind":"add","within":10}}',
		facts: 'number facts: {"from":"facts","op":"×","table":6,"upTo":10}',
		numbers: `every number that follows a rule: {"from":"numbers","rule":"multiples-of","of":6,"min":1,"max":60}. Rules: ${NUMBER_RULES.join(", ")}. "makes" asks for pairs that add up to "of"`,
		mine: "your own questions: rounds, each with an aim",
	},
	aims: {
		pick: { say: "Which is 3/4?", choices: [{ text: "3/4" }, { text: "1/4" }], answer: 0 },
		every: { say: "Get every mammal.", fits: [{ picture: "dog" }], others: [{ picture: "fish" }] },
		order: { say: "Smallest first.", items: [{ numeral: 2 }, { numeral: 5 }, { numeral: 9 }] },
		sort: {
			say: "Land or sea?",
			bins: [{ text: "land" }, { text: "sea" }],
			items: [
				{ picture: "dog", bin: 0 },
				{ picture: "fish", bin: 1 },
			],
		},
		make: { say: "Make 12.", target: 12, values: [2, 3, 5] },
		do: { say: "Jump and count by fives.", times: 6, from: 5, by: 5, move: "jump" },
	},
	moves: MOVES,
	look: {
		hero: 'any picture key, "my:rex" included',
		on: HOLDERS,
		place: PLACES,
		decor: "up to 6 picture keys behind the game",
		burst: "a picture key that flies out when one is right",
	},
	styles: PLAY_STYLES,
} as const
