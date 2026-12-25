/**
 * The check page's and the check notes page's `update`, driven message by message with Effect UI's
 * Story: no view, no DOM, no runtime. Each message's Command or event is named, so nothing happens
 * that the test missed.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import { findLevel } from "../../data"
import { emptyProgress } from "../../engine/progress"
import { ExportProgress } from "../progress/ProgressPage"
import { ClearProgress, ProgressNotes, RecordCheck } from "../atoms"
import { CheckNotesEvents, CheckNotesMessage, CheckNotesPageNoDeps } from "./CheckNotesPage"
import { CheckPage, CheckPageEvents, CheckPageMessage } from "./CheckPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("Check page update (Story)", () => {
	const unit = findLevel("k1")!.units[0]!
	const story = Effect.fnUntraced(function* () {
		const s = yield* Story.make(CheckPage, { level: "k1", unit: unit.number, week: null })
		return s.shared(ProgressNotes, emptyProgress("k1"))
	})

	test("an answer records the check at this place", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				const item = unit.assessment[0]!
				const saved = RecordCheck.set({
					place: { level: "k1", unit: unit.number, week: 0 },
					item,
					status: "got-it",
				})
				s.send(CheckPageMessage.ChoseStatus({ item: item.id, status: "got-it" })).expectExact(saved)
				s.resolve(saved, Component.noop)
				expect(s.model).toEqual({ marked: [] })
			}),
		))

	test("an item that isn't on this check records nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(CheckPageMessage.ChoseStatus({ item: "nope", status: "got-it" })).expectNone()
			}),
		))

	test("a page button asks the host for another page and runs nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(CheckPageMessage.ClickedPage({ path: "progress/k1" }))
					.expectNone()
					.emitted(CheckPageEvents.RequestedPage({ path: "progress/k1" }))
			}),
		))
})

describe("Check notes page update (Story)", () => {
	const story = Effect.fnUntraced(function* () {
		const s = yield* Story.make(CheckNotesPageNoDeps, { level: "k2" })
		return s.shared(ProgressNotes, emptyProgress("k2"))
	})

	test("clearing asks first; Keep it backs out and clears nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				expect(s.model).toEqual({ confirming: false })
				s.send(CheckNotesMessage.ClickedClear()).expectNone()
				expect(s.model.confirming).toBe(true)
				s.send(CheckNotesMessage.ClickedKeep()).expectNone()
				expect(s.model.confirming).toBe(false)
			}),
		))

	test("confirming clears this level's notes through the shared atom", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(CheckNotesMessage.ClickedClear())
				s.send(CheckNotesMessage.ConfirmedClear()).expectExact(ClearProgress.set("k2"))
				expect(s.model.confirming).toBe(false)
				s.resolve(ClearProgress.set("k2"), Component.noop)
			}),
		))

	test("export saves the file; a page button asks for another page", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(CheckNotesMessage.ClickedExport()).expectExact(ExportProgress)
				s.resolve(ExportProgress, Component.noop)
				s.send(CheckNotesMessage.ClickedPage({ path: "practice/level/k2" }))
					.expectNone()
					.emitted(CheckNotesEvents.RequestedPage({ path: "practice/level/k2" }))
			}),
		))
})
