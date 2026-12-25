/** What an agent reads and marks of a kid's school day, on the real course. */
import { describe, expect, test } from "bun:test"
import built from "@playhouse/content/course.json"
import type { Course } from "@playhouse/curriculum"
import { daysOffFor, markFor, planFor, recordsFor, type SchoolKid } from "../src/school"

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

	test("a subject taken from another grade is on the plan and can be marked", () => {
		const ahead = kid({ settings: { setup: { subjects: { math: "g4" } } } })
		const math = plan(ahead).today.find((b) => b.key.startsWith("g4-m"))!
		expect(plan(ahead).today.some((b) => b.key.startsWith("g3-m"))).toBe(false)
		const { log } = markFor(course, ahead, now, { key: math.key })
		expect(plan(kid({ ...ahead.state, log })).today.find((b) => b.key === math.key)?.done).toBe(
			true,
		)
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
})
