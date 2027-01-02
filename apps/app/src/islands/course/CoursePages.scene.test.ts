/**
 * What the grown-up sees and presses on the course pages (a level, a unit, a lesson), through the
 * real views with Effect UI's HtmlScene: elements found by role and accessible name, as a screen
 * reader finds them. The shared atoms are given straight to the scene. No DOM.
 */
import { describe, expect, test } from "bun:test"
import { lessonWords } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { COURSE, courseLesson, courseLevel, courseUnit } from "../../course/data"
import { parentAttempt, type Attempt } from "../../engine/mastery"
import type { Played as PlayedLog } from "../../engine/played"
import { practiceKey } from "../../parent/steps"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Attempts, Log, Played, Settings, Warmups } from "../atoms"
import { LessonPageNoDeps, LogOffScreen } from "./LessonPage"
import { CoursePageEvents, LevelPage } from "./LevelPage"
import { sectionId } from "./parts"
import { UnitPage } from "./UnitPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const asked = (path: string) => CoursePageEvents.RequestedPage({ path })

describe("Level page view (HtmlScene)", () => {
	const scene = Effect.fnUntraced(function* (id: string, attempts: Attempt[] = []) {
		const s = yield* HtmlScene.make(LevelPage, { id })
		return s.shared(Settings, DEFAULT_SETTINGS).shared(Attempts, attempts)
	})

	test("K1: the heading, the crumbs, a button for every unit and the readiness checks", () =>
		run(
			Effect.gen(function* () {
				const level = courseLevel("k1")!
				const first = level.units[0]!
				const s = yield* scene("k1")
				s.expect(HtmlLocator.role("heading", { name: /^Pre-K 3/, level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("navigation"))
					.toExist()
					.expect(HtmlLocator.role("link", { name: "All lessons" }))
					.toHaveAttribute("href", "#/library")
					.expect(HtmlLocator.role("heading", { name: "Units", level: 2 }))
					.toExist()
					.expect(button(new RegExp(`^${first.number}\\s*${first.title}`)))
					.toExist()
					.expect(HtmlLocator.role("link", { name: "Year-end check" }))
					.toHaveAttribute("href", "#/check/k1")
					.expect(HtmlLocator.role("link", { name: "Record marks for these questions" }))
					.toHaveAttribute("href", "#/check/k1")
					.expect(HtmlLocator.role("heading", { name: "Ready for the next level?" }))
					.toExist()
					.click(button(new RegExp(`^${first.number}\\s*${first.title}`)))
					.emitted(asked(`unit/${first.id}`))
			}),
		))

	test("a started lesson shows on its unit's button", () =>
		run(
			Effect.gen(function* () {
				const unit = courseLevel("k1")!.units[0]!
				const lesson = unit.lessons[0]!
				const s = yield* scene("k1", [
					parentAttempt({
						skill: lesson.id,
						standard: null,
						mark: "own",
						everyday: false,
						boxBefore: 0,
					}),
				])
				s.expect(button(new RegExp(`${unit.lessons.length} lessons · 1 started`))).toExist()
			}),
		))

	test("a level that isn't in the course says so and goes back to the lessons", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("nope")
				s.expect(HtmlLocator.role("heading", { name: "Not found" }))
					.toExist()
					.expect(Locator.text("That level isn't in this course."))
					.toExist()
					.click(button("Back to the library"))
					.emitted(asked("library"))
			}),
		))
})

