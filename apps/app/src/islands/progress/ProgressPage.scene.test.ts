/**
 * What the grown-up sees and presses on the Progress page, through the real view with Effect UI's
 * HtmlScene: elements found by role and accessible name, as a screen reader finds them. No DOM.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Component } from "effect/ui"
import { Locator } from "effect/ui/testing"
import type { LevelId } from "@playhouse/curriculum"
import { courseLevel } from "../../course/data"
import { weekOf, type FluencyRead } from "../../engine/fluency"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { emptyProgress } from "../../engine/progress"
import { Attempts, Log, Played, ProgressNotes, Reads, SetLevel, Settings } from "../atoms"
import { ExportProgress, ProgressPageEvents, ProgressPageNoDeps } from "./ProgressPage"
import { ToggleGroup as KitToggleGroup, ToggleGroupEvents } from "effect/ui/kit"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const read = (day: string, wcpm: number): FluencyRead => ({
	id: `${day}-${wcpm}`,
	day,
	week: weekOf(day),
	passageId: "k3-book",
	title: "Sam Can Nap",
	read: wcpm,
	errors: 0,
	seconds: 60,
	wcpm,
	missed: [],
})

const scene = Effect.fnUntraced(function* (level: LevelId, reads: FluencyRead[] = []) {
	const s = yield* HtmlScene.make(ProgressPageNoDeps, { today: "2026-12-16" })
	return s
		.shared(Settings, { ...DEFAULT_SETTINGS, current: { ...DEFAULT_SETTINGS.current, level } })
		.shared(Attempts, [])
		.shared(Played, {})
		.shared(Log, [])
		.shared(ProgressNotes, emptyProgress(level))
		.shared(Reads, reads)
})

const levelName = (id: LevelId) => courseLevel(id)?.name ?? id.toUpperCase()
const button = (name: string) => HtmlLocator.role("button", { name })

describe("Progress page view (HtmlScene)", () => {
	test("paper lessons and partially ticked screen lessons agree with the unit count", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1")
				const unit = courseLevel("k1")!.units[0]!
				const lesson = unit.lessons[0]!
				const day = "2026-12-15"
				const ticks = Array.from({ length: lesson.sessions! }, (_, i) => ({
					day,
					key: lesson.id + ":" + (i + 1),
					minutes: 10,
				}))
				s.shared(Log, ticks)
				const row = () => Locator.textOf(s.all(Locator.className("progress-unit"))[0]!)
				expect(row()).toContain("1 of " + unit.lessons.length + " done")
				s.shared(Played, { [lesson.id]: { times: 1, last: day } }).shared(Log, ticks.slice(0, 1))
				expect(row()).toContain("0 of " + unit.lessons.length + " done")
			}),
		))
	test("K1 at a glance: the level picker, the counts and every unit", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1")
				const units = courseLevel("k1")?.units.length ?? 0
				expect(units).toBeGreaterThan(0)
				s.expect(HtmlLocator.role("heading", { name: "Progress", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("group", { name: "Level" }))
					.toExist()
					.expect(button(levelName("k1")))
					.toHaveAttribute("aria-pressed", "true")
					.expect(button(levelName("k3")))
					.toHaveAttribute("aria-pressed", "false")
					.expect(Locator.text("lessons done"))
					.toExist()
					.expect(Locator.text("pre-K standards secure"))
					.toExist()
					.expect(Locator.inside(Locator.className("progress-units"), HtmlLocator.role("listitem")))
					.toHaveCount(units)
					.expect(HtmlLocator.role("link", { name: /^Unit 1: / }))
					.toHaveAttribute("href", /^#\/unit\//)
					// The weekly read is for K3, or once a read has been saved.
					.expect(HtmlLocator.role("heading", { name: "One-minute read" }))
					.toBeAbsent()
			}),
		))

	test("a level button asks to change the level", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1")
				// The level buttons are uicontext's ToggleGroup, a headless kit child: a scene stands in
				// for its press with the event it emits (the press itself is in the Play test).
				s.childEmit(KitToggleGroup, ToggleGroupEvents.Toggled({ value: ["k3"] })).expectExact(
					SetLevel.set("k3"),
				)
				s.resolve(SetLevel.set("k3"), Component.noop)
				// Pressing the level that is already on keeps it.
				s.childEmit(KitToggleGroup, ToggleGroupEvents.Toggled({ value: [] })).expectExact(
					SetLevel.set("k1"),
				)
				s.resolve(SetLevel.set("k1"), Component.noop)
			}),
		))

	test("the page buttons open other pages and save the export", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k2")
				s.click(button("Standards progress"))
					.emitted(ProgressPageEvents.RequestedPage({ path: "standards" }))
					.click(button("Check notes"))
					.emitted(ProgressPageEvents.RequestedPage({ path: "progress/k2" }))
					.click(button("Export progress (JSON)"))
					.expectExact(ExportProgress)
					.resolve(ExportProgress, Component.noop)
			}),
		))

	test("K3 with no reads yet invites the first one-minute read", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k3")
				s.expect(HtmlLocator.role("region", { name: "One-minute read" }))
					.toExist()
					.expect(Locator.text("Common Core standards secure"))
					.toExist()
					.expect(HtmlLocator.role("img"))
					.toBeAbsent()
					.click(button("Do this week's one-minute read"))
					.emitted(ProgressPageEvents.RequestedPage({ path: "one-minute-read" }))
			}),
		))

	test("three weeks of reads: this week's score, the chart and the list", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k3", [
					read("2026-12-01", 11),
					read("2026-12-08", 15),
					read("2026-12-15", 19),
				])
				s.expect(
					Locator.text("Done this week: 19 words read right in one minute, from Sam Can Nap."),
				)
					.toExist()
					.expect(HtmlLocator.role("img", { name: /From 11 to 19 words .* over 3 weeks/ }))
					.toExist()
					.expect(Locator.tag("circle"))
					.toHaveCount(3)
					.expect(Locator.inside(Locator.className("progress-growth-list"), Locator.tag("li")))
					.toHaveCount(3)
					.expect(Locator.text("If it stays flat for 3 weeks"))
					.toExist()
					.click(button("Do another read"))
					.emitted(ProgressPageEvents.RequestedPage({ path: "one-minute-read" }))
			}),
		))
})
