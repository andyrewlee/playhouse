/** Families with one grown-up and more than one child, over 30 school days of the real course. */
import { describe, expect, test } from "bun:test"
import { nextSchoolDay, type LevelId, type LogEntry } from "@playhouse/curriculum"
import { kidDay } from "../islands/today/kidDays"
import { everyone, orderOf, type Everyone, type KidDay } from "./everyone"

const kid = (name: string, level: LevelId) => ({ id: name.toLowerCase(), name, level })

/** Every school day for six weeks, with each list done every day. */
function weeks(kids: readonly ReturnType<typeof kid>[], settings: Record<string, unknown> = {}) {
	const logs = new Map(kids.map((k) => [k.id, [] as LogEntry[]]))
	const out: { day: string; all: Everyone }[] = []
	for (let day = "2026-09-07", i = 0; i < 30; i++, day = nextSchoolDay(day)) {
		const days = kids.map((k) =>
			kidDay(k, { log: logs.get(k.id)!, settings: settings[k.id] }, null, day),
		)
		out.push({ day, all: everyone(days) })
		for (const d of days)
			logs.get(d.id)!.push(...d.lines.map(({ key, minutes }) => ({ day, key, minutes })))
	}
	return out
}
const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length
const minutes = (lines: readonly { minutes: number }[]) => lines.reduce((n, l) => n + l.minutes, 0)

describe("one grown-up and two children", () => {
	const families = [
		[kid("Kai", "k3"), kid("Gia", "g3")],
		[kid("Bo", "g2"), kid("Fay", "g5")],
		[kid("Dee", "g4"), kid("Sol", "g7")],
	] as const

	test.each(families.map((f) => [f] as const))(
		"the teaching fits in a school day: %p",
		(family) => {
			const all = weeks(family).map((w) => w.all)
			// lessons with the grown-up, one child after the other, then what they do together
			expect(mean(all.map((a) => a.teaching + a.sharing))).toBeLessThan(4 * 60)
			// reading aloud is one thing for both, every day
			for (const a of all)
				expect(a.together.find((t) => t.key === "read-aloud")?.kids).toHaveLength(2)
		},
	)

	test("the older child has enough to do alone while the younger is taught", () => {
		for (const family of families.slice(0, 2)) {
			const all = weeks(family).map((w) => w.all)
			const [younger, older] = [0, 1].map((i) => all.map((a) => a.kids[i]!))
			expect(mean(older!.map((k) => minutes(k.own)))).toBeGreaterThan(
				mean(younger!.map((k) => minutes(k.withYou))),
			)
		}
	})

	test("the youngest goes first, and a child in Kindergarten gets short turns", () => {
		const said = orderOf(weeks(families[0])[1]!.all).join(" ")
		expect(said).toStartWith("Teach Kai first. Once you've started Gia off,")
		expect(said).toContain("Change over after each lesson")
		expect(said).not.toContain("until noon")
	})

	test("a day with too much teaching for one grown-up says what can wait", () => {
		const all = weeks(families[2]).map((w) => w.all)
		const long = all.filter((a) => a.teaching > 180)
		expect(long.length).toBeGreaterThan(0)
		for (const a of all)
			expect(orderOf(a).join(" ").includes("can wait until tomorrow")).toBe(a.teaching > 180)
	})

	test("two who can work alone can do it before the grown-up is free", () => {
		expect(orderOf(weeks(families[2])[1]!.all).join(" ")).toContain("Busy until noon?")
	})

	test("with one grade of science and history for both, each lesson is taught once", () => {
		const both = weeks([kid("Ada", "g3"), kid("Ben", "g4")], {
			ada: { setup: { subjects: { world: "g4" } } },
		})
		const world = both.flatMap(({ all }) =>
			all.together.filter((t) => /^g4-[sh]\d/.test(t.key)).map((t) => t.kids.length),
		)
		expect(world.length).toBeGreaterThan(10)
		// nothing of science or history is left on one child's own list
		for (const { all } of both)
			for (const k of all.kids)
				expect([...k.withYou, ...k.own].filter((l) => /^g\d-[sh]\d/.test(l.key))).toEqual([])
	})
})

