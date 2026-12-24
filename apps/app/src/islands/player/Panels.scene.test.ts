/**
 * The grown-up's parts of the lesson player through the real views with Effect UI's HtmlScene, and
 * their `update` with Story: the "Questions for you" panel opens over the screen and puts focus on
 * its title, the look-back card saves its answers through the shared atom and says so, and the
 * voice line asks for nothing until it is tapped. No DOM.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Story } from "effect/ui/testing"
import { AddSelfCheck } from "../atoms"
import { FocusToggle, PANEL_TITLE, QuestionsPanel, SelfCheckCard } from "./Panels"
import { VoiceMeter } from "./VoiceMeter"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const QUESTIONS = [
	{ key: "ask" as const, label: "Ask", text: "What do you notice?" },
	{ key: "stuck" as const, label: "If your child is stuck", text: "Point to the first one." },
]

describe("Questions for you (HtmlScene)", () => {
	test("a small button opens the lesson's questions beside the screen, with no links", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(QuestionsPanel, { questions: QUESTIONS, hold: false })
				// The mount that puts focus back on the button when the panel closes.
				s.expectMount(FocusToggle({ asked: 0 }))
					.expect(button(PANEL_TITLE))
					.toHaveAttribute("aria-expanded", "false")
					.click(button(PANEL_TITLE))
					.expect(HtmlLocator.role("heading", { name: PANEL_TITLE, level: 2 }))
					.toExist()
					.expect(HtmlLocator.role("complementary", { name: PANEL_TITLE }))
					.toHaveText(/What do you notice\?/)
					.resolve(HtmlCommand.Focus, { found: true })
					.expect(button("Close"))
					.toExist()
					.expect(HtmlLocator.role("link"))
					.toHaveCount(0)
			}),
		))
})

describe("The look back (Story)", () => {
	test("saves the answers on this device and says so; with none, it just closes", () =>
		run(
			Effect.gen(function* () {
				const props = { lesson: "k1-test", day: "2026-12-14" }
				const s = yield* Story.make(SelfCheckCard, props)
				s.send({ _tag: "Answered", key: "asked", value: "yes" })
				s.send({ _tag: "Answered", key: "waited", value: "not-yet" })
				s.send({ _tag: "Answered", key: "waited", value: "yes" })
				expect(s.model.answers).toEqual([
					["asked", "yes"],
					["waited", "yes"],
				])
				const save = AddSelfCheck.set({
					...props,
					answers: { asked: "yes", waited: "yes" },
				})
				s.send({ _tag: "ClickedSave" })
					.expectExact(save, HtmlCommand.Focus)
					.resolve(save, Component.noop)
					.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model.closed).toBe("saved")

				const none = yield* Story.make(SelfCheckCard, props)
				none
					.send({ _tag: "ClickedSave" })
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true })
				expect(none.model.closed).toBe("skipped")
			}),
		))
})

describe("The voice line (HtmlScene)", () => {
	test("explains first and asks for the microphone only on the grown-up's tap", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(VoiceMeter, { reduceMotion: false })
				s.expect(
					HtmlLocator.role("complementary", { name: "For grown-ups: show your child's voice" }),
				)
					.toHaveText(/Nothing is recorded, kept or sent/)
					.expect(button("Show my voice"))
					.toExist()
				const story = yield* Story.make(VoiceMeter, { reduceMotion: false })
				expect(story.model.phase).toBe("idle")
				expect(story.subscriptions).toEqual([])
				story.send({ _tag: "ClickedStart" })
				expect(story.model.phase).toBe("starting")
				expect(story.subscriptions).toEqual(["mic:1", "hidden:1"])
				story.send({ _tag: "ClickedStop" })
				expect(story.subscriptions).toEqual([])
			}),
		))
})
