/**
 * The hold-to-confirm button (HoldButton.ts): its `update` with Story, and a hold for real on
 * TestHost with the TestClock, inside a small page that counts holds: a tap only shows the hint, a
 * press held for HOLD_MS sends `onHold`, letting go early or sliding off sends nothing, and holding
 * Enter works like a finger.
 */
import { describe, expect, test } from "bun:test"
import { Effect, Layer, Schema, type Scope } from "effect"
import { TestClock } from "effect/testing"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Story, TestHost } from "effect/ui/testing"
import {
	HINT_MS,
	HOLD_MS,
	HoldButton,
	HoldButtonComponent,
	HoldButtonEvents,
	HoldButtonMessage,
} from "./HoldButton"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const PROPS = {
	label: "Grown-ups",
	ms: HOLD_MS,
	look: "hold-btn",
	text: null,
	icon: null,
	expanded: null,
	controls: null,
}

describe("HoldButton update (Story)", () => {
	test("a press times its hold; reaching the time emits Held once", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(HoldButtonComponent, PROPS)
				expect(s.subscriptions).toEqual([])
				s.send(HoldButtonMessage.PressedDown()).expectNone()
				expect(s.model).toMatchObject({ holding: true, press: 1 })
				expect(s.subscriptions).toEqual([`hold:1,${HOLD_MS}`])
				s.send(HoldButtonMessage.ReachedHoldTime()).expectNone().emitted(HoldButtonEvents.Held())
				expect(s.model.holding).toBe(false)
				// A late timer after the hold ended changes nothing (an event would need acknowledging).
				s.send(HoldButtonMessage.ReachedHoldTime()).expectNone()
			}),
		))

	test("a tap shows the hint; sliding off ends the hold without it", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(HoldButtonComponent, PROPS)
				s.send(HoldButtonMessage.PressedDown())
				s.send(HoldButtonMessage.LetGo({ tap: true })).expectNone()
				expect(s.model).toMatchObject({ holding: false, hint: true, hints: 1 })
				expect(s.subscriptions).toEqual(["hint:1"])
				s.send(HoldButtonMessage.HidHint())
				expect(s.model.hint).toBe(false)
				s.send(HoldButtonMessage.PressedDown())
				s.send(HoldButtonMessage.LetGo({ tap: false }))
				expect(s.model).toMatchObject({ holding: false, hint: false })
				expect(s.subscriptions).toEqual([])
			}),
		))
})

const ProbeMessage = UiSchema.TaggedEnum({ Held: {} })

/** A page with one hold button that counts its holds. */
const Probe = Html.component({
	name: "HoldProbe",
	props: Schema.Struct({}),
	model: Schema.Finite,
	message: ProbeMessage,
}).make({
	init: () => 0,
	update: { Held: ($) => $.model + 1 },
	view: (h, held) =>
		h.div.children(
			h.p.children(`Held ${held} times`),
			HoldButton(h, { label: "Grown-ups", onHold: ProbeMessage.Held() }),
		),
})

const holdButton = HtmlLocator.role("button", { name: "Grown-ups (press and hold)" })
const held = (n: number) => Locator.text(`Held ${n} times`)

/** The TestClock owns time, so a hold passes at once. */
const testHost = TestHost.layer().pipe(Layer.provideMerge(TestClock.layer()))

describe("HoldButton on TestHost (HtmlPlay)", () => {
	test("held for its time it sends onHold; a short tap shows the hint, which goes away", () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(Probe, {})
				yield* play.expect(holdButton).toHaveAttribute("class", /\bhold-btn\b/)
				yield* play.fire(holdButton, "pointerdown")
				yield* play.expect(holdButton).toHaveAttribute("class", /\bholding\b/)
				yield* TestClock.adjust(HOLD_MS - 100)
				yield* play.fire(holdButton, "pointerup")
				yield* play.expect(held(0)).toExist()
				yield* play.expect(HtmlLocator.role("status")).toHaveText("Press and hold")
				yield* TestClock.adjust(HINT_MS)
				yield* play.expect(HtmlLocator.role("status")).toHaveText("")
				yield* play.fire(holdButton, "pointerdown")
				yield* TestClock.adjust(HOLD_MS)
				yield* play.expect(held(1)).toExist()
				yield* play.expect(holdButton).toHaveAttribute("class", /^(?!.*\bholding\b)/)
				// Letting go after the hold changes nothing more.
				yield* play.fire(holdButton, "pointerup")
				yield* play.expect(held(1)).toExist()
			}).pipe(Effect.provide(testHost), Effect.scoped),
		))

	test("sliding off ends the hold, and holding Enter works like a finger", () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(Probe, {})
				yield* play.fire(holdButton, "pointerdown")
				yield* TestClock.adjust(HOLD_MS / 2)
				yield* play.fire(holdButton, "pointerleave")
				yield* TestClock.adjust(HOLD_MS)
				yield* play.expect(held(0)).toExist()
				yield* play.expect(HtmlLocator.role("status")).toHaveText("")
				yield* play.fire(holdButton, "keydown", { key: "Enter", repeat: false })
				yield* TestClock.adjust(HOLD_MS / 2)
				yield* play.fire(holdButton, "keydown", { key: "Enter", repeat: true })
				yield* TestClock.adjust(HOLD_MS / 2)
				yield* play.expect(held(1)).toExist()
			}).pipe(Effect.provide(testHost), Effect.scoped),
		))
})
