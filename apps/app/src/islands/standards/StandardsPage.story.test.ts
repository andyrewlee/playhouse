/**
 * The Standards page's `update`, driven message by message with Effect UI's Story: no view, no DOM,
 * no runtime. Each message's Command or event is named, so nothing happens that the test missed.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import { emptyProgress } from "../../engine/progress"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Attempts, ProgressNotes, SetLevel, Settings } from "../atoms"
import { StandardsPage, StandardsPageEvents, StandardsPageMessage } from "./StandardsPage"

const story = Effect.fnUntraced(function* () {
	const s = yield* Story.make(StandardsPage, {})
	return s
		.shared(Settings, DEFAULT_SETTINGS)
		.shared(Attempts, [])
		.shared(ProgressNotes, emptyProgress("k1"))
})

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("Standards page update (Story)", () => {
	test("a level button writes the level through the shared settings", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(StandardsPageMessage.ClickedLevel({ level: "k3" })).expectExact(SetLevel.set("k3"))
				expect(s.pending[0]?.command.args).toEqual({ value: "k3" })
				s.resolve(SetLevel.set("k3"), Component.noop)
			}),
		))

	test("Practise this asks the host for the lesson's page, and runs nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(StandardsPageMessage.ClickedPage({ path: "lesson/k1-u01-m1" }))
					.expectNone()
					.emitted(StandardsPageEvents.RequestedPage({ path: "lesson/k1-u01-m1" }))
			}),
		))

	test("opening and closing a domain card is kept in the Model", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				expect(s.model).toEqual({ folds: {} })
				s.send(StandardsPageMessage.ToggledFold({ key: "a", open: true })).expectNone()
				s.send(StandardsPageMessage.ToggledFold({ key: "b", open: true }))
				s.send(StandardsPageMessage.ToggledFold({ key: "a", open: false }))
				expect(s.model).toEqual({ folds: { a: false, b: true } })
			}),
		))
})
