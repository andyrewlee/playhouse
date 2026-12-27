/** What every fresh skill is made with: seeded dice, the shape of a problem, and short ways to write one. */
import type { Model } from "../models"
import type { Takes } from "./answer"
import { cmp, commas, decimal, fraction, isWhole, mixed, money, q, type Q } from "./number"

/** 1 is easier than the lesson, 2 is like the lesson, 3 is harder and still in the lesson's standard. */
export type Step = 1 | 2 | 3

export interface FreshProblem {
	/** The question. `___` is a blank to fill; with no blank, the answer goes on a line under it. */
	readonly ask: string
	/** The answer, as the answer key prints it. */
	readonly answer: string
	/** Pick one of these; `answer` is one of them. */
	readonly choices?: readonly string[]
	/** What to take when it is typed, when there are no choices. */
	readonly takes?: Takes
	/** A picture that is part of the question. */
	readonly show?: Model
}

export interface FreshSkill {
	readonly id: string
	/** What it practices, for a parent: "Round to the nearest ten". */
	readonly name: string
	readonly standards: readonly string[]
	/** The lessons whose skill this is. */
	readonly lessons: readonly string[]
	/** One problem. `turn` goes up by one through a set, so kinds of question take turns. */
	readonly make: (r: Dice, step: Step, turn: number) => FreshProblem
}

