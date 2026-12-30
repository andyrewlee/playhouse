/**
 * Practice games for the grade levels (G1 to G5). The K levels' games (LessonSpec in @playhouse/curriculum)
 * are built from a lesson's Common Core K codes and make fresh rounds from a few numbers or letters.
 * A grade lesson's screens already hold the facts, words and questions it teaches, so a grade game
 * carries those items and its rounds replay them in a new order with fresh choices: the same facts,
 * words and numbers as the lessons, for a few extra minutes of play. course/practice.ts picks them.
 */
import type { LessonSpec, PlaySpec, Visual as CourseVisual } from "@playhouse/curriculum"
import { modelLabel } from "@playhouse/curriculum"
import { sizeLabel } from "../course/sizeLabel"
import { WORDS } from "@playhouse/art"
import { cycle, distinct, makeRng, nearNumbers, pick, randInt, shuffle, type Rng } from "./rng"
import type { Choice, GenOptions, Round, Visual } from "./types"
import { spellWithTiles } from "./phonics"

export type FactOp = "+" | "-" | "×" | "÷"

/** One fact from an equation screen: a op b = result, with the child finding `unknown`. */
export interface Fact {
	a: number
	b: number
	op: FactOp
	unknown: "a" | "b" | "result"
	resultFirst?: boolean
	/** The lesson's own answer choices (its distractors are chosen on purpose, like 61 for 16). */
	options: number[]
}

/** A number line from a number-line screen, and the numbers the lesson left out of it. */
export interface Line {
	from: number
	to: number
	step: number
	missing: number[]
}

/** A word to read, with the lesson's picture choices (`answer` is the right one). */
export interface ReadItem {
	word: string
	options: CourseVisual[]
	answer: number
}

/** A word to spell, with the lesson's letter tiles (the extra tiles make the near misses). */
export interface SpellItem {
	word: string
	tiles: string[]
}

/** A question from a lesson's choose, sort or order screen, asked again as one tap. */
export type Question =
	| { type: "choose"; say: string; options: CourseVisual[]; answer: number }
	| { type: "sort"; say: string; bins: CourseVisual[]; items: (CourseVisual & { bin: number })[] }
	| { type: "first"; say: string; items: CourseVisual[] }

/** A practice game for a grade level. */
export type GradeGameSpec =
	| { kind: "math-facts"; facts: Fact[] }
	| { kind: "number-line"; lines: Line[] }
	| { kind: "read-words"; words: ReadItem[] }
	| { kind: "spell-words"; words: SpellItem[] }
	| { kind: "lesson-questions"; questions: Question[] }

/** Any practice game the app plays: a K game, a grade game or a moving game (curriculum play.ts). */
export type GameSpec = LessonSpec | GradeGameSpec | PlaySpec
/** Played by its own engine (src/play), not as rounds of choices (rounds.ts). */
export const isMoving = (spec: GameSpec): spec is PlaySpec => spec.kind === "play"
export type GameKind = GameSpec["kind"]
export type GradeGameKind = GradeGameSpec["kind"]

export const GRADE_KINDS: readonly GradeGameKind[] = [
	"math-facts",
	"number-line",
	"read-words",
	"spell-words",
	"lesson-questions",
]

export function isGradeSpec(spec: GameSpec): spec is GradeGameSpec {
	return (GRADE_KINDS as readonly string[]).includes(spec.kind)
}

export interface GradeKindMeta {
	name: string
	/** Grade games take their codes from the lessons they come from (PracticeGame.standards). */
	standards: string[]
	tip: string
	icon: string
}

export const GRADE_KIND_META: Record<GradeGameKind, GradeKindMeta> = {
	"math-facts": {
		name: "Math facts",
		standards: [],
		tip: 'Ask "How did you find it?" Counting on, making a ten and a fact your child knows are all good ways.',
		icon: "🧮",
	},
	"number-line": {
		name: "Number line",
		standards: [],
		tip: "Draw a number line in chalk and hop along it together.",
		icon: "📏",
	},
	"read-words": {
		name: "Read the word",
		standards: [],
		tip: "Have your child slide a finger under the word and read it before tapping.",
		icon: "📖",
	},
	"spell-words": {
		name: "Spell it",
		standards: [],
		tip: "Build the same words with letter tiles or write them on a whiteboard afterward.",
		icon: "✏️",
	},
	"lesson-questions": {
		name: "Lesson questions",
		standards: [],
		tip: 'After each answer, ask "How do you know?"',
		icon: "💬",
	},
}

