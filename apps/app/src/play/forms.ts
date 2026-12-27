/**
 * A question with a number for an answer, asked so that the number has to be made and not found: gone to on
 * a number line, or built from weights and weighed. And several short ones together: put in order of their
 * answers, or each carried to where its answer belongs. This serves every math lesson, from what its screens
 * and its new problems already ask; a question whose answer isn't settled without its choices ("Which is a
 * multiple of 7?") stays as it is.
 */
import {
	gradeOfLevel,
	inWords,
	readNumber,
	type Form,
	type LevelId,
	type PlaySpec,
} from "@playhouse/curriculum"
import { cycle, randInt, shuffle, type Rng } from "../engine/rng"
import { amount } from "./adding"
import type { Item, Pick, Question } from "./questions"

/** A number as it is written among the choices: what is before and after it, and its worth as n/d. */
interface Written {
	readonly before: string
	readonly n: number
	readonly d: number
	readonly after: string
}
const NUMBER = /^([−-]?)(\$?)(\d[\d,]*(?:\.\d+)?(?: \d+\/\d+)?(?:\/\d+)?)(.*)$/

function numberIn(label: string): Written | null {
	const m = NUMBER.exec(label.trim().replace(/^x = /, ""))
	const value = m && readNumber(`${m[1]}${m[3]}`)
	if (!m || !value) return null
	const after = m[4]!
	return /^(| ?[%°¢]| [a-z][a-z .]*[²³]?)$/i.test(after)
		? { before: m[2]!, n: value.n, d: value.d, after }
		: null
}
/** One foot and two feet are the same unit; feet and square feet are not. */
const unitOf = ({ before, after }: Written) =>
	before +
	after
		.trim()
		.toLowerCase()
		.replace(/\bfoot\b/, "feet")
		.replace(/\binch\b/, "inche")
		.replace(/s$/, "")

/** Which of several numbers, or about how much, or written how: without its choices nobody could say. */
const NEEDS_CHOICES =
	/\b(which|about|estimate|roughly|closest|could|might|best|reasonable|sensible|true|equivalent|same as|same amount|lowest terms|simplif\w+|scientific|not|who|either|unit)\b|\bor \d/i
/** "Which number" that only one number can be. */
const ONE_NUMBER =
	/^which number (makes this true|comes|is (a )?ten and|is \d+ (more|less) than|says|do these|is missing)\b/i
/** More or fewer, of two groups that are both shown. */
const COMPARED =
	/\b(more|fewer|less|greater|bigger|smaller)\? ?(tap (it|the)\b.*)?$|\bthe one with\b/i

interface Numbered {
	readonly q: Pick
	readonly answer: Written
	readonly others: readonly Written[]
}
/** A question that has one number for its answer, whatever there is to choose from. */
export function numbered(q: Question): Numbered | null {
	if (q.aim !== "pick") return null
	const { say } = q
	const equation = q.show?.t === "text" && q.show.text.includes("?")
	if (!equation && !ONE_NUMBER.test(say)) {
		if (NEEDS_CHOICES.test(say)) return null
		if (COMPARED.test(say) && !/\bhow (many|much)\b/i.test(say)) return null
	}
	const all = q.choices.map(({ visual, label }) =>
		// a group is counted, and "3 dogs" is its number only when how many is asked
		visual.t === "course" && (visual.v.picture || visual.v.model || visual.v.shape)
			? null
			: numberIn(label),
	)
	const answer = all[q.answer]
	if (!answer || all.some((each) => each === null || unitOf(each) !== unitOf(answer))) return null
	return {
		q,
		answer,
		others: all.filter((each, i) => i !== q.answer && each !== null) as Written[],
	}
}

const divisor = (a: number, b: number): number => (b === 0 ? Math.abs(a) : divisor(b, a % b))
const multiple = (a: number, b: number) => (a / divisor(a, b)) * b

/** Fractions with more parts than this are for paper. */
const MOST_PARTS = 12
/** Marks on a line: fewer for somebody who goes from one to the next with a whole step or a jump. */
const MARKS = { usual: 20, steps: 10 } as const

