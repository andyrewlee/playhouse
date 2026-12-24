import { describe, expect, test } from "bun:test"
import { addDays } from "./mastery"
import {
	earlierSets,
	factOf,
	isKnown,
	learned,
	mergeFacts,
	nextFact,
	quickMs,
	ROUND,
	setsFor,
	type Asked,
	type Fact,
	type FactKept,
} from "./facts"

const LEVELS = ["k3", "g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"] as const
const day = "2026-10-01"

/** Plays a round with a child who answers as `child` says, and gives back what is kept. */
const play = (
	level: (typeof LEVELS)[number],
	kept: Record<string, FactKept>,
	today: string,
	child: (f: Fact, times: number) => { right: boolean; ms: number },
) => {
	const asked: Asked[] = []
	for (;;) {
		const f = nextFact(level, kept, asked, today)
		if (!f) return { kept, asked }
		const a = child(f, asked.filter((x) => x.id === f.id).length)
		kept = { ...kept, [f.id]: learned(kept[f.id], a, quickMs(level, f), today) }
		asked.push({ id: f.id, ...a })
	}
}

describe("math facts", () => {
	test("every answer is right, and no fact is in two sets", () => {
		const seen = new Set<string>()
		for (const set of [...earlierSets("g8"), ...setsFor("g8")]) {
			expect(set.facts.length, set.id).toBeGreaterThan(3)
			for (const f of set.facts) {
				expect(seen.has(f.id), f.id).toBe(false)
				seen.add(f.id)
				expect(Number.isInteger(f.answer), f.id).toBe(true)
				const m = /^([−\d]+) ([+−×÷]) \(?([−\d]+)\)?$/.exec(f.ask)
				if (!m) continue
				const [a, b] = [m[1]!, m[3]!].map((n) => Number(n.replace("−", "-"))) as [number, number]
				const worked = { "+": a + b, "−": a - b, "×": a * b, "÷": a / b }[m[2]!]
				expect(f.answer, f.ask).toBe(worked!)
			}
		}
		for (const [id, answer] of [
			["pct 3/4", 75],
			["sq 12", 144],
			["root 169", 13],
			["cbrt 5", 5],
			["2^10", 1024],
			["10^0", 1],
		] as const)
			expect(factOf(id)?.fact.answer).toBe(answer)
		expect(factOf("2^10")?.fact.ask).toBe("2¹⁰")
	})

	test("the whole of 1 to 10 times 1 to 10 is learned by the end of Grade 3", () => {
		const ids = new Set(setsFor("g3").flatMap((s) => s.facts.map((f) => f.id)))
		for (let a = 1; a <= 10; a++)
			for (let b = a; b <= 10; b++) if (a > 1) expect(ids.has(`${b}x${a}`), `${b}x${a}`).toBe(true)
	})

	test("every level has something to learn", () => {
		for (const l of LEVELS) expect(setsFor(l).length, l).toBeGreaterThan(0)
	})

	test("a first round brings only a few facts a child doesn't know, again and again", () => {
		const { asked, kept } = play("g3", {}, day, (_, times) => ({ right: times > 0, ms: 9000 }))
		expect(asked).toHaveLength(ROUND)
		expect(Object.keys(kept)).toHaveLength(3)
	})

	test("a child who knows them isn't held back", () => {
		const { asked, kept } = play("g3", {}, day, () => ({ right: true, ms: 1500 }))
		expect(new Set(asked.map((a) => a.id)).size).toBe(ROUND)
		expect(Object.values(kept).every(isKnown)).toBe(true)
	})

	test("a miss comes back in the same round until it is right", () => {
		let missed = ""
		const { asked } = play("g3", {}, day, (f, times) => {
			missed ||= f.id
			return { right: f.id !== missed || times > 0, ms: 1500 }
		})
		const at = asked.flatMap((a, i) => (a.id === missed ? [i] : []))
		expect(at[1]! - at[0]!).toBe(3)
	})

	test("knowing a new fact takes more than one day, and it comes back later", () => {
		const quick = { right: true, ms: 1000 }
		let k = learned(undefined, { right: false, ms: 5000 }, 4000, day)
		for (let i = 0; i < 5; i++) k = learned(k, quick, 4000, day)
		expect(isKnown(k)).toBe(false)
		k = learned(k, quick, 4000, addDays(day, 1))
		k = learned(k, quick, 4000, addDays(day, 3))
		expect(isKnown(k)).toBe(true)
		expect(isKnown(learned(k, { right: false, ms: 900 }, 4000, addDays(day, 9)))).toBe(false)
	})

	test("a child who learns three a day knows Grade 3's facts well inside the year", () => {
		let kept: Record<string, FactKept> = {}
		const total = setsFor("g3").flatMap((s) => s.facts)
		let days = 0
		// Slow the first two times they meet a fact, quick after that; four rounds a week.
		const met = new Map<string, number>()
		for (; days < 180 && !total.every((f) => isKnown(kept[f.id])); days++) {
			const today = addDays(day, Math.floor(days * 1.75))
			kept = play("g3", kept, today, (f) => {
				met.set(f.id, (met.get(f.id) ?? 0) + 1)
				return { right: met.get(f.id)! > 1, ms: met.get(f.id)! > 2 ? 2000 : 8000 }
			}).kept
		}
		expect(days).toBeLessThan(144)
	})

	test("two devices keep the later word on each fact, and nothing made up", () => {
		expect(
			mergeFacts(
				{ "7x8": { box: 9, last: day }, "8x7": { box: 2, last: day }, nope: { box: 1, last: day } },
				{ "8x7": { box: 1, last: addDays(day, 1) } },
				"rubbish",
			),
		).toEqual({ "8x7": { box: 1, last: addDays(day, 1) } })
	})
})
