/**
 * Lessons a family only ticks: they come back for review soon after, a few a day, and count for nothing
 * else. The family's agent is told the same reviews as Today shows.
 */
import { describe, expect, test } from "bun:test"
import { againKey, type LogEntry } from "@playhouse/curriculum"
import { lessonsInOrder } from "@playhouse/curriculum/reviews"
import { planFor } from "@playhouse/family/school"
import { COURSE, courseLevelIds } from "../course/data"
import { addDays, dayOf, REVIEW_BUDGET, reviewState, type Attempt } from "../engine/mastery"
import { dueWithCredit } from "../engine/review"
import { DEFAULT_SETTINGS } from "../engine/settings"
import { withSetup } from "../state/setup"
import { levelSeeds, masteryMap, planOrder } from "./plan"
import { reviewGame } from "./review"
import { lessonProgress, childLessons, schoolDay, taughtLessons, touchedBefore } from "./year"

const settings = withSetup(DEFAULT_SETTINGS, { level: "g3" })
const plan = childLessons(settings)
const BUDGET = REVIEW_BUDGET.g3

const answer = (skill: string, day: string, right: boolean): Attempt => ({
	attempt_id: `${skill}-${day}`,
	child_id: "c1",
	skill_id: skill,
	standard: null,
	timestamp: new Date(`${day}T10:00:00`).toISOString(),
	session_id: `s-${skill}-${day}`,
	source: "app",
	prompt_type: "recognize_choice",
	num_choices: 3,
	result: right ? "correct" : "incorrect",
	hint_level: 0,
	scored_by: "app_auto",
	box_before: null,
	box_after: null,
	context: { before_nap_or_bed: false, child_state: null },
	note: "review",
	evidence_ref: null,
})

const weekend = (day: string) => [0, 6].includes(new Date(`${day}T12:00:00`).getDay())

/** Every day's list ticked and nothing else, for so many school days; ends on the day after. */
function tickedFor(days: number): { log: LogEntry[]; today: string } {
	const log: LogEntry[] = []
	let day = "2026-09-08"
	for (let n = 0; n < days; day = addDays(day, 1)) {
		if (weekend(day)) continue
		n++
		for (const b of schoolDay({ settings, attempts: [], played: {}, log }, day).plan.blocks)
			if (b.kind === "step")
				log.push({ day, key: b.step.key, minutes: 20, at: `${day}T15:00:00.000Z` })
	}
	while (weekend(day)) day = addDays(day, 1)
	return { log, today: day }
}

const dueOn = (attempts: Attempt[], log: LogEntry[], today: string) =>
	dueWithCredit(
		attempts,
		plan,
		"g3",
		today,
		BUDGET,
		levelSeeds("g3", attempts, today),
		taughtLessons(settings, log),
	).due.map((d) => d.skill_id)

const told = (attempts: Attempt[], log: LogEntry[], today: string) =>
	(
		planFor(
			COURSE.course,
			{
				name: "Maya",
				level: "g3",
				state: { settings, attempts, log },
				zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
			},
			"https://playhouse.test",
			new Date(`${today}T12:00:00`),
		) as { reviewsDue: { lesson: string }[] }
	).reviewsDue.map((r) => r.lesson)

