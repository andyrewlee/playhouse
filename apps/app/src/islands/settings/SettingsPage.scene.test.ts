/**
 * What the grown-up sees and changes on the Settings page, through the real view with Effect UI's
 * HtmlScene: the links to the other setup pages, the family changes, every field and switch with
 * its label, and the buttons at the bottom. Elements are found by role and accessible name.
 */
import { describe, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import {
	Checkbox as KitCheckbox,
	CheckboxEvents,
	RadioGroup as KitRadioGroup,
	RadioGroupEvents,
} from "effect/ui/kit"
import { Locator } from "effect/ui/testing"
import { Account } from "../../account/Account"
import { DEFAULT_SETTINGS, type Settings as SettingsShape } from "../../engine/settings"
import { mondayOf } from "../../parent/goal"
import { withSubject } from "../../state/setup"
import { Settings } from "../atoms"
import {
	ApplyTheme,
	helloText,
	SettingsPageEvents,
	SettingsPageNoDeps,
	TestVoice,
} from "./SettingsPage"

const TODAY = "2026-12-16"
const SIGNED_OUT = { _tag: "SignedOut", reachable: true, was: null } as const

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const scene = Effect.fnUntraced(function* (
	options: {
		readonly settings?: SettingsShape
		readonly speech?: boolean
	} = {},
) {
	const s = yield* HtmlScene.make(SettingsPageNoDeps, {
		today: TODAY,
		dark: false,
		speech: options.speech ?? true,
	})
	return s.shared(Settings, options.settings ?? DEFAULT_SETTINGS).shared(Account, SIGNED_OUT)
})

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })

describe("Settings page view (HtmlScene)", () => {
	test("each subject can come from its own grade; before Kindergarten only math, from a later one", () =>
		run(
			Effect.gen(function* () {
				const at = (level: "k2" | "g4") => ({
					...DEFAULT_SETTINGS,
					current: { ...DEFAULT_SETTINGS.current, level },
				})
				const little = yield* scene({ settings: at("k2") })
				little
					.expect(HtmlLocator.label("Math"))
					.toHaveValue("k2")
					.expect(HtmlLocator.label("Reading and writing"))
					.toBeAbsent()
				const s = yield* scene({ settings: withSubject(at("g4"), "math", "g5") })
				s.expect(HtmlLocator.label("Math"))
					.toHaveValue("g5")
					.expect(HtmlLocator.label("Reading and writing"))
					.toHaveValue("g4")
			}),
		))

	test("the heading, the links to the other setup pages and the main fields", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				s.expect(HtmlLocator.role("heading", { name: "Settings", level: 1 }))
					.toExist()
					.expect(button("Change level or start"))
					.toExist()
					.expect(button("Record sounds"))
					.toExist()
					.expect(HtmlLocator.label("Child's first name (optional, said in lessons)"))
					.toHaveAttribute("maxlength", "30")
					.expect(HtmlLocator.role("radiogroup", { name: "Pace" }))
					.toExist()
					.expect(HtmlLocator.role("radiogroup", { name: /Weekly practice goal/ }))
					.toExist()
					.expect(HtmlLocator.role("slider", { name: /Voice speed/ }))
					.toHaveAttribute(
						"aria-valuetext",
						`${DEFAULT_SETTINGS.rate.toFixed(2)} times normal speed`,
					)
					.expect(button("Test the voice"))
					.toExist()
					.expect(Locator.text("This browser has no built-in voice", { exact: false }))
					.toBeAbsent()
					.expect(button("Clear the played-games list"))
					.toExist()
					.expect(button("Reset settings"))
					.toExist()
				s.click(button("Record sounds")).emitted(
					SettingsPageEvents.RequestedPage({ path: "sounds" }),
				)
				s.click(button("Done")).emitted(SettingsPageEvents.RequestedPage({ path: "" }))
			}),
		))

	test("the switches: each has its label, and the defaults match what is stored", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				const box = (name: string | RegExp) => HtmlLocator.role("checkbox", { name })
				s.expect(box("Happy sounds"))
					.toHaveAttribute("aria-checked", String(DEFAULT_SETTINGS.sound === true))
					.expect(box("A quick look back after a lesson"))
					.toHaveAttribute("aria-checked", "true")
					.expect(box(/Keep your voice on/))
					.toHaveAttribute("aria-checked", "false")
					.expect(box("This week is a holiday"))
					.toHaveAttribute("aria-checked", "false")
					.expect(box("Dark pages for grown-ups (the child's screens stay light)"))
					.toHaveAttribute("aria-checked", "false")
				// The switches are uicontext's Checkbox, a headless kit child: a scene stands in for a
				// press with the event it emits, and for the stored settings with a `shared` step.
				const meter = Settings.set({ ...DEFAULT_SETTINGS, voiceMeter: true })
				s.childEmit(KitCheckbox, "set-voiceMeter", CheckboxEvents.Toggled({ checked: true }))
					.expectExact(meter)
					.resolve(meter, Component.noop)
					.shared(Settings, { ...DEFAULT_SETTINGS, voiceMeter: true })
					.expect(box(/Keep your voice on/))
					.toHaveAttribute("aria-checked", "true")
				const withHoliday = {
					...DEFAULT_SETTINGS,
					voiceMeter: true,
					holidayWeeks: [mondayOf(TODAY)],
				}
				const holiday = Settings.set(withHoliday)
				s.childEmit(KitCheckbox, "holiday-week", CheckboxEvents.Toggled({ checked: true }))
					.expectExact(holiday)
					.resolve(holiday, Component.noop)
					.shared(Settings, withHoliday)
					.expect(box("This week is a holiday"))
					.toHaveAttribute("aria-checked", "true")
				const dark = ApplyTheme.make({ dark: true })
				s.childEmit(KitCheckbox, "set-dark", CheckboxEvents.Toggled({ checked: true }))
					.expectExact(dark)
					.resolve(dark, Component.noop)
					.expect(box("Dark pages for grown-ups (the child's screens stay light)"))
					.toHaveAttribute("aria-checked", "true")
			}),
		))

	test("the pace and the goal are radio groups", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				const pace = Settings.set({ ...DEFAULT_SETTINGS, pace: "stretch" })
				s.childEmit(KitRadioGroup, "pace", RadioGroupEvents.Picked({ value: "stretch" }))
					.expectExact(pace)
					.resolve(pace, Component.noop)
					.shared(Settings, { ...DEFAULT_SETTINGS, pace: "stretch" })
				const goal = Settings.set({ ...DEFAULT_SETTINGS, pace: "stretch", weeklyGoal: 5 })
				s.childEmit(KitRadioGroup, "weekly-goal", RadioGroupEvents.Picked({ value: "5" }))
					.expectExact(goal)
					.resolve(goal, Component.noop)
			}),
		))

	test("typing a name and testing the voice", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				const named = Settings.set({ ...DEFAULT_SETTINGS, name: "Sam" })
				s.type(HtmlLocator.label("Child's first name (optional, said in lessons)"), "Sam")
					.expectExact(named)
					.resolve(named, Component.noop)
					.shared(Settings, { ...DEFAULT_SETTINGS, name: "Sam" })
				const say = TestVoice.make({ text: helloText("Sam"), rate: DEFAULT_SETTINGS.rate })
				s.click(button("Test the voice")).expectExact(say).resolve(say, Component.noop)
			}),
		))

	test("without a built-in voice, the page says to read the prompts aloud", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene({ speech: false })
				s.expect(
					Locator.text("This browser has no built-in voice, so read the prompts aloud."),
				).toExist()
			}),
		))
})