const OP_WORD: Record<FactOp, string> = {
	"+": "plus",
	"-": "minus",
	"×": "times",
	"÷": "divided by",
}
const OP_SHOWN: Record<FactOp, string> = { "+": "+", "-": "−", "×": "×", "÷": "÷" }
const OP_NAME: Record<FactOp, string> = {
	"+": "adding",
	"-": "taking away",
	"×": "times",
	"÷": "dividing",
}

export function factResult(f: Pick<Fact, "a" | "b" | "op">): number {
	switch (f.op) {
		case "+":
			return f.a + f.b
		case "-":
			return f.a - f.b
		case "×":
			return f.a * f.b
		case "÷":
			return f.b === 0 ? 0 : f.a / f.b
	}
}

function factAnswer(f: Fact): number {
	return f.unknown === "a" ? f.a : f.unknown === "b" ? f.b : factResult(f)
}

const lineStep = (l: Line) => Math.max(1, Math.abs(l.step || 1))

/** The numbers on a line, in the order it runs (a line from 20 to 0 counts down). */
function lineNumbers(l: Line): number[] {
	const step = lineStep(l)
	const lo = Math.min(l.from, l.to)
	const hi = Math.max(l.from, l.to)
	const out: number[] = []
	for (let n = lo; n <= hi && out.length < 1000; n += step) out.push(n)
	return l.from > l.to ? out.reverse() : out
}

/** How many things a grade game has to play with: facts, words, questions, or places on its lines. */
export function gradeGameSize(spec: GradeGameSpec): number {
	switch (spec.kind) {
		case "math-facts":
			return spec.facts.length
		case "number-line":
			return spec.lines.reduce((n, l) => n + Math.max(0, lineNumbers(l).length - 2), 0)
		case "read-words":
			return spec.words.length
		case "spell-words":
			return spec.words.length
		case "lesson-questions":
			return spec.questions.reduce((n, q) => n + (q.type === "sort" ? q.items.length : 1), 0)
	}
}

