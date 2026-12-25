/**
 * What the grown-up sees and presses on Today, through the real view with Effect UI's HtmlScene:
 * elements found by role and accessible name, as a screen reader finds them. No DOM.
 */
import { describe, expect, test } from "bun:test"
import type { LevelId } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { courseLesson } from "../../course/data"
import { fillText } from "../../course/personalize"
import { emptyProgress } from "../../engine/progress"
import { DEFAULT_SETTINGS, type Settings as SettingsValue } from "../../engine/settings"
import { corePlan } from "../../parent/extras"
import { levelForAge } from "../../parent/placement"
import { startsEarly } from "../../parent/plan"
import { withSetup, withSubject } from "../../state/setup"
import { Attempts, Log, Played, ProgressNotes, SelfChecks, Settings } from "../atoms"
import { TodayPageEvents, TodayPageNoDeps } from "./TodayPage"

// A Wednesday afternoon, so the week strip has days before and after today.
const NOW = "2026-12-16T15:00:00.000Z"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const setUp = (level: LevelId): SettingsValue => withSetup(DEFAULT_SETTINGS, { level })

const scene = Effect.fnUntraced(function* (settings: SettingsValue, screenMs = 0) {
	const s = yield* HtmlScene.make(TodayPageNoDeps, { now: NOW, screenMs })
	return s
		.shared(Log, [])
		.shared(Settings, settings)
		.shared(Attempts, [])
		.shared(Played, {})
		.shared(SelfChecks, [])
		.shared(ProgressNotes, emptyProgress())
})

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })

