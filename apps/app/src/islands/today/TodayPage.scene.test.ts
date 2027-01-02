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
import { Account, type AccountState } from "../../account/Account"
import { courseLesson } from "../../course/data"
import { fillText } from "../../course/personalize"
import { emptyProgress, recordCheck } from "../../engine/progress"
import { DEFAULT_SETTINGS, type Settings as SettingsValue } from "../../engine/settings"
import { corePlan } from "../../parent/extras"
import { levelForAge } from "../../parent/placement"
import { startsEarly } from "../../parent/plan"
import { levelTracks } from "../../parent/year"
import { lookCheck, lookOf } from "../../parent/quickLooks"
import { withSetup, withSubject } from "../../state/setup"
import { Attempts, Log, Played, ProgressNotes, SelfChecks, Settings } from "../atoms"
import { TodayPageEvents, TodayPageNoDeps } from "./TodayPage"

// A Wednesday afternoon, so the week strip has days before and after today.
const NOW = "2026-12-16T15:00:00.000Z"

const SIGNED_OUT: AccountState = { _tag: "SignedOut", reachable: true, was: null }

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const setUp = (level: LevelId): SettingsValue => withSetup(DEFAULT_SETTINGS, { level })

const scene = Effect.fnUntraced(function* (
	settings: SettingsValue,
	screenMs = 0,
	account = SIGNED_OUT,
	now = NOW,
) {
	const s = yield* HtmlScene.make(TodayPageNoDeps, { now, screenMs })
	return s
		.shared(Log, [])
		.shared(Settings, settings)
		.shared(Account, account)
		.shared(Attempts, [])
		.shared(Played, {})
		.shared(SelfChecks, [])
		.shared(ProgressNotes, emptyProgress())
})

