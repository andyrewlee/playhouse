/**
 * Math facts: the ones to know by heart in each grade, taught a few at a time and brought back just before
 * they fade. Regular, short fluency practice is one of the strongest recommendations in the What Works
 * Clearinghouse guide on helping children with math (guide 26, recommendation 6); learning a fact by a
 * strategy first and bringing it back at growing gaps is what makes it last. No clock is ever shown: how
 * quick an answer was only decides when the fact comes back. Pure functions over what is kept.
 */
import { gradeOfLevel, type LevelId } from "@playhouse/curriculum"
import { mergeWork } from "@playhouse/family/work"

export const FACTS_KEY = "playhouse-facts-v1"

export interface Fact {
	/** The same fact in any grade: "7x8", "15-9". */
	readonly id: string
	/** "7 × 8" */
	readonly ask: string
	readonly answer: number
}
export interface FactSet {
	readonly id: string
	readonly name: string
	/** How to work it out until it is known: what the parent says when the child is stuck. */
	readonly tip: string
	/** The grade that learns it, 0 for Kindergarten. */
	readonly grade: number
	readonly facts: readonly Fact[]
}

/** What is kept of a fact: how well it is known (0 to 5) and the day it was last asked. */
export interface FactKept {
	readonly box: number
	readonly last: string
	/** The moment it changed, in milliseconds, so the later of two answers in a day can be told on two devices. */
	readonly at?: number | undefined
}
export type FactsKept = Readonly<Record<string, FactKept>>

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

const plus = (a: number, b: number): Fact => ({
	id: `${Math.max(a, b)}+${Math.min(a, b)}`,
	ask: `${a} + ${b}`,
	answer: a + b,
})
const minus = (a: number, b: number): Fact => ({
	id: `${a}-${b}`,
	ask: `${a} − ${b}`,
	answer: a - b,
})
const times = (a: number, b: number): Fact => ({
	id: `${Math.max(a, b)}x${Math.min(a, b)}`,
	ask: `${a} × ${b}`,
	answer: a * b,
})
const over = (a: number, b: number): Fact => ({
	id: `${a}/${b}`,
	ask: `${a} ÷ ${b}`,
	answer: a / b,
})
const given = (id: string, ask: string, answer: number): Fact => ({ id, ask, answer })
/** Every pair of two lists that passes. */
const pairs = (
	as: readonly number[],
	bs: readonly number[],
	make: (a: number, b: number) => Fact,
	keep: (a: number, b: number) => boolean = () => true,
) => as.flatMap((a) => bs.filter((b) => keep(a, b)).map((b) => make(a, b)))
const signed = (n: number) => (n < 0 ? `−${-n}` : String(n))
const table = (n: number) => upTo(1, 10).map((k) => times(k, n))