/** Seeded dice (mulberry32): the same seed always gives the same set. */
export class Dice {
	private a: number
	constructor(seed: number) {
		this.a = seed >>> 0 || 1
	}
	next(): number {
		this.a = (this.a + 0x6d2b79f5) >>> 0
		let t = this.a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
	/** A whole number from min to max, both included. */
	int(min: number, max: number): number {
		return min + Math.floor(this.next() * (max - min + 1))
	}
	pick<T>(items: readonly T[]): T {
		if (items.length === 0) throw new Error("nothing to pick from")
		return items[Math.floor(this.next() * items.length)]!
	}
	coin(): boolean {
		return this.next() < 0.5
	}
	shuffle<T>(items: readonly T[]): T[] {
		const out = [...items]
		for (let i = out.length - 1; i > 0; i--) {
			const j = this.int(0, i)
			;[out[i], out[j]] = [out[j]!, out[i]!]
		}
		return out
	}
	/** Rolls until it fits. A rule nothing fits is a mistake in the skill, so it throws. */
	until<T>(roll: () => T, fits: (t: T) => boolean): T {
		for (let i = 0; i < 5000; i++) {
			const t = roll()
			if (fits(t)) return t
		}
		throw new Error("no roll fits")
	}
	name(): string {
		return this.pick(NAMES)
	}
	/** Two children, never the same one twice. */
	names(): readonly [string, string] {
		const [a, b] = this.shuffle(NAMES)
		return [a!, b!]
	}
}

const NAMES =
	"Amara Ben Carlos Dev Elif Farah Grace Hana Idris Jonah Kenji Leila Mateo Nadia Omar Priya Quinn Rosa Sam Talia Uma Wen Yusuf Zoe".split(
		" ",
	)

export const by = <T>(step: Step, easier: T, same: T, harder: T): T =>
	step === 1 ? easier : step === 2 ? same : harder

export const skill = (
	id: string,
	name: string,
	standards: string | readonly string[],
	lessons: string | readonly string[],
	make: FreshSkill["make"],
): FreshSkill => ({
	id,
	name,
	standards: typeof standards === "string" ? [standards] : standards,
	lessons: typeof lessons === "string" ? [lessons] : lessons,
	make,
})

interface NumberOptions {
	/** Behind the number in the answer key: "cm", "%". */
	readonly unit?: string
	readonly write?: "fraction" | "mixed" | "decimal" | "money"
	readonly form?: "lowest" | "fraction" | "mixed" | "decimal" | "pi"
	readonly show?: Model
	/** Show the answer in parts of this size first, as a child who has not put it in lowest terms has it. */
	readonly over?: number
}
const value = (v: Q | number): Q => (typeof v === "number" ? q(v) : v)

/** 5/4 or 1 1/4: both ways, when it is more than one. */
const bothWays = (v: Q): string =>
	isWhole(v) || Math.abs(v.n) < v.d ? fraction(v) : `${mixed(v)} (or ${fraction(v)})`

/** 14/8 (or 1 3/4), or 1 6/8 (or 1 3/4) in mixed numbers: the parts as they add up, then lowest terms. */
const inParts = (v: Q, d: number, asMixed: boolean): string => {
	const n = (v.n * d) / v.d
	const parts = asMixed && n > d ? `${Math.floor(n / d)} ${n % d}/${d}` : `${n}/${d}`
	return isWhole(v) || parts === mixed(v) ? mixed(v) : `${parts} (or ${mixed(v)})`
}

/** The unit to go with a number: 1 mile, 3/10 square yard, 2 miles. */
const unitFor = (v: Q, unit: string, write: NumberOptions["write"]): string =>
	(v.n === 1 && v.d === 1) || ((write === "fraction" || write === "mixed") && v.n > 0 && v.n < v.d)
		? unit
				.replace(/feet$/, "foot")
				.replace(/inches$/, "inch")
				.replace(/s$/, "")
		: unit

/** An amount in a story: 2 1/2 miles, 1 mile, 3/4 of a mile. */
export const some = (v: Q, one: string, many = `${one}s`): string =>
	v.n < v.d ? `${mixed(v)} of a ${one}` : `${mixed(v)} ${v.n === v.d ? one : many}`

/** A question with one number for an answer. */
export function num(ask: string, answer: Q | number, options: NumberOptions = {}): FreshProblem {
	const v = value(answer)
	const write = { fraction, mixed: bothWays, decimal, money }[
		options.write ?? (options.over ? "mixed" : "decimal")
	]
	const unit = options.unit
	const behind =
		unit === undefined ? "" : /^[%°¢]/.test(unit) ? unit : ` ${unitFor(v, unit, options.write)}`
	const asMixed = options.form === "mixed" || /\d \d+\/\d/.test(ask)
	const said = options.over ? inParts(v, options.over, asMixed) : write(v)
	const times = v.n === 1 && v.d === 1 ? "" : isWhole(v) ? write(v) : `(${write(v)})`
	return {
		ask,
		answer: options.form === "pi" ? `${times}π${behind}` : said + behind,
		takes: {
			as: "number",
			value: v,
			...(unit === "%" ? { percent: true as const } : {}),
			...(options.form ? { form: options.form } : {}),
		},
		...(options.show ? { show: options.show } : {}),
	}
}

export const choice = (
	ask: string,
	choices: readonly string[],
	answer: string,
	show?: Model,
): FreshProblem => {
	if (!choices.includes(answer)) throw new Error(`"${answer}" is not a choice`)
	return { ask, answer, choices, ...(show ? { show } : {}) }
}

/** Two numbers with a blank between them for <, = or >. */
export const compare = (a: Q, b: Q, write: (v: Q) => string = decimal): FreshProblem =>
	choice(`${write(a)} ___ ${write(b)}`, ["<", "=", ">"], "<=>"[cmp(a, b) + 1]!)

export const list = (
	ask: string,
	values: readonly (Q | number)[],
	options: { ordered?: boolean; text?: string; write?: (v: Q) => string } = {},
): FreshProblem => {
	const all = values.map(value)
	return {
		ask,
		answer: options.text ?? all.map((v) => (options.write ?? decimal)(v)).join(", "),
		takes: { as: "list", values: all, ordered: options.ordered ?? true },
	}
}
export const point = (ask: string, x: number, y: number): FreshProblem =>
	list(ask, [x, y], { text: `(${commas(x)}, ${commas(y)})` })

/** One of several ways to write it; the first is the one printed. */
export const written = (ask: string, ...any: readonly string[]): FreshProblem => ({
	ask,
	answer: any[0]!,
	takes: { as: "text", any },
})

/** A set of stories that take turns. */
export const story = (
	r: Dice,
	turn: number,
	all: readonly ((r: Dice) => FreshProblem)[],
): FreshProblem => all[turn % all.length]!(r)
