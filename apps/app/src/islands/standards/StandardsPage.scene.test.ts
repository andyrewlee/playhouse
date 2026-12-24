/**
 * What the grown-up sees and presses on the Standards page, through the real view with Effect UI's
 * HtmlScene: elements found by role and accessible name, as a screen reader finds them. No DOM.
 */
import { describe, expect, test } from "bun:test"
import type { LevelId } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { ToggleGroup as KitToggleGroup, ToggleGroupEvents } from "effect/ui/kit"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { COURSE, courseLevel } from "../../course/data"
import { fillText } from "../../course/personalize"
import { parentAttempt, type Attempt } from "../../engine/mastery"
import { emptyProgress } from "../../engine/progress"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { isExtra } from "../../parent/extras"
import { masteryMap, planOrder } from "../../parent/plan"
import { byDomain, commonCoreRows, prekRows } from "../../parent/standards"
import { skillMapPath } from "../../parent/skillmap"
import { Attempts, ProgressNotes, SetLevel, Settings } from "../atoms"
import { lessonPath } from "../shared/Records"
import { StandardsPage, StandardsPageEvents } from "./StandardsPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const scene = Effect.fnUntraced(function* (level: LevelId, attempts: Attempt[] = []) {
	const s = yield* HtmlScene.make(StandardsPage, {})
	return s
		.shared(Settings, { ...DEFAULT_SETTINGS, current: { ...DEFAULT_SETTINGS.current, level } })
		.shared(Attempts, attempts)
		.shared(ProgressNotes, emptyProgress(level))
})

const levelName = (id: LevelId) => courseLevel(id)?.name ?? id.toUpperCase()
const sections = (s: { all: (l: Locator.Locator) => ReadonlyArray<Locator.Node> }) =>
	s.all(Locator.className("std-section"))

