import { expect, test } from "bun:test"
import { Effect } from "effect"
import { Component } from "effect/ui"
import { Locator } from "effect/ui/testing"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { setupOf, withSetup, withSubject } from "../../state/setup"
import { Attempts, Log, Played, Settings } from "../atoms"
import { NextMath } from "./NextMath"

const today = "2027-01-04"
const ahead = withSetup(DEFAULT_SETTINGS, {
	level: "k2",
	strands: { math: "g1-m01-l01", phonics: "k2-u01-l01" },
	placedOn: today,
})
const placedBefore = { ...ahead, setup: { ...setupOf(ahead), subjects: {} } }

test("one press adds the next math, and nobody else is asked", () =>
	Effect.runPromise(
		Effect.scoped(
			Effect.gen(function* () {
				const add = HtmlLocator.role("button", { name: "Add Grade 1 math" })
				const scene = Effect.fnUntraced(function* (settings: typeof ahead) {
					const s = yield* HtmlScene.make(NextMath, { today })
					return s
						.shared(Settings, settings)
						.shared(Attempts, [])
						.shared(Played, {})
						.shared(Log, [])
				})
				const s = yield* scene(placedBefore)
				const added = withSubject(placedBefore, "math", "g1")
				// placed past Kindergarten: the line says so, so the grade it offers makes sense
				expect(Locator.textOf(s.root)).toContain("Your child knows Kindergarten's math.")
				s.click(add)
				expect(s.pending[0]?.command.args).toMatchObject({
					value: { setup: { subjects: { math: "g1" } } },
				})
				s.resolve(Settings.set(added), Component.noop).shared(Settings, added)
				expect(Locator.textOf(s.root)).toContain("Grade 1 math is on Today now.")
				for (const settings of [ahead, DEFAULT_SETTINGS])
					(yield* scene(settings)).expect(add).toBeAbsent()
			}),
		),
	))
