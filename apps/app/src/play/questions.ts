/**
 * The questions of a moving game, ready for the engine: where a spec's `ask` says they come from,
 * turned into rounds whose things each have a picture and a name. Pure and seeded, so a game can be
 * played again the same.
 */
import {
	fairClue,
	followsRule,
	freshFor,
	freshSet,
	isRight,
	LINE_UP,
	placesFor,
	nearlyRight,
	type CourseLesson,
	type Form,
	type LevelId,
	type Move,
	type PlayRound,
	type FreshProblem,
	type Holder,
	type PlaySpec,
	type UnitWord,
	type Visual as CourseVisual,
} from "@playhouse/curriculum"
import { standaloneScreen, standsAlone } from "../course/alone"
import type { GameSpec } from "../engine/gradegames"
import { cycle, makeRng, nearNumbers, randInt, shuffle, type Rng } from "../engine/rng"
import { generateRounds } from "../engine/rounds"
import { amount, either, fewest, goodMove } from "./adding"
import type { Board } from "./board"
import { inForm, onLine, weighed } from "./forms"
import { fewAtOnce, longestIn, placeByPlace, spelled } from "./puts"
import { stepsLeft, type Equation } from "./solving"
import { builds, equations, moves, patterns, points, turns } from "./places"
import type { Pace, Visual } from "../engine/types"
import { choicesToRead, namesToSay, spokenLine } from "../islands/player/rules"
import { captionOf, COLORS, SHAPES, visualLabel } from "../islands/shared/Pic"

/** One thing to get: what is drawn, and what it is called. */
export interface Item {
	readonly visual: Visual
	readonly label: string
}

export type Question = Prompt & {
	/** The earlier lesson that supplied this question when the current one ran short. */
	readonly borrowed?: { readonly skill: string; readonly standard: string | null } | undefined
}

type Prompt =
	| {
			readonly aim: "pick"
			readonly say: string
			/** What the voice says, when that is more than what is written: an equation in words. */
			readonly aloud?: string | undefined
			/** Answered by ear, from pictures: the voice says each one's name. */
			readonly byEar?: boolean | undefined
			readonly show?: Visual | undefined
			readonly choices: readonly Item[]
			readonly answer: number
	  }
	| {
			readonly aim: "every"
			readonly say: string
			readonly fits: readonly Item[]
			readonly others: readonly Item[]
	  }
	| {
			readonly aim: "order"
			readonly say: string
			/** A word to spell is heard, and shown as its picture. */
			readonly aloud?: string | undefined
			readonly show?: Visual | undefined
			readonly items: readonly Item[]
	  }
	| {
			readonly aim: "sort"
			readonly say: string
			readonly bins: readonly Item[]
			readonly items: readonly (Item & { readonly bin: number })[]
	  }
	| {
			readonly aim: "make"
			readonly say: string
			readonly target: number
			readonly values: readonly number[]
			/** The fewest that make it, when that is what to go for. */
			readonly fewest?: number | undefined
			/** The numbers are counts of these parts: with 8, 4 is 1/2. */
			readonly parts?: number | undefined
			/** They are powers of this, which are multiplied: with 10, 4 is 10⁴. */
			readonly base?: number | undefined
	  }
	| (Board & {
			readonly aim: "place"
			readonly say: string
			readonly aloud?: string | undefined
			readonly show?: Visual | undefined
	  })
	| {
			readonly aim: "weigh"
			readonly say: string
			readonly aloud?: string | undefined
			readonly show?: Visual | undefined
			readonly target: number
			readonly values: readonly number[]
			readonly parts?: number | undefined
	  }
	| (Equation & {
			readonly aim: "solve"
			readonly say: string
			readonly fewest: number
	  })
	| {
			readonly aim: "pattern"
			readonly say: string
			readonly unit: readonly Move[]
			readonly times: number
	  }
	| {
			readonly aim: "race"
			readonly say: string
			readonly start: number
			readonly target: number
			readonly values: readonly number[]
			readonly parts?: number | undefined
			readonly base?: number | undefined
	  }
	| {
			readonly aim: "do"
			readonly say: string
			readonly times: number
			readonly from: number
			readonly by: number
			readonly move: Move
			/** What the things to touch look like, when they aren't the numbers themselves. */
			readonly thing?: Visual | undefined
	  }

export type Pick = Extract<Question, { aim: "pick" }>

export interface AskContext {
	readonly seed: number
	readonly pace: Pace
	/** The lesson a spec asks from. */
	readonly lesson: (id: string) => CourseLesson | undefined
	/** The practice games made for a lesson (course/practice.ts): what is asked when its screens don't suit. */
	readonly games: (lesson: CourseLesson) => readonly GameSpec[]
	/** The words with meanings taught by the end of a lesson, its own first. */
	readonly words: (lesson: CourseLesson) => readonly UnitWord[]
	/** The lessons of its subject before one, those of its unit first. */
	readonly before: (lesson: CourseLesson) => readonly CourseLesson[]
	/** Rounds for what a young child's lesson teaches that no practice game asks (course/small.ts). */
	readonly small: (lesson: CourseLesson) => readonly PlayRound[]
}

/** The words of a thing that is only words, or null when it has a picture. */
export function wordsOf(visual: Visual): string | null {
	if (visual.t === "text") return visual.text
	if (visual.t !== "course") return null
	const { v } = visual
	// words that say more than their picture are what the child has to choose by
	const words = captionOf(v)
	if (words !== undefined) return words
	if (v.picture || v.dots !== undefined || v.shape || v.token || v.model) return null
	return String(v.letter ?? v.numeral ?? v.text ?? "") || null
}

