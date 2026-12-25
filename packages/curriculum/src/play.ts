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
import type { LessonSpec, LevelId } from "./types"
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
export const AIMS = [
	"pick",
	"every",
	"order",
	"sort",
	"make",
	"do",
	"race",
	"place",
	"weigh",
	"solve",
	"pattern",
] as const
/** Where a "place" question is answered. */
export const PLAY_ON = ["line", "clock", "angle", "grid", "area"] as const
/** What a lesson's own questions can be turned into. */
export const FORMS = ["line", "weigh", "order", "sort"] as const
export const POINT_RULES = [
	"plot",
	"corner",
	"flip",
	"slide",
	"turn",
	"scale",
	"slope",
	"line",
	"meet",
] as const
export const TURN_RULES = [
	"hours",
	"half-hours",
	"minutes",
	"angle",
	"corner",
	"straight",
	"triangle",
] as const
export const BUILD_RULES = ["rows", "area", "perimeter", "scale"] as const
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
export type PlayOn = (typeof PLAY_ON)[number]
export type Form = (typeof FORMS)[number]
export type PointRule = (typeof POINT_RULES)[number]
export type TurnRule = (typeof TURN_RULES)[number]
export type BuildRule = (typeof BUILD_RULES)[number]

/** The marks of a number line, a dial or one side of a grid. */
export interface PlayScale {
	min: number
	max: number
	/** From one mark to the next (default 1). */
	step?: number
	/** A number is written at every so many marks (default 1). */
	label?: number
	/** Every number is a whole count of these parts: with 8, 4 is 1/2. */
	parts?: number
	/** Written before and after each number: "$", " cm". */
	before?: string
	after?: string
}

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
	 * them are counts of eighths: 4 is shown as 1/2. With `base` 10 they are powers of ten, which are
	 * multiplied: 4 is shown as 10⁴. Values below zero can be among them.
	 */
	| {
			aim: "make"
			say: string
			target: number
			values: number[]
			fewest?: boolean
			parts?: number
			base?: number
	  }
	/**
	 * Take turns to add one of the values to the same number, starting at `start` (default 0): whoever lands
	 * on the target gets there first. A grown-up is the other player, or the game itself is.
	 */
	| {
			aim: "race"
			say: string
			start?: number
			target: number
			values: number[]
			parts?: number
			base?: number
	  }
	/**
	 * Go to a place and say "here": on a number line, a clock, an angle, a grid of points, or by building a
	 * rectangle ("area": how many across, how many up). `at` has every place that is right: [x] or [x, y].
	 */
	| {
			aim: "place"
			say: string
			show?: Visual
			on: PlayOn
			x: PlayScale
			y?: PlayScale
			at: number[][]
			marks?: number[][]
			/** Whether the marker says where it is (default true). Not when finding that is the question. */
			tells?: boolean
			/** On a clock: turn the long hand, with this the hour. Without it the short hand is turned. */
			hour?: number
	  }
	/** Build the answer from weights, and then weigh it: how much it should be is never shown. */
	| { aim: "weigh"; say: string; show?: Visual; target: number; values: number[]; parts?: number }
	/** ax + b = cx + d: do the same to both sides until x is alone, in as few steps as can be. */
	| { aim: "solve"; say: string; a: number; b: number; c?: number; d: number }
	/** Keep a pattern of moves going: `unit` is the part that repeats. */
	| { aim: "pattern"; say: string; unit: Move[]; times: number }
	/** Do it `times` times, counting out loud from `from` (default: one step) by `by` (default 1). */
	| { aim: "do"; say: string; times: number; from?: number; by?: number; move?: Move }

export type Ask =
	/** The questions of the lesson the game is in, or of `lesson`. */
	| {
			from: "lesson"
			lesson?: string
			/** Every question answered this way: on a number line, by weighing, in order, or sorted. */
			as?: Form
	  }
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
			base?: number
	  }
	/** Races to `to` by turns, from `start` or a little past it. */
	| {
			from: "race"
			values: number[]
			to: number
			start?: number
			parts?: number
			base?: number
	  }
	/** Points to go to on a grid as far as `size`, with those `below` zero or not; several rules take turns. */
	| { from: "points"; rules: PointRule[]; size: number; below?: boolean }
	/** A clock or an angle to turn to. `step` is from one mark to the next: minutes or degrees. */
	| { from: "turns"; rules: TurnRule[]; step?: number }
	/** Rectangles to build, up to `upTo` along a side. */
	| { from: "builds"; rules: BuildRule[]; upTo: number }
	/** Equations to solve: 1, 2 or 3 steps, with x on both sides from 3. */
	| { from: "equations"; steps: number }
	/** Patterns of moves to keep going. `long` is the most that repeat. */
	| { from: "patterns"; long: number }
	/** One move so many times, up to `upTo`. */
	| { from: "moves"; upTo: number }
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

