/**
 * The Today page's `update`, driven message by message with Effect UI's Story: no view, no DOM, no
 * runtime. Each message's atom write or event is named, so nothing happens that the test missed.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import { Account, type AccountState } from "../../account/Account"
import { newDevice } from "../../account/Device"
import { emptyProgress } from "../../engine/progress"
import { DEFAULT_SETTINGS, type Settings as SettingsValue } from "../../engine/settings"
import { levelForAge } from "../../parent/placement"
import { skipSetup, withSetup } from "../../state/setup"
import { Attempts, Played, ProgressNotes, SelfChecks, Settings } from "../atoms"
import { TodayPageEvents, TodayPageMessage, TodayPageNoDeps } from "./TodayPage"

const NOW = "2026-12-16T15:00:00.000Z"

const SIGNED_OUT: AccountState = { _tag: "SignedOut", reachable: true, was: null }

const story = Effect.fnUntraced(function* (
	settings: SettingsValue = DEFAULT_SETTINGS,
	account = SIGNED_OUT,
) {
	const s = yield* Story.make(TodayPageNoDeps, { now: NOW, screenMs: 0 })
	return s
		.shared(Settings, settings)
		.shared(Account, account)
		.shared(Attempts, [])
		.shared(Played, {})
		.shared(SelfChecks, [])
		.shared(ProgressNotes, emptyProgress())
})

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("Today page update (Story)", () => {
	test("the welcome's age picks a level and saves the setup; Skip for now only marks it done", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				const picked = withSetup(DEFAULT_SETTINGS, { level: levelForAge(4), age: 4 })
				expect(picked.current.level).toBe("k2")
				s.send(TodayPageMessage.ClickedAge({ age: 4 })).expectExact(Settings.set(picked))
				s.resolve(Settings.set(picked), Component.noop)
				const skipped = skipSetup(DEFAULT_SETTINGS)
				s.send(TodayPageMessage.ClickedSkipSetup()).expectExact(Settings.set(skipped))
				expect(s.pending[0]?.command.args).toEqual({ value: skipped })
				s.resolve(Settings.set(skipped), Component.noop)
			}),
		))

	test("while it isn't known who is signed in, or a child is in use, the welcome writes nothing", () =>
		run(
			Effect.gen(function* () {
				const kid = {
					id: "juno",
					name: "Juno",
					level: "g4" as const,
					interests: [],
					notes: "",
					changes: 0,
				}
				const family = { person: "ada@example.com", kids: [kid], agents: [], pictures: [] }
				const device = { ...newDevice(family.person, "/mcp", family), kid: "juno" }
				for (const account of [
					{ ...SIGNED_OUT, asking: true },
					{ _tag: "SignedIn", device },
				] satisfies AccountState[]) {
					const s = yield* story(DEFAULT_SETTINGS, account)
					s.send(TodayPageMessage.ClickedAge({ age: 4 }))
					s.send(TodayPageMessage.ClickedSkipSetup())
					expect(s.pending).toHaveLength(0)
				}
			}),
		))

	test("the holiday switch adds this week, and takes it off again", () =>
		run(
			Effect.gen(function* () {
				const off = yield* story()
				const marked = { ...DEFAULT_SETTINGS, holidayWeeks: ["2026-12-14"] }
				off
					.send(TodayPageMessage.ClickedHoliday({ monday: "2026-12-14" }))
					.expectExact(Settings.set(marked))
				off.resolve(Settings.set(marked), Component.noop)

				const on = yield* story(marked)
				const counted = { ...marked, holidayWeeks: [] }
				on.send(TodayPageMessage.ClickedHoliday({ monday: "2026-12-14" })).expectExact(
					Settings.set(counted),
				)
				on.resolve(Settings.set(counted), Component.noop)
			}),
		))

	test("page buttons ask the host for another page, and run nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(TodayPageMessage.ClickedPage({ path: "practice" }))
					.expectNone()
					.emitted(TodayPageEvents.RequestedPage({ path: "practice" }))
				s.send(TodayPageMessage.ClickedPage({ path: "lesson/k1-u01-l1/play" })).emitted(
					TodayPageEvents.RequestedPage({ path: "lesson/k1-u01-l1/play" }),
				)
			}),
		))
})