/** The room for words in each, as shares of its radius: a star has points, and a rim takes some. */
const ROOM: Readonly<Record<Holder, readonly [across: number, down: number]>> = {
	bubble: [1.45, 1.45],
	balloon: [1.45, 1.45],
	none: [1.45, 1.45],
	card: [1.32, 1.35],
	cloud: [1.32, 1.3],
	ball: [1.18, 1.18],
	star: [1.06, 0.95],
}
/** About how wide some letters are, of their height. */
const widthOf = (words: string): number =>
	Array.from(words).reduce(
		(sum, c) =>
			sum +
			(/[mwMW%]/.test(c)
				? 0.98
				: /[iljtfrI.,:;'!|()]/.test(c)
					? 0.42
					: c === " " || c === "\u00a0"
						? 0.3
						: 0.66),
		0,
	)
const LINE = 1.08

/**
 * Words with a sum in them, as they may break: "8 + 8" stays on one line, and a longer one breaks
 * before a sign, never after it, so "663 − 447" is written as it is worked out on paper.
 */
export function kept(words: string): string {
	const signed = words.replace(/ ([+−×÷=<>]) (?=\S)/g, " $1\u00a0")
	return signed.length <= 7 && signed !== words ? signed.replaceAll(" ", "\u00a0") : signed
}
/** The parts of some words that stay together on a line. */
const partsOf = (words: string): readonly string[] =>
	kept(words)
		.split(/[ \n\t]+/)
		.filter((part) => part !== "")

/** How wide some words are, of their height, on one line, on two and on three: as even as they break. */
function widthOn(words: string, lines: number): number {
	const each = partsOf(words).map(widthOf)
	const linesAt = (room: number) => {
		let [count, used] = [1, 0]
		for (const width of each) {
			const more = used === 0 ? width : used + 0.3 + width
			if (more <= room) used = more
			else [count, used] = [count + 1, width]
		}
		return count
	}
	let room = Math.max(...each)
	while (linesAt(room) > lines) room += 0.2
	return room
}
/** The biggest size at which every one of some names fits a box that is `wide` by `high`, on up to three lines. */
export const nameSize = (names: readonly string[], wide: number, high: number): number =>
	Math.min(
		...names.map((name) =>
			Math.max(
				...[1, 2, 3].map((lines) => Math.min(high / (lines * LINE), wide / widthOn(name, lines))),
			),
		),
	)

/**
 * The size of the answers on the cards of a whole-body game, as CSS: every one fits the room its card
 * has for it, `--wide` by `--high`, on up to four lines.
 */
export function cardSize(names: readonly string[]): string {
	const each = names.map((name) => {
		const fits = [1, 2, 3, 4].map(
			(lines) =>
				`min(var(--high) / ${(lines * LINE).toFixed(2)}, var(--wide) / ${widthOn(name, lines).toFixed(2)})`,
		)
		return `max(${fits.join(", ")})`
	})
	return `max(15px, min(${["4rem", ...each].join(", ")}))`
}

/** How big words can be drawn in a thing, as a share of its radius: as big as all of them fit. */
export function wordSize(words: string, on: Holder = "bubble"): number {
	const [across, down] = ROOM[on]
	const each = partsOf(words).map(widthOf)
	const fits = (size: number) => {
		let lines = 1
		let used = 0
		for (const width of each) {
			if (width * size > across) return false
			const more = used === 0 ? width : used + 0.3 + width
			if (more * size <= across) used = more
			else [lines, used] = [lines + 1, width]
		}
		return lines * LINE * size <= down
	}
	let size = 0.95
	while (size > 0.12 && !fits(size)) size -= 0.01
	return size
}

/** The longest name that still reads on something that moves. */
export const LONGEST = 34
export const ROUNDS_PER_GAME = 5

/** A coloured shape by its name as it is said: "red circle" for the token circle-red. */
function nameOf(v: CourseVisual): string {
	const label = visualLabel(v)
	const words = label.split(" ")
	return v.token !== undefined &&
		words.length === 2 &&
		SHAPES.has(words[0]!) &&
		COLORS.has(words[1]!)
		? `${words[1]} ${words[0]}`
		: label
}
/** "a red circle", "an oval": a shape in a sentence takes an article. Anything else is as it was. */
export function inSentence(label: string): string {
	const words = label.split(" ")
	const shape = COLORS.has(words[0]!) ? words.slice(1) : words
	if (!SHAPES.has(shape.join("-"))) return label
	return `${/^[aeiou]/.test(label) ? "an" : "a"} ${label}`
}

const item = (v: CourseVisual): Item => ({ visual: { t: "course", v }, label: nameOf(v) })
const text = (value: string | number): Item => ({
	visual: { t: "text", text: String(value) },
	label: String(value),
})
const reads = (items: readonly Item[], longest = LONGEST) =>
	items.every((each) => each.label.length <= longest)
const once = (items: readonly Item[]) =>
	new Set(items.map((each) => each.label)).size === items.length

/** Four choices at most: the right one and the first others, in the order they were. */
const trim = (choices: readonly Item[], answer: number, most: number) => {
	const keep = choices.map((_, i) => i).filter((i) => i !== answer)
	const kept = [answer, ...keep.slice(0, most - 1)].toSorted((a, b) => a - b)
	return { choices: kept.map((i) => choices[i]!), answer: kept.indexOf(answer) }
}

/** A family's (or a style's) own round, for the engine. */
export function fromRound(round: PlayRound): Question {
	switch (round.aim) {
		case "pick":
			return {
				aim: "pick",
				say: round.say,
				show: round.show && { t: "course", v: round.show },
				choices: round.choices.map(item),
				answer: round.answer,
			}
		case "every":
			return {
				aim: "every",
				say: round.say,
				fits: round.fits.map(item),
				others: round.others.map(item),
			}
		case "order":
			return { aim: "order", say: round.say, items: round.items.map(item) }
		case "sort":
			return {
				aim: "sort",
				say: round.say,
				bins: round.bins.map(item),
				items: round.items.map(({ bin, ...v }) => ({ ...item(v), bin })),
			}
		case "make": {
			const { fewest: few, ...rest } = round
			return few ? { ...rest, fewest: fewest(round.target, round.values) } : rest
		}
		case "race":
			return { ...round, start: round.start ?? 0 }
		case "place": {
			const { show, tells = true, ...rest } = round
			return { ...rest, tells, show: show && { t: "course", v: show } }
		}
		case "weigh":
			return { ...round, show: round.show && { t: "course", v: round.show } }
		case "solve": {
			const equation = { a: round.a, b: round.b, c: round.c ?? 0, d: round.d }
			return { ...round, ...equation, fewest: stepsLeft(equation) }
		}
		case "pattern":
			return round
		case "do":
			return {
				aim: "do",
				say: round.say,
				times: round.times,
				by: round.by ?? 1,
				from: round.from ?? round.by ?? 1,
				move: round.move ?? "jump",
			}
	}
}

/** What the voice says for a question. */
export const spokenQuestion = (q: Question): string => {
	if (q.aim === "place" || q.aim === "weigh" || q.aim === "order") return q.aloud ?? q.say
	if (q.aim !== "pick") return q.say
	if (!q.byEar) return q.aloud ?? q.say
	const names = q.choices.map(({ label }) => `${label[0]!.toUpperCase()}${label.slice(1)}.`)
	return `${q.say} ${names.join(" ")}`
}

/** More things than this can't be counted while they move: they are counted one by one, and lost. */
export const COUNTED_MOVING = 6

const groupIn = ({ visual }: Item): number => {
	if (visual.t === "group" || visual.t === "dots" || visual.t === "frames") return visual.n
	return visual.t === "course" ? (visual.v.dots ?? 0) : 0
}
const things = (q: Question): readonly Item[] =>
	q.aim === "pick"
		? q.choices
		: q.aim === "every"
			? [...q.fits, ...q.others]
			: q.aim === "order" || q.aim === "sort"
				? q.items
				: []

/** The biggest group among the things of a question: all of its groups are drawn to the same measure. */
export const biggestGroup = (q: Question): number => Math.max(0, ...things(q).map(groupIn))

/** Whether what has to be counted can be, in this game: a big group only where things hold still. */
export const countsHere = (spec: PlaySpec, q: Question): boolean =>
	spec.you === "body" ||
	spec.things?.path === "still" ||
	things(q).every((each) => groupIn(each) <= COUNTED_MOVING)

/** "Fill the barn" says how many only to a child who sees the barn. */
const A_NUMBER = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/i

/**
 * A lesson's own screens as questions: those that ask for something a moving thing can be. `longest` is for
 * what is sorted or put in order: more can be read on a card that holds still.
 */
export function fromScreens(lesson: CourseLesson, longest = LONGEST): Question[] {
	const out: Question[] = []
	const add = (question: Question, items: readonly Item[]) => {
		if (reads(items) && once(items)) out.push(question)
	}
	for (const original of lesson.interactive?.screens ?? []) {
		const s = standaloneScreen(original)
		if (!s) continue
		// an equation tells its own fact, whatever story it is about
		if (s.say.length > 160) continue
		if (s.type !== "equation" && !standsAlone(lesson, s.say, s.look !== undefined)) continue
		// A picture the question is about comes along where a game can show one; without it nobody could answer.
		const look = s.look && ({ t: "course", v: s.look } as const)
		if (
			look &&
			s.type !== "equation" &&
			s.type !== "order" &&
			(s.type !== "choose" || Array.isArray(s.answer))
		)
			continue
		switch (s.type) {
			case "choose": {
				const options = s.options.map(item)
				if (Array.isArray(s.answer)) {
					const right = new Set(s.answer)
					const fits = options.filter((_, i) => right.has(i))
					if (fits.length > 0)
						add(
							{ aim: "every", say: s.say, fits, others: options.filter((_, i) => !right.has(i)) },
							options,
						)
				} else if (options[s.answer] !== undefined && options.length > 1)
					add(
						{
							aim: "pick",
							say: s.say,
							byEar: namesToSay(s).length > 0 || choicesToRead(s, lesson.level).length > 0,
							...(look && { show: look }),
							choices: options,
							answer: s.answer,
						},
						options,
					)
				break
			}
			case "sort": {
				const bins = s.bins.map(item)
				if (bins.length > 4 || bins.length < 2 || !reads(bins)) break
				const items = s.items.map(({ bin, ...v }) => ({ ...item(v), bin }))
				if (reads(items, longest) && items.every((each) => bins[each.bin] !== undefined))
					out.push({ aim: "sort", say: s.say, bins, items: items.slice(0, 8) })
				break
			}
			case "order": {
				const items = s.items.map(item)
				if (items.length <= 8 && reads(items, longest) && once(items))
					out.push({ aim: "order", say: s.say, ...(look && { show: look }), items })
				break
			}
			case "equation": {
				const options = s.options.map(text)
				const answer = s.options.indexOf(s.answer)
				const slot = (name: "a" | "b") => ((s.unknown ?? "result") === name ? "?" : s[name])
				const fact = `${slot("a")} ${s.op === "-" ? "−" : s.op} ${slot("b")}`
				const result = (s.unknown ?? "result") === "result" ? "?" : resultOf(s)
				if (answer >= 0)
					add(
						{
							aim: "pick",
							say: s.say,
							aloud: look ? s.say : spokenLine(s, 0),
							// its graph or table has the numbers, and finding them there is the question
							show: look ?? {
								t: "text",
								text: s.resultFirst ? `${result} = ${fact}` : `${fact} = ${result}`,
							},
							choices: options,
							answer,
						},
						options,
					)
				break
			}
			case "build":
				if (s.target >= 1 && s.target <= 20 && A_NUMBER.test(s.say))
					out.push({
						aim: "do",
						// the frames are in the lesson
						say: s.say
							.replace(/\bput (them|it) (on|in) the (ten )?frames?\. ?/i, "")
							.replace(/ (on|in) the (ten )?frames?\b/i, ""),
						times: s.target,
						from: 1,
						by: 1,
						move: "jump",
						thing: { t: "course", v: { picture: s.item } },
					})
				break
			default:
				break
		}
	}
	return out
}

function resultOf(s: { a: number; b: number; op: "+" | "-" | "×" | "÷" }): number {
	return s.op === "+" ? s.a + s.b : s.op === "-" ? s.a - s.b : s.op === "×" ? s.a * s.b : s.a / s.b
}

/** What the practice page lets a child do and a moving game doesn't: its picture can't be tapped or hidden. */
const ON_ITS_OWN_PAGE = / (Tap each one to count\.|Look quickly, no counting!)$/

/** A group drawn to the size of the thing it is on: the practice page's is made of pictures of one size. */
const fitted = (visual: Visual): Visual =>
	visual.t === "group" && visual.n > 0 && !visual.gone
		? { t: "course", v: { picture: visual.pic, ...(visual.n > 1 && { dots: visual.n }) } }
		: visual

/** A practice game's rounds as questions. */
export function fromGame(spec: GameSpec, pace: Pace, seed: number): Question[] {
	return generateRounds(spec, { pace, seed }).flatMap((round): Question[] => {
		const choices = round.choices.map(({ visual, label }) => ({ visual: fitted(visual), label }))
		const answer = round.choices.findIndex((choice) => choice.id === round.answer)
		// a round with one choice only meets the thing; there is nothing to find
		// (nor can sizes be told apart on things that come and go, so choices with one name are left out)
		return answer >= 0 && choices.length > 1 && reads(choices) && once(choices)
			? [
					{
						aim: "pick",
						say: (round.say ?? round.prompt).replace(ON_ITS_OWN_PAGE, ""),
						show: round.stimulus,
						choices,
						answer,
					},
				]
			: []
	})
}

/** Times tables go up to this. */
const TABLES = 10

type From<K> = Extract<PlaySpec["ask"], { from: K }>

function facts(ask: From<"facts">, rng: Rng, n: number): Question[] {
	const { op, upTo, table } = ask
	const make = (): { fact: string; answer: number } => {
		if (op === "+") {
			const answer = randInt(rng, 2, upTo)
			const a = table ?? randInt(rng, 1, answer - 1)
			const b = table === undefined ? answer - a : randInt(rng, 1, upTo)
			return { fact: `${a} + ${b}`, answer: a + b }
		}
		if (op === "-") {
			const b = table ?? randInt(rng, 1, upTo - 1)
			const answer = table === undefined ? randInt(rng, 0, upTo - b) : randInt(rng, 0, upTo)
			return { fact: `${answer + b} − ${b}`, answer }
		}
		// facts to know by heart are those of the tables: 6 × 7 and 56 ÷ 8, never 33 × 3
		const most = Math.min(Math.floor(upTo / 2), Math.max(TABLES, Math.floor(Math.sqrt(upTo))))
		const a = table ?? randInt(rng, 2, most)
		const b = randInt(rng, 1, table === undefined ? Math.min(most, Math.floor(upTo / a)) : upTo)
		return op === "×"
			? { fact: `${a} × ${b}`, answer: a * b }
			: { fact: `${a * b} ÷ ${a}`, answer: b }
	}
	const made = new Map<string, number>()
	// a small table has few facts; when they run out, the game is as long as they are
	for (let tries = 0; made.size < n && tries < n * 20; tries++) {
		const { fact, answer } = make()
		made.set(fact, answer)
	}
	return [...made].map(([fact, answer]) => {
		const near = op === "×" && table !== undefined ? [answer - table, answer + table] : []
		const others = [...new Set([...near, ...nearNumbers(rng, answer, 4, 0, answer + 12)])]
			.filter((v) => v !== answer && v >= 0)
			.slice(0, 3)
		const choices = shuffle(rng, [answer, ...others])
		return {
			aim: "pick",
			say: `What is ${fact.replace("×", "times").replace("÷", "divided by").replace("−", "minus").replace("+", "plus")}?`,
			show: { t: "text", text: `${fact} = ?` },
			choices: choices.map(text),
			answer: choices.indexOf(answer),
		}
	})
}

type Numbers = From<"numbers">
const RULE_WORDS: Readonly<Record<Exclude<Numbers["rule"], "makes">, (of: number) => string>> = {
	"multiples-of": (of) => `multiple of ${of}`,
	"factors-of": (of) => `factor of ${of}`,
	even: () => "even number",
	odd: () => "odd number",
	prime: () => "prime number",
	square: () => "perfect square",
	"more-than": (of) => `number greater than ${of}`,
	"less-than": (of) => `number less than ${of}`,
}
/** Where the numbers that don't follow a rule go. */
const OTHER_WORDS: Partial<Record<Numbers["rule"], (of: number) => string>> = {
	even: () => "odd number",
	odd: () => "even number",
	"more-than": (of) => `${of} or less`,
	"less-than": (of) => `${of} or more`,
}
const SORTED = 3

function numbers(ask: Numbers, rng: Rng, n: number): Question[] {
	if (ask.ofs !== undefined) {
		// a new number to go by each time
		const { ofs, ...rest } = ask
		return cycle(rng, ofs, n).flatMap((of) => numbers({ ...rest, of }, rng, 1))
	}
	const of = ask.of ?? 1
	const { rule } = ask
	if (rule === "makes")
		return cycle(
			rng,
			Array.from({ length: of - 1 }, (_, i) => i + 1),
			n,
		).map((have) => {
			const answer = of - have
			const others = nearNumbers(rng, answer, 3, 0, of)
			const choices = shuffle(rng, [answer, ...others.filter((v) => v !== answer)])
			return {
				aim: "pick",
				say: `${have} and what make ${of}?`,
				show: { t: "text", text: `${have} + ? = ${of}` },
				choices: choices.map(text),
				answer: choices.indexOf(answer),
			}
		})
	const name = RULE_WORDS[rule](of)
	// nobody looks for a factor of 12 among numbers past 12
	const max = rule === "factors-of" ? Math.min(ask.max, of) : ask.max
	const all = Array.from({ length: max - ask.min + 1 }, (_, i) => ask.min + i)
	const fits = all.filter((v) => followsRule(rule, v, of))
	const others = all.filter((v) => !followsRule(rule, v, of))
	if (ask.sort) {
		const other = OTHER_WORDS[rule]?.(of) ?? `not a ${name}`
		return Array.from({ length: n }, () => ({
			aim: "sort",
			say: `Where does each number go: ${name}, or ${other}?`,
			bins: [text(name), text(other)],
			items: shuffle(rng, [
				...shuffle(rng, fits)
					.slice(0, SORTED)
					.map((v) => ({ ...text(v), bin: 0 })),
				...shuffle(rng, others)
					.slice(0, SORTED)
					.map((v) => ({ ...text(v), bin: 1 })),
			]),
		}))
	}
	return Array.from({ length: n }, () => ({
		aim: "every",
		say: `Get every ${name}.`,
		fits: shuffle(rng, fits).slice(0, 5).map(text),
		others: shuffle(rng, others).slice(0, 6).map(text),
	}))
}

const tidy = (value: number) => Number(value.toFixed(3))

/** Totals that can be made, each from a few of the values, all different while there are enough. */
function sums(ask: From<"sums">, rng: Rng, n: number): Question[] {
	const { values, upTo, unit, parts, base } = ask
	const signed = values.some((v) => v < 0)
	// tens and ones build a number with tens in it, or there is nothing to learn from its places
	const places = values.length > 1 && values.every((v, i) => i === 0 || v === values[i - 1]! * 10)
	const totals = new Set<number>()
	const out: number[] = []
	for (let tries = 0; out.length < n && tries < n * 30; tries++) {
		let total = places ? values.at(-1)! : 0
		for (let i = randInt(rng, places ? 1 : 2, places ? 5 : 6); i > 0; i--) {
			const room = values.filter((v) => Math.abs(tidy(total + v)) <= upTo)
			if (room.length > 0) total = tidy(total + room[randInt(rng, 0, room.length - 1)]!)
		}
		// a total that is one of the numbers is no sum; the same again only when there are no others
		if (total === 0 || values.includes(total) || (totals.has(total) && tries < n * 20)) continue
		totals.add(total)
		out.push(total)
	}
	return out.map((target) => ({
		aim: "make",
		say: `Make ${amount(target, parts, base)}${base === undefined ? "" : " by multiplying"}${unit === undefined ? "" : ` ${unit}`}.${ask.fewest ? " Use as few as you can." : ""}`,
		target,
		values,
		...((ask.fewest || signed) && { fewest: fewest(target, values) }),
		parts,
		base,
	}))
}

/** How much of the way a race may begin along. */
const HEAD_START = 0.35

/** Races from different places, in each of which whoever goes first can get there first. */
function races(ask: From<"race">, rng: Rng, n: number): Question[] {
	const { values, to, start = 0, parts, base } = ask
	const step = Math.min(...values)
	const most = Math.floor(((to - start) * HEAD_START) / step)
	const starts = Array.from({ length: most + 1 }, (_, i) => tidy(start + i * step))
	const fair = starts.filter((from) => goodMove(tidy(to - from), values) !== null)
	const goal = amount(to, parts, base)
	const adds = either(values.map((v) => amount(v, parts, base)))
	const say = `Race to ${goal}! ${base === undefined ? "Add" : "Multiply by"} ${adds} each turn. Land on ${goal} to get there first.`
	return cycle(rng, fair.length > 0 ? fair : starts, n)
		.toSorted((a, b) => b - a)
		.map((from) => ({ aim: "race", say, start: from, target: to, values, parts, base }))
}

function counts(ask: From<"count">, rng: Rng, n: number): Question[] {
	const steps = shuffle(rng, ask.by)
	const long = (by: number) => Math.min(ask.times ?? 10, Math.floor(ask.upTo / by))
	const starts = (by: number) => Math.floor(ask.upTo / by) - long(by) + 1
	// a count that can only begin at its beginning comes once, while there are others
	const more = steps.filter((by) => starts(by) > 1)
	const next = more.length > 0 ? more : steps
	return Array.from({ length: n }, (_, i) => {
		const by = steps[i] ?? next[(i - steps.length) % next.length]!
		const times = long(by)
		// each step begins at its beginning, and further on when it comes again
		const start = i < steps.length ? 1 : randInt(rng, Math.min(2, starts(by)), starts(by))
		return {
			aim: "do",
			say: `Count${by === 1 ? "" : ` by ${by}s`} from ${start * by} to ${(start + times - 1) * by}.`,
			times,
			from: start * by,
			by,
			move: "jump",
		}
	})
}

function lineUps(ask: From<"line-up">, rng: Rng, n: number): Question[] {
	const { min, max, step = 1, many = LINE_UP, down = false } = ask
	const all = Array.from({ length: Math.floor((max - min) / step + 1e-6) + 1 }, (_, i) =>
		tidy(min + i * step),
	)
	// numbers from both sides of zero, when there are any: that is what there is to learn
	const below = all.filter((v) => v < 0)
	const above = all.filter((v) => v >= 0)
	return Array.from({ length: n }, () => {
		const sure =
			below.length > 0 && above.length > 0
				? [...shuffle(rng, below).slice(0, 1), ...shuffle(rng, above).slice(0, 1)]
				: []
		const some = [...sure, ...shuffle(rng, all).filter((v) => !sure.includes(v))]
			.slice(0, many)
			.toSorted((a, b) => (down ? b - a : a - b))
		return {
			aim: "order",
			say: down ? "Biggest first. Go down in order." : "Smallest first. Go up in order.",
			items: some.map((v) => text(String(v).replace("-", "−"))),
		}
	})
}

const clue = ({ meaning }: UnitWord) => {
	const whole = `Which word means this? ${meaning}`
	return whole.length <= 160
		? whole
		: `Which word means this? ${/^.*?[.!?](?=\s|$)/.exec(meaning)?.[0] ?? meaning}`
}
const canBeAsked = (each: UnitWord) =>
	each.word.length <= LONGEST && fairClue(each.word, each.meaning) && clue(each).length <= 160

/** How many of some words a game can ask by their meanings. */
export const wordsToAsk = (words: readonly UnitWord[]): number => words.filter(canBeAsked).length

const contentOf = (meaning: string) => new Set(meaning.toLowerCase().match(/[a-z]{4,}/g) ?? [])
/** How much of what is asked another word's meaning says too, before both could be right. */
const SAME_MEANING = 0.6
/** "Facts that use the same three numbers" is a fact family as much as it is related facts. */
const couldBeToo = (asked: UnitWord, other: UnitWord): boolean => {
	const said = contentOf(asked.meaning)
	const too = contentOf(other.meaning)
	return [...said].filter((word) => too.has(word)).length >= SAME_MEANING * Math.max(3, said.size)
}

/** The words a unit has taught, each found by its meaning. */
function meanings(words: readonly UnitWord[], rng: Rng, n: number): Question[] {
	const usable = words.filter((each) => each.word.length <= LONGEST)
	const asked = usable.filter(canBeAsked)
	if (usable.length < 3) return []
	// the lesson's own words come first in the list, and more often in the game
	const first = shuffle(rng, asked.slice(0, n))
	return [...first, ...shuffle(rng, asked.slice(n))].slice(0, n).map((each) => {
		const rest = usable.filter((other) => other.word !== each.word)
		const clear = rest.filter((other) => !couldBeToo(each, other))
		const others = shuffle(rng, clear.length > 1 ? clear : rest).slice(0, 3)
		const choices = shuffle(rng, [each, ...others])
		return {
			aim: "pick",
			say: clue(each),
			choices: choices.map(({ word }) => text(word)),
			answer: choices.indexOf(each),
		}
	})
}

/** Numbers this long, all told, are for paper. */
const MOST_DIGITS = 9
const FRESH_POOL = 12
/** What an answer looks like, its numbers aside: "8 cm" and "12 cm" are alike, "8" is not. */
const shapeOf = (answer: string) => answer.replace(/\d[\d,.]*/g, "#")
/** An answer the way a child writes it, without the other ways the key gives. */
const plainAnswer = ({ answer }: FreshProblem) => answer.replace(/ \(or [^)]*\)/, "")
const readAloud = (ask: string) =>
	ask
		.replaceAll(" − ", " minus ")
		.replaceAll(" + ", " plus ")
		.replaceAll(" × ", " times ")
		.replaceAll(" ÷ ", " divided by ")
		.replaceAll(" = ", " equals ")
		.replaceAll("___", "what")