const ALL: ReadonlyArray<FactSet> = [
	{
		id: "within-5",
		name: "Adding up to 5",
		tip: "Show it on one hand: 3 fingers and 2 more. For 1 more, just say the next number.",
		grade: 0,
		facts: [
			...upTo(1, 4).map((n) => plus(n, 1)),
			...pairs(upTo(2, 3), upTo(2, 3), plus, (a, b) => a >= b && a + b <= 5),
		],
	},
	{
		id: "from-5",
		name: "Taking away up to 5",
		tip: "Hold up the first number of fingers and fold some down. For 1 less, say the number just before.",
		grade: 0,
		facts: [
			...upTo(2, 5).map((n) => minus(n, 1)),
			...pairs(upTo(3, 5), upTo(2, 4), minus, (a, b) => a > b),
		],
	},
	{
		id: "make-10",
		name: "Partners of 10",
		tip: "Hold up ten fingers and fold some down. Look at what is left: 7 and 3 are always partners.",
		grade: 1,
		facts: [...upTo(1, 5).map((n) => plus(10 - n, n)), ...upTo(1, 9).map((n) => minus(10, n))],
	},
	{
		id: "within-10",
		name: "Adding up to 10",
		tip: "Start from the bigger number and count on: for 2 + 6, say six, then seven, eight.",
		grade: 1,
		facts: pairs(upTo(1, 9), upTo(1, 9), plus, (a, b) => a >= b && a + b <= 10),
	},
	{
		id: "from-10",
		name: "Taking away within 10",
		tip: "Turn it around. For 8 − 5, ask: 5 and what makes 8?",
		grade: 1,
		facts: pairs(upTo(6, 9), upTo(1, 8), minus, (a, b) => a > b),
	},
	{
		id: "doubles",
		name: "Doubles",
		tip: "Doubles come easily, and they unlock their neighbors: 6 + 6 is 12, so 6 + 7 is one more.",
		grade: 2,
		facts: upTo(6, 10).map((n) => plus(n, n)),
	},
	{
		id: "within-20",
		name: "Adding up to 20",
		tip: "Fill up the ten. For 8 + 5, move 2 across to make 10, and 3 are left: 13.",
		grade: 2,
		facts: pairs(upTo(2, 10), upTo(2, 10), plus, (a, b) => a > b && a + b > 10),
	},
	{
		id: "from-20",
		name: "Taking away within 20",
		tip: "Stop at ten on the way. For 13 − 5, take 3 to land on 10, then 2 more: 8.",
		grade: 2,
		facts: pairs(upTo(11, 18), upTo(2, 9), minus, (a, b) => a - b <= 9),
	},
	{
		id: "x2",
		name: "Times 2 and 10",
		tip: "Times 2 is a double. Times 10 moves every digit one place to the left.",
		grade: 3,
		facts: [...table(2), ...table(10)],
	},
	{
		id: "x5",
		name: "Times 5",
		tip: "Half of times 10: 10 × 8 is 80, so 5 × 8 is 40. A clock face counts by fives too.",
		grade: 3,
		facts: table(5),
	},
	{
		id: "x4",
		name: "Times 4",
		tip: "Double, then double again: 7, 14, 28.",
		grade: 3,
		facts: table(4),
	},
	{
		id: "x3",
		name: "Times 3",
		tip: "Double, then add one more group: 2 × 7 is 14, and 7 more is 21.",
		grade: 3,
		facts: table(3),
	},
	{
		id: "x9",
		name: "Times 9",
		tip: "Do times 10, then take one group away: 10 × 7 is 70, take 7, 63.",
		grade: 3,
		facts: table(9),
	},
	{
		id: "x6",
		name: "Times 6",
		tip: "Do times 5, then add one more group: 5 × 7 is 35, and 7 more is 42.",
		grade: 3,
		facts: table(6),
	},
	{
		id: "x8",
		name: "Times 7 and 8",
		tip: "Only a few are left. Times 8 is double, double, double. For 7 × 7, do 5 × 7 and 2 × 7, then add.",
		grade: 3,
		facts: [...table(8), ...table(7)],
	},
	{
		id: "div-easy",
		name: "Dividing by 2, 5 and 10",
		tip: "Ask it as a times question. For 35 ÷ 5: how many fives make 35?",
		grade: 3,
		facts: pairs([2, 5, 10], upTo(2, 10), (n, k) => over(n * k, n)),
	},
	{
		id: "div-rest",
		name: "Dividing by 3, 4, 6, 7, 8 and 9",
		tip: "Every times fact holds two division facts. If 6 × 8 is 48, then 48 ÷ 6 is 8 and 48 ÷ 8 is 6.",
		grade: 3,
		facts: pairs([3, 4, 6, 7, 8, 9], upTo(2, 10), (n, k) => over(n * k, n)),
	},
	{
		id: "x12",
		name: "Times 11 and 12",
		tip: "Times 12 is times 10 plus times 2: 12 × 7 is 70 and 14, 84.",
		grade: 4,
		facts: [...upTo(2, 12).map((k) => times(k, 11)), ...upTo(2, 12).map((k) => times(k, 12))],
	},
	{
		id: "tens",
		name: "Times tens and hundreds",
		tip: "Do the small fact, then the places: 6 × 40 is 6 × 4 tens, 24 tens, 240.",
		grade: 5,
		facts: [
			...[30, 40, 60, 70, 80].flatMap((t) => [4, 6, 7].map((n) => times(n, t))),
			...[
				[180, 6],
				[240, 8],
				[280, 7],
				[350, 7],
				[420, 60],
				[540, 90],
				[560, 80],
				[630, 9],
			].map(([a, b]) => over(a!, b!)),
		],
	},
	{
		id: "percent",
		name: "Fractions as percents",
		tip: "Percent means out of 100. One fourth of 100 is 25, so 3/4 is 75 percent.",
		grade: 6,
		facts: (
			[
				[1, 2],
				[1, 4],
				[3, 4],
				[1, 5],
				[2, 5],
				[3, 5],
				[4, 5],
				[1, 10],
				[3, 10],
				[7, 10],
				[9, 10],
				[1, 20],
				[1, 25],
				[1, 50],
				[1, 100],
			] as const
		).map(([a, b]) => given(`pct ${a}/${b}`, `${a}/${b} = ?%`, (100 * a) / b)),
	},
	{
		id: "squares",
		name: "Squares",
		tip: "A square number is a times fact with itself: 12² is 12 × 12.",
		grade: 6,
		facts: [...upTo(2, 13), 15, 20, 25].map((n) => given(`sq ${n}`, `${n}²`, n * n)),
	},
	{
		id: "signed-add",
		name: "Adding and subtracting below zero",
		tip: "Think of money: −3 is owing 3 dollars. Taking away a debt leaves you richer, so 4 − (−2) is 6.",
		grade: 7,
		facts: [
			...(
				[
					[-3, 5],
					[-8, 3],
					[6, -9],
					[-4, -5],
					[-7, 7],
					[-2, -6],
					[9, -4],
					[-10, 4],
				] as const
			).map(([a, b]) =>
				given(`s ${a}+${b}`, `${signed(a)} + ${b < 0 ? `(${signed(b)})` : b}`, a + b),
			),
			...(
				[
					[3, 8],
					[-2, 5],
					[4, -2],
					[-6, -4],
					[-1, -9],
					[7, -3],
					[-5, 5],
					[2, 10],
				] as const
			).map(([a, b]) =>
				given(`s ${a}-${b}`, `${signed(a)} − ${b < 0 ? `(${signed(b)})` : b}`, a - b),
			),
		],
	},
	{
		id: "signed-times",
		name: "Multiplying and dividing below zero",
		tip: "Do the fact you know, then the sign: same signs make a positive, different signs a negative.",
		grade: 7,
		facts: [
			...(
				[
					[-3, 6],
					[-7, -8],
					[4, -9],
					[-5, -5],
					[8, -6],
					[-9, 7],
				] as const
			).map(([a, b]) =>
				given(`s ${a}x${b}`, `${signed(a)} × ${b < 0 ? `(${signed(b)})` : b}`, a * b),
			),
			...(
				[
					[-24, 6],
					[-45, -9],
					[56, -8],
					[-36, 4],
					[-63, -7],
					[48, -6],
				] as const
			).map(([a, b]) =>
				given(`s ${a}/${b}`, `${signed(a)} ÷ ${b < 0 ? `(${signed(b)})` : b}`, a / b),
			),
		],
	},
	{
		id: "roots",
		name: "Square roots and cubes",
		tip: "A root asks the question backward: √49 asks which number times itself makes 49.",
		grade: 8,
		facts: [
			...[...upTo(2, 13), 15, 20].map((n) => given(`root ${n * n}`, `√${n * n}`, n)),
			...[2, 3, 4, 5, 10].map((n) => given(`cube ${n}`, `${n}³`, n ** 3)),
			...[2, 3, 4, 5].map((n) => given(`cbrt ${n}`, `∛${n ** 3}`, n)),
		],
	},
	{
		id: "powers",
		name: "Powers",
		tip: "Each step up multiplies once more: 2, 4, 8, 16, 32. A small 0 on any number but 0 makes 1: 5⁰ = 1.",
		grade: 8,
		facts: [
			...upTo(4, 10).map((n) => given(`2^${n}`, `2${sup(n)}`, 2 ** n)),
			...[4, 5].map((n) => given(`3^${n}`, `3${sup(n)}`, 3 ** n)),
			...[0, 4, 6].map((n) => given(`10^${n}`, `10${sup(n)}`, 10 ** n)),
			given("5^4", "5⁴", 625),
			given("7^0", "7⁰", 1),
		],
	},
]

