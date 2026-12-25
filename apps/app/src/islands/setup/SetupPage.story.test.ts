/**
 * The Setup page's `update`, driven message by message with Effect UI's Story: the age picks a
 * level, the check runs one item at a time and moves focus to each, it ends on its own, when the
 * grown-up stops it or after its time limit, and saving writes the settings and asks for Today.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { Story } from "effect/ui/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { firstUnit, levelForAge, nextItem, suggestPlacement } from "../../parent/placement"
import { setupOf, withSetup } from "../../state/setup"
import { Settings } from "../atoms"
import {
	AgeHeading,
	ItemHeading,
	ResultHeading,
	SetupPage,
	SetupPageEvents,
	SetupPageMessage,
} from "./SetupPage"

const TODAY = "2026-12-16"

const story = Effect.fnUntraced(function* () {
	const s = yield* Story.make(SetupPage, {
		today: TODAY,
		age: null,
		level: "k1",
		unitId: firstUnit("k1"),
	})
	return s.shared(Settings, DEFAULT_SETTINGS)
})

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

/** The focus a step asked for, resolved, and the ref it named. */
function focused(s: { pending: ReadonlyArray<{ command: { args: unknown } }> }) {
	return (s.pending[0]?.command.args as { ref: unknown } | undefined)?.ref
}