/** New problems of a lesson's own skill, the easier ones, with the answers to others like them to choose from. */
function fresh(lesson: CourseLesson, rng: Rng, seed: number, n: number): Pick[] {
	const skill = freshFor(lesson)
	if (skill === undefined) return []
	const pool = freshSet(skill, 1, seed, FRESH_POOL)
	const answers = [...new Set(pool.map(plainAnswer))]
	return pool
		.flatMap((p): Pick[] => {
			const right = plainAnswer(p)
			if (p.ask.length > 120 || (p.ask.match(/\d/g)?.length ?? 0) > MOST_DIGITS) return []
			const wrong = (a: string) =>
				a !== right &&
				!isRight(p, a) &&
				nearlyRight(p, a) === undefined &&
				shapeOf(a) === shapeOf(right)
			const others =
				p.choices?.filter((a) => a !== right) ?? shuffle(rng, answers.filter(wrong)).slice(0, 3)
			if (others.length < (p.choices ? 1 : 2)) return []
			const all = p.choices ?? shuffle(rng, [right, ...others])
			if (all.some((a) => a.length > LONGEST)) return []
			return [
				{
					aim: "pick",
					say: p.ask,
					aloud: readAloud(p.ask),
					show: p.show && { t: "course", v: { model: p.show } },
					choices: all.map(text),
					answer: all.indexOf(right),
				},
			]
		})
		.slice(0, n)
}

