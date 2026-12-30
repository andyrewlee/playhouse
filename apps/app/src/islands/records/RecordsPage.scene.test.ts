import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { COURSE } from "../../course/data"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { emptyProgress, recordCheck } from "../../engine/progress"
import { Attempts, Log, ProgressNotes, Settings } from "../atoms"
import { checkRows } from "./checks"
import { RecordsPageNoDeps } from "./RecordsPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("School records", () => {
	test("choosing a report start month regroups entries without changing dates", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(RecordsPageNoDeps, { today: "2028-03-10" })
				s.shared(Settings, DEFAULT_SETTINGS)
					.shared(Attempts, [])
					.shared(ProgressNotes, emptyProgress())
					.shared(Log, [
						{
							day: "2027-12-31",
							key: "other:swim",
							title: "Swimming",
							minutes: 30,
							subject: "other",
						},
						{
							day: "2028-02-29",
							key: "other:zoo",
							title: "Zoo trip",
							minutes: 45,
							subject: "science",
						},
						{
							day: "2028-03-01",
							key: "other:piano",
							title: "Piano lesson",
							minutes: 60,
							subject: "other",
						},
					])
				const change = (month: string) =>
					s.change(HtmlLocator.role("combobox", { name: "Report starts in" }), month)
				const text = () => Locator.textOf(s.root)
				expect(text()).toContain("Swimming")
				change("1")
				expect(text()).toContain("School year 2028. January through December.")
				expect(text()).not.toContain("Swimming")
				expect(text()).toContain("Zoo trip")
				change("3")
				expect(text()).toContain("March through February")
				expect(text()).not.toContain("Zoo trip")
				expect(text()).toContain("Piano lesson")
				s.change(HtmlLocator.role("combobox", { name: "School year" }), "2027-03-01")
				expect(text()).toContain("Swimming")
				expect(text()).toContain("Zoo trip")
				expect(text()).not.toContain("Piano lesson")
			}),
		))
	test("an earlier school year can be opened, with what was taught then", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(RecordsPageNoDeps, { today: "2027-10-01" })
				s.shared(Settings, {
					...DEFAULT_SETTINGS,
					name: "Maya",
					current: { ...DEFAULT_SETTINGS.current, level: "g2" },
				})
					.shared(Attempts, [])
					.shared(ProgressNotes, emptyProgress("g1"))
					.shared(Log, [
						{ day: "2027-03-02", key: "g1-m01-l01:1", minutes: 25 },
						{ day: "2027-09-02", key: "other:zoo", minutes: 90, title: "Zoo", subject: "science" },
					])
				let words = Locator.textOf(s.root)
				expect(words).toContain("School year 2027 to 2028")
				expect(words).toContain("Zoo")
				s.change(HtmlLocator.role("combobox", { name: "School year" }), "2026-07-01")
				words = Locator.textOf(s.root)
				expect(words).toContain("Maya, Grade 1. School year 2026 to 2027")
				expect(words).not.toContain("Zoo")
			}),
		))

	test("a lesson of several days is done on its last, and three grades read as a list", () =>
		run(
			Effect.gen(function* () {
				const lesson = [...COURSE.lessons.values()].find(
					(l) => l.level === "g6" && (l.sessions ?? 1) === 2,
				)!
				const day = (n: number) => ({ day: "2027-09-02", key: `${lesson.id}:${n}`, minutes: 45 })
				const others = ["g1-m01-l01:1", "g5-m01-l01:1"].map((key) => ({
					day: "2027-09-01",
					key,
					minutes: 25,
				}))
				const s = yield* HtmlScene.make(RecordsPageNoDeps, { today: "2027-10-01" })
				s.shared(Settings, DEFAULT_SETTINGS)
					.shared(Attempts, [])
					.shared(ProgressNotes, emptyProgress("g1"))
					.shared(Log, [...others, day(1)])
				const unit = COURSE.units.get(lesson.unitId)!
				const row = () => {
					const words = Locator.textOf(s.root)
					return words.slice(words.indexOf(unit.title))
				}
				expect(Locator.textOf(s.root)).toContain("Grade 1, Grade 5 and Grade 6.")
				expect(row()).toContain(`0 of ${unit.lessons.length}`)
				s.shared(Log, [...others, day(1), day(2)])
				expect(row()).toContain(`1 of ${unit.lessons.length}`)
			}),
		))

	test("an unfinished June lesson is not retroactively complete in last year's report", () =>
		run(
			Effect.gen(function* () {
				const lesson = [...COURSE.lessons.values()].find(
					(l) => l.level === "g6" && l.sessions === 2,
				)!
				const s = yield* HtmlScene.make(RecordsPageNoDeps, { today: "2027-10-01" })
				s.shared(Settings, DEFAULT_SETTINGS)
					.shared(Attempts, [])
					.shared(ProgressNotes, emptyProgress())
					.shared(Log, [
						{ day: "2027-06-30", key: lesson.id + ":1", minutes: 18 },
						{ day: "2027-07-01", key: lesson.id + ":2", minutes: 25 },
					])
				const unit = COURSE.units.get(lesson.unitId)!
				expect(Locator.textOf(s.root)).toContain(`1 of ${unit.lessons.length}`)
				s.change(HtmlLocator.role("combobox", { name: "School year" }), "2026-07-01")
				const text = Locator.textOf(s.root)
				expect(text).toContain(`0 of ${unit.lessons.length}`)
				expect(text).toContain("18 minutes")
				expect(text).not.toContain("0 hours")
			}),
		))

	test("a check alone keeps a past school year available even without its downloaded lessons", () =>
		run(
			Effect.gen(function* () {
				const level = COURSE.levels.get("g5")!
				const item = level.readiness.find((i) => i.standards.some((c) => c.startsWith("5.")))!
				const progress = recordCheck(
					emptyProgress(),
					{ level: "g5", unit: 0, week: 0 },
					item,
					"got-it",
					"2026-04-10",
				)
				const full = level.readiness
				try {
					level.readiness = []
					const s = yield* HtmlScene.make(RecordsPageNoDeps, { today: "2027-09-01" })
					s.shared(Settings, DEFAULT_SETTINGS)
						.shared(Attempts, [])
						.shared(ProgressNotes, progress)
						.shared(Log, [])
					s.change(HtmlLocator.role("combobox", { name: "School year" }), "2025-07-01")
					const text = Locator.textOf(s.root)
					expect(text).toContain("Grade 5. School year 2025 to 2026")
					expect(text).toContain("Grade 5, year-end check: Math")
					expect(text).not.toContain("1 of 0")
				} finally {
					level.readiness = full
				}
			}),
		))

	test("the checks of that year are counted by subject, with the latest answer", () =>
		run(
			Effect.gen(function* () {
				const g8 = COURSE.levels.get("g8")!
				const year = { level: "g8", unit: 0, week: 0 } as const
				const item = (code: string) => g8.readiness.find((i) => i.standards[0]?.startsWith(code))!
				const unit = g8.units[0]!
				let p = emptyProgress("g8")
				// Last school year's answer stays in last year's record.
				p = recordCheck(p, year, item("D2."), "not-yet", "2026-05-01")
				p = recordCheck(p, year, item("8.EE"), "not-yet", "2027-05-01")
				p = recordCheck(p, year, item("8.EE"), "got-it", "2027-05-20")
				p = recordCheck(p, year, item("RI."), "emerging", "2027-05-02")
				p = recordCheck(p, { ...year, unit: unit.number }, unit.checks[0]!, "got-it", "2026-10-01")
				const rows = checkRows(p.entries, "2026-07-01", "2027-06-30")
				expect(rows.map((r) => [r.unit, r.subject, r.counts])).toEqual([
					[unit.title, "math", { "got-it": 1, emerging: 0, "not-yet": 0 }],
					[null, "math", { "got-it": 1, emerging: 0, "not-yet": 0 }],
					[null, "english", { "got-it": 0, emerging: 1, "not-yet": 0 }],
				])
				const s = yield* HtmlScene.make(RecordsPageNoDeps, { today: "2027-06-01" })
				s.shared(Settings, DEFAULT_SETTINGS)
					.shared(Attempts, [])
					.shared(ProgressNotes, p)
					.shared(Log, [])
				// one row a subject, told apart by name where a phone leaves the Subject column out
				expect(Locator.textOf(s.root)).toContain("Grade 8, year-end check: Math")
				expect(Locator.textOf(s.root)).toContain("Grade 8, year-end check: English")
			}),
		))

	test("a mixed preschool unit counts each answer under its own subject", () => {
		for (const level of ["k1", "k2"] as const) {
			for (const unit of COURSE.levels.get(level)!.units) {
				const place = { level, unit: unit.number, week: 0 }
				const entries = unit.checks.reduce(
					(p, i) => recordCheck(p, place, i, "got-it", "2027-05-01"),
					emptyProgress(level),
				).entries
				const rows = checkRows(entries, "2026-07-01", "2027-06-30")
				expect(rows.some((r) => r.subject === "math")).toBe(true)
				expect(rows.some((r) => r.subject === "english")).toBe(true)
				expect(rows.reduce((n, r) => n + r.counts["got-it"], 0)).toBe(unit.checks.length)
			}
		}
	})

	test("every question of every year-end check has a subject", () => {
		for (const level of COURSE.levels.values()) {
			const entries = level.readiness.reduce(
				(p, i) => recordCheck(p, { level: level.id, unit: 0, week: 0 }, i, "got-it", "2027-05-01"),
				emptyProgress(level.id),
			).entries
			const rows = checkRows(entries, "2026-07-01", "2027-06-30")
			// Pattern questions marked MP7 or MP8 count toward math.
			const other = rows.filter((r) => r.subject === "other").reduce((n, r) => n + r.of, 0)
			expect(other).toBe(0)
			expect(rows.reduce((n, r) => n + r.counts["got-it"], 0)).toBe(level.readiness.length)
		}
	})
})

