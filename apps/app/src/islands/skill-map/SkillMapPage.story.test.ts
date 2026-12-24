/**
 * The Skill map page's `update`, driven message by message with Effect UI's Story: no view, no DOM.
 * A level or area button asks the host for that map's address; the one that is on asks nothing.
 */
import { describe, expect, test } from "bun:test"
import type { LevelId } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { Story } from "effect/ui/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { skillMapPath, strandsOf } from "../../parent/skillmap"
import { Attempts, Settings } from "../atoms"
import { SkillMapPage, SkillMapPageEvents, SkillMapPageMessage } from "./SkillMapPage"

const story = Effect.fnUntraced(function* (level: LevelId, strand: string) {
	const s = yield* Story.make(SkillMapPage, { level, strand })
	return s.shared(Settings, DEFAULT_SETTINGS).shared(Attempts, [])
})

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("Skill map page update (Story)", () => {
	test("another level opens its map for the same area", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story("k1", "math")
				s.send(SkillMapPageMessage.ClickedLevel({ level: "k3" }))
					.expectNone()
					.emitted(SkillMapPageEvents.RequestedPage({ path: skillMapPath("k3", "math") }))
			}),
		))

	test("a level that doesn't teach the area opens its first area", () =>
		run(
			Effect.gen(function* () {
				// K1 has "Thinking like a computer" (world); K2 doesn't.
				expect(strandsOf("k1")).toContain("world")
				expect(strandsOf("k2")).not.toContain("world")
				const s = yield* story("k1", "world")
				s.send(SkillMapPageMessage.ClickedLevel({ level: "k2" })).emitted(
					SkillMapPageEvents.RequestedPage({ path: skillMapPath("k2", strandsOf("k2")[0]!) }),
				)
			}),
		))

	test("another area opens its map at the same level", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story("k2", "literacy")
				s.send(SkillMapPageMessage.ClickedStrand({ strand: "math" }))
					.expectNone()
					.emitted(SkillMapPageEvents.RequestedPage({ path: skillMapPath("k2", "math") }))
			}),
		))

	test("pressing the level or area that is on, or an unknown one, asks for nothing", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story("k2", "literacy")
				s.send(SkillMapPageMessage.ClickedLevel({ level: "k2" })).expectNone()
				s.send(SkillMapPageMessage.ClickedStrand({ strand: "literacy" })).expectNone()
				s.send(SkillMapPageMessage.ClickedLevel({ level: "nope" })).expectNone()
				s.send(SkillMapPageMessage.ClickedStrand({ strand: "nope" })).expectNone()
				expect(s.current.emitted).toEqual([])
			}),
		))

	test("opening and closing a unit card is kept in the Model", () =>
		run(
			Effect.gen(function* () {
				const s = yield* story("k1", "math")
				s.send(SkillMapPageMessage.ToggledFold({ key: "k1/math/k1-u01", open: false }))
				expect(s.model).toEqual({ folds: { "k1/math/k1-u01": false } })
			}),
		))
})