describe("Today page view (HtmlScene)", () => {
	test("a first visit opens with the welcome, and an age picks the level", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(DEFAULT_SETTINGS)
				s.expect(HtmlLocator.role("heading", { name: "Start here: how old is your child?" }))
					.toExist()
					.expect(HtmlLocator.role("group", { name: "Child's age" }))
					.toExist()
					.expect(HtmlLocator.role("link", { name: /Where should we start/ }))
					.toHaveAttribute("href", "#/setup")
				const picked = withSetup(DEFAULT_SETTINGS, { level: levelForAge(4), age: 4 })
				s.click(button("4"))
					.expectExact(Settings.set(picked))
					.resolve(Settings.set(picked), Component.noop)
			}),
		))

	test("set up: today's lesson first, with the buttons that start it", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("k1"))
				const first = corePlan("k1")[0]!
				const path = `lesson/${encodeURIComponent(first.id)}`
				s.expect(HtmlLocator.role("heading", { name: "Start here: how old is your child?" }))
					.toBeAbsent()
					.expect(HtmlLocator.role("heading", { name: "Today", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("region", { name: "Today's school day" }))
					.toExist()
					.expect(
						HtmlLocator.role("heading", { name: `${fillText(first.title, "")} · day 1 of 2` }),
					)
					.toExist()
					.expect(HtmlLocator.role("checkbox", { name: "Done: Read aloud together" }))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "Reviews due" }))
					.toExist()
					.expect(Locator.text("Nothing is due today."))
					.toExist()
					.expect(Locator.text("Screen time today: about 0 of"))
					.toExist()
				if ((first.interactive?.screens.length ?? 0) > 0)
					s.click(button("Start the screen part")).emitted(
						TodayPageEvents.RequestedPage({ path: `${path}/play` }),
					)
				s.click(button("Teach day 1")).emitted(
					TodayPageEvents.RequestedPage({ path: `${path}?at=day-1` }),
				)
			}),
		))

	test("this evening: tomorrow's things, and what to look for in the days after", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("g4"))
				s.expect(HtmlLocator.role("region", { name: "Tonight, for you" }))
					.toExist()
					.expect(Locator.text("For Thursday: read what comes first"))
					.toExist()
					.expect(Locator.text("In the days after that. Look for these now:"))
					.toExist()
			}),
		))

	test("what has to be started days ahead is found in a lesson's Prep", () => {
		expect(startsEarly(courseLesson("g6-s02-l01")!).days).toBe("two days")
		expect(startsEarly(courseLesson("g8-s05-l01")!)).toEqual({ days: null, night: true })
		expect(startsEarly(courseLesson("g6-m04-l02")!)).toEqual({ days: null, night: false })
	})

	test("a subject from another grade counts toward the year", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(withSubject(setUp("g3"), "math", "g4"))
				s.expect(Locator.text("of this year's lessons done.")).toExist()
			}),
		))

	test("halfway through Grade 8 it points to what comes next, and not before", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("g8"))
				const note = Locator.text("What comes after Grade 8?")
				s.expect(note).toBeAbsent()
				const half = Object.fromEntries(
					corePlan("g8")
						.slice(0, 80)
						.map((l) => [l.id, { times: 1, last: "2026-12-01" }]),
				)
				s.shared(Played, half).expect(note).toExist()
			}),
		))

	test("this week's five days, progress at a glance and the page buttons", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("k2"), 12 * 60_000)
				const total = corePlan("k2").length
				expect(total).toBeGreaterThan(0)
				s.expect(HtmlLocator.role("heading", { name: "This week" }))
					.toExist()
					.expect(Locator.inside(Locator.className("week-strip"), HtmlLocator.role("listitem")))
					.toHaveCount(5)
					.expect(HtmlLocator.role("progressbar", { name: `0 of ${total} Pre-K 4 lessons done` }))
					.toHaveAttribute("aria-valuenow", "0")
					.expect(Locator.text("Screen time today: about 12 of"))
					.toExist()
					.click(button("See progress"))
					.emitted(TodayPageEvents.RequestedPage({ path: "progress" }))
					.click(button("Standards"))
					.emitted(TodayPageEvents.RequestedPage({ path: "standards" }))
					.click(button("Practice games"))
					.emitted(TodayPageEvents.RequestedPage({ path: "practice" }))
					.click(button("Free play"))
					.emitted(TodayPageEvents.RequestedPage({ path: "free" }))
					.click(button("How to teach"))
					.emitted(TodayPageEvents.RequestedPage({ path: "help" }))
			}),
		))

	test("a trip an agent put in the plan shows, and the parent can take it back", () =>
		run(
			Effect.gen(function* () {
				const daysOff = {
					"2026-12-16": "Trip to the lake",
					"2026-12-17": "Trip to the lake",
					"2026-12-28": "Grandma's visit",
				}
				const s = yield* scene({ ...setUp("g2"), daysOff })
				s.expect(HtmlLocator.role("heading", { name: "A day off" })).toExist()
				const words = Locator.textOf(s.root)
				expect(words).toContain("Trip to the lake: no school on Wed, Dec 16; Thu, Dec 17.")
				expect(words).toContain("Grandma's visit: no school on Mon, Dec 28.")
				expect(words.match(/Day off: Trip to the lake/g)).toHaveLength(2)
				const at = Date.parse(NOW)
				const kept = {
					...setUp("g2"),
					daysOff: { "2026-12-28": "Grandma's visit" },
					daysOffAt: { "2026-12-16": at, "2026-12-17": at },
				}
				s.click(button("Have school after all: Trip to the lake"))
					.expectExact(Settings.set(kept))
					.resolve(Settings.set(kept), Component.noop)
			}),
		))

	test("your week: the goal's count and the holiday switch", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("k1"))
				const marked = { ...setUp("k1"), holidayWeeks: ["2026-12-14"] }
				s.expect(HtmlLocator.role("region", { name: "Your week" }))
					.toExist()
					.expect(HtmlLocator.role("progressbar", { name: "0 of 4 practice days this week" }))
					.toHaveAttribute("aria-valuemax", "4")
					.expect(HtmlLocator.role("link", { name: "Change the goal" }))
					.toHaveAttribute("href", "#/settings")
					.click(button("Mark this week as a holiday"))
					.expectExact(Settings.set(marked))
					.resolve(Settings.set(marked), Component.noop)
			}),
		))
})
