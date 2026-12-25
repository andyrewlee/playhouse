/** What an agent reads and marks of a kid's school day, on the real course. */
import { describe, expect, test } from "bun:test"
import built from "@playhouse/content/course.json"
import type { Course } from "@playhouse/curriculum"
import { markFor, planFor, recordsFor, type SchoolKid } from "../src/school"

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
	readonly week: ReadonlyArray<{ day: string; done: string[]; planned: string[] }>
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