/** The most on a line with both sides of zero. */
const MOST_MARKS = 30
/** The biggest of 1, 2, 5, 10, 20 and so on that goes into a number: nobody counts along a line by sevens. */
function nice(shared: number): number {
	let step = 1
	while (shared > 0 && shared % (step * 10) === 0) step *= 10
	return shared % (step * 5) === 0 && shared > 0
		? step * 5
		: shared % (step * 2) === 0 && shared > 0
			? step * 2
			: step
}

const isDecimal = (d: number) => d === 10 || d === 100 || d === 1000

/** Everything as whole counts of one part, or null when no line could show it. */
function counted({ q, answer, others }: Numbered) {
	const decimals = Math.max(
		0,
		...q.choices.map(({ label }) => /\.(\d+)/.exec(label)?.[1]?.length ?? 0),
	)
	if (decimals > 3) return null
	const written = q.choices.some(({ label }) => /\d\/\d/.test(label))
	const near = others.filter(({ d }) => multiple(answer.d, d) <= MOST_PARTS)
	const d =
		decimals > 0 && !written
			? 10 ** decimals
			: [answer, ...near].reduce((m, w) => multiple(m, w.d), 1)
	if (!isDecimal(d) && d > MOST_PARTS) return null
	if (d % answer.d !== 0) return null
	const at = (w: Written) => (w.n * d) / w.d
	return { d, answer: at(answer), others: others.map(at).filter(Number.isInteger) }
}

/** The unit behind every number, when it is written the same for one and for many. */
const behind = (after: string) =>
	/^ ?[%°¢]$|^ (cm|mm|m|km|kg|g|ml|mL|L|ft|in|yd)$/.test(after) ? after : ""

/** Whether the answer can be read in the question itself: "Tap the 10", "Round 987". */
const inTheAsk = (q: Pick): boolean => {
	const label = q.choices[q.answer]!.label
	const at = q.say.replace(/,/g, "").indexOf(label.replace(/,/g, ""))
	return at >= 0 && /(^|\. )(tap|find|show|where|go to|stand|which number says)\b/i.test(q.say)
}

/** "Tap how many" is for a screen. */
const said = (say: string) =>
	say
		.replace(/ ?\bTap (it|the (right )?(number|numeral|answer)|how many)\.$/i, "")
		.replace(/\bTap (the )?((number|numeral) )?(?=\S+\.$)/i, "Find ")

/** Questions that go on from numbers they name: a line for them has those numbers on it too. */
const GOES_ON = /\b(after|before|next|between|missing)\b|\d, \d/i
const NUMBER_NAMES: ReadonlyMap<string, number> = new Map(
	// "one" is mostly no number: "which one comes next"
	Array.from({ length: 119 }, (_, i) => [inWords(i + 2), i + 2]),
)
/** The whole numbers a question names, in figures or in words. */
function namedIn({ say, show }: Pick): readonly number[] {
	const text = `${say} ${show?.t === "text" ? show.text : ""}`
		.replace(/(\d),(?=\d{3})/g, "$1")
		.toLowerCase()
	return [...text.matchAll(/\d+|[a-z]+(-[a-z]+)?/g)].flatMap(([word]) =>
		/^\d/.test(word) ? Number(word) : (NUMBER_NAMES.get(word) ?? []),
	)
}