const line = (key: string, alone: boolean, done = false) => ({
	key,
	title: key,
	minutes: 10,
	done,
	alone,
})
const day = (id: string, lines: KidDay["lines"], more: Partial<KidDay> = {}): KidDay => ({
	id,
	name: id,
	level: "g3",
	lines,
	...more,
})

describe("everyone's day", () => {
	test("a sibling has both lower-grade reading and math in catch-up", () => {
		const settings = { setup: { subjects: { math: "g4" }, catchUp: { math: true, reading: "k3" } } }
		const keys = kidDay(kid("Bea", "g6"), { settings }, null, "2027-01-04").lines.map((l) => l.key)
		expect(keys).toContain("g4-m01-l01:1")
		expect(keys).toContain("k3-f01-l01:1")
		expect(keys).not.toContain("g6-m01-l01:1")
	})
	test("one tick only covers matching word days and book weeks", () => {
		const sibling = (name: string, log: LogEntry[]) =>
			kidDay(kid(name, "g3"), { log }, null, "2027-01-14")
		const days = [sibling("Ada", []), sibling("Ben", [])]
		const weekly = (kids: KidDay[]) =>
			everyone(kids)
				.together.map((t) => t.key)
				.filter((k) => /^(words|book):/.test(k))
				.sort()
		expect(weekly(days)).toEqual(["book:g3", "words:g3"])
		const ahead = sibling(
			"Cai",
			["book:g3", "words:g3"].map((key) => ({ day: "2027-01-08", key, minutes: 10 })),
		)
		expect(weekly([...days, ahead])).toEqual([])
		for (const each of everyone([...days, ahead]).kids)
			expect(each.withYou.map((l) => l.key)).toContain("words:g3")
	})
	test("an edited lesson stays on that child's list when two others share it", () => {
		const siblings = ["Ada", "Bo", "Cai"].map((name, i) =>
			kidDay(
				kid(name, "g3"),
				{},
				i === 0
					? { version: 1, lessons: { "g3-m01-l01": { title: "Different rows" } }, units: {} }
					: null,
				"2027-01-04",
			),
		)
		const all = everyone(siblings)
		expect(all.together.find((t) => t.key === "g3-m01-l01:1")?.kids).toEqual(["bo", "cai"])
		expect(all.kids[0]!.withYou.some((l) => l.title.includes("Different rows"))).toBe(true)
	})
	test("a kid's list has their own changes to the course, by name", () => {
		const first = kidDay(kid("Ivy", "g3"), {}, null, "2026-09-07").lines.find((l) =>
			l.key.startsWith("g3-m"),
		)!
		const lessons = { [first.key.split(":")[0]!]: { title: "Horses in equal rows" } }
		const changed = kidDay(
			kid("Ivy", "g3"),
			{},
			{ version: 1, lessons, units: {} },
			"2026-09-07",
		).lines.find((l) => l.key === first.key)
		expect(changed?.title).toContain("Horses in equal rows")
		expect(first.title).not.toContain("Horses")
	})

	test("practice, writing and own reading stay each child's own, even when both have them", () => {
		const all = everyone([
			day("a", [line("practice", true), line("write", true), line("read-aloud", false)]),
			day("b", [line("practice", true), line("write", true), line("read-aloud", false, true)]),
		])
		expect(all.together.map((t) => [t.key, t.done])).toEqual([["read-aloud", false]])
		expect(all.kids.map((k) => k.own.map((l) => l.key))).toEqual([
			["practice", "write"],
			["practice", "write"],
		])
	})

	test("a child whose day is off is left out of everything", () => {
		const all = everyone([
			day("a", [line("read-aloud", false)]),
			day("b", [line("read-aloud", false)], { off: "Trip" }),
		])
		expect(all.together).toEqual([])
		expect(all.kids[1]).toMatchObject({ off: "Trip", withYou: [], own: [] })
		expect(orderOf(all)).toEqual([])
	})

	test("when the first child's lessons are done, the next one is named", () => {
		const all = everyone([
			day("a", [line("g3-m01-l01:1", false, true), line("make", true)]),
			day("b", [line("g3-m02-l01:1", false), line("write", true), line("practice", true)]),
		])
		expect(orderOf(all)[0]).toBe("Teach b first.")
	})
})