const fold = (words: string) => Locator.inside(Locator.className("today-fold"), Locator.text(words))
const WEEK = "Your week, and how far you've got"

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
					.expect(Locator.text("it's free", { exact: false }))
					.toExist()
					// No warning on the first screen: the one thing to do is pick an age.
					.expect(Locator.text("it can't promise how your child will do", { exact: false }))
					.toBeAbsent()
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
					.expect(Locator.text("When you have ten minutes"))
					.toBeAbsent()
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

	test("the first note names an age only when the level is the usual one for it, and is never missing", () =>
		run(
			Effect.gen(function* () {
				const usual = yield* scene(withSetup(DEFAULT_SETTINGS, { level: "g2", age: 7 }))
				expect(Locator.textOf(usual.root)).toContain("We picked Grade 2, the usual level for age 7")
				expect(Locator.textOf(usual.root)).toContain("What you do is kept only on this device.")
				// Another level picked on Kids, and a child added there with no age picked at all.
				for (const setup of [{ level: "g4", age: 7 }, { level: "g4" }] as const) {
					const s = yield* scene(withSetup(DEFAULT_SETTINGS, setup))
					const words = Locator.textOf(s.root)
					expect(words).toContain("You're starting in Grade 4")
					expect(words).toContain("Read this first")
					expect(words).toContain("take the short check")
					expect(words).not.toContain("age 7")
				}
			}),
		))

	test("a first week asks for two lessons and a story, with the rest of the day behind one line", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("g2"))
				const rest = fold("The rest of a full day, for when you're ready: 6 more")
				const science = HtmlLocator.role("checkbox", { name: /Sort by properties/ })
				s.expect(Locator.text("0 of 3 done", { exact: false }))
					.toExist()
					.expect(rest)
					.toExist()
					.expect(science)
					.toBeAbsent()
				s.click(rest).expect(science).toExist()

				// Kindergarten's books lesson waits too: a math lesson, a phonics lesson and a story.
				const k3 = yield* scene(setUp("k3"))
				k3.expect(Locator.text("0 of 3 done", { exact: false })).toExist()

				const mixed = yield* scene(withSubject(setUp("k3"), "english", "g1"))
				mixed.expect(Locator.text("0 of 3 done", { exact: false })).toExist()
				const thursday = yield* scene(setUp("g1"), 0, SIGNED_OUT, "2026-12-17T15:00:00.000Z")
				thursday.expect(Locator.text("Talk about the book", { exact: false })).toExist()

				const later = yield* scene(setUp("g2"))
				later
					.shared(Log, [{ day: "2026-12-01", key: "read-aloud", minutes: 20 }])
					.expect(Locator.text("The rest of a full day", { exact: false }))
					.toBeAbsent()
					.expect(science)
					.toExist()
			}),
		))

	test("a lesson put back on a day its subject has none says which day it comes", () =>
		run(
			Effect.gen(function* () {
				// Friday, with the week's four math days done.
				const s = yield* HtmlScene.make(TodayPageNoDeps, {
					now: "2026-12-18T15:00:00.000Z",
					screenMs: 0,
				})
				const math = levelTracks("g2").find((t) => t.id === "math")!.steps
				const log = ["14", "15", "16", "17"].map((d, i) => ({
					day: `2026-12-${d}`,
					key: math[i]!.key,
					minutes: 20,
				}))
				const old = { day: "2026-12-01", key: "read-aloud", minutes: 20 }
				s.shared(Settings, setUp("g2"))
					.shared(Account, SIGNED_OUT)
					.shared(Attempts, [])
					.shared(Played, {})
					.shared(SelfChecks, [])
					.shared(ProgressNotes, emptyProgress())
					.shared(Log, [
						old,
						...log,
						{ day: "2026-12-18", key: `again:${math[0]!.lessonId}`, minutes: 0 },
					])
				expect(Locator.textOf(s.root)).toContain("is on the list to do again, on Monday.")
				// Four taught days with no answers: it isn't that there are no old lessons.
				expect(Locator.textOf(s.root)).not.toContain("There are no old lessons")
			}),
		))

	test("this evening: tomorrow's things, and what to look for in the days after", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("g4"))
				// The first evening is for the first list.
				s.expect(HtmlLocator.role("region", { name: "Tonight, for you" })).toBeAbsent()
				s.shared(Log, [{ day: "2026-12-16", key: "read-aloud", minutes: 15 }])
				s.expect(HtmlLocator.role("region", { name: "Tonight, for you" }))
					.toExist()
					.expect(Locator.text("For Thursday: read what comes first"))
					.toExist()
					.expect(fold("In the days after that: things to look for now"))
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

	test("this week's five days, how far along, and the page buttons", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("k2"), 12 * 60_000)
				const total = corePlan("k2").length
				expect(total).toBeGreaterThan(0)
				s.click(fold(WEEK))
				s.expect(HtmlLocator.role("heading", { name: "This week" }))
					.toExist()
					.expect(Locator.inside(Locator.className("week-strip"), HtmlLocator.role("listitem")))
					.toHaveCount(5)
					.expect(Locator.text(`0 of ${total} Pre-K 4 lessons done.`))
					.toExist()
					.expect(Locator.text("Screen time today: about 12 of"))
					.toExist()
					.click(button("See progress"))
					.emitted(TodayPageEvents.RequestedPage({ path: "progress" }))
					.click(button("Practice games"))
					.emitted(TodayPageEvents.RequestedPage({ path: "practice" }))
			}),
		))

	test("what can wait is behind two closed lines, and only one note stands above the list", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("g2"))
				s.shared(Log, [{ day: "2026-12-01", key: "read-aloud", minutes: 20 }])
				const [a, b] = corePlan("g2")
				const look = lookCheck(lookOf("g2-look-fall-math")!)
				s.shared(Played, {
					[a!.id]: { times: 1, last: "2026-12-15" },
					[b!.id]: { times: 1, last: "2026-12-15" },
				}).shared(
					ProgressNotes,
					recordCheck(emptyProgress("g2"), look.place, look.item, "not-yet", "2026-12-15"),
				)
				// One more is inside Tonight: what to look for in the days after tomorrow.
				const folds = s
					.all(Locator.className("today-fold"))
					.filter((f) => !Locator.textOf(f).startsWith("In the days after that"))
				expect(folds).toHaveLength(2)
				const [ten, week] = folds.map(Locator.textOf)
				expect(ten).toStartWith("When you have ten minutes: ")
				expect(ten).toContain("to ask again")
				expect(week).toStartWith("Your week, and how far you've got")
				// What has to be ready for tomorrow, and a low look, are never behind a line.
				for (const text of folds.map(Locator.textOf)) {
					expect(text).not.toContain("Tonight, for you")
					expect(text).not.toContain("Math: extra help now")
				}
				s.expect(HtmlLocator.role("region", { name: "Tonight, for you" })).toExist()
				expect(Locator.textOf(s.root)).toContain("Math: extra help now")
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
				// A day off doesn't also say how long the list is and how little of it is done.
				expect(words).toContain("Nothing is due today")
				expect(words).not.toMatch(/About .* \d+ of \d+ done/)
				expect(words).toContain("Trip to the lake: no school on Wed, Dec 16; Thu, Dec 17.")
				expect(words).toContain("Grandma's visit: no school on Mon, Dec 28.")
				expect(words.match(/Day off: Trip to the lake/g)).toHaveLength(2)
				const kept = {
					...setUp("g2"),
					daysOff: { "2026-12-28": "Grandma's visit" },
				}
				s.click(button("Have school after all: Trip to the lake"))
					.expectExact(Settings.set(kept))
					.resolve(Settings.set(kept), Component.noop)
			}),
		))

	test("Get ready first is on a first lesson at every level, and not on its second day", () =>
		run(
			Effect.gen(function* () {
				for (const level of ["k1", "k2", "k3", "g1"] as const) {
					const s = yield* scene(setUp(level))
					expect([level, s.all(button("Get ready first")).length]).toEqual([level, 1])
				}
				const key = levelTracks("k1")[0]!.steps[0]!.key
				const later = (yield* scene(setUp("k1"))).shared(Log, [
					{ day: "2026-12-15", key, minutes: 20 },
				])
				later.expect(button("Teach day 2")).toExist()
				later.expect(button("Get ready first")).toBeAbsent()
			}),
		))

	test("a Kindergarten lesson with work for the evening before says so the evening before", () =>
		run(
			Effect.gen(function* () {
				const settings = setUp("k3")
				const steps = levelTracks("k3", settings).find((t) => t.id === "phonics")!.steps
				const at = steps.findIndex((s) => s.lessonId === "k3-f05-l05")
				// everything up to two steps before it is done, so today has one step and tomorrow has it
				const log = steps
					.slice(0, at - 1)
					.map(({ key }) => ({ day: "2026-12-15", key, minutes: 20 }))
				const s = (yield* scene(settings)).shared(Log, log)
				const tonight = s.all(HtmlLocator.role("region", { name: "Tonight, for you" }))
				expect(tonight).toHaveLength(1)
				expect(Locator.textOf(tonight[0]!)).toContain("Some of it is for tonight. Open it now.")
				const links = s.all(HtmlLocator.role("link", { name: /./ }))
				expect(links.some((l) => l.attrs?.["href"] === "#/lesson/k3-f05-l05?at=prep")).toBe(true)
			}),
		))

	test("lessons only ticked come back for review, a day's worth, with no word of how many wait", () =>
		run(
			Effect.gen(function* () {
				const settings = setUp("g3")
				const steps = levelTracks("g3", settings).flatMap((t) => t.steps.slice(0, 20))
				const log = steps.map((s, i) => ({
					day: `2026-12-${String(1 + Math.floor(i / 6)).padStart(2, "0")}`,
					key: s.key,
					minutes: 20,
				}))
				const s = (yield* scene(settings)).shared(Log, log)
				s.click(Locator.text("When you have ten minutes", { exact: false }))
				s.expect(HtmlLocator.role("heading", { name: "Reviews due" })).toExist()
				s.expect(Locator.text("6 lessons are due", { exact: false })).toExist()
				s.expect(Locator.text("The others can wait.")).toExist()
				// in today's list, and beside the lessons that are due
				expect(s.all(button(/Review game/))).toHaveLength(2)
			}),
		))

	test("your week: the goal's count and the holiday switch", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(setUp("k1"))
				const marked = { ...setUp("k1"), holidayWeeks: ["2026-12-14"] }
				s.click(fold(WEEK))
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
