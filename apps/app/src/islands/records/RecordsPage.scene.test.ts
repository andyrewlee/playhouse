import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { COURSE } from "../../course/data"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Attempts, Log, Settings } from "../atoms"
import { RecordsPageNoDeps } from "./RecordsPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("School records", () => {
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
})
