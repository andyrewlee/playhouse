/**
 * What the grown-up sees and presses on the Setup page, through the real view with Effect UI's
 * HtmlScene: the age and level, one item of the check at a time, and the suggestion with its
 * choice of a unit. Elements are found by role and accessible name. No DOM.
 */
import { describe, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import {
	RadioGroup as KitRadioGroup,
	RadioGroupEvents,
	ToggleGroup as KitToggleGroup,
	ToggleGroupEvents,
} from "effect/ui/kit"
import { Locator } from "effect/ui/testing"
import { courseLevel } from "../../course/data"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { firstUnit, levelForAge, nextItem, setupAges } from "../../parent/placement"
import { withSetup } from "../../state/setup"
import { Settings } from "../atoms"
import { SetupPage, SetupPageEvents } from "./SetupPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const scene = Effect.fnUntraced(function* (age: number | null = null) {
	const s = yield* HtmlScene.make(SetupPage, {
		today: "2026-12-16",
		age,
		level: "k1",
		unitId: firstUnit("k1"),
	})
	return s.shared(Settings, DEFAULT_SETTINGS)
})

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const levelName = (id: "k1" | "k2" | "k3") => courseLevel(id)?.name ?? id.toUpperCase()

describe("Setup page view (HtmlScene)", () => {
	test("the first step: the age, the level and the two ways to start", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				const ages = setupAges()
				s.expect(HtmlLocator.role("heading", { name: "Set up", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("region", { name: "How old is your child?" }))
					.toExist()
					.expect(HtmlLocator.role("group", { name: "Child's age" }))
					.toExist()
					.expect(button(`${ages.at(-1)} or older`))
					.toHaveAttribute("aria-pressed", "false")
					.expect(button(new RegExp(`^${levelName("k1")}`)))
					.toHaveAttribute("aria-pressed", "true")
					.expect(button("Try the quick check"))
					.toExist()
					.expect(button(`Start ${levelName("k1")} at week 1`))
					.toExist()
				// The age buttons are uicontext's ToggleGroup, a headless kit child: a scene stands in
				// for a press with the event it emits.
				s.childEmit(KitToggleGroup, ToggleGroupEvents.Toggled({ value: ["4"] }))
					.expect(button(new RegExp(`^${levelName(levelForAge(4) as "k2")}`)))
					.toHaveAttribute("aria-pressed", "true")
					.expect(button(`Start ${levelName(levelForAge(4) as "k2")} at week 1`))
					.toExist()
				s.click(button(new RegExp(`^${levelName("k3")}`)))
					.expect(button(new RegExp(`^${levelName("k3")}`)))
					.toHaveAttribute("aria-pressed", "true")
				const saved = withSetup(DEFAULT_SETTINGS, { level: "k3", age: 4, unitId: firstUnit("k3") })
				s.click(button(`Start ${levelName("k3")} at week 1`))
					.expectExact(Settings.set(saved))
					.emitted(SetupPageEvents.RequestedPage({ path: "" }))
					.resolve(Settings.set(saved), Component.noop)
			}),
		))

	test("math two grades behind is one question with two answers, and saving waits for one", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				s.click(button(/^Grade 6/))
					.click(button("Try the quick check"))
					.resolve(HtmlCommand.Focus, { found: true })
				const given: { itemId: string; answer: "easily" | "not-yet" }[] = []
				for (let item = nextItem(given, "g6"); item; item = nextItem(given, "g6")) {
					const answer =
						item.strand === "math" && !/^(k|g[123])/.test(item.lessonId) ? "not-yet" : "easily"
					given.push({ itemId: item.id, answer })
					s.click(button(answer === "easily" ? "Easily" : "Not yet")).resolve(HtmlCommand.Focus, {
						found: true,
					})
				}
				const missing = Locator.text("First choose one of these two for math", { exact: false })
				const save = button("Use this and go to Today")
				s.expect(
					Locator.text(
						"multiplies and divides whole numbers and compares fractions with the same numerator",
						{ exact: false },
					),
				)
					.toExist()
					.expect(Locator.text("Math starts in Grade 4.", { exact: false }))
					.toExist()
					.expect(Locator.text("the units Grade 6 is built on, about 52 weeks", { exact: false }))
					.toExist()
					.expect(Locator.text("Every unit of Grades 4 and 5, about 76 weeks", { exact: false }))
					.toExist()
					.expect(Locator.text("That's at 4 school days a week", { exact: false }))
					.toExist()
				s.click(save).resolve(HtmlCommand.Focus, { found: true }).expect(missing).toExist()
				s.childEmit(KitRadioGroup, RadioGroupEvents.Picked({ value: "every" }))
					.expect(missing)
					.toBeAbsent()
			}),
		))

	test("an age already given isn't asked again: the start comes first, and it can be changed", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(3)
				s.expect(HtmlLocator.role("heading", { name: "Where should we start?", level: 2 }))
					.toHaveAttribute("tabindex", "-1")
					.expect(Locator.text("You said your child is 3.", { exact: false }))
					.toExist()
					.expect(Locator.text("Change the age or level"))
					.toExist()
			}),
		))

	test("the check: one item, its answers, skip, stop, undo and back", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				const first = nextItem([], "k1")!
				s.click(button("Try the quick check"))
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
					.expect(HtmlLocator.role("heading", { name: first.ask, level: 3 }))
					.toHaveAttribute("tabindex", "-1")
					.expect(HtmlLocator.role("group", { name: "How did it go?" }))
					.toHaveAttribute("aria-describedby", "item-q")
					.expect(Locator.text(`Look for: ${first.lookFor}`))
					.toExist()
					.expect(Locator.text("question 1", { exact: false }))
					.toExist()
					.expect(button("Undo the last answer"))
					.toBeAbsent()
					.click(button("Easily"))
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
					.expect(Locator.text("question 2", { exact: false }))
					.toExist()
					.expect(button("Back"))
					.toBeAbsent()
					.click(button("Undo the last answer"))
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
					.expect(Locator.text("question 1", { exact: false }))
					.toExist()
					.click(button("Can't try this one now"))
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
					.click(button("Stop here, my child has had enough"))
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
					.expect(HtmlLocator.role("heading", { name: /^Start in /, level: 2 }))
					.toExist()
					.expect(Locator.text("Good call to stop. Here's what we saw so far."))
					.toExist()
					.expect(
						Locator.inside(Locator.className("placement-results"), HtmlLocator.role("listitem")),
					)
					.toHaveCount(3)
					.expect(Locator.text("Not tried today", { exact: false }))
					.toExist()
			}),
		))

	test("the suggestion: a unit chosen by hand from the list, and trying again", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				s.click(button("Try the quick check"))
					.resolve(HtmlCommand.Focus, { found: true })
					.click(button("Stop here, my child has had enough"))
					.resolve(HtmlCommand.Focus, { found: true })
				const select = HtmlLocator.role("combobox", {
					name: "Or choose one place to start everything",
				})
				s.expect(select).toHaveValue(firstUnit("k1"))
				s.change(select, firstUnit("k2")).expect(select).toHaveValue(firstUnit("k2"))
				const saved = withSetup(DEFAULT_SETTINGS, {
					level: "k2",
					age: undefined,
					unitId: firstUnit("k2"),
				})
				s.click(button("Use this and go to Today"))
					.expectExact(Settings.set(saved))
					.emitted(SetupPageEvents.RequestedPage({ path: "" }))
					.resolve(Settings.set(saved), Component.noop)
				s.click(button("Try the check again"))
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
					.expect(HtmlLocator.role("heading", { name: nextItem([], "k1")!.ask, level: 3 }))
					.toExist()
			}),
		))
})
