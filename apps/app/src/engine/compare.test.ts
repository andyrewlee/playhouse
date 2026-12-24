import { describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import questions from "@playhouse/content/national/questions.json"
import {
	addRound,
	COMPARE_SUBJECTS,
	gradeFor,
	loadRounds,
	mergeRounds,
	pickRound,
	ROUND,
	scoreOf,
	share,
	type CompareRound,
	type NationalQuestion,
} from "./compare"

const ALL = questions as unknown as readonly NationalQuestion[]
const at = "2026-10-01T15:00:00.000Z"
const roundOf = (
	list: readonly NationalQuestion[],
	pick: (q: NationalQuestion, i: number) => number | null,
	when = at,
): CompareRound => ({
	at: when,
	subject: list[0]!.subject,
	grade: list[0]!.grade,
	picks: list.map((q, i) => ({ id: q.id, pick: pick(q, i) })),
})

describe("the national questions", () => {
	test("each can be asked, has one right answer, and its results add up", () => {
		expect(new Set(ALL.map((q) => q.id)).size).toBe(ALL.length)
		for (const q of ALL) {
			expect([q.id, q.choices.length >= 4 && q.choices.length <= 5]).toEqual([q.id, true])
			expect([q.id, new Set(q.choices).size]).toEqual([q.id, q.choices.length])
			expect([q.id, q.answer in q.choices, q.percent.length]).toEqual([
				q.id,
				true,
				q.choices.length,
			])
			// The rest left it out or wrote something that couldn't be read.
			const all = q.percent.reduce((a, b) => a + b, 0)
			expect([q.id, all > 85 && all < 103]).toEqual([q.id, true])
			for (const part of q.ask)
				if ("img" in part) {
					expect(existsSync(new URL(`../../public/national/${part.img}`, import.meta.url))).toBe(
						true,
					)
					expect([q.id, part.alt.length > 5]).toEqual([q.id, true])
				}
		}
	})
	test("every subject and test has enough for a full round", () => {
		for (const s of COMPARE_SUBJECTS)
			for (const g of [4, 8] as const) expect(pickRound(ALL, s, g, [], at)).toHaveLength(ROUND)
	})
})

describe("a round", () => {
	const first = pickRound(ALL, "math", 4, [], at)
	test("is the same for the same start, touches every topic and opens with its easiest question", () => {
		expect(pickRound(ALL, "math", 4, [], at)).toEqual(first)
		expect(new Set(first.map((q) => q.area)).size).toBe(5)
		expect(Math.max(...first.map(share))).toBe(share(first[0]!))
	})
	test("asks new questions while there are any", () => {
		const second = pickRound(ALL, "math", 4, [roundOf(first, () => null)], "another")
		const ids = new Set(first.map((q) => q.id))
		expect(second.filter((q) => ids.has(q.id))).toEqual([])
	})
	test("is read beside the average on the same questions, and says when it could be luck", () => {
		const perfect = scoreOf(
			roundOf(first, (q) => q.answer),
			ALL,
		)
		expect(perfect).toMatchObject({ right: ROUND, of: ROUND, verdict: "ahead", missed: [] })
		expect(perfect.public).toBeCloseTo(
			first.reduce((n, q) => n + share(q) / 100, 0),
			1,
		)
		const average = Math.round(perfect.public)
		const same = scoreOf(
			roundOf(first, (q, i) => (i < average ? q.answer : null)),
			ALL,
		)
		expect(same.verdict).toBe("about the same")
		expect(same.missed).toHaveLength(ROUND - average)
		expect(
			scoreOf(
				roundOf(first, () => null),
				ALL,
			).verdict,
		).toBe("behind")
		expect(perfect.topics.reduce((n, t) => n + t.of, 0)).toBe(ROUND)
	})
	test("is kept once, and two devices' rounds go together", () => {
		const store = new Map<string, string>()
		Object.assign(globalThis, {
			localStorage: {
				getItem: (k: string) => store.get(k) ?? null,
				setItem: (k: string, v: string) => void store.set(k, v),
			},
		})
		const a = roundOf(first, () => 0)
		const b = roundOf(first, () => 1, "2026-09-01T15:00:00.000Z")
		addRound(a)
		addRound(a)
		expect(loadRounds()).toEqual([a])
		expect(mergeRounds([a], [b, a, null, { at: 3 }])).toEqual([b, a])
	})
	test("Grade 3 to 5 take the Grade 4 test, Grade 6 to 8 the Grade 8 one, younger none", () => {
		expect(gradeFor("g3")).toBe(4)
		expect(gradeFor("g5")).toBe(4)
		expect(gradeFor("g6")).toBe(8)
		expect(gradeFor("g2")).toBeNull()
		expect(gradeFor("k1")).toBeNull()
	})
})
