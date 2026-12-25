import { describe, expect, test } from "bun:test"
import {
	answerShown,
	countsAsCorrect,
	dueToday,
	intervalDays,
	masteryOf,
	nextBox,
	parentAttempt,
	practiceAttempt,
	reviewState,
	SEED_BOX,
	scoredResult,
	sittings,
	stampBoxes,
	type Attempt,
	type HintLevel,
	type Seed,
	type Source,
} from "./mastery"
import { lessonCapMs, limitReached } from "./screentime"

let n = 0
function row(
	day: string,
	opts: {
		hint?: HintLevel
		correct?: boolean
		source?: Source
		prompt?: Attempt["prompt_type"]
		session?: string
		skill?: string
	} = {},
): Attempt {
	n++
	return {
		attempt_id: `a${n}`,
		child_id: "c1",
		skill_id: opts.skill ?? "skill",
		standard: null,
		timestamp: `${day}T10:00:00`,
		session_id: opts.session ?? `s-${day}-${opts.source ?? "app"}-${n}`,
		source: opts.source ?? "app",
		prompt_type: opts.prompt ?? "recognize_choice",
		num_choices: 3,
		result: opts.correct === false ? "incorrect" : "correct",
		hint_level: opts.hint ?? 0,
		scored_by: opts.source && opts.source !== "app" ? "parent" : "app_auto",
		box_before: null,
		box_after: null,
		context: { before_nap_or_bed: false, child_state: null },
		note: "",
		evidence_ref: null,
	}
}

describe("review boxes", () => {
	test("intervals follow the research table", () => {
		expect([0, 1, 2, 3, 4, 5, 6].map((b) => intervalDays(b, "k2"))).toEqual([0, 1, 1, 3, 7, 14, 30])
		expect(intervalDays(7, "k3")).toBe(60)
		expect(intervalDays(7, "k1")).toBe(30)
	})

	test("independent correct moves up one box, a light hint stays, heavy help or a miss drops two (never below 1)", () => {
		expect(nextBox(3, { correct: true, hint: 0 })).toBe(4)
		expect(nextBox(3, { correct: true, hint: 1 })).toBe(3)
		expect(nextBox(3, { correct: true, hint: 2 })).toBe(1)
		expect(nextBox(4, { correct: true, hint: 3 })).toBe(2)
		expect(nextBox(2, { correct: false, hint: 0 })).toBe(1)
		expect(nextBox(7, { correct: true, hint: 0 })).toBe(7)
	})

	test("one session's screens count as one sitting", () => {
		const rows = [
			row("2026-11-02", { session: "x" }),
			row("2026-11-02", { session: "x" }),
			row("2026-11-02", { session: "x", hint: 2 }),
		]
		const s = sittings(rows)
		expect(s).toHaveLength(1)
		// 3 screens: the level covering three quarters of them is hint 2 (heavy help)
		expect(s[0]!.hint).toBe(2)
		const four = [0, 0, 0, 2].map((h) => row("2026-11-03", { session: "y", hint: h as HintLevel }))
		expect(sittings(four)[0]!.hint).toBe(0)
		expect(reviewState(rows, "skill", "k2").box).toBe(1)
	})

	test("a sitting counts as right only when more than half its screens were right", () => {
		const half = [true, true, false, false].map((c) =>
			row("2026-11-04", { session: "h", correct: c }),
		)
		expect(sittings(half)[0]!.correct).toBe(false)
		const most = [true, true, true, false].map((c) =>
			row("2026-11-05", { session: "m", correct: c }),
		)
		expect(sittings(most)[0]!.correct).toBe(true)
	})

	test("a new skill's first review is the next day; due dates grow with the box", () => {
		const a = [row("2026-11-02")]
		expect(reviewState(a, "skill", "k2")).toMatchObject({ box: 1, due: "2026-11-03" })
		const b = [...a, row("2026-11-03"), row("2026-11-04")]
		expect(reviewState(b, "skill", "k2")).toMatchObject({ box: 3, due: "2026-11-07" })
	})

	test("a long-known skill that is missed comes back the next day, then goes on from its lower box", () => {
		const known = ["09-01", "09-02", "09-03", "09-06", "09-13", "09-27"].map((d) =>
			row(`2026-${d}`),
		)
		const before = reviewState(known, "skill", "g3")
		expect(before.box).toBe(6)
		const missed = [...known, row("2026-10-27", { correct: false })]
		expect(reviewState(missed, "skill", "g3")).toMatchObject({ box: 4, due: "2026-10-28" })
		expect(reviewState([...missed, row("2026-10-28")], "skill", "g3")).toMatchObject({
			box: 5,
			due: "2026-11-11",
		})
	})

	test("two misses in a row on separate days drop to box 1 and flag a re-teach", () => {
		const a = [
			row("2026-11-01"),
			row("2026-11-02"),
			row("2026-11-03"),
			row("2026-11-04"),
			row("2026-11-05", { correct: false }),
			row("2026-11-06", { correct: false }),
		]
		const st = reviewState(a, "skill", "k2")
		expect(st.box).toBe(1)
		expect(st.reteach).toBe(true)
	})

	test("K1 intervals are capped at 14 days until secure", () => {
		const a = [
			"2026-10-01",
			"2026-10-02",
			"2026-10-03",
			"2026-10-04",
			"2026-10-11",
			"2026-10-25",
		].map((d) => row(d))
		const k1 = reviewState(a, "skill", "k1")
		expect(k1.box).toBe(6)
		expect(k1.due).toBe("2026-11-08") // 14 days, not 30
	})

	test("the daily budget takes the most overdue first, then the lowest box, and postpones the rest", () => {
		const a = [
			row("2026-11-01", { skill: "old" }),
			row("2026-11-05", { skill: "new" }),
			row("2026-11-03", { skill: "mid" }),
		]
		const { due, postponed } = dueToday(a, ["old", "new", "mid", "never"], "k2", "2026-11-08", 2)
		expect(due.map((d) => d.skill_id)).toEqual(["old", "mid"])
		expect(postponed.map((d) => d.skill_id)).toEqual(["new"])
		// practised today: not due again today
		expect(
			dueToday([row("2026-11-08", { skill: "old" })], ["old"], "k2", "2026-11-08", 3).due,
		).toHaveLength(0)
	})
})

