/**
 * The Skill map page run for real on Effect UI's TestHost (a plain-object host, no DOM): a press on
 * a level or an area button, through the kit's real ToggleGroup, asks the host for that map.
 */
import { describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { TestHost } from "effect/ui/testing"
import { courseLevel } from "../../course/data"
import { skillMapPath, STRAND_LABEL } from "../../parent/skillmap"
import { SkillMapPage, SkillMapPageEvents } from "./SkillMapPage"

describe("Skill map page on TestHost (HtmlPlay)", () => {
	test("pressing another level or area asks for its map", async () => {
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(SkillMapPage, { level: "k1", strand: "math" })
				yield* play.click(HtmlLocator.role("button", { name: courseLevel("k3")?.name ?? "K3" }))
				yield* play.click(HtmlLocator.role("button", { name: STRAND_LABEL.literacy }))
				expect(play.root.emitted).toEqual([
					SkillMapPageEvents.RequestedPage({ path: skillMapPath("k3", "math") }),
					SkillMapPageEvents.RequestedPage({ path: skillMapPath("k1", "literacy") }),
				])
			}).pipe(
				Effect.provide(
					Layer.succeed(AtomRegistry.AtomRegistry, AtomRegistry.make()).pipe(
						Layer.provideMerge(TestHost.layer()),
					),
				),
				Effect.scoped,
			),
		)
	})
})