function sup(n: number): string {
	return String(n)
		.split("")
		.map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)])
		.join("")
}

/** A fact belongs to the first set that has it: 3 × 4 is learned with the fours, and not again. */
const SETS: ReadonlyArray<FactSet> = (() => {
	const seen = new Set<string>()
	return ALL.map((set) => ({
		...set,
		facts: set.facts.filter((f) => !seen.has(f.id) && seen.add(f.id)),
	}))
})()
const BY_ID = new Map(SETS.flatMap((s) => s.facts.map((f) => [f.id, { fact: f, set: s }] as const)))
export const factOf = (id: string) => BY_ID.get(id)

/** The lesson that teaches each set. Its facts wait until the child's math is past it. */
export const TAUGHT_IN: Readonly<Record<string, string>> = {
	"within-5": "k3-m06-l06",
	"from-5": "k3-m07-l06",
	"make-10": "g1-m01-l02",
	"within-10": "g1-m01-l01",
	"from-10": "g1-m01-l04",
	doubles: "g2-m01-l01",
	"within-20": "g2-m01-l01",
	"from-20": "g2-m01-l02",
	x2: "g3-m03-l01",
	x5: "g3-m03-l01",
	x4: "g3-m03-l02",
	x3: "g3-m03-l02",
	x9: "g3-m03-l03",
	x6: "g3-m03-l02",
	x8: "g3-m03-l03",
	"div-easy": "g3-m03-l01",
	"div-rest": "g3-m03-l03",
	x12: "g4-m05-l04",
	tens: "g5-m03-l04",
	percent: "g6-m02-l01",
	squares: "g6-m08-l01",
	"signed-add": "g7-m03-l04",
	"signed-times": "g7-m04-l03",
	roots: "g8-m02-l03",
	powers: "g8-m02-l02",
}