describe("mastery states", () => {
	test("not started, emerging, developing", () => {
		expect(masteryOf([], "k2")).toBe("not-started")
		expect(reviewState([row("2026-11-01", { hint: 2 })], "skill", "k2").mastery).toBe("emerging")
		// The answer was shown (hint 3): she finished it, but it counts as not yet.
		expect(reviewState([row("2026-11-01", { hint: 3 })], "skill", "k2").mastery).toBe("not-started")
		expect(
			reviewState([row("2026-11-01"), row("2026-11-01", { session: "b" })], "skill", "k2").mastery,
		).toBe("emerging")
		expect(reviewState([row("2026-11-01"), row("2026-11-02")], "skill", "k2").mastery).toBe(
			"developing",
		)
		const hinted = [
			row("2026-11-01", { hint: 1 }),
			row("2026-11-01", { hint: 1 }),
			row("2026-11-02", { hint: 2 }),
		]
		expect(reviewState(hinted, "skill", "k2").mastery).toBe("developing")
	})

	test("secure needs 4 of the last 5 independent, 3 days over 7+, 2 formats, a recall format (K2, K3) and a delayed success", () => {
		const appOnly = ["2026-10-01", "2026-10-03", "2026-10-05", "2026-10-15"].map((d) => row(d))
		expect(reviewState(appOnly, "skill", "k2").mastery).toBe("developing") // one format only
		const mixed = [
			row("2026-10-01"),
			row("2026-10-03", { source: "hands_on", prompt: "apply_new_example" }),
			row("2026-10-05"),
			row("2026-10-15", { source: "everyday", prompt: "apply_new_example" }),
		]
		expect(reviewState(mixed, "skill", "k2").mastery).toBe("secure")
		const noDelay = [
			row("2026-10-01"),
			row("2026-10-03", { source: "hands_on", prompt: "apply_new_example" }),
			row("2026-10-05"),
			row("2026-10-09", { source: "hands_on", prompt: "apply_new_example" }),
		]
		expect(reviewState(noDelay, "skill", "k2").mastery).toBe("developing") // no gap of 7 days
		const recognitionOnly = [
			row("2026-10-01"),
			row("2026-10-03", { source: "hands_on" }),
			row("2026-10-05"),
			row("2026-10-15", { source: "hands_on" }),
		]
		expect(reviewState(recognitionOnly, "skill", "k2").mastery).toBe("developing")
		expect(reviewState(recognitionOnly, "skill", "k1").mastery).toBe("secure") // K1 may use two recognition formats
	})

	test("a secure skill with misses on 2 separate days is slipping and goes back to box 3", () => {
		const secure = [
			row("2026-10-01"),
			row("2026-10-03", { source: "hands_on", prompt: "apply_new_example" }),
			row("2026-10-05"),
			row("2026-10-15", { source: "everyday", prompt: "apply_new_example" }),
		]
		const st = reviewState(
			[...secure, row("2026-11-01", { correct: false }), row("2026-11-03", { correct: false })],
			"skill",
			"k2",
		)
		expect(st.mastery).toBe("slipping")
		expect(st.box).toBe(3)
	})
})

