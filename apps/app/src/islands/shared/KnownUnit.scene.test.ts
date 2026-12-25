import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { withCatchUp, withSubject } from "../../state/setup"
import { Attempts, Log, Played, Settings, ToggleLog } from "../atoms"
import { KnownUnit } from "./KnownUnit"

const today = "2027-01-04"
const ready = withSubject(
	{ ...DEFAULT_SETTINGS, current: { ...DEFAULT_SETTINGS.current, level: "g6" } },
	"math",
	"g4",
)
const scene = Effect.fnUntraced(function* (
	settings: typeof ready,
	done: readonly string[] = [],
	minutes = 1,
	track?: string,
) {
	const s = yield* HtmlScene.make(KnownUnit, { today, track })
	return s
		.shared(Settings, settings)
		.shared(Attempts, [])
		.shared(Played, {})
		.shared(
			Log,
			done.map((key) => ({ day: today, key, minutes })),
		)
})
const past = HtmlLocator.role("button", { name: "Go past this unit" })

describe("a unit the child may know already", () => {
	test("its check is ticked for today, and nothing is asked of other families or once it has begun", () =>
		Effect.runPromise(
			Effect.scoped(
				Effect.gen(function* () {
					const on = withCatchUp(ready, { math: true })
					const s = yield* scene(on)
					s.expect(HtmlLocator.role("link", { name: "Give its check first" }))
						.toHaveAttribute("href", "#/unit/g4-m01?at=checks")
						.click(past)
					expect(s.pending[0]?.command.args).toMatchObject({
						value: { day: today, key: "g4-m01:check" },
					})
					s.resolve(ToggleLog.set({ day: today, key: "g4-m01:check", minutes: 0 }), Component.noop)
					// Undo is for a unit gone past today, not for a check that was done and ticked.
					const undo = HtmlLocator.role("button", { name: /^Undo going past/ })
					;(yield* scene(on, ["g4-m01:check"], 0))
						.click(undo)
						.resolve(ToggleLog.set({ day: today, key: "g4-m01:check", minutes: 0 }), Component.noop)
					;(yield* scene(on, ["g4-m01:check"], 45)).expect(undo).toBeAbsent()
					// The year shows it with its own subject only.
					;(yield* scene(on, [], 0, "math")).expect(past).toExist()
					;(yield* scene(on, [], 0, "english")).expect(past).toBeAbsent()
					;(yield* scene(ready)).expect(past).toBeAbsent()
					;(yield* scene(on, ["g4-m01-l01:1"])).expect(past).toBeAbsent()
				}),
			),
		))
})