describe("Setup page update (Story)", () => {
	test("an age picks the usual level for it and that level's first unit", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SetupPageMessage.ClickedAge({ age: 4 })).expectNone()
				expect(s.model).toMatchObject({
					age: 4,
					level: levelForAge(4),
					unitId: firstUnit(levelForAge(4)),
				})
				s.send(SetupPageMessage.ClickedLevel({ level: "k3" })).expectNone()
				expect(s.model).toMatchObject({ age: 4, level: "k3", unitId: firstUnit("k3") })
			}),
		))

	test("the check runs one item at a time, focusing each, and Back and Undo move back", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SetupPageMessage.ClickedTryCheck()).expectExact(HtmlCommand.Focus)
				expect(focused(s)).toBe(ItemHeading)
				s.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model).toMatchObject({ step: "check", given: [], attempt: 1, timeUp: false })
				// While the check runs, its time limit runs too, keyed on the attempt.
				expect(s.subscriptions).toEqual(["time-limit:1"])
				const first = nextItem([], "k1")!
				s.send(SetupPageMessage.ClickedAnswer({ answer: "easily" })).expectExact(HtmlCommand.Focus)
				expect(focused(s)).toBe(ItemHeading)
				s.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model.given).toEqual([{ itemId: first.id, answer: "easily" }])
				s.send(SetupPageMessage.ClickedUndo()).expectExact(HtmlCommand.Focus)
				s.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model.given).toEqual([])
				s.send(SetupPageMessage.ClickedBack()).expectExact(HtmlCommand.Focus)
				expect(focused(s)).toBe(AgeHeading)
				s.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model.step).toBe("level")
				expect(s.subscriptions).toEqual([])
			}),
		))

	test("stopping early shows the suggestion so far and starts at its unit", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SetupPageMessage.ClickedTryCheck()).resolve(HtmlCommand.Focus, { found: true })
				s.send(SetupPageMessage.ClickedAnswer({ answer: "easily" })).resolve(HtmlCommand.Focus, {
					found: true,
				})
				s.send(SetupPageMessage.ClickedStop()).expectExact(HtmlCommand.Focus)
				expect(focused(s)).toBe(ResultHeading)
				s.resolve(HtmlCommand.Focus, { found: true })
				const given = s.model.given.map((g) => ({ ...g }))
				expect(s.model).toMatchObject({
					step: "result",
					stopped: "tired",
					unitId: suggestPlacement(given, "k1").unitId,
				})
			}),
		))

	test("after the time limit, the next answer ends the check", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SetupPageMessage.ClickedTryCheck()).resolve(HtmlCommand.Focus, { found: true })
				s.send(SetupPageMessage.ReachedTimeLimit()).expectNone()
				expect(s.model.timeUp).toBe(true)
				expect(s.subscriptions).toEqual([])
				s.send(SetupPageMessage.ClickedAnswer({ answer: "not-yet" })).expectExact(HtmlCommand.Focus)
				expect(focused(s)).toBe(ResultHeading)
				s.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model).toMatchObject({ step: "result", stopped: "time" })
				expect(s.model.given.length).toBe(1)
				// Trying again starts a new time limit.
				s.send(SetupPageMessage.ClickedTryCheck()).resolve(HtmlCommand.Focus, { found: true })
				expect(s.subscriptions).toEqual(["time-limit:2"])
			}),
		))

	test("saving the suggestion writes the placement into the settings and asks for Today", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SetupPageMessage.ClickedAge({ age: 4 }))
				s.send(SetupPageMessage.ClickedTryCheck()).resolve(HtmlCommand.Focus, { found: true })
				s.send(SetupPageMessage.ClickedAnswer({ answer: "easily" })).resolve(HtmlCommand.Focus, {
					found: true,
				})
				s.send(SetupPageMessage.ClickedStop()).resolve(HtmlCommand.Focus, { found: true })
				const result = suggestPlacement(
					s.model.given.map((g) => ({ ...g })),
					s.model.level,
				)
				const saved = withSetup(DEFAULT_SETTINGS, {
					level: result.level,
					age: 4,
					unitId: result.unitId,
					strands: result.strands,
					placedOn: TODAY,
				})
				s.send(SetupPageMessage.ClickedSave())
					.expectExact(Settings.set(saved))
					.emitted(SetupPageEvents.RequestedPage({ path: "" }))
				expect(s.pending[0]?.command.args).toEqual({ value: saved })
				s.resolve(Settings.set(saved), Component.noop)
			}),
		))

	test("a child two grades behind in math isn't saved until the parent says how it catches up", () =>
		run(
			Effect.gen(function* () {
				for (const way of ["quick", "every"] as const) {
					const s = yield* story()
					s.send(SetupPageMessage.ClickedLevel({ level: "g6" }))
					s.send(SetupPageMessage.ClickedTryCheck()).resolve(HtmlCommand.Focus, { found: true })
					while (s.model.step === "check") {
						const item = nextItem(
							s.model.given.map((g) => ({ ...g })),
							"g6",
						)!
						const low = item.strand === "math" && !/^(k|g[123])/.test(item.lessonId)
						s.send(SetupPageMessage.ClickedAnswer({ answer: low ? "not-yet" : "easily" })).resolve(
							HtmlCommand.Focus,
							{ found: true },
						)
					}
					s.send(SetupPageMessage.ClickedSave()).resolve(HtmlCommand.Focus, { found: true })
					expect(s.model.wayMissing).toBe(true)
					s.send(SetupPageMessage.PickedWay({ way }))
					s.send(SetupPageMessage.ClickedSave()).emitted(
						SetupPageEvents.RequestedPage({ path: "" }),
					)
					const { value } = s.pending[0]!.command.args as { value: typeof DEFAULT_SETTINGS }
					expect(setupOf(value).subjects?.math).toBe("g4")
					expect(setupOf(value).catchUp).toEqual({ math: way === "quick" ? true : "every" })
					s.resolve(Settings.set(value), Component.noop)
				}
			}),
		))

	test("a unit chosen by hand, or the level's beginning, saves without a placement", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SetupPageMessage.ClickedTryCheck()).resolve(HtmlCommand.Focus, { found: true })
				s.send(SetupPageMessage.ClickedStop()).resolve(HtmlCommand.Focus, { found: true })
				s.send(SetupPageMessage.ChangedUnit({ unitId: firstUnit("k2") })).expectNone()
				const byHand = withSetup(DEFAULT_SETTINGS, {
					level: "k2",
					age: undefined,
					unitId: firstUnit("k2"),
				})
				s.send(SetupPageMessage.ClickedSave())
					.expectExact(Settings.set(byHand))
					.emitted(SetupPageEvents.RequestedPage({ path: "" }))
				expect(s.pending[0]?.command.args).toEqual({ value: byHand })
				s.resolve(Settings.set(byHand), Component.noop)

				const t = yield* story()
				t.send(SetupPageMessage.ClickedLevel({ level: "k3" }))
				const begin = withSetup(DEFAULT_SETTINGS, {
					level: "k3",
					age: undefined,
					unitId: firstUnit("k3"),
				})
				t.send(SetupPageMessage.ClickedStartAtBeginning())
					.expectExact(Settings.set(begin))
					.emitted(SetupPageEvents.RequestedPage({ path: "" }))
				expect(t.pending[0]?.command.args).toEqual({ value: begin })
				t.resolve(Settings.set(begin), Component.noop)
			}),
		))
})