describe("Standards page view (HtmlScene)", () => {
	test("K1: the breadcrumb, the title, the level picker and the three sections", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1")
				s.expect(HtmlLocator.role("navigation", { name: "Breadcrumb" }))
					.toExist()
					.expect(HtmlLocator.role("link", { name: "Progress" }))
					.toHaveAttribute("href", "#/progress")
					.expect(Locator.attr("aria-current", "page"))
					.toHaveText("Standards")
					.expect(HtmlLocator.role("heading", { name: "Standards", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("group", { name: "Level" }))
					.toExist()
					.expect(HtmlLocator.role("button", { name: levelName("k1") }))
					.toHaveAttribute("aria-pressed", "true")
					.expect(HtmlLocator.role("button", { name: levelName("k3") }))
					.toHaveAttribute("aria-pressed", "false")
					.expect(HtmlLocator.role("link", { name: /^See the skill map/ }))
					.toHaveAttribute("href", `#/${skillMapPath("k1", "literacy")}`)
				for (const name of [
					"New York pre-K standards",
					"Common Core Kindergarten",
					"Thinking like a computer",
				])
					s.expect(HtmlLocator.role("region", { name })).toExist()
				expect(sections(s)).toHaveLength(3)
				s.expect(
					HtmlLocator.role("heading", { level: 2, name: "New York pre-K standards" }),
				).toExist()
				expect(Locator.textOf(s.root)).not.toContain("—")
			}),
		))

	test("a standard's row: its state, the lessons that teach it and Practise this", () => {
		// Yesterday, a counting lesson done on their own: PK.MATH.3 is emerging.
		const counting = planOrder("k1").find((l) => l.prek?.includes("PK.MATH.3"))!
		const attempts = [
			parentAttempt({
				skill: counting.id,
				standard: null,
				mark: "own",
				now: new Date(Date.now() - 86_400_000),
			}),
		]
		return run(
			Effect.gen(function* () {
				const s = yield* scene("k1", attempts)
				const practise = prekRows(
					planOrder("k1"),
					masteryMap(planOrder("k1"), attempts),
					"k1",
				).find((r) => r.code === "PK.MATH.3")!.practise!
				const row = Locator.attr("data-code", "PK.MATH.3")
				// Its domain's card starts closed, which hides the row from a screen reader: open it.
				const card = Locator.make("the card holding PK.MATH.3", (root) =>
					Locator.all(root, Locator.tag("details")).filter((d) => Locator.all(d, row).length > 0),
				)
				s.fire(card, "toggle", { open: true })
				s.expect(card)
					.toHaveCount(1)
					.expect(row)
					.toHaveText(/Emerging/)
					.expect(row)
					.toHaveText(/Taught in:/)
					.expect(
						Locator.inside(row, HtmlLocator.role("button", { name: /^Practise PK\.MATH\.3: / })),
					)
					.toHaveText("Practise this")
					.expect(
						Locator.inside(row, HtmlLocator.role("link", { name: fillText(practise.title, "") })),
					)
					.toHaveAttribute("href", `#/${lessonPath(practise.id)}`)
				s.expect(
					HtmlLocator.role("button", { name: /^Practise PK\.MATH\.3: / }),
				).toHaveAccessibleName(`Practise PK.MATH.3: ${fillText(practise.title, "")}`)
				s.click(Locator.inside(row, HtmlLocator.role("button")))
					.expectNone()
					.emitted(StandardsPageEvents.RequestedPage({ path: lessonPath(practise.id) }))
			}),
		)
	})

	test("a domain card opens and closes, and stays as the grown-up left it", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k3")
				const domain = byDomain(
					commonCoreRows(planOrder("k3"), new Map(), emptyProgress("k3"), "k3"),
				)[0]![0]
				const firstCard = Locator.make("the first domain card", (root) =>
					Locator.all(root, Locator.tag("details")).slice(0, 1),
				)
				s.expect(Locator.inside(firstCard, Locator.tag("summary"))).toHaveText(
					new RegExp(`^${domain}`),
				)
				// Closed, its standards are hidden from a screen reader; open, they are read out.
				const rows = Locator.inside(firstCard, HtmlLocator.role("listitem"))
				s.expect(rows)
					.toBeAbsent()
					.fire(firstCard, "toggle", { open: true })
					.expect(rows)
					.toExist()
					.fire(firstCard, "toggle", { open: false })
					.expect(rows)
					.toBeAbsent()
			}),
		))

	test("K3: Common Core, science and history as they are written, and computing; every standard not started", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k3")
				s.expect(HtmlLocator.role("region", { name: "New York pre-K standards" }))
					.toBeAbsent()
					.expect(Locator.attr("data-code", "K.CC.A.1"))
					.toHaveText(/Not started/)
				s.expect(HtmlLocator.role("region", { name: "Science" })).toExist()
				s.expect(Locator.attr("data-code", "K-PS2-1")).toHaveText(/Not started/)
			}),
		))

	test("K2's computing section lists its extras and links to every computing lesson", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k2")
				const section = HtmlLocator.role("region", { name: "Thinking like a computer" })
				s.expect(section).toHaveAttribute("id", "thinking-like-a-computer")
				for (const l of COURSE.units.get("k2-u09")!.lessons.filter((l) => isExtra(l)))
					s.expect(Locator.inside(section, Locator.attr("href", `#/${lessonPath(l.id)}`))).toExist()
				s.expect(Locator.inside(section, Locator.text("Extra: any time")))
					.toExist()
					.expect(
						Locator.inside(
							section,
							HtmlLocator.role("link", { name: /^Find every "Thinking like a computer" lesson/ }),
						),
					)
					.toHaveAttribute("href", /^#\/search\?q=/)
			}),
		))

	test("a level button asks to change the level", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1")
				// The level buttons are uicontext's ToggleGroup, a headless kit child: a scene stands in
				// for its press with the event it emits (the press itself is in the Play test).
				s.childEmit(KitToggleGroup, ToggleGroupEvents.Toggled({ value: ["k3"] })).expectExact(
					SetLevel.set("k3"),
				)
				s.resolve(SetLevel.set("k3"), Component.noop)
				// Pressing the level that is already on keeps it.
				s.childEmit(KitToggleGroup, ToggleGroupEvents.Toggled({ value: [] })).expectExact(
					SetLevel.set("k1"),
				)
				s.resolve(SetLevel.set("k1"), Component.noop)
			}),
		))
})