/** How many of a game's questions are new ones, when the lesson has a skill or words to make them from. */
const FRESH = { usual: 0.4, most: 0.6 }
/** Fewer when they are a math lesson's words: a game of it is for doing the math. */
const FRESH_MATH_WORDS = 0.2

/** The choices and the right one: a bare fact ("4 + 18 = ?") with those of a story asks the story again. */
const answersOf = (q: Question): string =>
	q.aim === "pick"
		? JSON.stringify([q.choices[q.answer]!.label, q.choices.map(({ label }) => label).toSorted()])
		: q.say
/** What is asked: "How many ducks?" of two ducks and of three are two questions. */
export const wholeOf = (q: Question): string => {
	switch (q.aim) {
		case "place":
			return JSON.stringify([q.say, q.show, q.at])
		case "pick":
			return JSON.stringify([q.say, q.show, q.choices[q.answer]!.label])
		case "order":
			return JSON.stringify([q.say, q.items.map(({ label }) => label)])
		case "sort":
			return JSON.stringify([q.say, q.items.map(({ label }) => label).toSorted()])
		default:
			return q.say
	}
}
const borrowedFrom = (lesson: CourseLesson, questions: readonly Question[]): Question[] =>
	questions.map((q) => ({
		...q,
		borrowed: { skill: lesson.id, standard: lesson.standards[0] ?? null },
	}))

