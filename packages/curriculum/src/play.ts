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
export const AIMS = ["pick", "every", "order", "sort", "make", "do", "race"] as const
export const NUMBER_RULES = [
	"multiples-of",
	"factors-of",
	"even",
	"odd",
	"prime",
	"square",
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
	/**
	 * Get numbers that add up to exactly the target, in as few as can be with `fewest`. With `parts` 8 all of
	 * them are counts of eighths: 4 is shown as 1/2.
	 */
	| { aim: "make"; say: string; target: number; values: number[]; fewest?: boolean; parts?: number }
	/**
	 * Take turns to add one of the values to the same number, starting at `start` (default 0): whoever lands
	 * on the target gets there first. A grown-up is the other player, or the game itself is.
	 */
	| { aim: "race"; say: string; start?: number; target: number; values: number[]; parts?: number }
	/** Do it `times` times, counting out loud from `from` (default: one step) by `by` (default 1). */
	| { aim: "do"; say: string; times: number; from?: number; by?: number; move?: Move }

export type Ask =
	/** The questions of the lesson the game is in, or of `lesson`. */
	| { from: "lesson"; lesson?: string }
	/** Fresh questions of one of the practice game kinds, such as rhyme or count. */
	| { from: "skill"; skill: LessonSpec }
	/** Fresh number facts: one table (`table` 6: 6 × 1 up to 6 × `upTo`), or answers up to `upTo`. */
	| { from: "facts"; op: "+" | "-" | "×" | "÷"; upTo: number; table?: number }
	/** Numbers from `min` to `max` and a rule: get every one that follows it, or `sort` those that do from the rest. */
	| {
			from: "numbers"
			rule: NumberRule
			of?: number
			/** Several to take turns as `of`, a new one each time. */
			ofs?: number[]
			min: number
			max: number
			sort?: boolean
	  }
	/** Get numbers of these values that add up to a total, a new one each time and never more than `upTo`. */
	| {
			from: "sums"
			values: number[]
			upTo: number
			unit?: string
			fewest?: boolean
			parts?: number
	  }
	/** Races to `to` by turns, from `start` or a little past it. */
	| { from: "race"; values: number[]; to: number; start?: number; parts?: number }
	/** Count on by one of these steps, `times` times, never past `upTo`: a jump, a step or a pop each. */
	| { from: "count"; by: number[]; upTo: number; times?: number }
	/** Numbers from `min` to `max`, `step` apart, to get from the smallest up (or `down` from the biggest). */
	| { from: "line-up"; min: number; max: number; step?: number; many?: number; down?: boolean }
	/** The words taught so far in the lesson's unit, each found by its meaning. */
	| { from: "words"; lesson?: string }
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
		fewest: opt(Schema.Boolean),
		parts: opt(within(2, 100)),
	}),
	Schema.Struct({
		aim: Schema.Literal("race"),
		say,
		start: opt(within(-1000, 1000, false)),
		target: within(-1000, 1000, false),
		values: some(within(0.001, 1000, false), 2, 4),
		parts: opt(within(2, 100)),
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
		ofs: opt(some(within(1, 200), 2, 10)),
		min: within(0, 200),
		max: within(1, 200),
		sort: opt(Schema.Boolean),
	}),
	Schema.Struct({
		from: Schema.Literal("sums"),
		values: some(within(0.001, 1000, false), 1, 6),
		upTo: within(1, 1000, false),
		unit: opt(words(12)),
		fewest: opt(Schema.Boolean),
		parts: opt(within(2, 100)),
	}),
	Schema.Struct({
		from: Schema.Literal("race"),
		values: some(within(0.001, 1000, false), 2, 4),
		to: within(-1000, 1000, false),
		start: opt(within(-1000, 1000, false)),
		parts: opt(within(2, 100)),
	}),
	Schema.Struct({
		from: Schema.Literal("count"),
		by: some(within(1, 100), 1, 6),
		upTo: within(5, 1000),
		times: opt(within(2, 12)),
	}),
	Schema.Struct({
		from: Schema.Literal("line-up"),
		min: within(-1000, 1000, false),
		max: within(-1000, 1000, false),
		step: opt(within(0.001, 100, false)),
		many: opt(within(2, 7)),
		down: opt(Schema.Boolean),
	}),
	Schema.Struct({ from: Schema.Literal("words"), lesson: opt(Schema.String) }),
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
		case "square":
			return n > 0 && Number.isInteger(Math.sqrt(n))
		case "more-than":
			return n > of
		case "less-than":
			return n < of
		case "makes":
			return false
	}
}

