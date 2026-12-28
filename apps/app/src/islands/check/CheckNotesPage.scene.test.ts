/**
 * What the grown-up sees and presses on a level's check notes page (`#/progress/<level>`), through the
 * real view with Effect UI's HtmlScene: elements found by role and accessible name. No DOM.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { findLevel } from "../../data"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { emptyProgress, recordCheck } from "../../engine/progress"
import { ExportProgress } from "../progress/ProgressPage"
import { ClearProgress, ProgressNotes, Settings } from "../atoms"
import { CheckNotesPageNoDeps, skillMilestones } from "./CheckNotesPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string) => HtmlLocator.role("button", { name })

describe("Check notes page view (HtmlScene)", () => {
	test("nothing checked yet: the empty note and the save card", () =>
		run(
			Effect.gen(function* () {
				const s = (yield* HtmlScene.make(CheckNotesPageNoDeps, { level: "k1" }))
					.shared(Settings, DEFAULT_SETTINGS)
					.shared(ProgressNotes, emptyProgress("k1"))
				s.expect(HtmlLocator.role("heading", { name: "Pre-K 3 progress", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "Standards seen" }))
					.toExist()
					.expect(Locator.text("Nothing checked yet."))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "Milestones" }))
					.toBeAbsent()
					.click(button("Export progress (JSON)"))
					.expectExact(ExportProgress)
					.resolve(ExportProgress, Component.noop)
			}),
		))

	test("a saved answer shows its standards and milestone; clearing asks first", () =>
		run(
			Effect.gen(function* () {
				const unit = findLevel("k2")!.units[0]!
				const item = unit.weeks[0]!.checks[0]!
				const progress = recordCheck(
					emptyProgress("k2"),
					{ level: "k2", unit: unit.number, week: 1 },
					item,
					"got-it",
				)
				const s = (yield* HtmlScene.make(CheckNotesPageNoDeps, { level: "k2" }))
					.shared(Settings, DEFAULT_SETTINGS)
					.shared(ProgressNotes, progress)
				s.expect(HtmlLocator.role("heading", { name: "Milestones" }))
					.toExist()
					.expect(Locator.text(item.standards[0]!))
					.toExist()
					.expect(Locator.text("Got it"))
					.toExist()
					.click(button("Clear check notes"))
					.expect(button("Clear check notes"))
					.toBeAbsent()
					.click(button("Keep it"))
					.expect(button("Yes, clear notes for all levels"))
					.toBeAbsent()
					.click(button("Clear check notes"))
					.click(button("Yes, clear notes for all levels"))
					.expectExact(ClearProgress.set("k2"))
					.resolve(ClearProgress.set("k2"), Component.noop)
			}),
		))

	test("a grade's scoring rule isn't listed as a milestone, and a check missed later counts as missed", () =>
		run(
			Effect.gen(function* () {
				const secure = (c: { milestone?: string }) => c.milestone?.startsWith("Secure") === true
				const unit = findLevel("g3")!.units.find((u) => u.assessment.filter(secure).length > 1)!
				const [first, second] = unit.assessment.filter(secure)
				const place = { level: "g3", unit: unit.number, week: 0 } as const
				const progress = recordCheck(
					recordCheck(emptyProgress("g3"), place, first!, "got-it"),
					place,
					second!,
					"not-yet",
				)
				const s = (yield* HtmlScene.make(CheckNotesPageNoDeps, { level: "g3" }))
					.shared(Settings, DEFAULT_SETTINGS)
					.shared(ProgressNotes, progress)
				s.expect(HtmlLocator.role("heading", { name: "What to practice next" }))
					.toExist()
					.expect(
						HtmlLocator.role("link", {
							name:
								"Unit " + unit.number + " check · item " + (unit.assessment.indexOf(second!) + 1),
						}),
					)
					.toHaveAttribute("href", "#/check/g3/" + unit.number + "?at=question-" + second!.id)
					.expect(HtmlLocator.role("heading", { name: "Milestones" }))
					.toBeAbsent()
					.expect(Locator.text("1 of 2 checks you marked say Got it."))
					.toExist()
			}),
		))

	test("milestones are skills: every Pre-K one stays, and in Grade 3 the scoring rules go", () => {
		const first = findLevel("k2")!.units[0]!.weeks[0]!.checks[0]!
		expect(skillMilestones(findLevel("k2")!).has(first.milestone!)).toBe(true)
		const g3 = [...skillMilestones(findLevel("g3")!)]
		expect(g3.length).toBeGreaterThan(50)
		expect(g3.filter((m) => /^secure|checks right on one day/i.test(m))).toEqual([])
	})
})