describe("attempt log", () => {
	test("the parent's three taps map to hint 0, hint 1 and incorrect", () => {
		const own = parentAttempt({ skill: "l1", standard: "K.CC.B.4.a", mark: "own" })
		const help = parentAttempt({ skill: "l1", standard: null, mark: "help" })
		const not = parentAttempt({ skill: "l1", standard: null, mark: "not-yet", everyday: true })
		expect([own.result, own.hint_level, own.source, own.scored_by]).toEqual([
			"correct",
			0,
			"hands_on",
			"parent",
		])
		expect([help.result, help.hint_level]).toEqual(["correct", 1])
		expect([not.result, not.source, not.scored_by]).toEqual([
			"incorrect",
			"everyday",
			"parent_observed",
		])
		for (const k of [
			"attempt_id",
			"child_id",
			"skill_id",
			"standard",
			"timestamp",
			"session_id",
			"source",
			"prompt_type",
			"num_choices",
			"result",
			"hint_level",
			"scored_by",
			"box_before",
			"box_after",
			"context",
			"note",
			"evidence_ref",
		]) {
			expect(own).toHaveProperty(k)
		}
	})

	test("box_before and box_after are stamped on a finished session", () => {
		const prior = [row("2026-11-01"), row("2026-11-02")]
		const session = [row("2026-11-03", { session: "z" }), row("2026-11-03", { session: "z" })]
		const stamped = stampBoxes(prior, session, "skill", "k2")
		expect(stamped.map((r) => [r.box_before, r.box_after])).toEqual([
			[2, 3],
			[2, 3],
		])
	})
})

describe("a shown answer counts as not yet", () => {
	test("hint 3 shows the answer: logged as incorrect, never counted as correct", () => {
		expect(answerShown(3)).toBe(true)
		expect(answerShown(2)).toBe(false)
		expect(scoredResult(0)).toBe("correct")
		expect(scoredResult(2)).toBe("correct")
		expect(scoredResult(3)).toBe("incorrect")
		// Older logs saved a shown answer as "correct" at hint 3: still not yet.
		expect(countsAsCorrect(row("2026-11-01", { hint: 3 }))).toBe(false)
		expect(countsAsCorrect(row("2026-11-01", { hint: 1 }))).toBe(true)
	})

	test("a lesson finished mostly with the answer shown is a missed sitting and drops boxes", () => {
		const rows = [0, 3, 3].map((h) => row("2026-11-04", { session: "w", hint: h as HintLevel }))
		const [s] = sittings(rows)
		expect(s!.correct).toBe(false)
		expect(s!.hint).toBe(3)
		const before = [row("2026-11-01"), row("2026-11-02"), row("2026-11-03")]
		expect(reviewState(before, "skill", "k2").box).toBe(3)
		expect(reviewState([...before, ...rows], "skill", "k2").box).toBe(1)
	})

	test("a skill with only misses is still put on the review list", () => {
		const { due } = dueToday(
			[row("2026-11-01", { correct: false })],
			["skill"],
			"k2",
			"2026-11-02",
			3,
		)
		expect(due.map((d) => d.skill_id)).toEqual(["skill"])
	})
})

