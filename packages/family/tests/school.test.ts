/** What an agent reads and marks of a kid's school day, on the real course. */
import { describe, expect, test } from "bun:test"
import together from "@playhouse/content/app/together-g3.json"
import built from "@playhouse/content/course.json"
import type { Course, Together } from "@playhouse/curriculum"
import { lessonLetters } from "@playhouse/curriculum/seeds"
import {
	againFor,
	daysOffFor,
	levelsReviewed,
	markFor,
	planFor,
	recordsFor,
	type SchoolKid,
} from "../src/school"

const course = built as unknown as Course
const now = new Date("2026-09-08T14:00:00Z")
const app = "https://playhouse.test"
const kid = (state: Record<string, unknown> = {}): SchoolKid => ({
	name: "Maya",
	level: "g3",
	state,
})
interface Plan {
	readonly today: ReadonlyArray<{ key: string; what: string; minutes: number; done: boolean }>
	readonly week: ReadonlyArray<{
		day: string
		off?: string
		planned: { what: string; subject: string; lesson?: string }[]
	}>
	readonly year: ReadonlyArray<{ subject: string; week: number; stepsDone: number }>
}
const plan = (k: SchoolKid, day?: string) => planFor(course, k, app, now, day) as Plan

describe("a kid's school day for an agent", () => {
	test("whole levels are read only where letters are taught, however many the kid has been through", () => {
		const attempts = ["k2-u01-l02", "k3-f01-l01", "g1-m01-l01", "g4-m01-l01"].map((skill_id) => ({
			skill_id,
			timestamp: "2026-09-01T14:00:00Z",
		}))
		expect(levelsReviewed({ ...kid({ attempts }), level: "g5" })).toEqual([])
		expect(levelsReviewed({ ...kid({ attempts }), level: "k3" })).toEqual(["k2", "k3"])
		const taught = course.levels.filter((l) =>
			l.units.some((u) => u.lessons.some((x) => lessonLetters(x).length > 0)),
		)
		expect(taught.map((l) => l.id)).toEqual(["k1", "k2", "k3"])
	})

	test("the plan names today's work, and marking it done ticks it without adding more", () => {
		const before = plan(kid())
		const math = before.today.find((b) => b.key.startsWith("g3-m01"))!
		expect(math.what).not.toContain("g3-")
		expect(before.today.some((b) => b.done)).toBe(false)
		const { log, said } = markFor(course, kid(), now, { key: math.key })
		expect(said).toContain("Maya")
		const after = plan(kid({ log }))
		expect(after.today.map((b) => b.key)).toEqual(before.today.map((b) => b.key))
		expect(after.today.filter((b) => b.done).map((b) => b.key)).toEqual([math.key])
		const tomorrow = plan(kid({ log }), "2026-09-09")
		expect(tomorrow.today.some((b) => b.key === math.key)).toBe(false)
		expect(tomorrow.year.find((y) => y.subject === "Math")?.stepsDone).toBe(1)
	})

	test("something of the family's own counts in the record, and can be taken off", () => {
		const { log } = markFor(course, kid(), now, {
			title: "Museum of rockets",
			subject: "science",
			minutes: 90,
		})
		const record = recordsFor(course, kid({ log }), app, now, {}) as {
			days: number
			hours: number
			hoursBySubject: Record<string, number>
			done: ReadonlyArray<{ key: string; what: string }>
		}
		expect(record).toMatchObject({ days: 1, hours: 1.5, hoursBySubject: { Science: 1.5 } })
		expect(record.done[0]?.what).toBe("Museum of rockets")
		const off = markFor(course, kid({ log }), now, { key: record.done[0]!.key, remove: true })
		expect(recordsFor(course, kid({ log: off.log }), app, now, {})).toMatchObject({ days: 0 })
	})

	test("correcting the time keeps a custom activity and its subject", () => {
		const { log } = markFor(course, kid(), now, {
			title: "Museum of rockets",
			subject: "science",
			minutes: 90,
		})
		const corrected = markFor(course, kid({ log }), now, { key: log[0]!.key, minutes: 60 })
		expect(recordsFor(course, kid({ log: corrected.log }), app, now, {})).toMatchObject({
			days: 1,
			hoursBySubject: { Science: 1 },
			done: [{ what: "Museum of rockets", minutes: 60 }],
		})
	})
	test("dates must exist and a known family time zone sets the last day to mark", () => {
		const mark = (zone: string, day: string) =>
			markFor(course, { ...kid(), zone }, now, { day, title: "Trip", minutes: 10 })
		expect(() => mark("America/New_York", "2026-02-30")).toThrow("isn't a date")
		expect(() => mark("America/New_York", "2026-09-09")).toThrow("hasn't come yet")
		expect(mark("Pacific/Auckland", "2026-09-09").log[0]?.day).toBe("2026-09-09")
	})

	test("removing a weekly tick restores that assignment in the agent's plan too", () => {
		const log = ["mix", "words", "book"].map((name) => ({
			key: name + ":g3",
			day: "2026-09-07",
			minutes: 20,
			off: true,
		}))
		expect(
			planFor(course, kid({ log }), app, now, undefined, together as unknown as Together),
		).toMatchObject({
			wordWork: { week: 1, day: 1 },
			mathMix: { week: 1 },
			bookTalk: { week: 1 },
		})
	})
	test("a subject taken from another grade is on the plan and can be marked", () => {
		const ahead = kid({ settings: { setup: { subjects: { math: "g4" } } } })
		const math = plan(ahead).today.find((b) => b.key.startsWith("g4-m"))!
		expect(plan(ahead).today.some((b) => b.key.startsWith("g3-m"))).toBe(false)
		const { log } = markFor(course, ahead, now, { key: math.key })
		expect(plan(kid({ ...ahead.state, log })).today.find((b) => b.key === math.key)?.done).toBe(
			true,
		)
	})

	test("a lesson only marked done is due for review the day after, until it is answered", () => {
		const { today } = plan(kid())
		const key = today.find((b) => b.key.startsWith("g3-m01"))!.key
		const id = key.split(":")[0]!
		const days = today.filter((b) => b.key.startsWith(`${id}:`)).length
		const ticks = [1, 2, 3, 4, 5].map((n) => ({
			day: "2026-09-08",
			key: `${id}:${n}`,
			minutes: 20,
		}))
		expect(days).toBeGreaterThan(0)
		const due = (attempts: unknown[], at: string) =>
			(
				planFor(
					course,
					{ ...kid({ log: ticks, attempts }), zone: "America/New_York" },
					app,
					new Date(at),
				) as { reviewsDue: { lesson: string }[] }
			).reviewsDue.map((r) => r.lesson)
		expect(due([], "2026-09-08T20:00:00Z")).toEqual([])
		expect(due([], "2026-09-09T14:00:00Z")).toEqual([id])
		// answered at nine in the evening, which is the next day in UTC
		const right = {
			skill_id: id,
			session_id: "s1",
			timestamp: "2026-09-10T01:00:00Z",
			result: "correct",
			hint_level: 0,
			source: "app",
		}
		expect(due([right], "2026-09-10T01:30:00Z")).toEqual([])
		const wrong = { ...right, result: "incorrect" }
		expect(due([wrong], "2026-09-10T01:30:00Z")).toEqual([])
		expect(due([wrong], "2026-09-10T14:00:00Z")).toEqual([id])
		expect(plan(kid({ log: ticks }), "2026-09-10")).not.toHaveProperty("reviewsDue")
	})

	test("today is the family's own day, wherever the agent is", () => {
		const evening = new Date("2026-09-09T01:30:00Z")
		const said = (zone?: string) =>
			markFor(course, { ...kid(), zone }, evening, { title: "Zoo", minutes: 60 }).log[0]!.day
		expect(said("America/New_York")).toBe("2026-09-08")
		expect(said()).toBe("2026-09-09")
		expect(said("Not/AZone")).toBe("2026-09-09")
	})

	test("a trip next week: its days are free, and its lessons move to the days left", () => {
		// 2026-09-08 is a Tuesday; the trip is Wednesday to Sunday of the week after
		const lessons = (k: SchoolKid, day: string) =>
			plan(k, day).week.map((d) => d.planned.flatMap((s) => s.lesson ?? []))
		const usual = lessons(kid(), "2026-09-14")
		// next week goes on from where this one ends, not from today
		const thisWeek = lessons(kid(), "2026-09-08").flat()
		expect(usual.flat().length).toBeGreaterThan(5)
		expect(usual[0]).not.toEqual(lessons(kid(), "2026-09-08")[1])
		expect(new Set(thisWeek).size).toBeGreaterThan(3)
		const days = ["2026-09-16", "2026-09-17", "2026-09-18", "2026-09-19", "2026-09-20"]
		const { daysOff, said } = daysOffFor(kid(), now, { days, why: "Trip to the lake" })
		expect(said).toContain("2026-09-16, 2026-09-17, 2026-09-18.")
		const away = kid({ settings: { daysOff } })
		expect(lessons(away, "2026-09-14")).toEqual([usual[0]!, usual[1]!, [], [], []])
		expect(plan(away, "2026-09-14").week.map((d) => d.off)).toEqual([
			undefined,
			undefined,
			...Array(3).fill("Trip to the lake"),
		])
		// the lessons that would have been taught that Wednesday come first on the Monday after
		const math = (k: SchoolKid, day: string) =>
			plan(k, day).today.find((b) => b.key.startsWith("g3-m"))?.key
		expect(math(away, "2026-09-21")).toBe(math(kid(), "2026-09-16"))
		// the year counts only what is really done
		expect(plan(away, "2026-09-21").year.every((y) => y.stepsDone === 0)).toBe(true)
		const back = daysOffFor(away, now, { days: days.slice(0, 1), remove: true })
		expect(Object.keys(back.daysOff)).toEqual(["2026-09-17", "2026-09-18"])
	})

	test("days off that make no sense are refused in words", () => {
		const off = (given: Parameters<typeof daysOffFor>[2]) => () => daysOffFor(kid(), now, given)
		expect(off({ days: ["next week"] })).toThrow("isn't a date")
		expect(off({ days: ["2026-09-12"] })).toThrow("weekend")
		expect(off({ days: ["2026-09-14"], remove: true })).toThrow("None of those days")
		expect(off({ days: ["2026-09-14"], why: "x".repeat(61) })).toThrow("60 letters")
		expect(() => plan(kid(), "2028-01-03")).toThrow("days ahead")
	})

	test("what doesn't make sense is refused in words", () => {
		const mark = (given: Parameters<typeof markFor>[3]) => () => markFor(course, kid(), now, given)
		expect(mark({ key: "made-up" })).toThrow("isn't a key on the plan")
		expect(mark({ title: "Zoo", subject: "science" })).toThrow("how many minutes")
		expect(mark({ title: "Zoo", minutes: 5000 })).toThrow("Minutes go")
		expect(mark({ day: "tomorrow", key: "practice" })).toThrow("isn't a date")
		expect(mark({ day: "2026-09-10", key: "practice" })).toThrow("hasn't come yet")
		expect(mark({ key: "practice", remove: true })).toThrow("Nothing with that key")
	})

	test("a lesson done before goes back on the list, keeps its record, and comes off again", () => {
		const at = (day: string) => new Date(`${day}T14:00:00Z`)
		const keyOf = (log: unknown, day: string) =>
			plan(kid({ log }), day).today.find((b) => b.key.startsWith("g3-m"))!.key
		const first = keyOf([], "2026-09-08")
		const lesson = first.split(":")[0]!
		expect(() => againFor(course, kid(), now, { lesson })).toThrow("hasn't done")
		expect(() => againFor(course, kid(), now, { lesson: "nope" })).toThrow("There is no lesson")
		const { log } = markFor(course, kid(), now, { key: first })
		const usual = keyOf(log, "2026-09-09")
		expect(usual).not.toBe(first)

		const next = at("2026-09-09")
		const again = againFor(course, kid({ log }), next, { lesson })
		expect(again.said).toContain("from today")
		expect(keyOf(again.log, "2026-09-09")).toBe(first)
		expect(() => againFor(course, kid({ log: again.log }), next, { lesson })).toThrow("already")
		// the record has the day it was done, and nothing of the note
		const record = recordsFor(course, kid({ log: again.log }), app, next, {}) as {
			done: ReadonlyArray<{ key: string }>
		}
		expect(record.done.map((d) => d.key)).toEqual([first])

		const redone = markFor(course, kid({ log: again.log }), new Date("2026-09-09T15:00:00Z"), {
			key: first,
		}).log
		expect(keyOf(redone, "2026-09-10")).not.toBe(first)
		expect(recordsFor(course, kid({ log: redone }), app, next, {})).toMatchObject({ days: 2 })

		const off = againFor(course, kid({ log: again.log }), at("2026-09-09"), {
			lesson,
			remove: true,
		})
		expect(keyOf(off.log, "2026-09-09")).toBe(usual)
	})

	test("done and put back on one day, a lesson comes on the next school day", () => {
		const math = plan(kid()).today.find((b) => b.key.startsWith("g3-m"))!
		const { log } = markFor(course, kid(), now, { key: math.key })
		const again = againFor(course, kid({ log }), new Date("2026-09-08T15:00:00Z"), {
			lesson: math.key.split(":")[0]!,
		})
		expect(again.said).toContain("from 2026-09-09")
		expect(plan(kid({ log: again.log })).today.find((b) => b.key === math.key)?.done).toBe(true)
		expect(plan(kid({ log: again.log }), "2026-09-09").today.some((b) => b.key === math.key)).toBe(
			true,
		)
	})

	test("a lesson only played on screen goes back too, and playing it again does it", () => {
		const math = plan(kid()).today.find((b) => b.key.startsWith("g3-m"))!
		const lesson = math.key.split(":")[0]!
		const played = (...times: string[]) =>
			times.map((timestamp) => ({ skill_id: lesson, timestamp, note: "" }))
		const once = played("2026-09-07T14:00:00Z")
		const has = (state: Record<string, unknown>, day: string) =>
			plan(kid(state), day).today.some((b) => b.key.startsWith(lesson))
		expect(has({ attempts: once }, "2026-09-08")).toBe(false)
		const { log } = againFor(course, kid({ attempts: once }), now, { lesson })
		expect(has({ attempts: once, log }, "2026-09-08")).toBe(true)
		const twice = played("2026-09-07T14:00:00Z", "2026-09-08T16:00:00Z")
		const next = new Date("2026-09-09T14:00:00Z")
		const after = planFor(course, kid({ attempts: twice, log }), app, next) as Plan
		expect(after.today.some((b) => b.key.startsWith(lesson))).toBe(false)
	})
})

test("a shared preschool check has one time total alongside subject-specific lessons", () => {
	const log = [
		{ key: "k1-u01:check", minutes: 15 },
		{ key: "k2-u01:check", minutes: 15 },
		{ key: "k1-u01-m3:1", minutes: 12 },
		{ key: "g3-m01:check", minutes: 18 },
	].map((e) => ({ ...e, day: "2026-09-08" }))
	const record = recordsFor(course, kid({ log }), app, now, {}) as {
		hoursBySubject: Record<string, number>
	}
	expect(record.hoursBySubject).toEqual({ Math: 0.5, Other: 0.5 })
	expect(record).toMatchObject({ hours: 1, days: 1 })
})
