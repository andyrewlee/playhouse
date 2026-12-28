/**
 * What the grown-up sees and presses on the practice pages (the home, a level, a unit's weeks) and
 * the not-found page, through the real views with Effect UI's HtmlScene: elements found by role and
 * accessible name. The shared atoms are given straight to the scene. No DOM.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { findLevel, practiceLevels } from "../../data"
import { emptyProgress } from "../../engine/progress"
import { DEFAULT_SETTINGS, type Settings as SettingsValue } from "../../engine/settings"
import { Done, ProgressNotes, Settings } from "../atoms"
import { NotFoundEvents, NotFoundPage } from "./NotFoundPage"
import { PracticeHome } from "./PracticeHome"
import { PracticeLevel } from "./PracticeLevel"
import { PracticePageEvents } from "./practiceParts"
import { PracticeUnit } from "./PracticeUnit"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const asked = (path: string) => PracticePageEvents.RequestedPage({ path })
const ourWeek = (level: "k1" | "k2", unit: number, week: number): SettingsValue => ({
	...DEFAULT_SETTINGS,
	current: { level, unit, week },
})

describe("Practice home view (HtmlScene)", () => {
	test("today's week, a button per level and the other pages", () =>
		run(
			Effect.gen(function* () {
				const s = (yield* HtmlScene.make(PracticeHome, {})).shared(Settings, ourWeek("k1", 1, 2))
				s.expect(HtmlLocator.role("heading", { name: "Practice games", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: /^Pre-K 3 · Unit 1: .* · Week 2$/ }))
					.toExist()
					.click(button("Start child mode"))
					.emitted(asked("child/k1/1/2"))
					.click(button("See this week"))
					.emitted(asked("practice/level/k1/unit/1/week/2"))
				for (const l of practiceLevels())
					s.expect(button(new RegExp(`^${l.name}\\s*Ages`))).toExist()
				s.click(button(/^Pre-K 4\s*Ages/))
					.emitted(asked("practice/level/k2"))
					.click(button("Settings"))
					.emitted(asked("settings"))
					.click(button("Free play: make your own lesson"))
					.emitted(asked("free"))
			}),
		))
})

describe("Practice level view (HtmlScene)", () => {
	test("K1: the units as buttons, progress and the readiness check", () =>
		run(
			Effect.gen(function* () {
				const level = findLevel("k1")!
				const s = (yield* HtmlScene.make(PracticeLevel, { level: "k1" })).shared(
					Settings,
					DEFAULT_SETTINGS,
				)
				s.expect(HtmlLocator.role("heading", { name: /^Pre-K 3/, level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "Units", level: 2 }))
					.toExist()
				expect(s.all(button(/\d+ games?$/)).length).toBe(level.units.length)
				s.click(button(new RegExp(`^1\\s*${level.units[0]!.title}`)))
					.emitted(asked("practice/level/k1/unit/1"))
					.click(button("Progress"))
					.emitted(asked("progress/k1"))
					.click(button("Year-end check"))
					.emitted(asked("check/k1"))
			}),
		))
})

describe("Practice unit view (HtmlScene)", () => {
	const scene = Effect.fnUntraced(function* (settings: SettingsValue, week = 2) {
		const s = yield* HtmlScene.make(PracticeUnit, { level: "k1", unit: 1, week })
		return s.shared(Settings, settings).shared(Done, {}).shared(ProgressNotes, emptyProgress("k1"))
	})

	test("the week tabs mark the open week, and each opens its own page", () =>
		run(
			Effect.gen(function* () {
				const unit = findLevel("k1")!.units[0]!
				const s = yield* scene(DEFAULT_SETTINGS)
				s.expect(HtmlLocator.role("group", { name: "Weeks" }))
					.toExist()
					.expect(button("Week 2"))
					.toHaveAttribute("aria-current", "page")
					.expect(button("Week 1"))
					.toHaveAttribute("aria-current", false)
					.expect(HtmlLocator.role("heading", { name: unit.weeks[1]!.focus, level: 2 }))
					.toExist()
					.click(button("Week 3"))
					.emitted(asked("practice/level/k1/unit/1/week/3"))
					.click(button("Child mode"))
					.emitted(asked("child/k1/1/2"))
					.click(button("Open week check"))
					.emitted(asked("check/k1/1/2"))
					.click(button("Play"))
					.emitted(asked("play/k1/1/2/0"))
			}),
		))

	test("making it our week writes the settings; on our week the button is off", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(ourWeek("k2", 3, 1))
				const next = ourWeek("k1", 1, 2)
				s.click(button("Make this our week")).expectExact(Settings.set(next))
				s.resolve(Settings.set(next), Component.noop)
				const on = yield* scene(next)
				on.expect(button("This is our week")).toBeDisabled()
			}),
		))

	test("a week with no games says to do its lessons hands-on", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(DEFAULT_SETTINGS, 1)
				s.expect(Locator.text("No practice games this week.")).toExist()
			}),
		))
})

describe("Not found view (HtmlScene)", () => {
	test("says so and goes to Today", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(NotFoundPage, {})
				s.expect(HtmlLocator.role("heading", { name: "Page not found", level: 1 }))
					.toExist()
					.click(button("Go to Today"))
					.emitted(NotFoundEvents.RequestedPage({ path: "" }))
			}),
		))
})
