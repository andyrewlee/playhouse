/**
 * The lesson page's `update`, driven message by message with Effect UI's Story: no view, no DOM,
 * no runtime. Each message's Command or event is named, so nothing happens that the test missed.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { Story } from "effect/ui/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Attempts, Settings } from "../atoms"
import { LessonPageMessage, LessonPageNoDeps, LogOffScreen } from "./LessonPage"
import { CoursePageEvents } from "./LevelPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const story = Effect.fnUntraced(function* (id = "k1-u01-l1") {
	const s = yield* Story.make(LessonPageNoDeps, { id, today: "2026-12-16" })
	return s.shared(Settings, DEFAULT_SETTINGS).shared(Attempts, [])
})

describe("Lesson page update (Story)", () => {
	test("a page button asks the host for another page and runs nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				s.send(LessonPageMessage.ClickedPage({ path: "lesson/k1-u01-l1/play" }))
					.expectNone()
					.emitted(CoursePageEvents.RequestedPage({ path: "lesson/k1-u01-l1/play" }))
			}),
		))

	test("a mark logs the off-screen part, with the everyday box, and names what was saved", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story()
				expect(s.model).toEqual({ everyday: false, saved: "" })
				s.send(LessonPageMessage.ToggledEveryday({ checked: true })).expectNone()
				expect(s.model.everyday).toBe(true)
				const logged = LogOffScreen.make({
					skill: "k1-u01-l1",
					standard: "RF.K.1.a",
					level: "k1",
					mark: "own",
					everyday: true,
					boxBefore: 0,
				})
				s.send(LessonPageMessage.ClickedMark({ mark: "own", label: "Got it on own" })).expectExact(
					logged,
				)
				expect(s.model.saved).toBe("Got it on own")
				s.resolve(logged, Component.noop)
			}),
		))

	test("a mark on a lesson that isn't in the course does nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story("nope")
				s.send(LessonPageMessage.ClickedMark({ mark: "not-yet", label: "Not yet" })).expectNone()
				expect(s.model.saved).toBe("")
			}),
		))
})