/** An amount that can go down: anything but nothing. */
const change = Schema.Finite.check(
	Schema.makeFilter((n: number) =>
		n !== 0 && Math.abs(n) <= 1000 ? undefined : "must be a number from -1000 to 1000, not 0",
	),
)
const PlayScaleSchema = Schema.Struct({
	min: within(-100_000, 100_000, false),
	max: within(-100_000, 1_000_000, false),
	step: opt(within(0.001, 100_000, false)),
	label: opt(within(1, 60)),
	parts: opt(within(2, 100)),
	before: opt(words(3)),
	after: opt(words(24)),
})
const place = some(Schema.Finite, 1, 2)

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
		target: change,
		values: some(change, 1, 8),
		fewest: opt(Schema.Boolean),
		parts: opt(within(2, 100)),
		base: opt(within(2, 10)),
	}),
	Schema.Struct({
		aim: Schema.Literal("race"),
		say,
		start: opt(within(-1000, 1000, false)),
		target: within(-1000, 1000, false),
		values: some(within(0.001, 1000, false), 2, 4),
		parts: opt(within(2, 100)),
		base: opt(within(2, 10)),
	}),
	Schema.Struct({
		aim: Schema.Literal("place"),
		say,
		show: opt(VisualSchema),
		on: Schema.Literals(PLAY_ON),
		x: PlayScaleSchema,
		y: opt(PlayScaleSchema),
		at: some(place, 1, 60),
		marks: opt(some(place, 1, 6)),
		tells: opt(Schema.Boolean),
		hour: opt(within(1, 12)),
	}),
	Schema.Struct({
		aim: Schema.Literal("weigh"),
		say,
		show: opt(VisualSchema),
		target: within(0.001, 1000, false),
		values: some(within(0.001, 1000, false), 1, 4),
		parts: opt(within(2, 100)),
	}),
	Schema.Struct({
		aim: Schema.Literal("solve"),
		say,
		a: within(-30, 30),
		b: within(-60, 60),
		c: opt(within(-30, 30)),
		d: within(-60, 60),
	}),
	Schema.Struct({
		aim: Schema.Literal("pattern"),
		say,
		unit: some(Schema.Literals(MOVES), 2, 6),
		times: within(2, 20),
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
	Schema.Struct({
		from: Schema.Literal("lesson"),
		lesson: opt(Schema.String),
		as: opt(Schema.Literals(FORMS)),
	}),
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
		values: some(change, 1, 6),
		upTo: within(1, 1000, false),
		unit: opt(words(12)),
		fewest: opt(Schema.Boolean),
		parts: opt(within(2, 100)),
		base: opt(within(2, 10)),
	}),
	Schema.Struct({
		from: Schema.Literal("race"),
		values: some(within(0.001, 1000, false), 2, 4),
		to: within(-1000, 1000, false),
		start: opt(within(-1000, 1000, false)),
		parts: opt(within(2, 100)),
		base: opt(within(2, 10)),
	}),
	Schema.Struct({
		from: Schema.Literal("points"),
		rules: some(Schema.Literals(POINT_RULES), 1, POINT_RULES.length),
		size: within(4, 12),
		below: opt(Schema.Boolean),
	}),
	Schema.Struct({
		from: Schema.Literal("turns"),
		rules: some(Schema.Literals(TURN_RULES), 1, TURN_RULES.length),
		step: opt(within(1, 45)),
	}),
	Schema.Struct({
		from: Schema.Literal("builds"),
		rules: some(Schema.Literals(BUILD_RULES), 1, BUILD_RULES.length),
		upTo: within(3, 12),
	}),
	Schema.Struct({ from: Schema.Literal("equations"), steps: within(1, 3) }),
	Schema.Struct({ from: Schema.Literal("patterns"), long: within(2, 4) }),
	Schema.Struct({ from: Schema.Literal("moves"), upTo: within(2, 20) }),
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
/** Where each `you` can go to a place: a grid needs somebody who goes up and down too. */
export const PLACES_FOR: Readonly<Record<You, readonly PlayOn[]>> = {
	hands: PLAY_ON,
	slide: ["line", "clock", "angle"],
	steer: PLAY_ON,
	hop: ["line", "clock", "angle"],
	body: PLAY_ON,
}
/** A march only goes on, so it stays on a line. */
export const placesFor = (spec: Pick<PlaySpec, "you" | "do">): readonly PlayOn[] =>
	spec.do === "march" ? PLACES_FOR.hop : PLACES_FOR[spec.you]

/** What can be done to a thing for each `you`; the first is what it does when none is given. */
export const DOES_FOR: Readonly<Record<You, readonly Do[]>> = {
	hands: ["touch", "slice", "hold"],
	slide: ["touch"],
	steer: ["touch", "hold"],
	hop: ["touch"],
	body: ["touch", "march"],
}

const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b))

