/**
 * What the grown-up sees and presses on the Skill map page, through the real view with Effect UI's
 * HtmlScene: elements found by role and accessible name, as a screen reader finds them. No DOM.
 */
import { describe, expect, test } from "bun:test"
import type { LevelId } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { ToggleGroup as KitToggleGroup, ToggleGroupEvents } from "effect/ui/kit"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { courseLevel, courseLevelIds } from "../../course/data"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { byUnit, skillChain, skillMapPath, strandsOf, STRAND_LABEL } from "../../parent/skillmap"
import { Attempts, Settings } from "../atoms"
import { lessonPath } from "../shared/Records"
import { SkillMapPage, SkillMapPageEvents } from "./SkillMapPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const scene = Effect.fnUntraced(function* (level: LevelId, strand: string) {
	const s = yield* HtmlScene.make(SkillMapPage, { level, strand })
	return s.shared(Settings, DEFAULT_SETTINGS).shared(Attempts, [])
})

const button = (name: string) => HtmlLocator.role("button", { name })
const levelName = (id: LevelId) => courseLevel(id)?.name ?? id.toUpperCase()

describe("Skill map page view (HtmlScene)", () => {
	test("the breadcrumb, the title and the level and area pickers", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1", "math")
				s.expect(HtmlLocator.role("navigation", { name: "Breadcrumb" }))
					.toExist()
					.expect(HtmlLocator.role("link", { name: "Progress" }))
					.toHaveAttribute("href", "#/progress")
					.expect(HtmlLocator.role("link", { name: "Standards" }))
					.toHaveAttribute("href", "#/standards")
					.expect(Locator.attr("aria-current", "page"))
					.toHaveText("Skill map")
					.expect(HtmlLocator.role("heading", { name: "Skill map", level: 1 }))
					.toExist()
					.expect(
						Locator.inside(
							HtmlLocator.role("group", { name: "Level" }),
							HtmlLocator.role("button"),
						),
					)
					.toHaveCount(courseLevelIds().length)
					.expect(button(levelName("k1")))
					.toHaveAttribute("aria-pressed", "true")
					.expect(
						Locator.inside(HtmlLocator.role("group", { name: "Area" }), HtmlLocator.role("button")),
					)
					.toHaveCount(strandsOf("k1").length)
					.expect(button(STRAND_LABEL.math))
					.toHaveAttribute("aria-pressed", "true")
					.expect(button(STRAND_LABEL.literacy))
					.toHaveAttribute("aria-pressed", "false")
			}),
		))

	test("a new family: where your child is, ready next and the chain by unit", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1", "math")
				const chain = skillChain("k1", "math", new Map())
				const ready = chain.filter((n) => n.status === "ready")
				s.expect(HtmlLocator.role("region", { name: "Where your child is" }))
					.toHaveText(
						new RegExp(`0 secure, .* ${ready.length} ready next, .* of ${chain.length} lessons\\.`),
					)
					.expect(HtmlLocator.role("heading", { name: STRAND_LABEL.math, level: 2 }))
					.toExist()
					.expect(
						Locator.inside(
							HtmlLocator.role("region", { name: "Ready next" }),
							Locator.attr("data-status", "ready"),
						),
					)
					.toHaveCount(Math.min(ready.length, 5))
					.expect(HtmlLocator.role("heading", { name: "The chain, step by step", level: 2 }))
					.toExist()
					.expect(Locator.tag("details"))
					.toHaveCount(byUnit(chain).length)
					.expect(Locator.text("Builds on"))
					.toExist()
					.expect(Locator.text("Leads to"))
					.toExist()
				// The first lesson ready next links to its page, first thing in its row.
				const first = ready[0]!.lesson
				const firstLink = Locator.make("the first ready lesson's link", (root) =>
					Locator.all(
						root,
						Locator.inside(
							HtmlLocator.role("region", { name: "Ready next" }),
							Locator.attr("data-lesson", first.id),
						),
					)
						.flatMap((row) => Locator.all(row, HtmlLocator.role("link")))
						.slice(0, 1),
				)
				s.expect(firstLink)
					.toHaveAttribute("href", `#/${lessonPath(first.id)}`)
					.expect(firstLink)
					.toHaveText(first.title)
				expect(Locator.textOf(s.root)).not.toContain("—")
			}),
		))

	test("the level and area buttons ask for that map's address", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1", "math")
				// The pickers are uicontext's ToggleGroup, a headless kit child: a scene stands in for its
				// press with the event it emits, naming each group by its key.
				s.childEmit(KitToggleGroup, "level", ToggleGroupEvents.Toggled({ value: ["k2"] }))
					.expectNone()
					.emitted(SkillMapPageEvents.RequestedPage({ path: skillMapPath("k2", "math") }))
					.childEmit(KitToggleGroup, "area", ToggleGroupEvents.Toggled({ value: ["literacy"] }))
					.emitted(SkillMapPageEvents.RequestedPage({ path: skillMapPath("k1", "literacy") }))
					// Pressing the one that is on keeps the page as it is.
					.childEmit(KitToggleGroup, "area", ToggleGroupEvents.Toggled({ value: [] }))
					.expectNone()
				expect(s.current.emitted).toEqual([])
			}),
		))
})
