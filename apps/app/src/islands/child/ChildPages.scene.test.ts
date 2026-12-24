/**
 * What the child sees and presses on Hand to child's home, a week's child mode and Free play,
 * through the real views with Effect UI's HtmlScene: big named tiles, the hold-to-leave button,
 * the screen-time stop, and the pages each opens. No DOM.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator, Story } from "effect/ui/testing"
import { practiceLevels } from "../../data"
import { buildSpec, DEFAULT_FORM } from "../../engine/freeplay"
import { lessonTitle } from "../../engine/meta"
import { dailyCapMs } from "../../engine/screentime"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Attempts, CustomLesson, Log, Played, Settings } from "../atoms"
import { HoldButtonComponent, HoldButtonEvents } from "../shared/HoldButton"
import { ChildModePage, ChildModePageEvents } from "./ChildModePage"
import { FreePlayPage, FreePlayPageEvents, FreePlayPageMessage } from "./FreePlayPage"
import { kidHomeChoice, kidHomeTiles, KidHomePage, KidHomePageEvents } from "./KidHomePage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const SAM = { ...DEFAULT_SETTINGS, name: " Sam " }
const NOW = "2026-12-16T09:00:00.000Z"

describe("Hand to child's home (HtmlScene)", () => {
	const tiles = kidHomeTiles(kidHomeChoice(SAM, [], {}, "2026-12-16"), "Sam")

	test("says hello, shows today's tiles and opens one; holding Grown-ups goes back to Today", () =>
		run(
			Effect.gen(function* () {
				expect(tiles.length).toBeGreaterThan(0)
				const s = (yield* HtmlScene.make(KidHomePage, { now: NOW, screenMs: 0 }))
					.shared(Settings, SAM)
					.shared(Attempts, [])
					.shared(Played, {})
					.shared(Log, [])
				s.expect(HtmlLocator.role("heading", { name: "Hi, Sam!", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("button", { name: tiles[0]!.label }))
					.toHaveText(new RegExp(tiles[0]!.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
					.click(button(tiles[0]!.label))
					.emitted(KidHomePageEvents.RequestedPage({ path: tiles[0]!.path }))
					// The hold button is a child component: a scene stands in for a hold with its event.
					.childEmit(HoldButtonComponent, HoldButtonEvents.Held())
					.emitted(KidHomePageEvents.RequestedPage({ path: "" }))
			}),
		))

	test("once today's screen time is used up, it says so calmly and shows no tiles", () =>
		run(
			Effect.gen(function* () {
				const s = (yield* HtmlScene.make(KidHomePage, {
					now: NOW,
					screenMs: dailyCapMs(SAM.current.level),
				}))
					.shared(Settings, { ...SAM, name: "" })
					.shared(Attempts, [])
					.shared(Played, {})
					.shared(Log, [])
				s.expect(HtmlLocator.role("heading", { name: "Let's play!", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "That's all the screen time for today." }))
					.toExist()
					.expect(Locator.text("Let's play away from the screen!"))
					.toExist()
					.expect(button(tiles[0]!.label))
					.toBeAbsent()
			}),
		))
})

describe("Child mode for a week (HtmlScene)", () => {
	const level = practiceLevels()[0]!
	const unit = level.units.find((u) => u.weeks.some((w) => w.games.length > 0))!
	const week = unit.weeks.find((w) => w.games.length > 0)!
	const props = { level: level.id, unit: unit.number, week: week.inUnit }

	test("a big tile for each game; a tile starts its game, holding goes back to the week", () =>
		run(
			Effect.gen(function* () {
				const s = (yield* HtmlScene.make(ChildModePage, props)).shared(Settings, SAM)
				s.expect(HtmlLocator.role("heading", { name: "Hi, Sam!" })).toExist()
				week.games.forEach(({ spec }) => {
					s.expect(button(lessonTitle(spec))).toExist()
				})
				s.click(button(lessonTitle(week.games[0]!.spec)))
					.emitted(
						ChildModePageEvents.RequestedPage({
							path: `child-play/${level.id}/${unit.number}/${week.inUnit}/0`,
						}),
					)
					.childEmit(HoldButtonComponent, HoldButtonEvents.Held())
					.emitted(
						ChildModePageEvents.RequestedPage({
							path: `practice/level/${level.id}/unit/${unit.number}/week/${week.inUnit}`,
						}),
					)
			}),
		))

	test("a week that isn't there is a page not found", () =>
		run(
			Effect.gen(function* () {
				const s = (yield* HtmlScene.make(ChildModePage, { ...props, week: 99 })).shared(
					Settings,
					SAM,
				)
				s.expect(HtmlLocator.role("heading", { name: "Page not found" }))
					.toExist()
					.click(button("Go to Today"))
					.emitted(ChildModePageEvents.RequestedPage({ path: "" }))
			}),
		))
})

describe("Free play", () => {
	test("Play saves the lesson for the player and opens it (Story)", () =>
		run(
			Effect.gen(function* () {
				const s = yield* Story.make(FreePlayPage, {})
				s.send(FreePlayPageMessage.ChangedText({ field: "letters", value: "m, s" }))
				expect(s.model.form.letters).toBe("m, s")
				s.send(FreePlayPageMessage.ToggledItem({ field: "colors", value: "red", checked: false }))
				expect(s.model.form.colors).toEqual(["blue", "yellow"])
				const save = CustomLesson.set(
					buildSpec("find-letter", {
						...DEFAULT_FORM,
						letters: "m, s",
						colors: ["blue", "yellow"],
					}),
				)
				s.send(FreePlayPageMessage.ClickedPlay())
					.expectExact(save)
					.emitted(FreePlayPageEvents.RequestedPage({ path: "free-play" }))
					.resolve(save, Component.noop)
			}),
		))

	test("the page: a kind to pick, the form, Play, Back and Thinking like a computer (HtmlScene)", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(FreePlayPage, {})
				const title = lessonTitle(buildSpec("find-letter", DEFAULT_FORM))
				s.expect(HtmlLocator.role("heading", { name: "Make your own lesson", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("group", { name: "Kind of lesson" }))
					.toExist()
					.expect(button(`Play “${title}”`))
					.toExist()
					.click(button("Back"))
					.emitted(FreePlayPageEvents.RequestedPage({ path: "" }))
					.click(button("Start"))
					.emitted(FreePlayPageEvents.RequestedPage({ path: "computer-play" }))
			}),
		))
})
