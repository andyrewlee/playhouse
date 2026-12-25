/**
 * The Settings page's `update`, driven message by message with Effect UI's Story: every change
 * writes the settings atom, the voice test, the theme and clearing the played games
 * go through their Commands, and Done asks the host for Today.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import { Account } from "../../account/Account"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { mondayOf } from "../../parent/goal"
import { Done, Settings } from "../atoms"
import {
	ApplyTheme,
	ClearPlayed,
	helloText,
	SettingsPageEvents,
	SettingsPageMessage,
	SettingsPageNoDeps,
	TestVoice,
} from "./SettingsPage"

const TODAY = "2026-12-16"
const SIGNED_OUT = { _tag: "SignedOut", reachable: true, was: null } as const

const story = Effect.fnUntraced(function* (settings = DEFAULT_SETTINGS) {
	const s = yield* Story.make(SettingsPageNoDeps, {
		today: TODAY,
		dark: false,
		speech: true,
	})
	return s.shared(Settings, settings).shared(Account, SIGNED_OUT)
})

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("Settings page update (Story)", () => {
	test("each choice writes the settings atom, keeping the rest", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				const write = (patch: Partial<typeof DEFAULT_SETTINGS>) => {
					const next = Settings.set({ ...DEFAULT_SETTINGS, ...patch })
					s.expectExact(next).resolve(next, Component.noop)
				}
				s.send(SettingsPageMessage.ChangedName({ name: "Sam" }))
				write({ name: "Sam" })
				// The name keeps to 30 letters, as the box allows.
				s.send(SettingsPageMessage.ChangedName({ name: "x".repeat(40) }))
				write({ name: "x".repeat(30) })
				s.send(SettingsPageMessage.PickedPace({ pace: "stretch" }))
				write({ pace: "stretch" })
				s.send(SettingsPageMessage.ChangedRate({ rate: 1.1 }))
				write({ rate: 1.1 })
				s.send(SettingsPageMessage.Toggled({ setting: "voiceMeter", on: true }))
				write({ voiceMeter: true })
				s.send(SettingsPageMessage.Toggled({ setting: "selfCheck", on: false }))
				write({ selfCheck: false })
				s.send(SettingsPageMessage.PickedGoal({ days: 0 }))
				write({ weeklyGoal: 0 })
				s.send(SettingsPageMessage.ToggledHoliday())
				write({ holidayWeeks: [mondayOf(TODAY)] })
				// A break can't be less than 0 minutes.
				s.send(SettingsPageMessage.ChangedBreak({ minutes: -3 }))
				write({ breakMinutes: 0 })
				s.send(SettingsPageMessage.ClickedReset())
				write({})
			}),
		))

	test("the holiday switch takes this week off again", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story({ ...DEFAULT_SETTINGS, holidayWeeks: [mondayOf(TODAY)] })
				const next = Settings.set({ ...DEFAULT_SETTINGS, holidayWeeks: [] })
				s.send(SettingsPageMessage.ToggledHoliday()).expectExact(next).resolve(next, Component.noop)
			}),
		))

	test("the voice test says hello in the chosen voice speed, with the child's name", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story({ ...DEFAULT_SETTINGS, name: "Sam", rate: 0.8 })
				const say = TestVoice.make({ text: helloText("Sam"), rate: 0.8 })
				s.send(SettingsPageMessage.ClickedTestVoice()).expectExact(say).resolve(say, Component.noop)
				expect(helloText("Sam")).toBe("Hi Sam! Let's learn and play.")
				expect(helloText("")).toBe("Hi! Let's learn and play.")
			}),
		))

	test("dark pages: the page remembers the choice and the theme Command applies it", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				const dark = ApplyTheme.make({ dark: true })
				s.send(SettingsPageMessage.ToggledDark({ on: true }))
					.expectExact(dark)
					.resolve(dark, Component.noop)
				expect(s.model.dark).toBe(true)
			}),
		))

	test("clearing the played games empties the list in storage and in the atom", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SettingsPageMessage.ClickedClearPlayed())
					.expectExact(ClearPlayed, Done.set({}))
					.resolve(ClearPlayed, Component.noop)
					.resolve(Done.set({}), Component.noop)
			}),
		))

	test("Done and the cards' buttons ask the host for their pages", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SettingsPageMessage.ClickedPage({ path: "" })).emitted(
					SettingsPageEvents.RequestedPage({ path: "" }),
				)
				s.send(SettingsPageMessage.ClickedPage({ path: "sounds" })).emitted(
					SettingsPageEvents.RequestedPage({ path: "sounds" }),
				)
			}),
		))
})