/** True when some mix of `values`, each as often as needed, adds up to `target`. */
export function reaches(target: number, values: readonly number[]): boolean {
	const scale = 1000
	const goal = Math.round(target * scale)
	const steps = values.map((v) => Math.round(v * scale)).filter((v) => v !== 0)
	// up and down, any number that the smallest steps go into can be reached
	if (steps.some((v) => v < 0)) return goal % steps.map(Math.abs).reduce(divisor) === 0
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

/** The most marks a scale can have, or a finger can't tell one from the next. */
const MOST_MARKS = 72

type PlaceRound = Extract<PlayRound, { aim: "place" }>
/** What is wrong with a question about a place. */
function placeProblems(round: PlaceRound, places: readonly PlayOn[]): string[] {
	const out: string[] = []
	const flat = round.on === "grid" || round.on === "area"
	if (!places.includes(round.on))
		out.push(`this game can go to a place on ${places.join(", ")}, not "${round.on}"`)
	if (flat !== (round.y !== undefined))
		out.push(flat ? `"${round.on}" needs a y scale too` : `"${round.on}" has only an x scale`)
	if (round.at.some((spot) => spot.length !== (flat ? 2 : 1)))
		out.push(`each place in "at" is ${flat ? "[x, y]" : "[x]"}`)
	const scales = [round.x, ...(round.y ? [round.y] : [])]
	scales.forEach((scale, axis) => {
		const steps = (scale.max - scale.min) / (scale.step ?? 1)
		const on = (value: number) => {
			const i = (value - scale.min) / (scale.step ?? 1)
			return value >= scale.min && value <= scale.max && Math.abs(i - Math.round(i)) < 1e-6
		}
		if (steps < 2 || steps > MOST_MARKS || Math.abs(steps - Math.round(steps)) > 1e-6)
			out.push(`a scale needs 2 to ${MOST_MARKS} whole steps from min to max`)
		else if (round.at.some((spot) => spot[axis] !== undefined && !on(spot[axis])))
			out.push('every place in "at" must be on a mark')
	})
	return out
}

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
	if (ask.from === "sums" && Math.min(...ask.values.map(Math.abs)) * 2 > ask.upTo)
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
	if (ask.from === "points" && !placesFor(spec).includes("grid"))
		out.push('ask: points need you "hands", "steer" or "body", and no march')
	if (ask.from === "builds" && !placesFor(spec).includes("area"))
		out.push('ask: builds need you "hands", "steer" or "body", and no march')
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
			if (round.aim === "place") placeProblems(round, placesFor(spec)).forEach(no)
			if (round.aim === "weigh") {
				if (!reaches(round.target, round.values))
					no(`no mix of ${round.values.join(", ")} adds up to ${round.target}`)
				partProblems(round.parts, [...round.values, round.target]).forEach(no)
			}
			if (round.aim === "solve") {
				const x = (round.d - round.b) / (round.a - (round.c ?? 0))
				if (!Number.isInteger(x)) no("x has to come out as one whole number")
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
	/** Only for lessons of these levels, or that say this in their title or objective. */
	levels?: readonly LevelId[]
	says?: RegExp
	spec: PlaySpec
}

const skillGame = (
	id: string,
	name: string,
	about: string,
	codes: readonly string[],
	spec: Omit<PlaySpec, "kind" | "title">,
	only: Pick<SkillGame, "levels" | "says"> = {},
): SkillGame => ({ id, name, about, codes, ...only, spec: { kind: "play", title: name, ...spec } })

const named = (names: string) => names.split(" ").map((picture): Visual => ({ picture }))
/** Everything in the first list goes to the first place, and everything in the second to the other. */
const twoHomes = (
	say: string,
	homes: readonly [Visual, Visual],
	first: readonly Visual[],
	second: readonly Visual[],
): PlayRound => ({
	aim: "sort",
	say,
	bins: [...homes],
	items: [first, second].flatMap((all, bin) => all.map((each) => ({ ...each, bin }))),
})
const tokens = (names: string) => names.split(" ").map((token): Visual => ({ token }))
const shapes = (names: string) => names.split(" ").map((shape): Visual => ({ shape }))

const COLOR_HOMES: PlayRound[] = [
	["red", "blue"],
	["yellow", "green"],
	["blue", "yellow"],
	["green", "red"],
].map(([a, b], i) => {
	const [p, q] = [
		["circle", "star"],
		["heart", "square"],
		["star", "heart"],
		["square", "circle"],
	][i]!
	return twoHomes(
		`Take the ${a} ones to ${a}. Take the ${b} ones to ${b}.`,
		[{ token: `circle-${a}` }, { token: `circle-${b}` }],
		tokens(`${p}-${a} ${q}-${a}`),
		tokens(`${p}-${b} ${q}-${b}`),
	)
})
const every = (say: string, fits: Visual[], others: Visual[]): PlayRound => ({
	aim: "every",
	say,
	fits,
	others,
})
const CIRCLES: PlayRound[] = [
	every("Get every circle!", tokens("circle-red circle-blue"), named("banana")),
	every("Get every circle!", tokens("circle-green circle-yellow"), tokens("star-yellow heart-red")),
	every("Get everything round!", named("ball clock cookie"), named("book")),
	every("Get every circle!", tokens("circle-blue circle-red circle-yellow"), tokens("star-blue")),
	every("Get everything round!", named("coin orange"), named("banana door")),
]
const SQUARES: PlayRound[] = [
	every("Get every square!", tokens("square-red square-blue"), tokens("circle-red")),
	every(
		"Get every square!",
		tokens("square-yellow square-green"),
		tokens("circle-blue circle-green"),
	),
	every(
		"Now get every circle!",
		tokens("circle-yellow circle-red"),
		tokens("square-red square-blue"),
	),
	every(
		"Get every square!",
		tokens("square-blue square-yellow square-red"),
		tokens("circle-yellow"),
	),
	every("Get every square!", tokens("square-green square-red"), tokens("circle-red circle-green")),
]
const turned = (...by: number[]) => by.map((rotate): Visual => ({ shape: "triangle", rotate }))
const TRIANGLES: PlayRound[] = [
	every("Get every triangle!", turned(0, 0), shapes("circle")),
	every("Get every triangle! Some are tipped over.", turned(0, 180), shapes("circle square")),
	every("Get every triangle!", turned(30, 0), shapes("square circle")),
	every("Get every triangle! Some are tipped over.", turned(0, 90, 200), shapes("circle")),
	every("Get every triangle!", turned(180, 20), shapes("square square")),
]
const SHAPE_HOMES: PlayRound[] = [
	twoHomes(
		"Circles with circles. Squares with squares.",
		[{ shape: "circle" }, { shape: "square" }],
		tokens("circle-red circle-blue"),
		tokens("square-red square-blue"),
	),
	twoHomes(
		"Triangles with triangles. Circles with circles.",
		[{ shape: "triangle" }, { shape: "circle" }],
		turned(0, 180),
		tokens("circle-green circle-yellow"),
	),
	twoHomes(
		"Squares with squares. Triangles with triangles.",
		[{ shape: "square" }, { shape: "triangle" }],
		tokens("square-yellow square-green"),
		turned(0, 30),
	),
	{
		aim: "sort",
		say: "Take each shape to its own kind.",
		bins: shapes("circle square triangle"),
		items: [
			{ token: "circle-blue", bin: 0 },
			{ token: "square-red", bin: 1 },
			{ shape: "triangle", rotate: 180, bin: 2 },
		],
	},
]
const sizes = (big: string, little: string) =>
	twoHomes(
		"Big things go to the elephant. Little things go to the mouse.",
		[{ picture: "elephant" }, { picture: "mouse" }],
		named(big),
		named(little),
	)
const BIG_LITTLE: PlayRound[] = [
	sizes("bus house", "ladybug key"),
	sizes("tree whale", "bee strawberry"),
	sizes("train giraffe", "ant coin"),
	sizes("truck volcano", "snail nut"),
]
const weights = (heavy: string, light: string) =>
	twoHomes(
		"Heavy things go to the rock. Light things go to the feather.",
		[{ picture: "rock" }, { picture: "feather" }],
		named(heavy),
		named(light),
	)
const HEAVY_LIGHT: PlayRound[] = [
	weights("elephant car", "leaf balloon"),
	weights("bus bear", "butterfly sock"),
	weights("truck cow", "snowflake bee"),
	weights("train horse", "flower envelope"),
]
const groups = (picture: string, ...sizes: number[]): PlayRound => ({
	aim: "order",
	say:
		sizes.length === 2
			? "Get the one with fewer first. Then the one with more!"
			: "Get the one with the fewest first. Then more. Then the most!",
	items: sizes.map((dots) => ({ picture, ...(dots > 1 && { dots }) })),
})
const ONE_MORE_EACH: PlayRound[] = [
	groups("apple", 1, 3),
	groups("duck", 1, 2, 4),
	groups("cookie", 1, 3, 5),
	groups("fish", 1, 2, 3),
]
const inOrder = (from: number, to: number): PlayRound => ({
	aim: "order",
	say: from === 1 ? "Start at 1. Get the numbers in order!" : `Start at ${from}. What comes next?`,
	items: Array.from({ length: to - from + 1 }, (_, i) => ({ numeral: from + i })),
})
const NUMBER_ORDER: PlayRound[] = [inOrder(1, 2), inOrder(1, 3), inOrder(2, 3), inOrder(1, 3)]

/**
 * Games for one skill, whose questions are new each time; only those for Pre-K 3 have their own few. Like the styles they are only mixes of the
 * blocks: a new one is a new line here.
 */
export const SKILL_GAMES: readonly SkillGame[] = [
	skillGame(
		"body-pattern",
		"Pattern party",
		"Do the moves, and keep the pattern going.",
		["MP7"],
		{ you: "body", ask: { from: "patterns", long: 2 }, look: { place: "meadow" } },
		{ levels: ["k1"], says: /\b(patterns?|repeats?)\b/i },
	),
	skillGame(
		"body-pattern-2",
		"Pattern party",
		"Do the moves, and keep the pattern going.",
		["MP7"],
		{ you: "body", ask: { from: "patterns", long: 3 }, look: { place: "meadow" } },
		{ levels: ["k2", "k3"], says: /\b(patterns?|repeats?)\b/i },
	),
	skillGame(
		"move-count",
		"Do it so many times",
		"Clap, jump or squat just as many times as the number.",
		["K.CC.B.4", "K.CC.B.5"],
		{ you: "body", ask: { from: "moves", upTo: 5 }, look: { place: "meadow" } },
		{ levels: ["k1"] },
	),
	skillGame(
		"move-count-10",
		"Do it so many times",
		"Clap, jump or squat just as many times as the number.",
		["K.CC.B.4", "K.CC.B.5"],
		{ you: "body", ask: { from: "moves", upTo: 10 }, look: { place: "meadow" } },
		{ levels: ["k2", "k3"] },
	),
	skillGame(
		"color-homes",
		"Color homes",
		"Take each color home.",
		["K.MD.B.3"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "mine", rounds: COLOR_HOMES },
			rounds: COLOR_HOMES.length,
			look: { on: "card", place: "meadow" },
		},
		{ levels: ["k1"], says: /\b(colou?r|sorts objects)\b/i },
	),
	skillGame(
		"circle-pop",
		"Get the circles",
		"Get every circle, and leave the rest.",
		["K.G.A.2"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "mine", rounds: CIRCLES },
			look: { on: "none", place: "sky" },
		},
		{ levels: ["k1"], says: /\bnames circles\b/i },
	),
	skillGame(
		"square-pop",
		"Get the squares",
		"Get every square, and leave the circles.",
		["K.G.A.2"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "mine", rounds: SQUARES },
			look: { on: "none", place: "sea" },
		},
		{ levels: ["k1"], says: /\bnames squares\b/i },
	),
	skillGame(
		"triangle-pop",
		"Get the triangles",
		"Get every triangle, whichever way it is turned.",
		["K.G.A.2"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "mine", rounds: TRIANGLES },
			look: { on: "none", place: "sky" },
		},
		{ levels: ["k1"], says: /\bnames triangles\b/i },
	),
	skillGame(
		"shape-homes",
		"Shape homes",
		"Take each shape to where it belongs.",
		["K.G.A.2"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "mine", rounds: SHAPE_HOMES },
			rounds: SHAPE_HOMES.length,
			look: { on: "card", place: "meadow" },
		},
		{ levels: ["k1"], says: /\bcircles, squares and triangles\b/i },
	),
	skillGame(
		"big-little",
		"Elephant or mouse?",
		"Big things go to the elephant, and little ones to the mouse.",
		["K.MD.A.1", "K.MD.A.2"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "mine", rounds: BIG_LITTLE },
			rounds: BIG_LITTLE.length,
			look: { on: "card", place: "meadow" },
		},
		{ levels: ["k1"], says: /\bbigger\b/i },
	),
	skillGame(
		"heavy-light",
		"Heavy or light?",
		"Heavy things go to the rock, and light ones to the feather.",
		["K.MD.A.1", "K.MD.A.2"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "mine", rounds: HEAVY_LIGHT },
			rounds: HEAVY_LIGHT.length,
			look: { on: "card", place: "meadow" },
		},
		{ levels: ["k1"], says: /\bheavier\b/i },
	),
	skillGame(
		"one-more-each",
		"One more each time",
		"Start with the fewest, then get one more each time.",
		["K.CC.C.6"],
		{
			you: "steer",
			things: { path: "still" },
			ask: { from: "mine", rounds: ONE_MORE_EACH },
			rounds: ONE_MORE_EACH.length,
			look: { hero: "bee", on: "cloud", place: "sky" },
		},
		{ levels: ["k1"], says: /\b(more|same)\b/i },
	),
	skillGame(
		"number-order",
		"One, two, three",
		"Get the numbers in order.",
		["K.CC.A.3"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "mine", rounds: NUMBER_ORDER },
			rounds: NUMBER_ORDER.length,
			look: { on: "balloon", place: "meadow" },
		},
		{ levels: ["k1"], says: /\bnumerals\b/i },
	),
	skillGame("clock-hours", "Turn the clock", "Turn the short hand to the time.", ["1.MD.B.3"], {
		you: "hands",
		ask: { from: "turns", rules: ["half-hours"] },
		look: { place: "sky" },
	}),
	skillGame("clock-minutes", "Turn the clock", "Turn the long hand to the time.", ["2.MD.C.7"], {
		you: "steer",
		ask: { from: "turns", rules: ["minutes"], step: 5 },
		look: { hero: "owl", place: "sky" },
	}),
	skillGame(
		"clock-to-the-minute",
		"Turn the clock",
		"Turn the long hand to the exact minute.",
		["3.MD.A.1"],
		{ you: "hands", ask: { from: "turns", rules: ["minutes"], step: 1 }, look: { place: "sky" } },
	),
	skillGame(
		"build-rows",
		"Build it in rows",
		"Build the rows, one square at a time.",
		["2.OA.C.4", "2.G.A.2", "3.OA.A.1"],
		{ you: "hands", ask: { from: "builds", rules: ["rows"], upTo: 6 }, look: { place: "meadow" } },
	),
	skillGame(
		"build-area",
		"Rectangle builder",
		"Build a rectangle with just that area.",
		["3.MD.C.5", "3.MD.C.6", "3.MD.C.7", "4.OA.B.4"],
		{ you: "hands", ask: { from: "builds", rules: ["area"], upTo: 10 }, look: { place: "meadow" } },
	),
	skillGame(
		"build-around",
		"Fence builder",
		"Build a rectangle with just that perimeter or area.",
		["3.MD.D.8", "4.MD.A.3"],
		{
			you: "steer",
			ask: { from: "builds", rules: ["perimeter", "area"], upTo: 10 },
			look: { hero: "robot", place: "meadow" },
		},
	),
	skillGame(
		"open-angle",
		"Open the angle",
		"Open your arm to the angle.",
		["4.MD.C.5", "4.MD.C.6"],
		{ you: "hands", ask: { from: "turns", rules: ["angle"], step: 5 }, look: { place: "night" } },
	),
	skillGame(
		"other-angle",
		"The other angle",
		"One angle is given. Make the one that goes with it.",
		["4.MD.C.7", "7.G.B.5"],
		{
			you: "steer",
			ask: { from: "turns", rules: ["corner", "straight"], step: 5 },
			look: { hero: "rocket", place: "night" },
		},
	),
	skillGame(
		"third-angle",
		"The third angle",
		"Two angles of a triangle are given. Make the third.",
		["8.G.A.5"],
		{
			you: "hands",
			ask: { from: "turns", rules: ["triangle"], step: 5 },
			look: { place: "night" },
		},
	),
	skillGame("point-flight", "Point flight", "Fly to the point.", ["5.G.A.1", "5.G.A.2"], {
		you: "steer",
		ask: { from: "points", rules: ["plot"], size: 8 },
		look: { hero: "rocket", place: "space" },
	}),
	skillGame(
		"point-flight-4",
		"Four-way flight",
		"Fly to points on both sides of zero.",
		["6.NS.C.6.b", "6.NS.C.6.c", "6.NS.C.8", "6.G.A.3"],
		{
			you: "steer",
			ask: { from: "points", rules: ["plot", "corner", "flip"], size: 5, below: true },
			rounds: 6,
			look: { hero: "rocket", place: "space" },
		},
	),
	skillGame(
		"move-point",
		"Flip, slide and turn",
		"Work out where the point lands, and go there.",
		["8.G.A.1", "8.G.A.2", "8.G.A.3"],
		{
			you: "hands",
			ask: { from: "points", rules: ["flip", "slide", "turn"], size: 5, below: true },
			rounds: 6,
			look: { place: "paper" },
		},
	),
	skillGame(
		"dilate-point",
		"Bigger and smaller",
		"Work out where a dilation takes the point, and go there.",
		["8.G.A.3", "8.G.A.4"],
		{
			you: "steer",
			ask: { from: "points", rules: ["scale"], size: 8, below: true },
			look: { hero: "rocket", place: "space" },
		},
	),
	skillGame(
		"slope-flight",
		"Slope flight",
		"Follow the slope to another point on the line.",
		["8.EE.B.5", "8.EE.B.6", "8.F.B.4"],
		{
			you: "steer",
			ask: { from: "points", rules: ["slope"], size: 6, below: true },
			look: { hero: "airplane", place: "sky" },
		},
	),
	skillGame(
		"on-the-line",
		"On the line",
		"Go to any point the equation is true for.",
		["8.F.A.1", "8.F.A.3", "8.EE.C.8.a"],
		{
			you: "hands",
			ask: { from: "points", rules: ["line"], size: 6, below: true },
			look: { place: "night" },
		},
	),
	skillGame(
		"where-lines-meet",
		"Where they meet",
		"Go to the one point that is on both lines.",
		["8.EE.C.8"],
		{
			you: "steer",
			ask: { from: "points", rules: ["meet"], size: 6, below: true },
			look: { hero: "rocket", place: "space" },
		},
	),
	skillGame(
		"scale-copy",
		"Scale copy",
		"Build the same rectangle, bigger or smaller.",
		["7.G.A.1"],
		{ you: "hands", ask: { from: "builds", rules: ["scale"], upTo: 12 }, look: { place: "paper" } },
	),
	skillGame("solve-1", "Get x alone", "Do the same to both sides until x is alone.", ["6.EE.B.7"], {
		you: "hands",
		things: { path: "still" },
		ask: { from: "equations", steps: 1 },
		look: { on: "card", place: "paper" },
	}),
	skillGame(
		"solve-2",
		"Fewest steps",
		"Solve the equation in as few steps as you can.",
		["7.EE.B.4.a"],
		{
			you: "steer",
			ask: { from: "equations", steps: 2 },
			look: { hero: "robot", on: "star", place: "space" },
		},
	),
	skillGame(
		"solve-3",
		"Fewest steps",
		"x is on both sides. Solve it in as few steps as you can.",
		["8.EE.C.7"],
		{ you: "hands", ask: { from: "equations", steps: 3 }, look: { on: "ball", place: "night" } },
	),
	skillGame(
		"signed-sums",
		"Up and down",
		"Make the number from ups and downs, with as few as you can.",
		["6.NS.C.5", "7.NS.A.1"],
		{
			you: "steer",
			ask: { from: "sums", values: [7, 4, -3, -10], upTo: 20, fewest: true },
			look: { hero: "whale", on: "bubble", place: "sea" },
		},
	),
	skillGame(
		"power-sums",
		"Power build",
		"Multiply powers of two to make the number, with as few as you can.",
		["8.EE.A.1"],
		{
			you: "hands",
			ask: { from: "sums", values: [1, 4, 6], upTo: 20, fewest: true, base: 2 },
			look: { on: "ball", place: "space" },
		},
	),
	skillGame(
		"race-past-zero",
		"The long climb",
		"Start far below zero and take turns to add. Who lands on 10?",
		["7.NS.A.1", "7.NS.A.3"],
		{
			you: "steer",
			ask: { from: "race", values: [1, 3, 4], to: 10, start: -18 },
			rounds: 3,
			look: { hero: "whale", on: "bubble", place: "sea" },
		},
	),
	skillGame(
		"race-powers",
		"Race of powers",
		"Take turns to multiply by a power of ten. Who lands on 10¹²?",
		["8.EE.A.1", "8.EE.A.3", "8.EE.A.4"],
		{
			you: "hands",
			things: { path: "still" },
			ask: { from: "race", values: [1, 3, 4], to: 12, start: -12, base: 10 },
			rounds: 3,
			look: { on: "star", place: "space" },
		},
	),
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
		["6.NS.C.5", "6.NS.C.6"],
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
			look: { hero: "airplane", on: "cloud", place: "sky" },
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

