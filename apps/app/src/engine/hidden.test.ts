import { describe, expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import { reviewState, type Attempt } from "./mastery"
import {
	buildsOn,
	creditedDue,
	dueWithCredit,
	HIDDEN_CREDIT,
	hiddenCredit,
	reviewGame,
	type ReviewLesson,
} from "./review"

let n = 0
function row(skill: string, day: string, correct = true, hint: 0 | 1 | 3 = 0): Attempt {
	n++
	return {
		attempt_id: `h${n}`,
		child_id: "c1",
		skill_id: skill,
		standard: null,
		timestamp: `${day}T10:00:00`,
		session_id: `s-${skill}-${day}`,
		source: "app",
		prompt_type: "recognize_choice",
		num_choices: 2,
		result: correct ? "correct" : "incorrect",
		hint_level: hint,
		scored_by: "app_auto",
		box_before: null,
		box_after: null,
		context: { before_nap_or_bed: false, child_state: null },
		note: "",
		evidence_ref: null,
	}
}

const choose = (say: string): Screen => ({
	type: "choose",
	say,
	options: [{ picture: "cat" }, { picture: "dog" }],
	answer: 0,
})
const lesson = (id: string, over: Partial<ReviewLesson> = {}): ReviewLesson => ({
	id,
	title: `Lesson ${id}`,
	standards: [],
	interactive: { screens: [choose(`${id} a`), choose(`${id} b`)] },
	...over,
})

// sh (the sound), then ship (a word with it) builds on sh; math is unrelated.
const SH = lesson("sh", { unitId: "u1", standards: ["RF.K.3.a"] })
const CH = lesson("ch", { unitId: "u1", standards: ["RF.K.3.a"] })
const SHIP = lesson("ship", {
	unitId: "u1",
	standards: ["RF.K.3.b"],
	prerequisites: ["sh", "not-here"],
})
const MATH = lesson("math", { unitId: "u2", standards: ["K.CC.A.1"] })
const WORDS = lesson("words", { unitId: "u1", standards: ["RF.K.3.a", "RF.K.3.b"] })
const LESSONS = [SH, CH, MATH, SHIP, WORDS]

describe("hidden review", () => {
	test("a lesson builds on its prerequisites (a half) and nearby lessons of its unit sharing a standard (a quarter)", () => {
		const edges = buildsOn(LESSONS)
		expect(edges.get("ship")).toEqual([{ id: "sh", weight: HIDDEN_CREDIT.prerequisite }])
		expect(edges.get("words")).toEqual([
			{ id: "ship", weight: HIDDEN_CREDIT.standard },
			{ id: "ch", weight: HIDDEN_CREDIT.standard },
			{ id: "sh", weight: HIDDEN_CREDIT.standard },
		])
		expect(edges.get("sh")).toBeUndefined()
		expect(edges.get("math")).toBeUndefined()
	})

	test("only a clean sitting gives credit, and the latest one counts", () => {
		const log = [
			row("ship", "2026-12-03", true, 1),
			row("ship", "2026-12-04", false),
			row("ship", "2026-12-05"),
		]
		expect(hiddenCredit(log, LESSONS).get("sh")).toEqual({
			day: "2026-12-05",
			weight: 0.5,
			from: "ship",
		})
		expect(hiddenCredit(log.slice(0, 2), LESSONS).size).toBe(0)
	})

	test("every scored answer must be right without help to delay an earlier skill", () => {
		const today = "2026-12-04"
		const log = [
			row("sh", "2026-12-01"),
			row("sh", "2026-12-02"),
			row("ship", today),
			row("ship", today),
			row("ship", today),
		]
		for (const last of [row("ship", today, false), row("ship", today, true, 1)]) {
			const mixed = [...log, last]
			expect(hiddenCredit(mixed, LESSONS).has("sh")).toBe(false)
			expect(dueWithCredit(mixed, LESSONS, "k3", today, 4).due.map((d) => d.skill_id)).toContain(
				"sh",
			)
			expect(hiddenCredit([...log, { ...last, practice: true }], LESSONS).has("sh")).toBe(true)
		}
		expect(hiddenCredit([...log, row("ship", today)], LESSONS).has("sh")).toBe(true)
	})

	test("credit delays a due review, but never changes its box or mastery", () => {
		const log = [row("sh", "2026-12-01"), row("sh", "2026-12-02"), row("ship", "2026-12-04")]
		const before = reviewState(log, "sh", "k3")
		expect(before.due).toBe("2026-12-03")
		const credit = hiddenCredit(log, LESSONS).get("sh")
		// Box 2 waits 1 day; half of that rounds up to the minimum of 1 day after the credit.
		expect(creditedDue(before, credit, "k3")).toBe("2026-12-05")
		expect(reviewState(log, "sh", "k3")).toEqual(before)

		const today = "2026-12-04"
		const plain = dueWithCredit(log.slice(0, 2), LESSONS, "k3", today, 4)
		expect(plain.due.map((d) => d.skill_id)).toEqual(["sh"])
		const withShip = dueWithCredit(log, LESSONS, "k3", today, 4)
		expect(withShip.due.map((d) => d.skill_id)).toEqual([])
		expect(withShip.credited).toEqual(["sh"])
		// The next day it is due again: credit is partial.
		expect(dueWithCredit(log, LESSONS, "k3", "2026-12-05", 4).due.map((d) => d.skill_id)).toContain(
			"sh",
		)
	})

	test("no credit before the skill's own last sitting, for a slipping or re-teach skill, or one never sat", () => {
		const credit = { day: "2026-12-04", weight: 0.5, from: "ship" }
		const base = {
			skill_id: "sh",
			box: 4,
			due: "2026-12-04",
			lastDay: "2026-11-27",
			reteach: false,
			mastery: "developing" as const,
		}
		expect(creditedDue(base, credit, "k3")).toBe("2026-12-08")
		expect(creditedDue({ ...base, lastDay: "2026-12-04" }, credit, "k3")).toBe(base.due)
		expect(creditedDue({ ...base, reteach: true }, credit, "k3")).toBe(base.due)
		expect(creditedDue({ ...base, mastery: "slipping" }, credit, "k3")).toBe(base.due)
		expect(creditedDue({ ...base, lastDay: "" }, credit, "k3")).toBe(base.due)
	})

	test("the review game skips what a harder lesson already covered, so it stays short", () => {
		const log = [
			row("sh", "2026-12-01"),
			row("sh", "2026-12-02"),
			row("math", "2026-12-01"),
			row("math", "2026-12-02"),
			row("ship", "2026-12-04"),
		]
		const game = reviewGame(log, LESSONS, { level: "k3", day: "2026-12-04", fresh: 0 })
		expect(game.credited).toEqual(["sh"])
		expect(game.due).toEqual(["math"])
		expect(game.items.some((i) => i.skill_id === "sh")).toBe(false)
	})
})