/** Before Kindergarten there are no facts to learn by heart: counting real things comes first. */
export const hasFacts = (level: LevelId): boolean => level !== "k1" && level !== "k2"
const gradeOf = (level: LevelId) => Math.max(0, gradeOfLevel(level) ?? 0)

/** This grade's sets, or the last ones before it when a grade adds none. */
export const setsFor = (level: LevelId): readonly FactSet[] =>
	SETS.filter((s) => s.grade === gradeOf(level))
export const earlierSets = (level: LevelId): readonly FactSet[] =>
	SETS.filter((s) => s.grade < gradeOf(level))

/**
 * This grade's sets a child can meet: those whose lesson their math is `past`, and any they have begun.
 * Until the first one opens, rounds use earlier grades' facts. Kindergarten has none before it, so its first
 * set is always open.
 */
export function openSets(
	level: LevelId,
	kept: FactsKept,
	past: (lessonId: string) => boolean,
): readonly FactSet[] {
	const own = setsFor(level)
	const open = own.filter((s) => past(TAUGHT_IN[s.id]!) || s.facts.some((f) => kept[f.id]))
	return open.length > 0 || earlierSets(level).length > 0 ? open : own.slice(0, 1)
}

// ---------------------------------------------------------------- how well a fact is known

/** Days until a fact comes back, by its box. */
const GAP = [0, 1, 2, 5, 12, 30] as const
export const KNOWN = 3
export const isKnown = (kept: FactKept | undefined) => (kept?.box ?? 0) >= KNOWN

const daysBetween = (a: string, b: string) =>
	Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
const isDue = (k: FactKept, today: string) => daysBetween(k.last, today) >= GAP[k.box]!

/** Quick enough to have remembered it rather than worked it out. Small hands and long answers get longer. */
export const quickMs = (level: LevelId, fact: Fact): number =>
	(gradeOf(level) <= 1 ? 6000 : gradeOf(level) === 2 ? 5000 : 4000) +
	700 * (String(fact.answer).length - 1)

/**
 * What an answer changes. A fact answered right and at once the first time it is asked was known already.
 * After that a fact climbs one box a day at most, so knowing it takes more than one day.
 */
export function learned(
	kept: FactKept | undefined,
	answer: { readonly right: boolean; readonly ms: number },
	quick: number,
	today: string,
): FactKept {
	const fast = answer.right && answer.ms <= quick
	if (!kept) return { box: fast ? KNOWN : answer.right ? 1 : 0, last: today }
	if (!answer.right) return { box: isKnown(kept) ? 1 : 0, last: today }
	if (!fast) return { box: Math.max(1, Math.min(kept.box, KNOWN)), last: today }
	const again = kept.last === today && kept.box >= 1
	return { box: again ? kept.box : Math.min(5, kept.box + 1), last: today }
}

// ---------------------------------------------------------------- a round

export const ROUND = 20
/** New facts that weren't known, in one round: a few stick, many don't. */
const NEW_LIMIT = 3

export interface Asked {
	readonly id: string
	readonly right: boolean
	readonly ms: number
}

/** Mixes a list the same way for the same day. */
const mixed = <A extends { readonly id: string }>(list: readonly A[], day: string): A[] => {
	const weight = (id: string) => {
		let n = 7
		for (const c of `${day} ${id}`) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0
		return Math.imul(n ^ (n >>> 13), 2654435761) >>> 0
	}
	return [...list].sort((a, b) => weight(a.id) - weight(b.id))
}

/**
 * The next fact of a round, or nothing when the round is over. A miss comes back two questions later, until
 * it is right. Between those come facts that are due, then new ones, a few at a time. `open` is this grade's
 * open sets; every earlier grade's are always open, and a later grade's facts once begun keep coming back.
 */