/** How many numbers are lined up when a game doesn't say. */
export const LINE_UP = 5

const range = (min: number, max: number) =>
	Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i)

/** The most turns a race may need: more is a chore. */
const LONGEST_RACE = 60

/** What is wrong with a race: from anywhere on the way there must be a number that fits. */
function raceProblems(start: number, target: number, values: readonly number[]): string[] {
	const units = (value: number) => Math.round(value * 1000)
	const small = Math.min(...values.map(units))
	const far = units(target) - units(start)
	if ([...values.map(units), far].some((value) => value % small !== 0))
		return ["the smallest value has to go evenly into the others and into the way to go"]
	if (far < 2 * Math.max(...values.map(units)))
		return ["there must be room for two of the biggest value"]
	return far / small > LONGEST_RACE
		? [`it can be at most ${LONGEST_RACE} of the smallest value long`]
		: []
}
/** Fractions are counted in whole parts. */
const partProblems = (parts: number | undefined, values: readonly number[]): string[] =>
	parts !== undefined && values.some((value) => !Number.isInteger(value))
		? ['with "parts", every number is a whole count of them: with parts 8, 4 is 1/2']
		: []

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
		const ofs = ask.ofs ?? [ask.of]
		if (NEEDS_OF.has(ask.rule) && ofs.includes(undefined))
			out.push(`ask: the rule "${ask.rule}" needs "of", such as 6`)
		else if (ask.rule === "makes") {
			if (ofs.some((of) => (of ?? 0) < 2)) out.push('ask: "makes" needs an "of" of 2 or more')
			if (ask.sort) out.push('ask: "makes" can\'t be sorted')
		} else {
			const all = range(ask.min, ask.max)
			const fits = ofs.map((of) => all.filter((n) => followsRule(ask.rule, n, of)).length)
			if (fits.includes(0)) out.push("ask: no number from min to max follows the rule")
			if (fits.includes(all.length)) out.push("ask: every number from min to max follows the rule")
		}
	}
	if (
		ask.from === "facts" &&
		(ask.op === "÷" || ask.op === "×") &&
		ask.table === undefined &&
		ask.upTo < 4
	)
		out.push("ask: give a table, or an upTo of 4 or more")
	if (ask.from === "sums" && Math.min(...ask.values) * 2 > ask.upTo)
		out.push("ask: upTo must leave room for two of the smallest value")
	if (ask.from === "sums")
		out.push(...partProblems(ask.parts, [...ask.values, ask.upTo]).map((it) => `ask: ${it}`))
	if (ask.from === "race")
		out.push(
			...[
				...raceProblems(ask.start ?? 0, ask.to, ask.values),
				...partProblems(ask.parts, [...ask.values, ask.to, ask.start ?? 0]),
			].map((it) => `ask: ${it}`),
		)
	if (ask.from === "count" && Math.max(...ask.by) * 2 > ask.upTo)
		out.push("ask: upTo must leave room for two of the biggest step")
	if (ask.from === "line-up") {
		const many = ask.many ?? LINE_UP
		if ((ask.max - ask.min) / (ask.step ?? 1) < many - 1)
			out.push(`ask: there aren't ${many} different numbers from min to max`)
	}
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
			if (round.aim === "make")
				partProblems(round.parts, [...round.values, round.target]).forEach(no)
			if (round.aim === "race") {
				raceProblems(round.start ?? 0, round.target, round.values).forEach(no)
				partProblems(round.parts, [...round.values, round.target, round.start ?? 0]).forEach(no)
			}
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

export interface SkillGame extends Omit<PlayStyle, "spec"> {
	/** The Common Core codes it practices: a lesson with one of them, or a part of one, offers it. */
	codes: readonly string[]
	spec: PlaySpec
}

const skillGame = (
	id: string,
	name: string,
	about: string,
	codes: readonly string[],
	spec: Omit<PlaySpec, "kind" | "title">,
): SkillGame => ({ id, name, about, codes, spec: { kind: "play", title: name, ...spec } })

