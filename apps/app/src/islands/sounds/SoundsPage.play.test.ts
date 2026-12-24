/**
 * The Sounds page run for real on Effect UI's TestHost (no DOM), with its Commands over a stand-in
 * LetterClips: a microphone that records until Stop, an in-memory clip store and a player that
 * notes what it played. Checks that a recording is trimmed, kept, played back and listed, that
 * Delete removes it, and that a refused microphone says why and keeps nothing.
 */
import { describe, expect, test } from "bun:test"
import { Deferred, Effect, Layer, SubscriptionRef } from "effect"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import type { RecordProblem } from "../../engine/recorder"
import { LETTER_SOUNDS } from "../../engine/sounds"
import { LetterClips, MAX_CLIP_MS, PROBLEMS, soundsPage } from "./SoundsPage"

const button = (name: string) => HtmlLocator.role("button", { name })
const label = (id: string) => LETTER_SOUNDS.find((s) => s.id === id)!.label

/** A stand-in for the device: what was recorded, kept and played, all in memory. */
const fakeClips = (refuse?: RecordProblem) =>
	Effect.gen(function* () {
		const kept = new Map<string, Blob>()
		const ids = yield* SubscriptionRef.make<ReadonlyArray<string>>([])
		const played: string[] = []
		const asked: number[] = []
		let stopped: Deferred.Deferred<void> | undefined
		const layer = Layer.succeed(LetterClips, {
			record: (maxMs) =>
				refuse
					? Effect.fail(refuse)
					: Effect.gen(function* () {
							asked.push(maxMs)
							const stop = yield* Deferred.make<void>()
							stopped = stop
							return { done: Deferred.await(stop).pipe(Effect.as(new Blob(["raw clip"]))) }
						}),
			stop: Effect.suspend(() =>
				stopped ? Deferred.succeed(stopped, undefined) : Effect.void,
			).pipe(Effect.asVoid),
			trim: (clip) =>
				Effect.promise(() => clip.text()).pipe(Effect.map((t) => new Blob([`trimmed ${t}`]))),
			save: (id, clip) =>
				Effect.gen(function* () {
					kept.set(id, clip)
					yield* SubscriptionRef.set(ids, [...kept.keys()])
				}),
			play: (id) => Effect.sync(() => void played.push(id)),
			remove: (id) =>
				Effect.gen(function* () {
					kept.delete(id)
					yield* SubscriptionRef.set(ids, [...kept.keys()])
				}),
			recorded: SubscriptionRef.changes(ids),
		})
		return { layer, kept, played, asked }
	})

describe("Sounds page on TestHost (HtmlPlay)", () => {
	test("record, stop, keep, play back, list, then delete", () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const clips = yield* fakeClips()
				const m = label("m")
				const play = yield* HtmlPlay.make(soundsPage(clips.layer), { problem: null })
				yield* play.click(button(`Record ${m}`))
				yield* play.expect(button(`Stop recording ${m}`)).toExist()
				expect(clips.asked).toEqual([MAX_CLIP_MS])
				yield* play.click(button(`Stop recording ${m}`))
				yield* play.expect(button(`Play ${m}`)).toExist()
				expect(yield* Effect.promise(() => clips.kept.get("m")!.text())).toBe("trimmed raw clip")
				// It plays back straight away, so the grown-up hears how it came out.
				expect(clips.played).toEqual(["m"])
				yield* play
					.expect(
						HtmlLocator.role("progressbar", { name: `1 of ${LETTER_SOUNDS.length} recorded` }),
					)
					.toExist()
				yield* play.click(button(`Play ${m}`))
				expect(clips.played).toEqual(["m", "m"])
				yield* play.click(button(`Delete ${m}`))
				yield* play.expect(button(`Record ${m}`)).toExist()
				expect(clips.kept.size).toBe(0)
			}).pipe(Effect.provide(TestHost.layer()), Effect.scoped),
		))

	test("a refused microphone says why and keeps nothing", () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const clips = yield* fakeClips("denied")
				const play = yield* HtmlPlay.make(soundsPage(clips.layer), { problem: null })
				yield* play.click(button(`Record ${label("a")}`))
				yield* play.expect(Locator.testId("sounds-problem")).toHaveText(PROBLEMS.denied)
				expect(clips.kept.size).toBe(0)
				expect(clips.played).toEqual([])
			}).pipe(Effect.provide(TestHost.layer()), Effect.scoped),
		))
})