const askedIn = (q: Question, asked: ReadonlySet<string>): boolean =>
	asked.has(wholeOf(q)) || (q.aim === "pick" && q.show?.t === "text" && asked.has(answersOf(q)))

/** The choices in another order: they are written with the right one first. */
const mixed = (q: Question, rng: Rng): Question => {
	if (q.aim !== "pick") return q
	const choices = shuffle(rng, q.choices)
	return { ...q, choices, answer: choices.indexOf(q.choices[q.answer]!) }
}

/**
 * A lesson's questions: its screens' own, and new ones beside them, so the next game isn't the same
 * again. A short lesson is made up with what came before it in its subject. The rounds on what the lesson
 * teaches come one after another, and the words it used after them, so that a skill is stayed with.
 */
function fromLesson(
	lesson: CourseLesson,
	rng: Rng,
	want: number,
	context: AskContext,
	suits: (question: Question) => boolean,
): Question[] {
	const own = shuffle(rng, fromScreens(lesson).filter(suits))
	const problems = fresh(lesson, rng, context.seed, want)
	const made = problems.length > 0 ? problems : meanings(context.words(lesson), rng, want)
	const usual = problems.length === 0 && lesson.strand === "math" ? FRESH_MATH_WORDS : FRESH.usual
	const share = Math.max(
		Math.floor(want * usual),
		Math.min(want - own.length, Math.ceil(want * FRESH.most)),
	)
	const beside = made.slice(0, share)
	const skilled = problems.length > 0 ? beside : []
	const worded = problems.length > 0 ? [] : beside
	const out = shuffle(rng, [...own.slice(0, want - beside.length), ...skilled])
	const asked = new Set([...out, ...worded].flatMap((each) => [wholeOf(each), answersOf(each)]))
	const room = () => out.length + worded.length < want
	const add = (more: readonly Question[]) => {
		for (const each of more)
			if (room() && !askedIn(each, asked) && suits(each)) {
				asked.add(wholeOf(each)).add(answersOf(each))
				out.push(each)
			}
	}
	if (room())
		add(
			shuffle(
				rng,
				context.games(lesson).flatMap((game) => fromGame(game, context.pace, context.seed)),
			),
		)
	if (room()) add(shuffle(rng, context.small(lesson)).map((round) => mixed(fromRound(round), rng)))
	// a lesson that asks only about its story is played with what its subject taught before it
	const asks = lesson.interactive?.screens.some(({ type }) => type === "choose" || type === "sort")
	if ((out.length > 0 || worded.length > 0 || asks) && room())
		for (const each of context.before(lesson))
			add(borrowedFrom(each, shuffle(rng, fromScreens(each))))
	add(made)
	return [...out, ...worded]
}