/** The question asked of a number line. */
export function onLine(q: Question, level: LevelId, steps: boolean, rng: Rng): Question | null {
	// a number line is for whoever knows the numbers on it
	if (level === "k1") return null
	const found = numbered(q)
	const all = found && counted(found)
	if (!found || !all) return null
	const { d, answer, others } = all
	const grade = gradeOfLevel(level) ?? 0
	const marks = steps ? MARKS.steps : MARKS.usual
	const everyone = [answer, ...others]
	const fraction = d > 1 && !isDecimal(d)
	const size = Math.max(...everyone.map(Math.abs))
	const negative = everyone.some((n) => n < 0)

	const named = d === 1 && GOES_ON.test(q.say) ? namedIn(found.q) : []
	const row = [answer, ...named]
	const rowStep = nice(row.reduce(divisor, 0))
	const rowLong = (Math.max(...row) - Math.min(...row)) / rowStep

	let step = 1
	let min: number
	let count: number = marks
	const shared = fraction ? 1 : nice(everyone.reduce(divisor, 0))
	if (negative) {
		// both sides of zero, the same way out: a line of only one side would say which it is on
		step = shared
		const out = Math.max(5, Math.ceil(size / step / 5) * 5)
		if (2 * out > MOST_MARKS || fraction) return null
		;[min, count] = [-out * step, 2 * out]
	} else if (d === 1 && size <= 10) {
		;[min, count] = [0, 10]
	} else if (d === 1 && size <= 20 && !steps) min = 0
	else if (named.length > 0 && rowLong > 0 && rowLong <= marks) {
		// 70, 80, 90: from a round number at or before the first of them, and in their own steps
		step = rowStep
		const low = Math.min(...row) / step
		min = [10, 5, 1].map((by) => Math.floor(low / by) * by).find((m) => low + rowLong <= m + marks)!
		if (low + rowLong - min <= MARKS.steps) count = MARKS.steps
		min *= step
	} else {
		// from one mark to the next: what every choice is made of, when they fit, or the answer's own size
		const [low, high] = [Math.min(...everyone), Math.max(...everyone)]
		if ((high - low) / shared <= marks - 2) step = shared
		else if (answer !== 0 && !fraction) while (answer % (step * 10) === 0) step *= 10
		const span = (high - low) / step
		const fits = span <= marks
		// a whole is a whole: a line of thirds is marked from one whole to another
		const round = fraction ? d : 5
		const slack = Math.max(0, Math.floor(marks - span))
		const from = fits
			? low / step - randInt(rng, Math.min(1, slack), slack)
			: answer / step - randInt(rng, 2, marks - 2)
		min = Math.max(0, Math.ceil(from / round) * round * step)
		if (min > low && fits) min = Math.floor(low / step / round) * round * step
		if (fraction) count = Math.max(round, Math.floor(marks / round) * round)
		while (min + count * step < answer) min += round * step
		// a short line is easier to read than a long one with an empty end
		if (!fraction && (Math.max(answer, fits ? high : 0) - min) / step <= MARKS.steps)
			count = MARKS.steps
	}
	const max = min + count * step
	if ((answer - min) % step !== 0 || answer < min || answer > max) return null
	const scale = isDecimal(d) ? d : 1
	const label = grade < 2 || (count <= 10 && !fraction) ? 1 : fraction && step === 1 ? d : 5
	const { before, after } = found.answer
	const unit = behind(after)
	return {
		aim: "place",
		...(q.borrowed && { borrowed: q.borrowed }),
		on: "line",
		say: said(q.say),
		...(found.q.aloud !== undefined && { aloud: found.q.aloud }),
		...(found.q.show && { show: found.q.show }),
		x: {
			min: min / scale,
			max: max / scale,
			step: step / scale,
			label,
			...(fraction && { parts: d }),
			...(before && { before }),
			...(unit && { after: unit }),
		},
		at: [[answer / scale]],
		tells: !inTheAsk(found.q),
	}
}

/** Weights to build a number from: tens and ones, with halfway ones when it would take too many. */
const WEIGHTS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000] as const
const MOST_WEIGHTS = 8
/** Two or three of them, the tens and ones first. */
const SETS: readonly (readonly number[])[] = WEIGHTS.flatMap((a, i) =>
	WEIGHTS.slice(i + 1).flatMap((b, j) => [
		[a, b],
		...WEIGHTS.slice(i + j + 2).map((c) => [a, b, c]),
	]),
)
const isTen = (w: number) => w === 1 || w === 10 || w === 100 || w === 1000
/** How many it takes, the biggest first, or Infinity when they don't make it. */
function taken(target: number, all: readonly number[]): number {
	let left = target
	let used = 0
	for (const w of all.toReversed()) {
		used += Math.floor(left / w)
		left %= w
	}
	return left === 0 ? used : Infinity
}
function weightsFor(target: number): readonly number[] | null {
	let best: readonly number[] | null = null
	let least = Infinity
	for (const all of SETS) {
		if (all.at(-1)! >= target) continue
		const used = taken(target, all)
		if (used > MOST_WEIGHTS) continue
		// a set of three leaves more to think about, and tens and ones are what a number is made of
		const cost = used + 3 * all.filter((w) => !isTen(w)).length + (all.length === 2 ? 1 : 0)
		if (cost < least) [best, least] = [all, cost]
	}
	return best
}

