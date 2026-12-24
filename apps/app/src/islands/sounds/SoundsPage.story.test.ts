/**
 * The Sounds page's `update`, driven message by message with Effect UI's Story: Record starts the
 * RecordSound stream Command (or stops the one under way), the stream's messages say what the
 * microphone is doing, Play and Delete go through their Commands, and the recorded list comes from
 * the "recorded" Subscription.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import {
	DeleteSound,
	PlaySound,
	RecordSound,
	SoundsPageEvents,
	SoundsPageMessage,
	SoundsPageNoDeps,
	StopRecording,
} from "./SoundsPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const story = (problem: "unsupported" | "storage" | null = null) =>
	Story.make(SoundsPageNoDeps, { problem })

describe("Sounds page update (Story)", () => {
	test("a recording: started, saving, saved", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SoundsPageMessage.ClickedRecord({ id: "m" })).expectExact(
					RecordSound.make({ id: "m" }),
				)
				s.next(RecordSound, SoundsPageMessage.StartedRecording({ id: "m" }))
				expect(s.model.recording).toBe("m")
				// While one sound records, another can't start: only the running recording is pending.
				s.send(SoundsPageMessage.ClickedRecord({ id: "s" })).expectExact(
					RecordSound.make({ id: "m" }),
				)
				s.next(RecordSound, SoundsPageMessage.SavingClip({ id: "m" }))
				expect(s.model).toMatchObject({ recording: null, saving: "m" })
				s.send(SoundsPageMessage.ClickedRecord({ id: "s" })).expectExact(
					RecordSound.make({ id: "m" }),
				)
				s.next(RecordSound, SoundsPageMessage.SavedClip({ id: "m" }))
					.end(RecordSound)
					.expectNone()
				expect(s.model).toMatchObject({ recording: null, saving: null, problem: null })
			}),
		))

	test("pressing Record again while it records stops it early", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SoundsPageMessage.ClickedRecord({ id: "a" })).expectExact(
					RecordSound.make({ id: "a" }),
				)
				s.next(RecordSound, SoundsPageMessage.StartedRecording({ id: "a" }))
				s.send(SoundsPageMessage.ClickedRecord({ id: "a" }))
					.expectExact(RecordSound.make({ id: "a" }), StopRecording.make({}))
					.resolve(StopRecording, Component.noop)
				s.next(RecordSound, SoundsPageMessage.SavingClip({ id: "a" }))
					.next(RecordSound, SoundsPageMessage.SavedClip({ id: "a" }))
					.end(RecordSound)
			}),
		))

	test("what went wrong is shown, and cleared by the next try", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SoundsPageMessage.ClickedRecord({ id: "a" })).expectExact(
					RecordSound.make({ id: "a" }),
				)
				s.next(RecordSound, SoundsPageMessage.FailedRecording({ problem: "denied" })).end(
					RecordSound,
				)
				expect(s.model).toMatchObject({ recording: null, saving: null, problem: "denied" })
				s.send(SoundsPageMessage.ClickedRecord({ id: "a" })).expectExact(
					RecordSound.make({ id: "a" }),
				)
				expect(s.model.problem).toBe(null)
				s.next(RecordSound, SoundsPageMessage.FailedRecording({ problem: "storage" })).end(
					RecordSound,
				)
				expect(s.model.problem).toBe("storage")
			}),
		))

	test("a problem known up front starts on the page", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story("unsupported")
				expect(s.model.problem).toBe("unsupported")
			}),
		))

	test("Play and Delete, and the recorded list from the clip store", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.subscription("recorded", SoundsPageMessage.ChangedRecorded({ ids: ["a", "m"] }))
				expect(s.model.recorded).toEqual(["a", "m"])
				s.send(SoundsPageMessage.ClickedPlay({ id: "a" }))
					.expectExact(PlaySound.make({ id: "a" }))
					.resolve(PlaySound, Component.noop)
				s.send(SoundsPageMessage.ClickedDelete({ id: "m" }))
					.expectExact(DeleteSound.make({ id: "m" }))
					.resolve(DeleteSound, Component.noop)
				s.subscription("recorded", SoundsPageMessage.ChangedRecorded({ ids: ["a"] }))
				expect(s.model.recorded).toEqual(["a"])
			}),
		))

	test("Back to Settings asks the host for the Settings page", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(SoundsPageMessage.ClickedBack()).emitted(
					SoundsPageEvents.RequestedPage({ path: "settings" }),
				)
			}),
		))
})