/** How many of a math game's questions may still be "find the right one", when they can be built instead. */
const MOST_PICKED = 2

/** Some of the numbers to find are made instead, by weighing or on a number line: there is nothing to choose from. */
function fewerPicks(
	all: readonly Question[],
	level: LevelId,
	spec: PlaySpec,
	rng: Rng,
): Question[] {
	// one thing at a time passes a jumper or somebody marching: too slow to load a scale
	const passes = spec.you === "hop" || spec.do === "march"
	const made = (q: Question) => (passes ? onLine(q, level, true, rng) : weighed(q, level))
	let picks = all.filter(({ aim }) => aim === "pick").length
	return all.map((q) => {
		const built = q.aim === "pick" && picks > MOST_PICKED ? made(q) : null
		if (built === null) return q
		picks--
		return built
	})
}

/** Every question a lesson has for a form, its own first, then new ones of its skill, then what came before. */
function formed(
	lesson: CourseLesson,
	form: Form,
	spec: PlaySpec,
	rng: Rng,
	want: number,
	context: AskContext,
): Question[] {
	if (lesson.strand !== "math")
		return form === "sort" || form === "order"
			? put(form, lesson, context.before(lesson), spec, rng, want)
			: []
	const picksOf = (each: CourseLesson, seed: number): Question[] => [
		...shuffle(rng, fromScreens(each)),
		...fresh(each, rng, seed, FRESH_POOL),
	]
	const closest = () => [
		...picksOf(lesson, context.seed),
		...fresh(lesson, rng, context.seed + 101, FRESH_POOL),
		...context.games(lesson).flatMap((game) => fromGame(game, context.pace, context.seed)),
	]
	const own = inForm(form, closest(), lesson.level, spec, rng, want)
	if (own.length >= want) return own
	// a form needs the lesson's own skill in it: what came before only fills it up
	if (own.length === 0) return []
	const before = context
		.before(lesson)
		.slice(0, LOOKS_AT)
		.flatMap((each) => borrowedFrom(each, picksOf(each, context.seed)))
	return inForm(form, [...closest(), ...before], lesson.level, spec, rng, want)
}
const LOOKS_AT = 4

