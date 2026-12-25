import { describe, expect, test } from "bun:test"
import { FACTS_BEGIN, type LogEntry } from "@playhouse/curriculum"
import { courseLesson } from "../course/data"
import { mathLevel, pastInMath } from "../parent/mathpast"
import { levelTracks } from "../parent/year"
import { withSetup, withSubject } from "../state/setup"
import { addDays } from "./mastery"
import {
	earlierSets,
	factOf,
	isKnown,
	learned,
	mergeFacts,
	nextFact,
	openSets,
	quickMs,
	ROUND,
	setsFor,
	TAUGHT_IN,
	type Asked,
	type Fact,
	type FactKept,
} from "./facts"
import { DEFAULT_SETTINGS, type Settings } from "./settings"

const LEVELS = ["k3", "g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"] as const
const day = "2026-10-01"

/** Plays a round with a child who answers as `child` says, and gives back what is kept. */
const play = (
	level: (typeof LEVELS)[number],
	kept: Record<string, FactKept>,
	today: string,
	child: (f: Fact, times: number) => { right: boolean; ms: number },
	open = setsFor(level),
) => {
	const asked: Asked[] = []
	for (;;) {
		const f = nextFact(level, kept, asked, today, open)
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

	test("every set names a math lesson of its own grade", () => {
		for (const l of LEVELS)
			for (const set of setsFor(l)) {
				const lesson = courseLesson(TAUGHT_IN[set.id] ?? "")
				expect([set.id, lesson?.level, lesson?.strand]).toEqual([set.id, l, "math"])
			}
		const sets = [...earlierSets("g8"), ...setsFor("g8")].map((s) => s.id)
		expect(Object.keys(TAUGHT_IN).sort()).toEqual(sets.sort())
		// The day's plan brings facts in with the first set.
		expect(TAUGHT_IN[setsFor("k3")[0]!.id]).toBe(FACTS_BEGIN)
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

describe("when a set opens", () => {
	const at = (level: (typeof LEVELS)[number], setup = {}): Settings =>
		withSetup(DEFAULT_SETTINGS, { level, ...setup })
	const open = (
		settings: Settings,
		log: LogEntry[] = [],
		kept: Record<string, FactKept> = {},
		played = {},
	) =>
		openSets(
			mathLevel(settings),
			kept,
			pastInMath({ settings, log, attempts: [], played }, day),
		).map((s) => s.id)
	/** Everything ticked in math up to the last day of a lesson, or only that lesson. */
	const ticked = (level: (typeof LEVELS)[number], lesson: string, only = false): LogEntry[] => {
		const { steps } = levelTracks(level).find((t) => t.id === "math")!
		const last = steps.findLastIndex((s) => s.lessonId === lesson)
		return steps
			.slice(0, last + 1)
			.filter((s) => !only || s.lessonId === lesson)
			.map((s) => ({ day, key: s.key, minutes: s.minutes }))
	}

	test("after the last day of its lesson, and not before", () => {
		expect(open(at("g7"))).toEqual([])
		const log = ticked("g7", "g7-m03-l04")
		expect(open(at("g7"), log.slice(0, -1))).toEqual([])
		expect(open(at("g7"), log)).toEqual(["signed-add"])
		expect(open(at("g7"), ticked("g7", "g7-m04-l03"))).toEqual(["signed-add", "signed-times"])
	})

	test("skipping its lesson, or starting the year after it, opens it too", () => {
		expect(open(at("g6"), ticked("g6", "g6-m03-l01", true))).toEqual(["percent"])
		expect(open(at("g6", { unitId: "g6-m03" }))).toEqual(["percent"])
		const placed = (math: string) => at("g6", { strands: { math }, placedOn: day })
		expect(open(placed("g6-m09-l01"))).toEqual(["percent", "squares"])
		expect(open(placed("g6-m01-l01"))).toEqual([])
		// Moving up keeps the old placement, which says nothing about the new grade.
		expect(open(withSetup(placed("g6-m09-l01"), { level: "g7" }))).toEqual([])
	})

	test("a lesson played and never ticked counts", () => {
		expect(open(at("g6"), [], {}, { "g6-m02-l01": { last: day, times: 1 } })).toEqual(["percent"])
	})

	test("facts already begun stay, in this grade and after moving down one", () => {
		const kept = { "s -3x6": { box: 1, last: "2026-09-01" } }
		expect(open(at("g7"), [], kept)).toEqual(["signed-times"])
		expect(open(at("g6"), [], kept)).toEqual([])
		expect(nextFact("g6", kept, [], day, [])?.id).toBe("s -3x6")
	})

	test("math from another grade brings that grade's facts", () => {
		const settings = withSubject(at("g4"), "math", "g5")
		expect(mathLevel(settings)).toBe("g5")
		expect(open(settings)).toEqual([])
		expect(open(settings, ticked("g5", "g5-m03-l04"))).toEqual(["tens"])
	})

	test("nobody is ever left without facts", () => {
		expect(open(at("k3"))).toEqual(["within-5"])
		for (const l of LEVELS) {
			const sets = setsFor(l).filter((s) => open(at(l)).includes(s.id))
			const { asked } = play(l, {}, day, () => ({ right: true, ms: 1500 }), sets)
			expect([l, asked.length]).toEqual([l, ROUND])
			const own = new Set(setsFor(l).flatMap((s) => s.facts.map((f) => f.id)))
			if (l !== "k3") expect(asked.some((a) => own.has(a.id))).toBe(false)
		}
	})
})
