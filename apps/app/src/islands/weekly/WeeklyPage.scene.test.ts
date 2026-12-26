import { describe, expect, test } from "bun:test"
import { courseLevel } from "../../course/data"
import { readings } from "./ReadTogether"
import { LEVEL_IDS, YEAR_WEEKS, wordDay, type Together, type WordWeek } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Log, Settings } from "../atoms"
import { LoadWeekly, WeeklyMessage, WeeklyPageNoDeps, type WeeklyKind } from "./WeeklyPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const week = (focus: string): WordWeek => ({
	focus,
	say: "Say /ar/, as in *car*.",
	read: ["car", "far"],
	chain: ["car", "card"],
	spell: ["star"],
	tricky: ["warm"],
	sentences: ["The car is far.", "Start the car."],
	story: { title: "The Star", text: "A star fell in the yard." },
	more: [{ title: "The Shark", text: "A shark is not a fish that barks." }],
})
const words = [week("ar"), week("or")]
const day = (n: number, key = "words:g1") => ({ day: `2026-10-0${n}`, key, minutes: 10 })
const bookWeek = (read: string) => ({
	read,
	talk: [{ ask: `What changed in ${read}?`, listen: "A change, and where." }],
	words: [{ word: "gale", means: "a very strong wind" }],
	write: `Draft the part about ${read}.`,
})
const together: Together = {
	weeks: [],
	books: { level: "g3", together: [], alone: [], units: [] },
	words,
	mix: [
		{
			problems: [
				{ ask: "What is 6 × 7?", answer: "42", from: "g3-m01-l01", how: "Five 7s, then one more." },
			],
		},
		{ timed: 40, problems: [{ ask: "What is 81 ÷ 9?", answer: "9", from: "g3-m01-l01" }] },
	],
	reading: ["First", "Second"].map((title) => ({
		title,
		by: "A. Writer",
		year: 1900,
		why: "It is good.",
		free: "https://example.org/book",
		piece: { ask: "Write a true report.", good: ["Facts"] },
		weeks: [bookWeek(`${title} chapters 1 to 3`), bookWeek(`${title} chapters 4 to 6`)],
	})),
}
const open = (
	log: ReadonlyArray<ReturnType<typeof day>>,
	kind: WeeklyKind = "words",
	level: "g1" | "g3" = "g1",
	timers = true,
) =>
	Effect.gen(function* () {
		const s = yield* HtmlScene.make(WeeklyPageNoDeps, { today: "2026-10-09", level, kind })
		return s
			.shared(Log, [...log])
			.shared(Settings, { ...DEFAULT_SETTINGS, timers })
			.resolve(LoadWeekly, WeeklyMessage.Loaded({ together }))
	})

describe("Word work", () => {
	test("opens on the child's own week and turns to another", () =>
		run(
			Effect.gen(function* () {
				const s = yield* open([1, 2, 5, 6].map((n) => day(n)))
				let text = Locator.textOf(s.root)
				expect(text).toContain("Week 1: ar")
				expect(text).toContain("Day 5. Check itToday")
				expect(text).toContain("A star fell in the yard.")
				expect(text).toContain("More to read")
				expect(text).toContain("A shark is not a fish that barks.")
				s.click(HtmlLocator.role("button", { name: "Later week" }))
				text = Locator.textOf(s.root)
				expect(text).toContain("Week 2: or")
				expect(text).not.toContain("Today")
			}),
		))

	test("another grade's days don't count", () =>
		run(
			Effect.gen(function* () {
				const s = yield* open([1, 2, 5, 6, 7].map((n) => day(n, "words:g2")))
				expect(Locator.textOf(s.root)).toContain("Day 1. Meet itToday")
			}),
		))

	test("five days make a week, and the last week holds", () => {
		expect(wordDay(0, 36)).toEqual({ week: 1, day: 1 })
		expect(wordDay(5, 36)).toEqual({ week: 2, day: 1 })
		expect(wordDay(999, 36)).toEqual({ week: 36, day: 5 })
	})
})

describe("Weekly math mix", () => {
	test("shows the week after the ones done, with its clock, and the answers folded away", () =>
		run(
			Effect.gen(function* () {
				const s = yield* open([day(2, "mix:g3")], "mix", "g3")
				const text = Locator.textOf(s.root)
				expect(text).toContain("Week 2: against the clock")
				expect(text).toContain("set a timer for 40 minutes")
				expect(text).toContain("What is 81 ÷ 9?")
				s.click(HtmlLocator.role("button", { name: "Earlier week" }))
				expect(Locator.textOf(s.root)).toContain("42 Five 7s, then one more.")
			}),
		))
})

describe("Talk about the book", () => {
	test("goes on to the next book when one is finished", () =>
		run(
			Effect.gen(function* () {
				const s = yield* open(
					[1, 2].map((n) => day(n, "book:g3")),
					"book",
					"g3",
				)
				const text = Locator.textOf(s.root)
				expect(text).toContain("Week 3: Second")
				expect(text).toContain("Week 1 of 2 with this book.")
				expect(text).toContain("What changed in Second chapters 1 to 3?")
				expect(text).toContain("Draft the part about Second chapters 1 to 3.")
			}),
		))

	test("has no clock when the family turned timers off", () =>
		run(
			Effect.gen(function* () {
				const s = yield* open([day(2, "mix:g3")], "mix", "g3", false)
				const text = Locator.textOf(s.root)
				expect(text).toContain("Week 2: a bit of everything")
				expect(text).not.toContain("timer")
			}),
		))
})

test("each grade offers a different complete passage every week", () => {
	for (const level of LEVEL_IDS.filter((id) => id.startsWith("g"))) {
		const items = readings(courseLevel(level)!.units.flatMap((u) => u.lessons))
		expect(new Set(items.map((i) => i?.text)).size).toBe(YEAR_WEEKS)
		for (const item of items) {
			expect(item?.text.length).toBeGreaterThan(500)
			expect(item!.text).not.toMatch(/\{\{|\]\(/)
		}
	}
})
test("the in-app reading follows the selected week", () =>
	run(
		Effect.gen(function* () {
			const s = yield* open([], "book", "g3")
			expect(Locator.textOf(s.root)).toContain("Read here · The Case of the Missing Library Book")
			s.click(HtmlLocator.role("button", { name: "Later week" }))
			expect(Locator.textOf(s.root)).toContain("Read here · Stuck in the Mud")
			expect(Locator.textOf(s.root)).not.toContain("Missing Library Book")
		}),
	))
test("a failed book download leaves the current reading available", () =>
	run(
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(WeeklyPageNoDeps, {
				today: "2026-10-09",
				level: "g3",
				kind: "book",
			})
			const s = scene
				.shared(Log, [day(2, "book:g3")])
				.shared(Settings, DEFAULT_SETTINGS)
				.resolve(LoadWeekly, WeeklyMessage.Failed())
			expect(Locator.textOf(s.root)).toContain("Read here · Stuck in the Mud")
			s.click(HtmlLocator.role("button", { name: "Try again" })).resolve(
				LoadWeekly,
				WeeklyMessage.Loaded({ together }),
			)
			expect(Locator.textOf(s.root)).toContain("First chapters 4 to 6")
		}),
	))