test("mixed preschool check time counts once and the report explains where it went", () =>
	run(
		Effect.gen(function* () {
			const s = yield* HtmlScene.make(RecordsPageNoDeps, { today: "2026-09-08" })
			s.shared(Settings, DEFAULT_SETTINGS)
				.shared(Attempts, [])
				.shared(ProgressNotes, emptyProgress())
				.shared(Log, [
					{ day: "2026-09-08", key: "k1-u01:check", minutes: 15 },
					{ day: "2026-09-08", key: "k2-u01:check", minutes: 15 },
				])
			const text = Locator.textOf(s.root)
			expect(text).toContain("Other includes 30")
			expect(text).toContain("Other30 minutes")
			expect(text).toContain("Pre-K 3 and Pre-K 4")
			expect(text).toContain("Prekindergarten Learning Standards")
		}),
	))

test("the printed activity list includes the whole year even when the screen table scrolls", () =>
	run(
		Effect.gen(function* () {
			const s = yield* HtmlScene.make(RecordsPageNoDeps, { today: "2026-09-08" })
			const log = Array.from({ length: 240 }, (_, i) => ({
				day: i < 120 ? "2026-09-07" : "2026-09-08",
				key: "other:" + i,
				title: "Activity " + i,
				minutes: 2,
				subject: "science" as const,
			}))
			s.shared(Settings, DEFAULT_SETTINGS)
				.shared(Attempts, [])
				.shared(ProgressNotes, emptyProgress())
				.shared(Log, log)
			const text = Locator.textOf(s.root)
			expect(text.match(/Activity \d+ · Science · 2 min/g)).toHaveLength(log.length)
			expect(text).toContain("Activity 0 · Science · 2 min")
			expect(text).toContain("Activity 239 · Science · 2 min")
		}),
	))