describe("on-screen tracing is practice only", () => {
	const trace = (day: string, session = `t-${day}`) =>
		practiceAttempt({
			skill: "skill",
			standard: "L.K.1.a",
			session,
			note: "screen 3 (trace): practice only",
			now: new Date(`${day}T10:00:00`),
		})

	test("a trace row is exposure, not a scored response", () => {
		const t = trace("2026-11-01")
		expect([t.practice, t.result, t.prompt_type, t.source]).toEqual([
			true,
			"no_response",
			"produce_write",
			"app",
		])
		expect(sittings([t])).toHaveLength(0)
		expect(reviewState([t, trace("2026-11-02"), trace("2026-11-09")], "skill", "k3").mastery).toBe(
			"not-started",
		)
	})

	test("tracing never makes letter formation secure; the parent's paper check does", () => {
		const traced = ["2026-10-01", "2026-10-03", "2026-10-05", "2026-10-15"].map((d) => trace(d))
		const app = [row("2026-10-01"), row("2026-10-05")]
		// Tracing in the same sessions as app taps changes nothing.
		const withTrace = [...app, ...traced]
		expect(reviewState(withTrace, "skill", "k3")).toEqual(reviewState(app, "skill", "k3"))
		const paper = (day: string) =>
			parentAttempt({
				skill: "skill",
				standard: "L.K.1.a",
				mark: "own",
				promptType: "produce_write",
				now: new Date(`${day}T18:00:00`),
			})
		expect(paper("2026-10-03").prompt_type).toBe("produce_write")
		const checked = [...withTrace, paper("2026-10-03"), paper("2026-10-15")]
		expect(reviewState(checked, "skill", "k3").mastery).toBe("secure")
	})
})

describe("seeded skills", () => {
	const seed: Seed = { state: "developing", day: "2026-11-02", why: "Met M and S in K1." }

	test("a seed starts at developing in box 3, due on the seed day, and is never secure alone", () => {
		const st = reviewState([], "skill", "k2", seed)
		expect(st).toMatchObject({ box: SEED_BOX, due: "2026-11-02", mastery: "developing" })
		expect(reviewState([], "skill", "k2").mastery).toBe("not-started")
		const { due } = dueToday([], ["skill", "other"], "k2", "2026-11-02", 3, { skill: seed })
		expect(due.map((d) => d.skill_id)).toEqual(["skill"])
		expect(dueToday([], ["skill"], "k2", "2026-11-01", 3, { skill: seed }).due).toHaveLength(0)
	})

	test("sittings replay from the seed; two misses on separate days remove the floor", () => {
		const up = reviewState([row("2026-11-02")], "skill", "k2", seed)
		expect(up).toMatchObject({ box: SEED_BOX + 1, mastery: "developing", due: "2026-11-09" })
		const missed = reviewState(
			[row("2026-11-02", { correct: false }), row("2026-11-03", { correct: false })],
			"skill",
			"k2",
			seed,
		)
		expect(missed.reteach).toBe(true)
		expect(missed.mastery).toBe("not-started")
		expect(missed.box).toBe(1)
	})

	test("a seeded skill's first session is stamped from the seed box", () => {
		const stamped = stampBoxes([], [row("2026-11-02", { session: "z" })], "skill", "k2", seed)
		expect(stamped.map((r) => [r.box_before, r.box_after])).toEqual([[SEED_BOX, SEED_BOX + 1]])
	})
})

describe("screen time limits", () => {
	test("per lesson K1 7, K2 10, K3 12 minutes; per day 15, 20, 25", () => {
		expect(lessonCapMs("k1")).toBe(7 * 60_000)
		expect(limitReached("k1", 6 * 60_000, 6 * 60_000)).toBeNull()
		expect(limitReached("k1", 7 * 60_000, 7 * 60_000)).toBe("lesson")
		expect(limitReached("k2", 1, 20 * 60_000)).toBe("day")
		expect(limitReached("k3", 11 * 60_000, 24 * 60_000)).toBeNull()
	})
})
