import { describe, expect, test } from "bun:test"
import {
	addSelfCheck,
	offerSelfCheck,
	SELF_CHECK_QUESTIONS,
	selfCheckText,
	selfCheckWeek,
	type SelfCheck,
} from "./selfcheck"

const entry = (day: string, answers: SelfCheck["answers"]): SelfCheck => ({
	day,
	lesson: "l1",
	answers,
})

describe("the grown-up's look back after a lesson", () => {
	test("three questions from the teaching bar: ask, wait, explain", () => {
		expect(SELF_CHECK_QUESTIONS.map((q) => q.key)).toEqual(["asked", "waited", "explained"])
		for (const q of SELF_CHECK_QUESTIONS) {
			expect(q.question.endsWith("?")).toBe(true)
			expect(`${q.question} ${q.tip}`).not.toContain("—")
		}
	})

	test("offered at most once a day, and never when switched off", () => {
		const list = [entry("2026-12-06", { asked: "yes" })]
		expect(offerSelfCheck(list, "2026-12-07")).toBe(true)
		expect(offerSelfCheck(addSelfCheck(list, entry("2026-12-07", {})), "2026-12-07")).toBe(false)
		expect(offerSelfCheck([], "2026-12-07", false)).toBe(false)
	})

	test("keeps the most recent 200", () => {
		let list: SelfCheck[] = []
		for (let i = 0; i < 205; i++) list = addSelfCheck(list, entry(`d${i}`, {}))
		expect(list).toHaveLength(200)
		expect(list[0]!.day).toBe("d5")
	})

	test("a gentle weekly summary with one idea for the habit that was hardest", () => {
		const list = [
			entry("2026-12-06", { asked: "not-yet" }), // last week
			entry("2026-12-07", { asked: "yes", waited: "not-yet", explained: "yes" }),
			entry("2026-12-08", { asked: "yes", waited: "yes" }),
			entry("2026-12-09", { asked: "not-yet", waited: "not-yet", explained: "yes" }),
		]
		const w = selfCheckWeek(list, "2026-12-07", "2026-12-13")
		expect(w.checks).toBe(3)
		expect(w.counts.asked).toEqual({ yes: 2, answered: 3 })
		expect(w.focus?.key).toBe("waited")
		expect(selfCheckText(w)).toBe(
			"You looked back on 3 lessons this week. You asked before telling 2 of 3 times, waited before helping 1 of 3 times and heard your child explain 2 of 2 times. One idea for next week: Silence is thinking time. Count to five in your head, then give a smaller hint, not the answer.",
		)
	})

	test("all yes is cheered, an empty week says nothing", () => {
		const good = selfCheckWeek(
			[entry("2026-12-07", { asked: "yes", waited: "yes", explained: "yes" })],
			"2026-12-07",
			"2026-12-13",
		)
		expect(good.focus).toBeUndefined()
		expect(selfCheckText(good)).toContain("Lovely habits")
		expect(selfCheckText(selfCheckWeek([], "2026-12-07", "2026-12-13"))).toBeNull()
	})
})