describe("Unit page view (HtmlScene)", () => {
	const scene = Effect.fnUntraced(function* (id: string, played: PlayedLog = {}) {
		const s = yield* HtmlScene.make(UnitPage, { id })
		return s
			.shared(Settings, DEFAULT_SETTINGS)
			.shared(Attempts, [])
			.shared(Played, played)
			.shared(Warmups, {})
			.shared(Log, [])
	})

	test("K1 unit 1: the warm-up, a link for every lesson and the guide", () =>
		run(
			Effect.gen(function* () {
				const unit = courseUnit("k1-u01")!
				const first = unit.lessons[0]!
				const s = yield* scene(unit.id, { [first.id]: { times: 1, last: "2026-12-10" } })
				s.expect(
					HtmlLocator.role("heading", { name: `Unit ${unit.number}: ${unit.title}`, level: 1 }),
				)
					.toExist()
					.expect(HtmlLocator.role("region", { name: "Warm-up check" }))
					.toExist()
					.expect(Locator.className("lesson-link"))
					.toHaveCount(unit.lessons.length)
					.expect(
						// The guide below names lessons too.
						Locator.inside(
							Locator.className("lesson-link"),
							HtmlLocator.role("link", { name: new RegExp(`${first.title}$`) }),
						),
					)
					.toHaveAttribute("href", `#/lesson/${first.id}`)
					.expect(Locator.text("Played · "))
					.toHaveCount(1)
					.click(button("Warm-up check"))
					.emitted(asked(`warmup/${unit.id}`))
			}),
		))

	test("the last warm-up distinguishes lessons to review, practice and teach as planned", () =>
		run(
			Effect.gen(function* () {
				const unit = courseUnit("g3-r01")!
				const s = yield* scene(unit.id)
				s.shared(Warmups, {
					[unit.id]: {
						day: "2026-12-10",
						marks: { [unit.lessons[0]!.id]: "skim", [unit.lessons[1]!.id]: "care" },
					},
				})
				s.expect(
					Locator.text(`On 2026-12-10, the warm-up covered 2 of ${unit.lessons.length} lessons.`),
				)
					.toExist()
					.expect(Locator.text("Correct in the warm-up. Review briefly."))
					.toHaveCount(1)
					.expect(Locator.text("Missed or unsure in the warm-up. Practice together."))
					.toHaveCount(1)
					.expect(Locator.text("Not in the last warm-up. Teach as planned."))
					.toHaveCount(unit.lessons.length - 2)
			}),
		))

	test("a unit that isn't in the course says so", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("nope")
				s.expect(Locator.text("That unit isn't in this course.")).toExist()
			}),
		))

	test("a lesson the family ticked was taught, not only met in review", () =>
		run(
			Effect.gen(function* () {
				const lesson = courseUnit("g3-m01")!.lessons[0]!
				const row = {
					attempt_id: "a1",
					child_id: "c1",
					skill_id: lesson.id,
					standard: null,
					timestamp: "2026-12-10T10:00:00Z",
					session_id: "s1",
					source: "app" as const,
					prompt_type: "recognize_choice" as const,
					num_choices: 3,
					result: "correct" as const,
					hint_level: 0 as const,
					scored_by: "app_auto" as const,
					box_before: null,
					box_after: null,
					context: { before_nap_or_bed: false, child_state: null },
					note: "review",
					evidence_ref: null,
				}
				const s = (yield* scene("g3-m01")).shared(Attempts, [row])
				s.expect(Locator.text("Met in review")).toExist()
				const ticked = (yield* scene("g3-m01"))
					.shared(Attempts, [row])
					.shared(Log, [{ day: "2026-12-09", key: `${lesson.id}:1`, minutes: 20 }])
				ticked.expect(Locator.text("Met in review")).toBeAbsent()
			}),
		))
})