describe("lessons a family only ticked", () => {
	const { log, today } = tickedFor(28)
	const taught = taughtLessons(settings, log)
	const newest = [...taught.values()].sort().at(-1)!

	test("28 ticked days and no answers: a day's usual reviews, the newest among them, and no mastery", () => {
		expect(taught.size).toBeGreaterThan(BUDGET * 3)
		const due = dueOn([], log, today)
		expect(due).toHaveLength(BUDGET)
		expect(taught.get(due[0]!)).toBe(newest)
		expect(told([], log, today)).toEqual(due)
		for (const id of due) expect(reviewState([], id, "g3").mastery).toBe("not-started")
		expect(Object.values(masteryMap(plan, [])).every((m) => m === "not-started")).toBe(true)
		const game = reviewGame([], "g3", today, { lessons: plan, taught })
		expect(game).not.toBeNull()
	})

	test("the day's reviews answered, no more come that day, and in time each has had its look", () => {
		const attempts = dueOn([], log, today).map((id) => answer(id, today, true))
		expect(dueOn(attempts, log, today)).toEqual([])
		expect(told(attempts, log, today)).toEqual([])
		let day = today
		for (let n = 0; n < 60; n++) {
			day = addDays(day, 1)
			const due = dueOn(attempts, log, day)
			expect(due.length).toBeLessThanOrEqual(BUDGET)
			attempts.push(...due.map((id) => answer(id, day, true)))
		}
		const seen = new Set(attempts.map((a) => a.skill_id))
		expect([...taught.keys()].filter((id) => !seen.has(id))).toEqual([])
	})

	test("a family that never answers still sees each lesson again, while it goes on and once it stops", () => {
		const asked = new Map<string, number>()
		const see = (kept: LogEntry[], day: string) => {
			const due = dueOn([], kept, day)
			expect(due.length).toBeLessThanOrEqual(BUDGET)
			for (const id of due) asked.set(id, (asked.get(id) ?? 0) + 1)
			return due
		}
		const first = [...taught].filter(([, day]) => day < "2026-09-15").map(([id]) => id)
		const days = [...new Set(log.map((e) => e.day))]
		for (const day of days)
			see(
				log.filter((e) => e.day < day),
				day,
			)
		// the first week's lessons are asked about again while newer ones keep coming
		expect(first.filter((id) => (asked.get(id) ?? 0) < 2)).toEqual([])
		let day = today
		const lists = new Set<string>()
		for (let n = 0; n < 40; n++, day = addDays(day, 1)) lists.add(see(log, day).join())
		expect([...taught.keys()].filter((id) => (asked.get(id) ?? 0) < 2)).toEqual([])
		expect(lists.size).toBeGreaterThan(5)
	})

	test("an answer today brings no other lesson in", () => {
		const due = dueOn([], log, today)
		const rest = dueOn([answer(due[1]!, today, true)], log, today)
		expect(rest).toEqual(due.filter((id) => id !== due[1]))
	})

	test("one wrong answer takes over: that lesson leads the next day, and the ticked ones follow", () => {
		const missed = dueOn([], log, today)[2]!
		const attempts = [answer(missed, today, false)]
		expect(dueOn(attempts, log, today)).not.toContain(missed)
		const next = addDays(today, 1)
		const due = dueOn(attempts, log, next)
		expect(due[0]).toBe(missed)
		expect(due).toHaveLength(BUDGET)
		expect(told(attempts, log, next)).toEqual(due)
	})

	test("a lesson put back waits until it is done again, and comes back the day after that", () => {
		const id = dueOn([], log, today)[0]!
		const put: LogEntry[] = [
			...log,
			{ day: today, key: againKey(id), minutes: 0, at: `${today}T16:00:00.000Z` },
		]
		expect(dueOn([], put, today)).not.toContain(id)
		expect(told([], put, today)).toEqual(dueOn([], put, today))
		const keys = [...new Set(log.map((e) => e.key))].filter((k) => k.startsWith(`${id}:`))
		const again = [
			...put,
			...keys.map((key) => ({ day: today, key, minutes: 20, at: `${today}T17:00:00.000Z` })),
		]
		expect(dueOn([], again, today)).not.toContain(id)
		expect(dueOn([], again, addDays(today, 1))[0]).toBe(id)
	})

	test("a full day of real reviews keeps one place for a ticked lesson", () => {
		const ids = [...taught.keys()].slice(0, BUDGET + 2)
		const attempts = ids.map((id) => answer(id, addDays(today, -3), false))
		const due = dueOn(attempts, log, today)
		expect(due).toHaveLength(BUDGET)
		expect(due.filter((id) => !ids.includes(id))).toHaveLength(1)
	})

	test("the shared order of a level's lessons is the app's", () => {
		for (const id of courseLevelIds())
			expect(lessonsInOrder(COURSE.levels.get(id)!).map((l) => l.id)).toEqual(
				planOrder(id).map((l) => l.id),
			)
		expect(dayOf(new Date(`${today}T12:00:00`).toISOString())).toBe(today)
	})
})

describe("a lesson with nothing ticked yet", () => {
	const mathOn = (
		day: string,
		attempts: Attempt[],
		played: Record<string, { times: number; last: string }>,
	) =>
		schoolDay({ settings, attempts, played, log: [] }, day).plan.blocks.flatMap((b) =>
			b.kind === "step" && b.track.id === "math" ? [b.step] : [],
		)[0]!
	const [monday, tuesday] = ["2026-09-14", "2026-09-15"]
	const first = mathOn(monday, [], {})
	const id = first.lessonId!
	const screens = { ...answer(id, monday, true), note: "screen 1 (choose)" }

	test("completion counts agree after a partial screen, a paper day, and a request to repeat", () => {
		const lesson = plan.find((l) => (l.sessions ?? 1) > 1)!
		const attempts = [answer(lesson.id, monday, true)]
		const played = { [lesson.id]: { times: 1, last: monday } }
		const done = (log: LogEntry[], finished = true) =>
			lessonProgress({ settings, log, attempts, played: finished ? played : {} }).done.has(
				lesson.id,
			)
		expect(done([], false)).toBe(false)
		expect(done([])).toBe(true)
		const days = Array.from({ length: lesson.sessions! }, (_, i) => ({
			day: monday,
			key: lesson.id + ":" + (i + 1),
			minutes: 15,
		}))
		expect(done(days.slice(0, 1))).toBe(false)
		expect(done(days, false)).toBe(true)
		expect(done([...days, { day: tuesday, key: againKey(lesson.id), minutes: 0 }])).toBe(false)
	})
	test("screens left halfway don't take it off the next day's list", () => {
		expect(mathOn(tuesday, [screens], {}).key).toBe(first.key)
		// finished once before, and begun again since: still only halfway
		const before = { [id]: { times: 1, last: "2026-09-11" } }
		expect(standingIn([screens], before).get(id)?.slice(0, 10)).toBe("2026-09-11")
	})

	test("a game played to the end, or a check a grown-up marked, does", () => {
		expect(mathOn(tuesday, [screens], { [id]: { times: 1, last: monday } }).lessonId).not.toBe(id)
		expect(mathOn(tuesday, [{ ...screens, source: "hands_on" }], {}).lessonId).not.toBe(id)
	})

	const standingIn = (
		attempts: Attempt[],
		played: Record<string, { times: number; last: string }>,
	) => touchedBefore(attempts, played, tuesday)
})
