/**
 * The one-minute read run for real on Effect UI's TestHost (no DOM), over a real AtomRegistry and
 * Effect's TestClock: the minute passes at once, the last word is tapped, and saving writes the
 * read to the app's own reads atom, which the test reads back.
 */
import { describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { TestClock } from "effect/testing"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { READ_SECONDS } from "../../engine/fluency"
import { fluencyAtom } from "../../state/atoms"
import { OneMinuteReadEvents, OneMinuteReadPage } from "./OneMinuteReadPage"

const LIST = [
	{ lessonId: "k3-book-1", title: "The Cat", words: ["The", "cat", "sat.", "It", "ran."] },
]

const button = (name: string) => HtmlLocator.role("button", { name })

describe("One-minute read on TestHost (HtmlPlay)", () => {
	test("the minute runs on the clock, and saving keeps the read on this device", async () => {
		const registry = AtomRegistry.make()
		registry.set(fluencyAtom, [])
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(OneMinuteReadPage, {
					level: "k3",
					season: null,
					wordDays: 0,
					list: LIST,
					suggestedId: null,
				})
				yield* play.click(button("Start the minute"))
				yield* play.expect(HtmlLocator.role("timer")).toBeAbsent()
				yield* play.click(button("cat"))
				yield* TestClock.adjust(30_000)
				yield* play.expect(HtmlLocator.role("timer")).toBeAbsent()
				yield* TestClock.adjust(30_000)
				yield* play.expect(Locator.text("Stop there. Tap the last word your child read.")).toExist()
				yield* play.click(button("ran"))
				yield* play.click(button("See the score"))
				yield* play.expect(Locator.text("4 words read right in one minute")).toExist()
				yield* play.click(button("Save this week's read"))
				const reads = registry.get(fluencyAtom)
				expect(reads).toHaveLength(1)
				expect(reads[0]).toMatchObject({
					passageId: "k3-book-1",
					read: 5,
					errors: 1,
					seconds: READ_SECONDS,
					wcpm: 4,
					missed: ["cat"],
				})
				expect(play.root.emitted).toEqual([OneMinuteReadEvents.RequestedPage({ path: "progress" })])
			}).pipe(
				Effect.provide(
					Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
						Layer.provideMerge(TestHost.layer()),
						// The TestClock owns time, so the minute passes at once.
						Layer.provideMerge(TestClock.layer()),
					),
				),
				Effect.scoped,
			),
		)
	})
})