const join = (xs: string[]) =>
	xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`

export function gradeTitle(spec: GradeGameSpec): string {
	switch (spec.kind) {
		case "math-facts": {
			const ops = (["+", "-", "×", "÷"] as FactOp[]).filter((op) =>
				spec.facts.some((f) => f.op === op),
			)
			const name = join(ops.map((op) => OP_NAME[op]))
			return `${name.charAt(0).toUpperCase()}${name.slice(1)} facts`
		}
		case "number-line": {
			const all = spec.lines.flatMap(lineNumbers)
			return all.length ? `Number line ${Math.min(...all)} to ${Math.max(...all)}` : "Number line"
		}
		case "read-words":
			return `Read: ${spec.words
				.slice(0, 4)
				.map((w) => w.word)
				.join(", ")}`
		case "spell-words":
			return `Spell: ${spec.words
				.slice(0, 4)
				.map((w) => w.word)
				.join(", ")}`
		case "lesson-questions":
			return "Lesson questions"
	}
}

/** Merge two grade games of one kind: the items of both, each once. */
export function mergeGrade(a: GradeGameSpec, b: GradeGameSpec): GradeGameSpec {
	const union = <T>(x: readonly T[], y: readonly T[]): T[] => {
		const seen = new Set<string>()
		return [...x, ...y].filter((item) => {
			const key = JSON.stringify(item)
			if (seen.has(key)) return false
			seen.add(key)
			return true
		})
	}
	if (a.kind !== b.kind) return a
	switch (a.kind) {
		case "math-facts":
			return { ...a, facts: union(a.facts, (b as typeof a).facts) }
		case "number-line":
			return { ...a, lines: union(a.lines, (b as typeof a).lines) }
		case "read-words":
			return { ...a, words: union(a.words, (b as typeof a).words) }
		case "spell-words":
			return { ...a, words: union(a.words, (b as typeof a).words) }
		case "lesson-questions":
			return { ...a, questions: union(a.questions, (b as typeof a).questions) }
	}
}

// ------------------------------------------------------------------ rounds

const course = (v: CourseVisual): Visual => ({ t: "course", v })

function label(v: CourseVisual): string {
	if (v.text) return v.text
	if (v.model) return modelLabel(v.model)
	if (v.picture)
		return WORDS[v.picture as keyof typeof WORDS]?.word ?? v.picture.replace(/[-_]+/g, " ")
	if (v.letter) return v.letter
	if (v.numeral !== undefined) return String(v.numeral)
	if (v.dots !== undefined) return v.dots === 1 ? "1 dot" : `${v.dots} dots`
	if (v.shape) return v.shape
	if (v.token) return v.token.replace(/[-_]+/g, " ")
	return "picture"
}

function optionName(v: CourseVisual, options: readonly CourseVisual[]): string {
	const name = label(v)
	if (!v.picture) return name
	const sizes = options
		.filter((other) => other.picture === v.picture && label(other) === name)
		.map((other) => other.size ?? 1)
	return sizeLabel(name, v.size ?? 1, sizes)
}

function numChoice(n: number): Choice {
	return { id: `n${n}`, visual: { t: "text", text: String(n), size: "big" }, label: String(n) }
}

/** The answer, the lesson's own choices, then near numbers, `k` in all. */
function numberChoices(
	rng: Rng,
	answer: number,
	own: number[],
	k: number,
	min: number,
	max: number,
): Choice[] {
	const picked = [...new Set([answer, ...own])].slice(0, Math.max(k, own.length))
	if (!picked.includes(answer)) picked.unshift(answer)
	const more = nearNumbers(rng, answer, k, min, max).filter((n) => !picked.includes(n))
	while (picked.length < k && more.length) picked.push(more.shift() as number)
	return shuffle(rng, picked).map(numChoice)
}

function factRound(rng: Rng, f: Fact, k: number): Round {
	const result = factResult(f)
	const answer = factAnswer(f)
	const show = (slot: "a" | "b" | "result", n: number) => (f.unknown === slot ? "?" : String(n))
	const left = `${show("a", f.a)} ${OP_SHOWN[f.op]} ${show("b", f.b)}`
	const text = f.resultFirst
		? `${show("result", result)} = ${left}`
		: `${left} = ${show("result", result)}`
	const spoken = (slot: "a" | "b" | "result", n: number) =>
		f.unknown === slot ? "what number" : String(n)
	const sayLeft = `${spoken("a", f.a)} ${OP_WORD[f.op]} ${spoken("b", f.b)}`
	const say =
		f.unknown === "result"
			? `What is ${f.a} ${OP_WORD[f.op]} ${f.b}?`
			: `${sayLeft} makes ${result}?`
	const top = Math.max(f.a, f.b, result) + 3
	return {
		prompt: f.unknown === "result" ? "What is the answer?" : "Which number is missing?",
		say: `${say.charAt(0).toUpperCase()}${say.slice(1)}`,
		stimulus: { t: "text", text, size: "big" },
		choices: numberChoices(
			rng,
			answer,
			f.options.filter((n) => n >= 0),
			k,
			0,
			top,
		),
		answer: `n${answer}`,
		echo: `${f.a} ${OP_WORD[f.op]} ${f.b} is ${result}!`,
	}
}

function lineChoices(rng: Rng, numbers: number[], answer: number, k: number): Choice[] {
	const at = numbers.indexOf(answer)
	const near = nearNumbers(rng, at, k - 1, 0, numbers.length - 1).map((i) => numbers[i] as number)
	const step = numbers.length > 1 ? Math.abs((numbers[1] as number) - (numbers[0] as number)) : 1
	// Near the ends of a short line there may be too few places: step off the line.
	for (let d = 1; near.length < k - 1 && d < 50; d++)
		for (const n of [answer + d * step, answer - d * step])
			if (n >= 0 && n !== answer && !near.includes(n) && near.length < k - 1) near.push(n)
	return shuffle(rng, [answer, ...near]).map(numChoice)
}

/** "Which number is missing?" on a stretch of the lesson's line, often at a place the lesson left out. */
function gapRound(rng: Rng, line: Line, k: number, width: number): Round | null {
	const numbers = lineNumbers(line)
	if (numbers.length < 3) return null
	const own = line.missing.filter((n) => numbers.includes(n))
	const answer =
		own.length && rng() < 0.6
			? pick(rng, own)
			: (numbers[randInt(rng, 1, numbers.length - 2)] as number)
	const at = numbers.indexOf(answer)
	const w = Math.min(width, numbers.length)
	const start = Math.max(0, Math.min(numbers.length - w, at - randInt(rng, 1, w - 2)))
	const shown = numbers.slice(start, start + w)
	return {
		prompt: "Which number is missing?",
		say: `Count along the line: ${shown.map((n) => (n === answer ? "something" : String(n))).join(", ")}. Which number is missing?`,
		stimulus: {
			t: "row",
			items: shown.map((n): Visual =>
				n === answer ? { t: "blank" } : { t: "text", text: String(n), size: "big" },
			),
		},
		choices: lineChoices(rng, numbers, answer, k),
		answer: `n${answer}`,
		echo: shown.join(", "),
	}
}

/** "Start on 9. Hop 3 forward." on a counting-by-ones line. */
function hopRound(rng: Rng, line: Line, k: number): Round | null {
	const numbers = lineNumbers(line).sort((a, b) => a - b)
	if (lineStep(line) !== 1 || numbers.length < 5) return null
	const hops = randInt(rng, 1, 3)
	const forward = rng() < 0.5
	const lo = numbers[0] as number
	const hi = numbers.at(-1) as number
	const start = forward ? randInt(rng, lo, hi - hops) : randInt(rng, lo + hops, hi)
	const land = forward ? start + hops : start - hops
	const path = Array.from({ length: hops + 1 }, (_, i) => (forward ? start + i : start - i))
	return {
		prompt: `Start on ${start}. Hop ${hops} ${forward ? "forward" : "back"}.`,
		say: `Start on ${start}. Hop ${hops} ${forward ? "forward" : "back"}. Where do you land?`,
		stimulus: {
			t: "row",
			items: path.map((n): Visual =>
				n === land ? { t: "blank" } : { t: "text", text: String(n), size: "big" },
			),
		},
		choices: lineChoices(rng, numbers, land, k),
		answer: `n${land}`,
		echo: `${path.slice(1).join(", ")}. You land on ${land}!`,
	}
}

/**
 * Near misses for a spelling, the kind a first speller makes: a different vowel, a spare tile from the
 * lesson in place of a consonant, or one sound of a blend left out (sed for sled).
 */
function misspellings(rng: Rng, item: SpellItem, n: number): string[] {
	const word = item.word.toLowerCase()
	const order = spellWithTiles(word, item.tiles)
	const parts = order ? order.map((i) => (item.tiles[i] as string).toLowerCase()) : word.split("")
	const vowels = ["a", "e", "i", "o", "u"]
	const isVowel = (t: string) => vowels.includes(t)
	const spare = item.tiles
		.map((t) => t.toLowerCase())
		.filter((t, i) => !order?.includes(i) && /^[a-z]+$/.test(t) && !isVowel(t))
	const out = new Set<string>()
	const swap = (i: number, t: string) => [...parts.slice(0, i), t, ...parts.slice(i + 1)].join("")
	for (let i = 0; i < parts.length; i++) {
		const t = parts[i] as string
		if (isVowel(t)) for (const v of vowels) out.add(swap(i, v))
		else {
			for (const s of spare) out.add(swap(i, s))
			const nextToConsonant = [parts[i - 1], parts[i + 1]].some(
				(x) => x !== undefined && !isVowel(x),
			)
			if (nextToConsonant && parts.length > 3) out.add(swap(i, ""))
		}
	}
	out.delete(word)
	return shuffle(rng, [...out]).slice(0, n)
}

function questionRound(rng: Rng, q: Question, k: number): Round {
	// A choose or sort question keeps all of the lesson's own choices; "which comes first" shows `k`.
	switch (q.type) {
		case "choose": {
			const right = q.options[q.answer] as CourseVisual
			const shown = shuffle(rng, q.options)
			const choices = shown.map((v, i) => ({
				id: v === right ? "right" : `o${i}`,
				visual: course(v),
				label: optionName(v, shown),
			}))
			return {
				prompt: q.say,
				say: q.say,
				choices,
				answer: "right",
				echo: `${optionName(right, shown)}!`,
			}
		}
		case "sort": {
			const item = pick(rng, q.items)
			const { bin, ...v } = item
			const choices = q.bins.map((b, i) => ({ id: `b${i}`, visual: course(b), label: label(b) }))
			return {
				prompt: `${q.say} Where does this one go?`,
				say: `${q.say} ${/[.!?]$/.test(label(v)) ? label(v) : `${label(v)}.`} Where does it go?`,
				stimulus: course(v),
				choices,
				answer: `b${bin}`,
				echo: `${label(v)}: ${label(q.bins[bin] ?? {})}.`,
			}
		}
		case "first": {
			const first = q.items[0] as CourseVisual
			const shown = shuffle(rng, [first, ...shuffle(rng, q.items.slice(1)).slice(0, k - 1)])
			return {
				prompt: `${q.say} Which one comes first?`,
				say: `${q.say} Which one comes first?`,
				choices: shown.map((v, i) => ({
					id: v === first ? "first" : `o${i}`,
					visual: course(v),
					label: optionName(v, shown),
				})),
				answer: "first",
				echo: `${optionName(first, shown)} comes first!`,
			}
		}
	}
}

/** The rounds of a grade game: its own items in a new order, with fresh choices each time. */
export function gradeRounds(spec: GradeGameSpec, opts: GenOptions, n: number, k: number): Round[] {
	const rng = makeRng(opts.seed)
	switch (spec.kind) {
		case "math-facts": {
			if (!spec.facts.length) return []
			return cycle(rng, spec.facts, n).map((f) => factRound(rng, f, k))
		}
		case "number-line": {
			const lines = spec.lines.filter((l) => lineNumbers(l).length >= 3)
			if (!lines.length) return []
			const width = opts.pace === "gentle" ? 4 : 5
			return cycle(rng, lines, n).map(
				(l, i) =>
					(i % 2 === 1 ? hopRound(rng, l, k) : null) ?? (gapRound(rng, l, k, width) as Round),
			)
		}
		case "read-words": {
			if (!spec.words.length) return []
			return cycle(rng, spec.words, n).map((w) => {
				const right = w.options[w.answer] as CourseVisual
				const shown = shuffle(rng, w.options)
				return {
					prompt: "Read the word. Which picture is it?",
					say: "Read the word. Then tap its picture.",
					stimulus: { t: "text", text: w.word, size: "word" },
					choices: shown.map((v, i) => ({
						id: v === right ? "right" : `o${i}`,
						visual: course(v),
						label: label(v),
					})),
					answer: "right",
					echo: `${w.word}! You read it.`,
				}
			})
		}
		case "spell-words": {
			if (!spec.words.length) return []
			const all = spec.words.map((w) => w.word.toLowerCase())
			return cycle(rng, spec.words, n).map((w) => {
				const word = w.word.toLowerCase()
				let wrong = misspellings(rng, w, k - 1)
				if (wrong.length < k - 1)
					wrong = [...wrong, ...distinct(rng, all, k - 1 - wrong.length, [word, ...wrong])]
				const pic = word in WORDS ? { stimulus: course({ picture: word }) } : {}
				return {
					prompt: `Which one spells "${word}"?`,
					say: `Which one spells ${word}?`,
					...pic,
					choices: shuffle(rng, [word, ...wrong]).map((x) => ({
						id: `w${x}`,
						visual: { t: "text", text: x, size: "word" } as Visual,
						label: x,
					})),
					answer: `w${word}`,
					echo: `${word}! You spelled it.`,
				}
			})
		}
		case "lesson-questions": {
			if (!spec.questions.length) return []
			return cycle(rng, spec.questions, n).map((q) => questionRound(rng, q, k))
		}
	}
}
