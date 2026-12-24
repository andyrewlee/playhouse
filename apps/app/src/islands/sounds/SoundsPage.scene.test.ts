/**
 * What the grown-up sees and presses on the Sounds page, through the real view with Effect UI's
 * HtmlScene: the how-to, the count, a row with Record, Play and Delete for every sound, the
 * Stop button and status while recording, and what went wrong. Elements are found by role and
 * accessible name.
 */
import { describe, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { LETTER_SOUNDS } from "../../engine/sounds"
import {
	DeleteSound,
	PlaySound,
	PROBLEMS,
	RecordSound,
	SoundsPageEvents,
	SoundsPageMessage,
	SoundsPageNoDeps,
	StopRecording,
} from "./SoundsPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const scene = (problem: "unsupported" | "storage" | null = null) =>
	HtmlScene.make(SoundsPageNoDeps, { problem })

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const label = (id: string) => LETTER_SOUNDS.find((s) => s.id === id)!.label

describe("Sounds page view (HtmlScene)", () => {
	test("the heading, the how-to, the groups and a Record button for every sound", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				s.expect(HtmlLocator.role("heading", { name: "Record the letter sounds", level: 1 }))
					.toExist()
					.expect(Locator.text("How to say them"))
					.toExist()
					.expect(
						Locator.text(
							"Recordings stay on this device. They are never uploaded or sent anywhere. The microphone is used only while you record.",
						),
					)
					.toExist()
					.expect(
						HtmlLocator.role("progressbar", { name: `0 of ${LETTER_SOUNDS.length} recorded` }),
					)
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "Short vowels", level: 2 }))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "Two letters, one sound", level: 2 }))
					.toExist()
					.expect(HtmlLocator.role("button", { name: /^Record \// }))
					.toHaveCount(LETTER_SOUNDS.length)
					.expect(button(/^Play /))
					.toBeAbsent()
					.expect(Locator.testId("sounds-problem"))
					.toBeAbsent()
				s.click(button("Back to Settings")).emitted(
					SoundsPageEvents.RequestedPage({ path: "settings" }),
				)
			}),
		))

	test("recording a sound: Stop and the status, then Play, Delete and Re-record", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				const m = label("m")
				s.click(button(`Record ${m}`)).expectExact(RecordSound.make({ id: "m" }))
				s.next(RecordSound, SoundsPageMessage.StartedRecording({ id: "m" }))
					.expect(button(`Stop recording ${m}`))
					.toExist()
					.expect(HtmlLocator.role("status"))
					.toHaveText(`Recording. Say ${m} now.`)
					// Every other Record button waits.
					.expect(button(`Record ${label("s")}`))
					.toHaveAttribute("disabled")
				// The recording's stream Command stays pending until it ends.
				s.click(button(`Stop recording ${m}`))
					.expectExact(RecordSound.make({ id: "m" }), StopRecording.make({}))
					.resolve(StopRecording, Component.noop)
				s.next(RecordSound, SoundsPageMessage.SavingClip({ id: "m" }))
					.expect(button(`Record ${m}`))
					.toHaveAttribute("disabled")
				s.next(RecordSound, SoundsPageMessage.SavedClip({ id: "m" })).end(RecordSound)
				s.subscription("recorded", SoundsPageMessage.ChangedRecorded({ ids: ["m"] }))
					.expect(
						HtmlLocator.role("progressbar", { name: `1 of ${LETTER_SOUNDS.length} recorded` }),
					)
					.toExist()
					.expect(button(`Record ${m} again`))
					.toHaveAttribute("disabled", false)
				s.click(button(`Play ${m}`))
					.expectExact(PlaySound.make({ id: "m" }))
					.resolve(PlaySound, Component.noop)
				s.click(button(`Delete ${m}`))
					.expectExact(DeleteSound.make({ id: "m" }))
					.resolve(DeleteSound, Component.noop)
			}),
		))

	test("what went wrong is said in a callout", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene()
				s.click(button(`Record ${label("a")}`)).expectExact(RecordSound.make({ id: "a" }))
				s.next(RecordSound, SoundsPageMessage.FailedRecording({ problem: "denied" }))
					.end(RecordSound)
					.expect(Locator.testId("sounds-problem"))
					.toHaveText(PROBLEMS.denied)
					.expect(button(`Record ${label("a")}`))
					.toHaveAttribute("disabled", false)
			}),
		))

	test("a browser that can't record or keep clips: the reason, and no Record buttons to press", () =>
		run(
			Effect.gen(function* () {
				for (const problem of ["unsupported", "storage"] as const) {
					const s = yield* scene(problem)
					s.expect(Locator.testId("sounds-problem"))
						.toHaveText(PROBLEMS[problem])
						.expect(button(`Record ${label("a")}`))
						.toHaveAttribute("disabled")
				}
			}),
		))
})