export function nextFact(
	level: LevelId,
	kept: FactsKept,
	asked: readonly Asked[],
	today: string,
	open: readonly FactSet[],
): Fact | undefined {
	if (asked.length >= ROUND || !hasFacts(level)) return undefined
	const last = new Map(asked.map((a, i) => [a.id, { ...a, at: i }]))
	const back = [...last.values()].find((a) => !a.right && asked.length - a.at > 2)
	if (back) return factOf(back.id)?.fact

	const own = open.flatMap((s) => s.facts)
	const before = [...earlierSets(level)].reverse().flatMap((s) => s.facts)
	const later = SETS.filter((s) => s.grade > gradeOf(level))
		.flatMap((s) => s.facts)
		.filter((f) => kept[f.id])
	const left = [...own, ...before, ...later].filter((f) => !last.has(f.id))
	const due = mixed(
		left.filter((f) => kept[f.id] && isDue(kept[f.id]!, today)),
		today,
	).sort((a, b) => kept[a.id]!.box - kept[b.id]!.box)
	const first = new Map<string, Asked>()
	for (const a of asked) if (!first.has(a.id)) first.set(a.id, a)
	const hard = [...first.values()].filter(
		(a) => a.ms >= 0 && (kept[a.id]?.last === today ? !isKnown(kept[a.id]) : false),
	).length
	const isNew = (f: Fact) => !kept[f.id]
	const fresh =
		hard >= NEW_LIMIT
			? undefined
			: ((asked.length % 2 ? before.find(isNew) : undefined) ??
				own.find(isNew) ??
				before.find(isNew))
	// Two old ones to each new one while there are old ones due.
	if (due[0] && (asked.length % 3 !== 2 || !fresh)) return due[0]
	if (fresh) return fresh
	const rest = mixed(
		left.filter((f) => kept[f.id]),
		today,
	).sort((a, b) => kept[a.id]!.box - kept[b.id]!.box)
	if (rest[0]) return rest[0]
	// Everything met so far has been asked: go around again, oldest first.
	const [oldest] = [...last.values()].sort((a, b) => a.at - b.at)
	return oldest && asked.length - oldest.at > 2 ? factOf(oldest.id)?.fact : undefined
}

export const knownIn = (set: FactSet, kept: FactsKept): number =>
	set.facts.filter((f) => isKnown(kept[f.id])).length

/** The set a child is learning: the first open one with something not yet known. */
export const learningNow = (open: readonly FactSet[], kept: FactsKept): FactSet | undefined =>
	open.find((s) => knownIn(s, kept) < s.facts.length)

// ---------------------------------------------------------------- what is kept

/** The facts that can be read, of one copy or more: the later word on each. */
export function mergeFacts(...lists: readonly unknown[]): FactsKept {
	let out: FactsKept = {}
	for (const list of lists) {
		if (typeof list !== "object" || list === null) continue
		const good: Record<string, FactKept> = {}
		for (const [id, k] of Object.entries(list as Record<string, Partial<FactKept> | null>)) {
			if (!BY_ID.has(id) || !k || typeof k.last !== "string") continue
			if (!Number.isInteger(k.box) || k.box! < 0 || k.box! > 5) continue
			good[id] = {
				box: k.box!,
				last: k.last,
				...(typeof k.at === "number" ? { at: k.at } : {}),
			}
		}
		out = mergeWork("facts", out, good) as FactsKept
	}
	return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)))
}

export function loadFacts(): FactsKept {
	try {
		return mergeFacts(JSON.parse(localStorage.getItem(FACTS_KEY) ?? "{}"))
	} catch {
		return {}
	}
}

/**
 * Keeps what a round changed, over what is here now: another device's work may have come in meanwhile.
 * `learned` gives a fact no moment, so one without it that differs from what is here is new.
 */
export function saveFacts(facts: FactsKept, now: number = Date.now()): FactsKept {
	const here = loadFacts()
	const same = (a: FactKept, b: FactKept | undefined) => a.box === b?.box && a.last === b?.last
	const kept = mergeFacts(
		here,
		Object.fromEntries(
			Object.entries(facts).map(([id, k]) => [
				id,
				k.at === undefined && !same(k, here[id]) ? { ...k, at: now } : k,
			]),
		),
	)
	try {
		localStorage.setItem(FACTS_KEY, JSON.stringify(kept))
	} catch {
		// ignore
	}
	return kept
}