/**
 * For any math lesson with enough questions that have a number for an answer, or short ones to work out
 * several of: the lesson's own questions and new ones like them, with nothing to pick from.
 */
export const MATH_GAMES: readonly Omit<SkillGame, "codes">[] = [
	{
		id: "line-run",
		name: "Number line run",
		about: "Run along the number line to the answer.",
		spec: {
			kind: "play",
			title: "Number line run",
			you: "slide",
			ask: { from: "lesson", as: "line" },
			look: { hero: "fox", place: "meadow" },
		},
	},
	{
		id: "weigh",
		name: "Weigh it",
		about: "Build the answer from weights, then see if it balances.",
		spec: {
			kind: "play",
			title: "Weigh it",
			you: "hands",
			things: { path: "still" },
			ask: { from: "lesson", as: "weigh" },
			look: { on: "ball", place: "paper" },
		},
	},
	{
		id: "line-up",
		name: "Work it out, line it up",
		about: "Work each one out, and get them in order.",
		spec: {
			kind: "play",
			title: "Work it out, line it up",
			you: "hands",
			ask: { from: "lesson", as: "order" },
			rounds: 4,
			look: { on: "bubble", place: "sea" },
		},
	},
	{
		id: "line-jump",
		name: "Jump on the answer",
		about: "Jump when the runner on the number line is at the answer.",
		spec: {
			kind: "play",
			title: "Jump on the answer",
			you: "hop",
			ask: { from: "lesson", as: "line" },
			look: { hero: "frog", place: "meadow" },
		},
	},
	{
		id: "run-sort",
		name: "Run and sort",
		about: "Run each one to the side it belongs on.",
		spec: {
			kind: "play",
			title: "Run and sort",
			you: "slide",
			ask: { from: "lesson", as: "sort" },
			rounds: 3,
			look: { hero: "robot", on: "card", place: "sky" },
		},
	},
	{
		id: "line-reach",
		name: "Point to it",
		about: "Point to the answer on the number line.",
		spec: {
			kind: "play",
			title: "Point to it",
			you: "hands",
			ask: { from: "lesson", as: "line" },
			look: { place: "night" },
		},
	},
	{
		id: "cargo",
		name: "Load the scale",
		about: "Fly to weights to build the answer, then weigh it.",
		spec: {
			kind: "play",
			title: "Load the scale",
			you: "steer",
			ask: { from: "lesson", as: "weigh" },
			look: { hero: "airplane", on: "cloud", place: "sky" },
		},
	},
	{
		id: "line-march",
		name: "March to the answer",
		about: "March along the number line, and freeze on the answer.",
		spec: {
			kind: "play",
			title: "March to the answer",
			you: "body",
			do: "march",
			ask: { from: "lesson", as: "line" },
			look: { place: "snow" },
		},
	},
	{
		id: "fly-in-order",
		name: "Fly in order",
		about: "Work each one out, and fly from the smallest to the biggest.",
		spec: {
			kind: "play",
			title: "Fly in order",
			you: "steer",
			ask: { from: "lesson", as: "order" },
			rounds: 4,
			look: { hero: "rocket", on: "star", place: "space" },
		},
	},
	{
		id: "carry-sort",
		name: "Carry and sort",
		about: "Carry each one to where it belongs.",
		spec: {
			kind: "play",
			title: "Carry and sort",
			you: "hands",
			ask: { from: "lesson", as: "sort" },
			rounds: 3,
			look: { on: "card", place: "meadow" },
		},
	},
]