describe("Lesson page view (HtmlScene)", () => {
	const id = "k1-u01-l1"
	const scene = Effect.fnUntraced(function* (lessonId = id) {
		const s = yield* HtmlScene.make(LessonPageNoDeps, { id: lessonId, today: "2026-12-16" })
		return s
			.shared(Settings, DEFAULT_SETTINGS)
			.shared(Attempts, [])
			.shared(Played, {})
			.shared(Log, [])
	})

	test("a lesson that was tried is never called not started, and its next review is a day in words", () =>
		run(
			Effect.gen(function* () {
				const marked = (mark: "own" | "not-yet", days: string[]) =>
					days.map((day) =>
						parentAttempt({
							skill: id,
							standard: null,
							mark,
							now: new Date(`${day}T12:00:00`),
						}),
					)
				const s = yield* scene()
				expect(Locator.textOf(s.root)).toContain("Now: Not started")
				s.shared(Attempts, marked("not-yet", ["2026-12-16"]))
				expect(Locator.textOf(s.root)).toContain("Now: Not yet")
				expect(Locator.textOf(s.root)).not.toContain("Not started")
				s.shared(
					Attempts,
					marked("own", ["2026-11-20", "2026-11-25", "2026-12-01", "2026-12-08", "2026-12-16"]),
				)
				expect(Locator.textOf(s.root)).toMatch(/next review on (January|December) \d+/)
			}),
		))

	test("Get ready first leads to what comes before each lesson, whatever its level calls it", () => {
		const lessons = COURSE.course.levels.flatMap((l) => l.units.flatMap((u) => u.lessons))
		expect(lessons.length).toBeGreaterThan(1000)
		const preps = (l: (typeof lessons)[number]) =>
			l.teacherEdition.filter((s) => sectionId(s.heading) === "prep").length
		expect(lessons.filter((l) => preps(l) !== 1).map((l) => l.id)).toEqual([])
		return run(
			Effect.gen(function* () {
				for (const [lesson, words] of [
					["k1-u01-l1", "Pile the books on the floor"],
					["k2-u01-l01", "Before you start"],
					["k3-f01-l01", "envelope"],
				] as const) {
					const prep = (yield* scene(lesson)).all(Locator.attr("id", "prep"))
					expect(prep).toHaveLength(1)
					expect(Locator.textOf(prep[0]!)).toContain(words)
				}
			}),
		)
	})

	test("practice keys keep the questions and follow-up activities outside the answers", () => {
		let count = 0
		for (const lesson of COURSE.lessons.values()) {
			for (const { markdown } of lesson.teacherEdition) {
				if (!markdown.includes("**Answer key:**")) continue
				const key = practiceKey(markdown)!
				expect(key.questions.length).toBeGreaterThan(0)
				expect(key.answers.length).toBeGreaterThan(0)
				expect(key.after).not.toMatch(/^\d+\. /)
				expect(
					[key.questions, key.answers, key.after].join(" ").replace(/\s+/g, " ").trim(),
				).toEqual(markdown.replace("**Answer key:**", "").replace(/\s+/g, " ").trim())
				count++
			}
		}
		expect(count).toBeGreaterThan(1200)
	})
	test("practice has a separate answer key on the lesson page", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("g8-r01-l02")
				s.expect(Locator.text("Check answers")).toExist()
				expect(Locator.textOf(s.root)).toContain("The real thing, last")
			}),
		))

	test("the header, the questions, the screen part and the teacher's edition", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				s.expect(HtmlLocator.role("heading", { name: "Book Buddies", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("region", { name: "Questions to ask" }))
					.toExist()
					// The standards wait behind one closed line (course.test.ts opens it).
					.expect(HtmlLocator.role("list", { name: "Standards" }))
					.toBeAbsent()
					.expect(Locator.text("What this lesson teaches, in the standards' words"))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "Teacher's edition" }))
					.toExist()
					.expect(HtmlLocator.role("link", { name: "See where this lesson sits on the skill map" }))
					.toExist()
					.click(button("Start the screen part"))
					.emitted(asked(`lesson/${id}/play`))
			}),
		))

	// one with a meaning for every word, and one for a young child with some that need none
	for (const lessonId of ["g2-m07-l06", id])
		test(`${lessonId}: every word to use is listed, with what it means there beside it`, () =>
			run(
				Effect.gen(function* () {
					const lesson = courseLesson(lessonId)!
					const words = lessonWords(lesson, courseUnit(lesson.unitId))
					const s = yield* scene(lessonId)
					s.expect(HtmlLocator.role("heading", { name: "Words to use" })).toExist()
					const page = Locator.textOf(s.root)
					expect(words.length).toBeGreaterThan(0)
					for (const { word, meaning } of words) expect(page).toContain(`${word}${meaning ?? ""}`)
					if (lessonId !== id) expect(words.every((each) => each.meaning)).toBe(true)
				}),
			))

	test("a day that is already done is ticked, with when", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("g2-s02-l02")
				s.expect(HtmlLocator.role("checkbox", { name: /^Day \d$/ }))
					.toHaveCount(3)
					.shared(Log, [{ day: "2026-12-16", key: "g2-s02-l02:1", minutes: 25 }])
					.expect(HtmlLocator.role("checkbox", { name: "Day 1, done today" }))
					.toBeChecked(true)
					.expect(HtmlLocator.role("checkbox", { name: "Day 2" }))
					.toBeChecked(false)
			}),
		))

	test("a mark is saved through the attempt log and named in the live note", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				s.expect(HtmlLocator.role("region", { name: "Log off-screen work" }))
					.toExist()
					.expect(HtmlLocator.role("checkbox", { name: /everyday life/ }))
					.toBeChecked(false)
					.change(HtmlLocator.role("checkbox", { name: /everyday life/ }), { checked: true })
					.expect(HtmlLocator.role("checkbox", { name: /everyday life/ }))
					.toBeChecked(true)
					.click(button("With a little help"))
				const logged = LogOffScreen.make({
					skill: id,
					standard: "RF.K.1.a",
					level: "k1",
					mark: "help",
					everyday: true,
					boxBefore: 0,
				})
				s.expectExact(logged).resolve(logged, Component.noop)
				s.expect(Locator.text('Saved "With a little help". ')).toExist()
			}),
		))
})