/**
 * Games for one skill, whose questions are new each time. Like the styles they are only mixes of the
 * blocks: a new one is a new line here.
 */
export const SKILL_GAMES: readonly SkillGame[] = [
	skillGame(
		"count-march",
		"Counting march",
		"March and count, one step for each number.",
		["K.CC.A.1", "K.CC.A.2", "1.NBT.A.1"],
		{
			you: "body",
			do: "march",
			ask: { from: "count", by: [1, 10], upTo: 100, times: 10 },
			rounds: 3,
			look: { place: "meadow" },
		},
	),
	skillGame(
		"skip-hop",
		"Skip-count hop",
		"Jump for each number as you skip-count.",
		["2.NBT.A.2"],
		{
			you: "hop",
			ask: { from: "count", by: [5, 10, 100], upTo: 1000, times: 8 },
			rounds: 3,
			look: { hero: "frog", on: "cloud", place: "meadow" },
		},
	),
	skillGame(
		"table-hop",
		"Table hop",
		"Jump along a times table, one after another.",
		["3.OA.A.1", "3.OA.C.7", "3.OA.D.9"],
		{
			you: "hop",
			ask: { from: "count", by: [3, 4, 6, 7, 8, 9], upTo: 90, times: 8 },
			rounds: 3,
			look: { hero: "rabbit", on: "star", place: "night" },
		},
	),
	skillGame(
		"ten-pairs",
		"Partners of ten",
		"Fly to the number that makes ten.",
		["K.OA.A.4", "1.OA.C.6"],
		{
			you: "steer",
			ask: { from: "numbers", rule: "makes", of: 10, min: 0, max: 10 },
			look: { hero: "butterfly", on: "cloud", place: "sky" },
		},
	),
	skillGame(
		"add-up",
		"Add it up",
		"Pop numbers until they add up to the total.",
		["K.OA.A.2", "K.OA.A.3", "1.OA.A.2"],
		{
			you: "hands",
			things: { path: "rise", speed: "slow" },
			ask: { from: "sums", values: [1, 2, 3, 4, 5], upTo: 10 },
			look: { on: "balloon", place: "sky" },
		},
	),
	skillGame(
		"tens-ones",
		"Tens and ones",
		"Catch tens and ones to build the number.",
		["1.NBT.B.2"],
		{
			you: "slide",
			ask: { from: "sums", values: [1, 10], upTo: 60, fewest: true },
			look: { hero: "bear", on: "ball", place: "meadow" },
		},
	),
	skillGame(
		"hundreds",
		"Hundreds, tens and ones",
		"Fly to hundreds, tens and ones to build the number.",
		["2.NBT.A.1"],
		{
			you: "steer",
			ask: { from: "sums", values: [1, 10, 100], upTo: 500, fewest: true },
			look: { hero: "rocket", on: "star", place: "space" },
		},
	),
	skillGame("coins", "Coin grab", "Grab the fewest coins that add up to the price.", ["2.MD.C.8"], {
		you: "hands",
		ask: { from: "sums", values: [1, 5, 10, 25], upTo: 99, unit: "cents", fewest: true },
		look: { on: "ball", place: "paper" },
	}),
	skillGame(
		"decimal-sums",
		"Decimal build",
		"Catch decimals that add up to the total.",
		["5.NBT.B.7", "6.NS.B.3"],
		{
			you: "slide",
			ask: { from: "sums", values: [0.1, 0.25, 0.5, 0.05], upTo: 2, fewest: true },
			look: { hero: "robot", on: "ball", place: "night" },
		},
	),
	skillGame(
		"smart-sums",
		"Smart sums",
		"Make the number with as few as you can.",
		["3.NBT.A.2", "3.OA.D.8", "4.OA.A.3"],
		{
			you: "steer",
			ask: { from: "sums", values: [1, 7, 10], upTo: 45, fewest: true },
			look: { hero: "robot", on: "star", place: "space" },
		},
	),
	skillGame(
		"fraction-build",
		"Fraction build",
		"Make the number from fractions, with as few as you can.",
		["5.NF.A.1", "5.NF.A.2"],
		{
			you: "hands",
			ask: { from: "sums", values: [1, 2, 3, 4, 6], upTo: 24, fewest: true, parts: 12 },
			look: { on: "card", place: "paper" },
		},
	),
	skillGame(
		"race-21",
		"Race to 21",
		"Take turns to add 1, 2 or 3. Who lands on 21?",
		["1.OA.C.5", "1.OA.C.6", "2.OA.B.2"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "race", values: [1, 2, 3], to: 21 },
			rounds: 3,
			look: { on: "star", place: "space" },
		},
	),
	skillGame(
		"race-100",
		"Race to 100",
		"Take turns to add 5, 10 or 20. Who lands on 100?",
		["2.NBT.B.5", "3.NBT.A.2"],
		{
			you: "steer",
			ask: { from: "race", values: [5, 10, 20], to: 100 },
			rounds: 3,
			look: { hero: "rocket", on: "star", place: "space" },
		},
	),
	skillGame(
		"race-fractions",
		"Fraction race",
		"Take turns to add a sixth, a third or a half. Who lands on 3?",
		["4.NF.B.3", "5.NF.A.1"],
		{
			you: "body",
			ask: { from: "race", values: [1, 2, 3], to: 18, parts: 6 },
			rounds: 3,
			look: { place: "night" },
		},
	),
	skillGame(
		"race-decimals",
		"Decimal race",
		"Take turns to add decimals. Who lands on 5?",
		["4.NF.C.6", "5.NBT.B.7", "6.NS.B.3"],
		{
			you: "hands",
			do: "hold",
			things: { path: "still" },
			ask: { from: "race", values: [0.25, 0.5, 0.75], to: 5 },
			rounds: 3,
			look: { on: "ball", place: "night" },
		},
	),
	skillGame(
		"race-zero",
		"Race past zero",
		"Start below zero and take turns to add. Who lands on 6?",
		["6.NS.C.5", "6.NS.C.6", "7.NS.A.1"],
		{
			you: "steer",
			ask: { from: "race", values: [1, 2, 3], to: 6, start: -12 },
			rounds: 3,
			look: { hero: "penguin", on: "cloud", place: "snow" },
		},
	),
	skillGame(
		"fact-slice",
		"Fact slice",
		"Slice the answer to an adding fact.",
		["1.OA.C.6", "2.OA.B.2"],
		{
			you: "hands",
			do: "slice",
			things: { path: "arc" },
			ask: { from: "facts", op: "+", upTo: 20 },
			rounds: 8,
			look: { on: "ball", place: "sky" },
		},
	),
	skillGame(
		"take-pop",
		"Take-away pop",
		"Pop the answer to a taking-away fact.",
		["1.OA.B.4", "1.OA.C.6", "2.OA.B.2"],
		{
			you: "hands",
			ask: { from: "facts", op: "-", upTo: 20 },
			rounds: 8,
			look: { on: "bubble", place: "sea" },
		},
	),
	skillGame(
		"times-catch",
		"Times catch",
		"Catch the answer to a times fact.",
		["3.OA.A.4", "3.OA.C.7"],
		{
			you: "slide",
			ask: { from: "facts", op: "×", upTo: 100 },
			rounds: 8,
			look: { hero: "fox", on: "balloon", place: "meadow" },
		},
	),
	skillGame(
		"share-flight",
		"Division flight",
		"Fly to the answer to a dividing fact.",
		["3.OA.A.2", "3.OA.B.6", "3.OA.C.7"],
		{
			you: "steer",
			ask: { from: "facts", op: "÷", upTo: 100 },
			rounds: 8,
			look: { hero: "plane", on: "cloud", place: "sky" },
		},
	),
	skillGame("odd-even", "Odd or even", "Carry each number to odd or even.", ["2.OA.C.3"], {
		you: "hands",
		ask: { from: "numbers", rule: "even", min: 1, max: 20, sort: true },
		rounds: 3,
		look: { on: "card", place: "meadow" },
	}),
	skillGame(
		"line-up-99",
		"Number line-up",
		"Pop the numbers from smallest to biggest.",
		["1.NBT.B.3"],
		{
			you: "hands",
			ask: { from: "line-up", min: 1, max: 99, many: 4 },
			look: { on: "bubble", place: "sea" },
		},
	),
	skillGame(
		"line-up-999",
		"Big number line-up",
		"Fly to the numbers from smallest to biggest.",
		["2.NBT.A.4"],
		{
			you: "steer",
			ask: { from: "line-up", min: 100, max: 999, many: 4 },
			look: { hero: "rocket", on: "star", place: "space" },
		},
	),
	skillGame(
		"line-up-decimals",
		"Decimal line-up",
		"Put the decimals in order, smallest first.",
		["4.NF.C.7", "5.NBT.A.3"],
		{
			you: "hands",
			things: { path: "orbit" },
			ask: { from: "line-up", min: 0, max: 1, step: 0.05, many: 4 },
			look: { on: "ball", place: "night" },
		},
	),
	skillGame(
		"line-up-integers",
		"Below zero line-up",
		"Put numbers on both sides of zero in order.",
		["6.NS.C.5", "6.NS.C.6", "6.NS.C.7"],
		{
			you: "steer",
			ask: { from: "line-up", min: -12, max: 12, many: 5 },
			look: { hero: "penguin", on: "cloud", place: "snow" },
		},
	),
	skillGame("primes", "Prime or not", "Do the move that says if it is prime.", ["4.OA.B.4"], {
		you: "body",
		ask: { from: "numbers", rule: "prime", min: 2, max: 30, sort: true },
		rounds: 3,
		look: { place: "paper" },
	}),
	skillGame(
		"factors",
		"Factor hunt",
		"Slice every factor of the number.",
		["4.OA.B.4", "6.NS.B.4"],
		{
			you: "hands",
			do: "slice",
			things: { path: "arc" },
			ask: {
				from: "numbers",
				rule: "factors-of",
				ofs: [12, 18, 20, 24, 28, 30, 36],
				min: 1,
				max: 36,
			},
			rounds: 3,
			look: { on: "ball", place: "sky" },
		},
	),
	skillGame(
		"squares",
		"Perfect squares",
		"Fly to every perfect square.",
		["8.EE.A.2", "8.NS.A.2"],
		{
			you: "steer",
			ask: { from: "numbers", rule: "square", min: 1, max: 150 },
			rounds: 3,
			look: { hero: "rocket", on: "star", place: "space" },
		},
	),
]