/**
 * For any lesson of reading, writing, science, history or the world that has something to sort or to put in
 * order: its own first, a word to spell among them, and then those of the lessons before it.
 */
export const PUT_GAMES: readonly Omit<SkillGame, "codes">[] = [
	{
		id: "sort-cards",
		name: "Sort the cards",
		about: "Carry each card to where it belongs.",
		spec: {
			kind: "play",
			title: "Sort the cards",
			you: "hands",
			things: { path: "still" },
			ask: { from: "lesson", as: "sort" },
			rounds: 3,
			look: { on: "card", place: "meadow" },
		},
	},
	{
		id: "order-cards",
		name: "First, next, last",
		about: "Get them in the right order.",
		spec: {
			kind: "play",
			title: "First, next, last",
			you: "hands",
			things: { path: "still" },
			ask: { from: "lesson", as: "order" },
			rounds: 4,
			look: { on: "card", place: "sea" },
		},
	},
	{
		id: "sort-moves",
		name: "Move and sort",
		about: "Step, jump or squat to say where each one goes.",
		spec: {
			kind: "play",
			title: "Move and sort",
			you: "body",
			ask: { from: "lesson", as: "sort" },
			rounds: 3,
			look: { place: "meadow" },
		},
	},
	{
		id: "order-flight",
		name: "Fly the right way round",
		about: "Fly from the first to the last.",
		spec: {
			kind: "play",
			title: "Fly the right way round",
			you: "steer",
			things: { path: "still" },
			ask: { from: "lesson", as: "order" },
			rounds: 4,
			look: { hero: "owl", on: "card", place: "sky" },
		},
	},
	{
		id: "sort-run",
		name: "Run it home",
		about: "Run each one to the place it belongs.",
		spec: {
			kind: "play",
			title: "Run it home",
			you: "slide",
			ask: { from: "lesson", as: "sort" },
			rounds: 3,
			look: { hero: "fox", on: "card", place: "night" },
		},
	},
	{
		id: "order-jump",
		name: "Jump in order",
		about: "Jump for each one when its turn comes.",
		spec: {
			kind: "play",
			title: "Jump in order",
			you: "hop",
			ask: { from: "lesson", as: "order" },
			rounds: 4,
			look: { hero: "frog", on: "balloon", place: "meadow" },
		},
	},
	{
		id: "sort-freeze",
		name: "Freeze and sort",
		about: "March along, and freeze on the place each one goes.",
		spec: {
			kind: "play",
			title: "Freeze and sort",
			you: "body",
			do: "march",
			ask: { from: "lesson", as: "sort" },
			rounds: 3,
			look: { on: "card", place: "snow" },
		},
	},
	{
		id: "sort-flight",
		name: "Special delivery",
		about: "Pick each one up and fly it to its place.",
		spec: {
			kind: "play",
			title: "Special delivery",
			you: "steer",
			things: { path: "still" },
			ask: { from: "lesson", as: "sort" },
			rounds: 3,
			look: { hero: "airplane", on: "card", place: "sky" },
		},
	},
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
		lesson:
			'the lesson\'s own questions: {"from":"lesson"}. For math, "as":"line" has them answered on a number line, "weigh" by building the answer from weights, "order" by putting several in order of their answers, "sort" by sorting them. For any other lesson, "order" asks only what it has to put in order, words to spell among them, and "sort" what it has to sort',
		skill:
			'fresh questions of a practice game kind: {"from":"skill","skill":{"kind":"add","within":10}}',
		facts: 'number facts: {"from":"facts","op":"×","table":6,"upTo":10}',
		numbers: `every number that follows a rule: {"from":"numbers","rule":"multiples-of","of":6,"min":1,"max":60}. Rules: ${NUMBER_RULES.join(", ")}. "makes" asks for pairs that add up to "of". "ofs":[12,18,24] in place of "of" takes a new one each time. Add "sort":true to carry each number to its place instead`,
		sums: 'numbers that add up to a new total each time: {"from":"sums","values":[1,5,10,25],"upTo":99,"unit":"cents"}. "fewest":true asks for as few as can be, and says how few that was. "parts":8 makes every number a count of eighths, shown as fractions, and "base":10 makes them powers of ten, to multiply',
		race: 'taking turns to add to one number, against a grown-up or the game itself: {"from":"race","values":[1,2,3],"to":21,"start":0}. A new start each time, always one that can be won',
		points: `go to points on a grid: {"from":"points","rules":["plot"],"size":6,"below":true}. Rules: ${POINT_RULES.join(", ")}`,
		turns: `turn a clock or an angle: {"from":"turns","rules":["minutes"],"step":5}. Rules: ${TURN_RULES.join(", ")}`,
		builds: `build rectangles: {"from":"builds","rules":["area"],"upTo":10}. Rules: ${BUILD_RULES.join(", ")}`,
		equations:
			'solve by doing the same to both sides, in as few steps as can be: {"from":"equations","steps":2}',
		patterns: 'keep a pattern of moves going: {"from":"patterns","long":3}',
		moves: 'one move so many times: {"from":"moves","upTo":5}',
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
		place: { say: "Stand on 7 + 5.", on: "line", x: { min: 0, max: 20, label: 5 }, at: [[12]] },
		weigh: { say: "What is 7 times 4?", target: 28, values: [1, 5, 10] },
		solve: { say: "Get x alone.", a: 3, b: 4, d: 19 },
		pattern: { say: "Clap, jump. Keep it going!", unit: ["clap", "jump"], times: 6 },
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
