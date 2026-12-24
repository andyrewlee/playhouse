import { beforeEach, describe, expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import type { Attempt } from "./mastery"
import {
	WARMUP_MAX,
	WARMUP_MIN,
	warmupGame,
	warmupResults,
	warmupSummary,
	type WarmupLesson,
} from "./warmup"

const count = (n: number): Screen => ({
	type: "count",
	say: `How many? (${n})`,
	picture: "duck",
	count: n,
	options: [n - 1, n, n + 1],
	answer: n,
})
const lesson = (id: string, screens: Screen[]): WarmupLesson => ({
	id,
	title: `Lesson ${id}`,
	interactive: { screens },
})
const done: Screen = { type: "done", say: "All done!" }

function row(note: string, result: "correct" | "incorrect", hint: 0 | 1 | 2 | 3 = 0): Attempt {
	return {
		attempt_id: note,
		child_id: "c1",
		skill_id: "warmup",
		standard: null,
		timestamp: "2026-12-01T10:00:00",
		session_id: "s",
		source: "app",
		prompt_type: "recognize_choice",
		num_choices: 3,
		result,
		hint_level: hint,
		scored_by: "app_auto",
		box_before: null,
		box_after: null,
		context: { before_nap_or_bed: false, child_state: null },
		note,
		evidence_ref: null,
	}
}

describe("warmupGame", () => {
	test("a long unit gives at most 5 items, one per lesson, first and last lesson included, in teaching order", () => {
		const lessons = Array.from({ length: 12 }, (_, i) =>
			lesson(`l${i}`, [count(i + 2), count(i + 3), done]),
		)
		const items = warmupGame(lessons)
		expect(items).toHaveLength(WARMUP_MAX)
		expect(items[0]!.lessonId).toBe("l0")
		expect(items.at(-1)!.lessonId).toBe("l11")
		const order = items.map((it) => Number(it.lessonId.slice(1)))
		expect([...order].sort((a, b) => a - b)).toEqual(order)
		expect(new Set(order).size).toBe(order.length)
		// The lesson's last scored screen: the fullest check of its skill.
		expect(items[0]!.screenIndex).toBe(1)
	})

	test("a short unit fills up to 3 with a second screen of a lesson, still easy to hard", () => {
		const items = warmupGame([lesson("a", [count(2), count(3)]), lesson("b", [count(4), count(5)])])
		expect(items.length).toBeGreaterThanOrEqual(WARMUP_MIN)
		expect(items.map((it) => [it.lessonId, it.screenIndex])).toEqual([
			["a", 0],
			["a", 1],
			["b", 1],
		])
	})

	test("lessons with nothing to score are skipped; a unit with none has no warm-up", () => {
		expect(warmupGame([lesson("x", [done]), lesson("y", [])])).toEqual([])
		const items = warmupGame([
			lesson("x", [done]),
			lesson("a", [count(2)]),
			lesson("b", [count(3)]),
			lesson("c", [count(4)]),
		])
		expect(items.map((it) => it.lessonId)).toEqual(["a", "b", "c"])
	})
})

describe("warmup results", () => {
	const items = warmupGame([
		lesson("a", [count(2)]),
		lesson("b", [count(3)]),
		lesson("c", [count(4)]),
		lesson("d", [count(5)]),
	])

	test("right first time is skim, a miss or help is care, an item not reached is unmarked", () => {
		const marks = warmupResults(items, [
			row("screen 1 (count): warm-up", "correct"),
			row("screen 2 (count): warm-up", "incorrect"),
			row("screen 3 (count): warm-up", "correct", 1),
		])
		expect(marks).toEqual({ a: "skim", b: "care", c: "care" })
		expect(warmupSummary([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], marks)).toEqual({
			skim: ["a"],
			care: ["b", "c"],
			unchecked: ["d"],
		})
	})

	test("one miss among a lesson's items makes it care", () => {
		const two = warmupGame([lesson("a", [count(2), count(3)]), lesson("b", [count(4)])])
		const marks = warmupResults(two, [
			row("screen 1 (count): warm-up", "incorrect"),
			row("screen 2 (count): warm-up", "correct"),
			row("screen 3 (count): warm-up", "correct"),
		])
		expect(marks).toEqual({ a: "care", b: "skim" })
	})
})

describe("warmup storage", () => {
	beforeEach(() => {
		const store = new Map<string, string>()
		Object.assign(globalThis, {
			localStorage: {
				getItem: (k: string) => store.get(k) ?? null,
				setItem: (k: string, v: string) => void store.set(k, v),
			},
		})
	})

	test("saved per unit on this device; the latest replaces the one before", async () => {
		const { loadWarmups, saveWarmup } = await import("./warmup")
		expect(loadWarmups()).toEqual({})
		saveWarmup("u1", { day: "2026-12-01", marks: { a: "skim" } })
		saveWarmup("u2", { day: "2026-12-02", marks: { b: "care" } })
		saveWarmup("u1", { day: "2026-12-03", marks: { a: "care" } })
		expect(loadWarmups()).toEqual({
			u1: { day: "2026-12-03", marks: { a: "care" } },
			u2: { day: "2026-12-02", marks: { b: "care" } },
		})
	})
})
