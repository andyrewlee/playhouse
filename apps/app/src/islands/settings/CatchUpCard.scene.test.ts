import { describe, test } from "bun:test"
import type { LevelId } from "@playhouse/curriculum"
import { Effect } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { withCatchUp, withSubject } from "../../state/setup"
import { Attempts, Log, Played, Settings } from "../atoms"
import { CatchUpCard } from "./CatchUpCard"

const at = (level: LevelId) => ({
	...DEFAULT_SETTINGS,
	current: { ...DEFAULT_SETTINGS.current, level },
})
const scene = Effect.fnUntraced(function* (settings: typeof DEFAULT_SETTINGS) {
	const s = yield* HtmlScene.make(CatchUpCard, { today: "2027-01-04" })
	return s.shared(Settings, settings).shared(Attempts, []).shared(Played, {}).shared(Log, [])
})
const says = (words: string) => Locator.text(words, { exact: false })
const math = HtmlLocator.role("checkbox", { name: "Math: only what Grade 6 is built on" })

describe("Catching up, in Settings", () => {
	test("is offered below the child's grade, and says when it gets there", () =>
		Effect.runPromise(
			Effect.scoped(
				Effect.gen(function* () {
					;(yield* scene(at("k3"))).expect(says("Catching up")).toBeAbsent()
					const own = yield* scene(at("g6"))
					own.expect(says("no shame")).toExist().expect(math).toBeAbsent()
					const behind = withSubject(at("g6"), "math", "g4")
					const s = yield* scene(behind)
					const words = HtmlLocator.label("Word lessons from a lower grade")
					const picked = Settings.set(withCatchUp(behind, { reading: "g2" }))
					s.expect(math)
						.toExist()
						.expect(says("Reaches Grade 6 math about"))
						.toBeAbsent()
						.change(words, "g2")
						.expectExact(picked)
						.resolve(picked, Component.noop)
					;(yield* scene(withCatchUp(behind, { math: true, reading: "g2" })))
						.expect(says("Reaches Grade 6 math about"))
						.toExist()
						.expect(words)
						.toHaveValue("g2")
				}),
			),
		))
})
