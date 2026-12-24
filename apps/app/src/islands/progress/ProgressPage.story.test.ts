/**
 * The Progress page's `update`, driven message by message with Effect UI's Story: no view, no DOM,
 * no runtime. Each message's Command or event is named, so nothing happens that the test missed.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { emptyProgress } from "../../engine/progress"
import { Attempts, Played, ProgressNotes, Reads, SetLevel, Settings } from "../atoms"
import {
	ExportProgress,
	ProgressPageEvents,
	ProgressPageMessage,
	ProgressPageNoDeps,
} from "./ProgressPage"

const story = Effect.fnUntraced(function* () {
	const s = yield* Story.make(ProgressPageNoDeps, { today: "2026-12-16" })
	return s
		.shared(Settings, DEFAULT_SETTINGS)
		.shared(Attempts, [])
		.shared(Played, {})
		.shared(ProgressNotes, emptyProgress("k1"))
		.shared(Reads, [])
})

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("Progress page update (Story)", () => {
	test("a level button writes the level through the shared settings", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(ProgressPageMessage.ClickedLevel({ level: "k3" })).expectExact(SetLevel.set("k3"))
				expect(s.pending[0]?.command.args).toEqual({ value: "k3" })
				s.resolve(SetLevel.set("k3"), Component.noop)
				expect(s.model).toBeNull()
			}),
		))

	test("page buttons ask the host for another page, and run nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(ProgressPageMessage.ClickedPage({ path: "standards" }))
					.expectNone()
					.emitted(ProgressPageEvents.RequestedPage({ path: "standards" }))
				s.send(ProgressPageMessage.ClickedPage({ path: "progress/k1" })).emitted(
					ProgressPageEvents.RequestedPage({ path: "progress/k1" }),
				)
			}),
		))

	test("export runs the ExportProgress Command", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(ProgressPageMessage.ClickedExport()).expectExact(ExportProgress)
				s.resolve(ExportProgress, Component.noop)
			}),
		))
})