/** What a lesson that isn't math has to sort or to put in order, and then what those before it had. */
function put(
	form: "sort" | "order",
	lesson: CourseLesson,
	before: readonly CourseLesson[],
	spec: PlaySpec,
	rng: Rng,
	want: number,
): Question[] {
	const longest = longestIn(form, spec)
	const all = (each: CourseLesson) =>
		shuffle(rng, [
			...fromScreens(each, longest).filter(({ aim }) => aim === form),
			...(form === "order" ? spelled(each) : []),
		])
	const own = all(lesson)
	if (own.length === 0) return []
	const more = before.flatMap((each) => borrowedFrom(each, all(each)))
	return differs([...own, ...more, ...own.flatMap(placeByPlace)], wholeOf)
		.slice(0, want)
		.map((q) => fewAtOnce(q, rng))
}
/** Each once, the first of those that are the same. */
const differs = <T>(items: readonly T[], by: (each: T) => string): T[] => {
	const seen = new Set<string>()
	return items.filter((each) => !seen.has(by(each)) && seen.add(by(each)))
}

/** The questions of one game, or none when there is nothing here a moving game can ask. */
export function questionsFor(spec: PlaySpec, context: AskContext): Question[] {
	const { ask } = spec
	const rng = makeRng(context.seed)
	const want =
		spec.rounds ?? (ask.from === "mine" ? Math.min(12, ask.rounds.length) : ROUNDS_PER_GAME)
	const most = spec.you === "body" || context.pace === "gentle" ? 3 : 4
	const all = ((): Question[] => {
		switch (ask.from) {
			case "mine":
				return ask.rounds.map(fromRound)
			case "facts":
				return facts(ask, rng, want)
			case "numbers":
				return numbers(ask, rng, want)
			case "skill":
				// enough of them that a game is as long without those it can't ask
				return [0, 1, 2].flatMap((more) => fromGame(ask.skill, context.pace, context.seed + more))
			case "lesson": {
				const lesson = ask.lesson === undefined ? undefined : context.lesson(ask.lesson)
				if (lesson === undefined) return []
				if (ask.as !== undefined) return formed(lesson, ask.as, spec, rng, want, context)
				const usual = fromLesson(lesson, rng, want, context, (q) => countsHere(spec, q))
				return lesson.strand === "math" ? fewerPicks(usual, lesson.level, spec, rng) : usual
			}
			case "sums":
				return sums(ask, rng, want)
			case "race":
				return races(ask, rng, want)
			case "points":
				return points(ask, rng, want)
			case "turns":
				return turns(ask, rng, want)
			case "builds":
				return builds(ask, rng, want)
			case "equations":
				return equations(ask, rng, want)
			case "patterns":
				return patterns(ask, rng, want)
			case "moves":
				return moves(ask, rng, want)
			case "count":
				return counts(ask, rng, want)
			case "line-up":
				return lineUps(ask, rng, want)
			case "words": {
				const lesson = ask.lesson === undefined ? undefined : context.lesson(ask.lesson)
				return lesson === undefined ? [] : meanings(context.words(lesson), rng, want)
			}
		}
	})()
	const counted = all.filter(
		(question) =>
			countsHere(spec, question) &&
			(question.aim !== "place" || placesFor(spec).includes(question.on)),
	)
	return (ask.from === "mine" || counted.length === 0 ? all : counted)
		.slice(0, want)
		.map((question) =>
			question.aim === "pick" && ask.from !== "mine"
				? { ...question, ...trim(question.choices, question.answer, most) }
				: question,
		)
}