/** For any lesson whose unit teaches words with meanings, for children who read them themselves. */
export const WORD_GAMES: readonly Omit<SkillGame, "codes">[] = [
	{
		id: "word-flight",
		name: "Word flight",
		about: "Hear a meaning, and fly to its word.",
		spec: {
			kind: "play",
			title: "Word flight",
			you: "steer",
			ask: { from: "words" },
			rounds: 6,
			look: { hero: "owl", on: "cloud", place: "night" },
		},
	},
	{
		id: "word-freeze",
		name: "Word freeze",
		about: "March past the words, and freeze on the one that fits the meaning.",
		spec: {
			kind: "play",
			title: "Word freeze",
			you: "body",
			do: "march",
			ask: { from: "words" },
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
		numbers: `every number that follows a rule: {"from":"numbers","rule":"multiples-of","of":6,"min":1,"max":60}. Rules: ${NUMBER_RULES.join(", ")}. "makes" asks for pairs that add up to "of". "ofs":[12,18,24] in place of "of" takes a new one each time. Add "sort":true to carry each number to its place instead`,
		sums: 'numbers that add up to a new total each time: {"from":"sums","values":[1,5,10,25],"upTo":99,"unit":"cents"}. "fewest":true asks for as few as can be, and says how few that was. "parts":8 makes every number a count of eighths, shown as fractions',
		race: 'taking turns to add to one number, against a grown-up or the game itself: {"from":"race","values":[1,2,3],"to":21,"start":0}. A new start each time, always one that can be won',
		count: 'counting on by one of these steps: {"from":"count","by":[2,5],"upTo":100,"times":10}',
		"line-up":
			'numbers to get in order: {"from":"line-up","min":-10,"max":10,"many":5}. "step" can be 0.5, and "down":true starts from the biggest',
		words: 'the words the unit has taught so far, by their meanings: {"from":"words"}',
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
		race: { say: "Race to 21! Add 1, 2 or 3.", target: 21, values: [1, 2, 3] },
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