/** The question asked of a scale: the answer is built and then weighed. */
export function weighed(q: Question, level: LevelId): Question | null {
	// before Kindergarten a scale with numbers on it is one thing too many
	if (level === "k1" || level === "k2") return null
	const found = numbered(q)
	const all = found && counted(found)
	if (!found || !all || all.answer < 3 || inTheAsk(found.q)) return null
	const { d, answer } = all
	const values =
		d > 1 && !isDecimal(d)
			? answer > d && answer / d + (answer % d) <= MOST_WEIGHTS
				? [1, d]
				: null
			: weightsFor(answer)
	if (values === null) return null
	const scale = isDecimal(d) ? d : 1
	return {
		aim: "weigh",
		...(q.borrowed && { borrowed: q.borrowed }),
		say: said(q.say),
		...(found.q.aloud !== undefined && { aloud: found.q.aloud }),
		...(found.q.show && { show: found.q.show }),
		target: answer / scale,
		values: values.map((v) => v / scale),
		...(scale === 1 && d > 1 && { parts: d }),
	}
}

/** Something short to work out, and what it comes to. */
interface Fact {
	readonly item: Item
	readonly value: number
}
const LONGEST_FACT = 15
const textItem = (label: string): Item => ({ visual: { t: "text", text: label }, label })

/** A bare fact, "6 × 7", out of a question that asks what it makes. */
function factOf(q: Question): Fact | null {
	const found = numbered(q)
	if (!found) return null
	const text = found.q.show?.t === "text" ? found.q.show.text : found.q.say
	const m = /^(.+?) = (?:___|\?)$/.exec(text) ?? /^(?:___|\?) = (.+)$/.exec(text)
	const bare = m?.[1]
	if (bare === undefined || bare.length > LONGEST_FACT || !/[+−\-×÷]/.test(bare)) return null
	if (/[?_=,;]|[a-z]{2}/i.test(bare)) return null
	return { item: textItem(bare), value: found.answer.n / found.answer.d }
}

const differs = <T>(all: readonly T[], by: (each: T) => string | number): T[] => [
	...new Map(all.map((each) => [by(each), each])).values(),
]

const IN_ORDER = 4
const SORTED = 6
/** Digits in a fact that is worked out in the head, and in one whose size can be seen. */
const DIGITS = { exactly: 5, about: 7 } as const
const digitsIn = ({ item }: Fact) => item.label.match(/\d/g)?.length ?? 0
/** 43,680 is about 40,000. */
const about = (value: number): number => {
	if (value < 20) return Math.round(value)
	const ten = 10 ** Math.floor(Math.log10(value))
	return value / ten < 2
		? Math.round((value / ten) * 10) * (ten / 10)
		: Math.round(value / ten) * ten
}

/** Several facts to put in order of what they come to. */
function ordered(facts: readonly Fact[], rng: Rng, want: number): Question[] {
	const apart = differs(facts, ({ item }) => item.label).filter(
		(fact) => digitsIn(fact) <= DIGITS.exactly,
	)
	const out: Question[] = []
	const seen = new Set<string>()
	for (let tries = 0; out.length < want && tries < want * 12; tries++) {
		const some = differs(shuffle(rng, apart), ({ value }) => value).slice(0, IN_ORDER)
		if (some.length < IN_ORDER) return out
		const items = some.toSorted((a, b) => a.value - b.value).map(({ item }) => item)
		const key = items.map(({ label }) => label).join()
		if (seen.has(key)) continue
		seen.add(key)
		out.push({ aim: "order", say: "Work each one out. Get the smallest answer first.", items })
	}
	return out
}

