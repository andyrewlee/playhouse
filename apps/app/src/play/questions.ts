/**
 * The questions of a moving game, ready for the engine: where a spec's `ask` says they come from,
 * turned into rounds whose things each have a picture and a name. Pure and seeded, so a game can be
 * played again the same.
 */
import {
	followsRule,
	type CourseLesson,
	type Move,
	type PlayRound,
	type PlaySpec,
	type Visual as CourseVisual,
} from "@playhouse/curriculum"
import type { GameSpec } from "../engine/gradegames"
import { makeRng, nearNumbers, randInt, shuffle, type Rng } from "../engine/rng"
import { generateRounds } from "../engine/rounds"
import type { Pace, Visual } from "../engine/types"
import { namesToSay, spokenLine } from "../islands/player/rules"
import { visualLabel } from "../islands/shared/Pic"

/** One thing to get: what is drawn, and what it is called. */
export interface Item {
	readonly visual: Visual
	readonly label: string
}

export type Question =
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
	| { readonly aim: "order"; readonly say: string; readonly items: readonly Item[] }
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

export interface AskContext {
	readonly seed: number
	readonly pace: Pace
	/** The lesson a spec asks from. */
	readonly lesson: (id: string) => CourseLesson | undefined
	/** The practice games made for a lesson (course/practice.ts): what is asked when its screens don't suit. */
	readonly games: (lesson: CourseLesson) => readonly GameSpec[]
}

/** The words of a thing that is only words, or null when it has a picture. */
export function wordsOf(visual: Visual): string | null {
	if (visual.t === "text") return visual.text
	if (visual.t !== "course") return null
	const { v } = visual
	if (v.picture || v.dots !== undefined || v.shape || v.token || v.model) return null
	return String(v.letter ?? v.numeral ?? v.text ?? "") || null
}

/** How big words can be drawn in a thing, as a share of its radius: smaller the more there are. */
export function wordSize(words: string): number {
	const longest = Math.max(...words.split(/\s+/).map((word) => word.length))
	const across = Math.max(longest, Math.sqrt(words.length * 2.4))
	return Math.min(0.95, 2.5 / across)
}

/** The longest name that still reads on something that moves. */
export const LONGEST = 34
export const ROUNDS_PER_GAME = 5

const item = (v: CourseVisual): Item => ({ visual: { t: "course", v }, label: visualLabel(v) })
const text = (value: string | number): Item => ({
	visual: { t: "text", text: String(value) },
	label: String(value),
})
const reads = (items: readonly Item[]) => items.every((each) => each.label.length <= LONGEST)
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
		case "make":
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

/**
 * Questions about a picture, a table or a word on the screen before. A game asks a lesson's questions
 * mixed up and on their own, so these can't be answered there.
 */
const ABOUT_ANOTHER_SCREEN =
	/you heard\.$|^tap the pictures?\.$|(goes with|for) (the|this) picture\?$|^us(e|ing) the (table|graph|chart|map|diagram)\b|\bin the picture\b|same order as the story/i

/** What the voice says for a question. */
export const spokenQuestion = (q: Question): string => {
	if (q.aim !== "pick") return q.say
	if (!q.byEar) return q.aloud ?? q.say
	const names = q.choices.map(({ label }) => `${label[0]!.toUpperCase()}${label.slice(1)}.`)
	return `${q.say} ${names.join(" ")}`
}

/** A lesson's own screens as questions: those that ask for something a moving thing can be. */
export function fromScreens(lesson: CourseLesson): Question[] {
	const out: Question[] = []
	const add = (question: Question, items: readonly Item[]) => {
		if (reads(items) && once(items)) out.push(question)
	}
	for (const s of lesson.interactive?.screens ?? []) {
		if (s.say.length > 160 || ABOUT_ANOTHER_SCREEN.test(s.say)) continue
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
							byEar: namesToSay(s).length > 0,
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
				if (reads(items) && items.every((each) => bins[each.bin] !== undefined))
					out.push({ aim: "sort", say: s.say, bins, items: items.slice(0, 8) })
				break
			}
			case "order": {
				const items = s.items.map(item)
				if (items.length <= 8) add({ aim: "order", say: s.say, items }, items)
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
							aloud: spokenLine(s, 0),
							show: {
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
				if (s.target >= 1 && s.target <= 20)
					out.push({
						aim: "do",
						say: s.say,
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

/** A practice game's rounds as questions. */
export function fromGame(spec: GameSpec, pace: Pace, seed: number): Question[] {
	return generateRounds(spec, { pace, seed }).flatMap((round): Question[] => {
		const choices = round.choices.map(({ visual, label }) => ({ visual, label }))
		const answer = round.choices.findIndex((choice) => choice.id === round.answer)
		// a round with one choice only meets the thing; there is nothing to find
		// (nor can sizes be told apart on things that come and go, so choices with one name are left out)
		return answer >= 0 && choices.length > 1 && reads(choices) && once(choices)
			? [{ aim: "pick", say: round.say ?? round.prompt, show: round.stimulus, choices, answer }]
			: []
	})
}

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
		const a = table ?? randInt(rng, 2, Math.max(2, Math.floor(upTo / 2)))
		const b = randInt(rng, 1, table === undefined ? Math.max(1, Math.floor(upTo / a)) : upTo)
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

const RULE_WORDS: Readonly<Record<From<"numbers">["rule"], (of: number) => string>> = {
	"multiples-of": (of) => `Get every multiple of ${of}.`,
	"factors-of": (of) => `Get every factor of ${of}.`,
	even: () => "Get every even number.",
	odd: () => "Get every odd number.",
	prime: () => "Get every prime number.",
	"more-than": (of) => `Get every number greater than ${of}.`,
	"less-than": (of) => `Get every number less than ${of}.`,
	makes: (of) => `Make ${of}.`,
}

function numbers(ask: From<"numbers">, rng: Rng, n: number): Question[] {
	const of = ask.of ?? 1
	const say = RULE_WORDS[ask.rule](of)
	if (ask.rule === "makes")
		return Array.from({ length: n }, () => {
			const have = randInt(rng, 1, of - 1)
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
	const all = Array.from({ length: ask.max - ask.min + 1 }, (_, i) => ask.min + i)
	const fits = all.filter((v) => followsRule(ask.rule, v, of))
	const others = all.filter((v) => !followsRule(ask.rule, v, of))
	return Array.from({ length: n }, () => ({
		aim: "every",
		say,
		fits: shuffle(rng, fits).slice(0, 5).map(text),
		others: shuffle(rng, others).slice(0, 6).map(text),
	}))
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
				return fromGame(ask.skill, context.pace, context.seed)
			case "lesson": {
				const lesson = ask.lesson === undefined ? undefined : context.lesson(ask.lesson)
				if (lesson === undefined) return []
				const own = shuffle(rng, fromScreens(lesson))
				if (own.length >= want) return own
				const more = context
					.games(lesson)

					.flatMap((game) => fromGame(game, context.pace, context.seed))
				const asked = new Set(own.map((each) => each.say))
				return [...own, ...shuffle(rng, more).filter((each) => !asked.has(each.say))]
			}
		}
	})()
	return all
		.slice(0, want)
		.map((question) =>
			question.aim === "pick" && ask.from !== "mine"
				? { ...question, ...trim(question.choices, question.answer, most) }
				: question,
		)
}