/** Facts sorted by whether they come to more than a number or less: often seen without working it out. */
function moreOrLess(facts: readonly Fact[], rng: Rng, want: number): Question[] {
	const apart = differs(facts, ({ item }) => item.label).filter(
		(fact) => digitsIn(fact) <= DIGITS.about,
	)
	const out: Question[] = []
	const seen = new Set<string>()
	for (let tries = 0; out.length < want && tries < want * 20; tries++) {
		const some = shuffle(rng, apart).slice(0, SORTED + 2)
		if (some.length < SORTED) return out
		const values = some.map(({ value }) => value).toSorted((a, b) => a - b)
		const by = about(values[Math.floor(values.length / 2)]!)
		const items = some.filter(({ value }) => value !== by).slice(0, SORTED)
		const over = items.filter(({ value }) => value > by).length
		const key = [by, ...items.map(({ item }) => item.label).toSorted()].join()
		if (items.length < SORTED || over < 2 || items.length - over < 2 || seen.has(key)) continue
		seen.add(key)
		const than = amount(by).replace(/\B(?=(\d{3})+$)/g, ",")
		out.push({
			aim: "sort",
			say: `Is the answer less than ${than}, or more?`,
			bins: [textItem(`less than ${than}`), textItem(`more than ${than}`)],
			items: items.map(({ item, value }) => ({ ...item, bin: value > by ? 1 : 0 })),
		})
	}
	return out
}

const LONGEST_SORTED = 26
/** What is asked of each thing, when several questions have the same answers to give: a sign, or true or false. */
const FRAMES: readonly { readonly ask: RegExp; readonly say: string }[] = [
	{ ask: /^True or false\? (.+)$/i, say: "Is it true or false?" },
	{ ask: /^Is this equation true or false\? (.+)$/i, say: "Is it true or false?" },
	{ ask: /^(\S.* (?:___|\?) \S.*)$/, say: "Which sign goes in the gap?" },
	{
		ask: /^Which sign (?:goes between|makes this true\?) (\S+ (?:and|\?) \S+?)[.?]?$/i,
		say: "Which sign goes in the gap?",
	},
]
/** Questions with the same few answers, asked together: each is carried to its answer. */
function sameAnswers(all: readonly Question[], rng: Rng, want: number): Question[] {
	const groups = new Map<
		string,
		{ say: string; bins: string[]; items: (Item & { bin: number })[] }
	>()
	for (const q of all) {
		if (q.aim !== "pick" || q.choices.length > 3) continue
		for (const { ask, say } of FRAMES) {
			const thing = ask.exec(q.say)?.[1]?.replace(/ and | (___|\?) /, " ⬜ ")
			if (thing === undefined || thing.length > LONGEST_SORTED) continue
			const bins = q.choices.map(({ label }) => label).toSorted()
			if (say.includes("sign") !== bins.every((bin) => /^[<=>]$/.test(bin))) continue
			const key = say + bins.join("|")
			const group = groups.get(key) ?? { say, bins, items: [] }
			group.items.push({ ...textItem(thing), bin: bins.indexOf(q.choices[q.answer]!.label) })
			groups.set(key, group)
			break
		}
	}
	const best = [...groups.values()]
		.map((group) => ({ ...group, items: differs(group.items, ({ label }) => label) }))
		.toSorted((a, b) => b.items.length - a.items.length)[0]
	if (best === undefined || best.items.length < SORTED) return []
	return Array.from({ length: want }, (): Question => {
		const items = cycle(rng, best.items, SORTED)
		return { aim: "sort", say: best.say, bins: best.bins.map(textItem), items }
	}).filter((q) => q.aim === "sort" && new Set(q.items.map(({ bin }) => bin)).size > 1)
}

/** A lesson's questions in one form, up to `want` of them. */
export function inForm(
	form: Form,
	all: readonly Question[],
	level: LevelId,
	spec: { readonly you: PlaySpec["you"] },
	rng: Rng,
	want: number,
): Question[] {
	// a whole body can't stand on one of twenty marks: only a hand or a finger is that exact
	const steps = spec.you !== "hands"
	switch (form) {
		case "line":
		case "weigh": {
			const made = all.flatMap(
				(q) => (form === "line" ? onLine(q, level, steps, rng) : weighed(q, level)) ?? [],
			)
			return differs(made, ({ say, ...q }) =>
				JSON.stringify([
					say,
					q.aim === "place" ? [q.at, q.show] : q.aim === "weigh" ? [q.target, q.show] : 0,
				]),
			).slice(0, want)
		}
		case "order":
			return ordered(
				all.flatMap((q) => factOf(q) ?? []),
				rng,
				want,
			)
		case "sort": {
			const same = sameAnswers(all, rng, want)
			return same.length >= want
				? same
				: moreOrLess(
						all.flatMap((q) => factOf(q) ?? []),
						rng,
						want,
					)
		}
	}
}
