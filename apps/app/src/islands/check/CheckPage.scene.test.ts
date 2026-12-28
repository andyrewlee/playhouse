/**
 * What the grown-up sees and presses on a check page (a week's, a unit's or a level's readiness
 * check), through the real view with Effect UI's HtmlScene: elements found by role and accessible
 * name. The saved check notes are given straight to the scene. No DOM.
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { ToggleGroup as KitToggleGroup, ToggleGroupEvents } from "effect/ui/kit"
import { Locator } from "effect/ui/testing"
import { courseLevel } from "../../course/data"
import { findLevel } from "../../data"
import { emptyProgress, recordCheck, type Progress } from "../../engine/progress"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { checkDays } from "../../parent/checkDays"
import { levelTracks, stepPath } from "../../parent/year"
import { ProgressNotes, RecordCheck, Settings } from "../atoms"
import { CheckPage, CheckPageEvents } from "./CheckPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const level = findLevel("k1")!
const unit = level.units[0]!
const week = unit.weeks[0]!
const place = { level: "k1" as const, unit: unit.number, week: week.inUnit }
const [first, second] = week.checks

const scene = Effect.fnUntraced(function* (
	props: { unit: number | null; week: number | null },
	progress: Progress = emptyProgress("k1"),
) {
	const s = yield* HtmlScene.make(CheckPage, { level: "k1", ...props })
	s.shared(Settings, { ...DEFAULT_SETTINGS, name: "Maya" })
	return s.shared(ProgressNotes, progress)
})

describe("Check page view (HtmlScene)", () => {
	test("a year-end check shows a day at a time, in the guide's numbers, with the next day open", () =>
		run(
			Effect.gen(function* () {
				const s = yield* HtmlScene.make(CheckPage, { level: "g3", unit: null, week: null })
				s.shared(Settings, DEFAULT_SETTINGS)
				s.shared(ProgressNotes, emptyProgress("g3"))
				const text = Locator.textOf(s.root)
				expect(text).toContain("Math day 1: ")
				expect(text).toContain("Independent · 10 of 10 unmarked")
				expect(text).toContain("Together · ")
				expect(text).not.toContain("All marked")
				expect(text).toContain("English day 4: ")
				expect(text).toContain("Item 20")
				expect(text).toContain("What you need, and anything to read or copy out")
			}),
		))

	test("a link from progress opens the right question even when all sittings are marked", () =>
		run(
			Effect.gen(function* () {
				const level = findLevel("g8")!
				const progress = emptyProgress(level.id)
				for (const item of level.readiness) progress.checks["g8/0/0/" + item.id] = "got-it"
				progress.checks["g8/0/0/g8-ready-177"] = "emerging"
				progress.checks["g8/0/0/g8-ready-178"] = "not-yet"
				const s = yield* HtmlScene.make(CheckPage, {
					level: "g8",
					unit: null,
					week: null,
					at: "question-g8-ready-177",
				})
				s.shared(Settings, DEFAULT_SETTINGS).shared(ProgressNotes, progress)
				const opened = Locator.all(s.root, Locator.tag("details")).filter(
					(d) => d.attrs?.open === "",
				)
				expect(opened).toHaveLength(1)
				expect(Locator.textOf(opened[0]!)).toContain("English day 4")
				expect(Locator.textOf(opened[0]!)).toContain("Independent work")
				expect(Locator.textOf(opened[0]!)).toContain(
					"Independent · All marked · Not yet 1 · Getting there 1 · Got it 8",
				)
				s.expect(Locator.text("Practice together: ")).toHaveCount(1)
			}),
		))
	test("a scheduled English or history sitting opens ahead of unfinished math", () =>
		run(
			Effect.gen(function* () {
				for (const [track, session, title] of [
					["english", 2, "English day 2"],
					["world", 2, "History day"],
				] as const) {
					const step = levelTracks("g3")
						.find((t) => t.id === track)!
						.steps.find((s) => s.ready && s.session === session)!
					const path = stepPath(step)
					expect(path).toBe(`check/g3/ready/${track}/2`)
					const s = yield* HtmlScene.make(CheckPage, {
						level: "g3",
						unit: null,
						week: null,
						sitting: path.split("/").slice(3).join("/"),
					})
					s.shared(Settings, DEFAULT_SETTINGS).shared(ProgressNotes, emptyProgress("g3"))
					const opened = Locator.all(s.root, Locator.tag("details")).filter(
						(d) => d.attrs?.open === "",
					)
					expect(opened).toHaveLength(1)
					expect(Locator.textOf(opened[0]!)).toContain(title)
					s.expect(HtmlLocator.role("link", { name: "All lessons" }))
						.toHaveAttribute("href", "#/library")
						.click(button("Back"))
						.emitted(CheckPageEvents.RequestedPage({ path: "" }))
				}
			}),
		))
	test("middle school scheduled checks return to Today and practice checks stay in practice", () =>
		run(
			Effect.gen(function* () {
				for (const level of ["g6", "g7", "g8"] as const) {
					for (const sitting of [
						"math/1",
						"english/1",
						"world/1",
						"world/2",
						undefined,
						"math/9",
					]) {
						const s = yield* HtmlScene.make(CheckPage, {
							level,
							unit: null,
							week: null,
							...(sitting ? { sitting } : {}),
						})
						s.shared(Settings, DEFAULT_SETTINGS).shared(ProgressNotes, emptyProgress(level))
						const path = sitting && sitting !== "math/9" ? "" : `practice/level/${level}`
						s.click(button("Back")).emitted(CheckPageEvents.RequestedPage({ path }))
					}
				}
			}),
		))
	test("marking the last item of a day keeps the day open, with what to do next", () =>
		run(
			Effect.gen(function* () {
				const course = courseLevel("g3")!
				const items = findLevel("g3")!.readiness
				const [day] = checkDays(course.guide, items)
				const at = { level: "g3" as const, unit: 0, week: 0 }
				const before = day!.items
					.slice(0, -1)
					.reduce((kept, item) => recordCheck(kept, at, item, "got-it"), emptyProgress("g3"))
				const s = yield* HtmlScene.make(CheckPage, { level: "g3", unit: null, week: null })
				s.shared(Settings, DEFAULT_SETTINGS)
				const last = day!.items.at(-1)!
				const first = () => Locator.all(s.root, Locator.tag("details"))[0]?.attrs?.open
				s.shared(ProgressNotes, before)
				expect(first()).toBe("")
				const mark = RecordCheck.set({ place: at, item: last, status: "not-yet" })
				s.childEmit(KitToggleGroup, last.id, ToggleGroupEvents.Toggled({ value: ["not-yet"] }))
				s.resolve(mark, Component.noop)
				s.shared(ProgressNotes, recordCheck(before, at, last, "not-yet"))
				expect(first()).toBe("")
				s.expect(Locator.text("Next: ")).toHaveCount(1)
			}),
		))

	test("a question is named as it is read, with the child's name and lessons by title", () =>
		run(
			Effect.gen(function* () {
				const name = yield* scene({ unit: null, week: null })
				name
					.expect(
						HtmlLocator.role("group", { name: /Say Maya’s name, then ask: .How many train cars/ }),
					)
					.toExist()
				expect(Locator.textOf(name.root)).not.toContain("{{")
				name.shared(Settings, { ...DEFAULT_SETTINGS, name: "" })
				name
					.expect(
						HtmlLocator.role("group", {
							name: /Say your child’s name, then ask: .How many train cars/,
						}),
					)
					.toExist()
				name.expect(HtmlLocator.role("group", { name: /Which one says your name/ })).toExist()
				const of = findLevel("g2")!.units.find((u) =>
					u.assessment.some((c) => /g2-l02-l05/.test(c.prompt)),
				)!
				const s = yield* HtmlScene.make(CheckPage, { level: "g2", unit: of.number, week: null })
				s.shared(Settings, DEFAULT_SETTINGS).shared(ProgressNotes, emptyProgress("g2"))
				const labels = Locator.all(s.root, HtmlLocator.role("group")).map((g) =>
					String(g.attrs?.["aria-label"]),
				)
				expect(labels.length).toBeGreaterThan(5)
				expect(labels.filter((l) => /g2-[a-z]\d\d|\]\(/.test(l))).toEqual([])
			}),
		))

	test("Today's unit check opens where its answers are marked, and goes back to the unit", () =>
		run(
			Effect.gen(function* () {
				const step = levelTracks("g4")
					.flatMap((t) => t.steps)
					.find((s) => !s.lessonId && !s.ready)!
				const [, at, number] = stepPath(step).split("/")
				expect(stepPath(step)).toBe(`check/${at}/${number}`)
				const of = courseLevel("g4")!.units.find((u) => u.number === Number(number))!
				expect(of.id).toBe(step.unitId)
				const s = yield* HtmlScene.make(CheckPage, { level: "g4", unit: of.number, week: null })
				s.shared(Settings, DEFAULT_SETTINGS).shared(ProgressNotes, emptyProgress("g4"))
				expect(Locator.all(s.root, button("Not yet"))).toHaveLength(of.checks.length)
				expect(Locator.textOf(s.root)).toContain("Ask each question as it is written")
				s.expect(HtmlLocator.role("link", { name: "All lessons" }))
					.toHaveAttribute("href", "#/library")
					.click(button("Back"))
					.emitted(CheckPageEvents.RequestedPage({ path: `unit/${of.id}` }))
			}),
		))

	test("a week's check: a guide and an answer group per item, with the saved answer pressed", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(
					{ unit: unit.number, week: week.inUnit },
					recordCheck(emptyProgress("k1"), place, first!, "not-yet"),
				)
				s.expect(
					HtmlLocator.role("heading", {
						name: `Week ${week.inUnit} check: Unit ${unit.number}`,
						level: 1,
					}),
				)
					.toExist()
					.expect(HtmlLocator.role("group", { name: `Result for: ${first!.prompt}` }))
					.toExist()
					.expect(HtmlLocator.role("group", { name: `Result for: ${second!.prompt}` }))
					.toExist()
					.expect(
						Locator.inside(
							HtmlLocator.role("group", { name: `Result for: ${first!.prompt}` }),
							button("Not yet"),
						),
					)
					.toHaveAttribute("aria-pressed", "true")
					.expect(
						Locator.inside(
							HtmlLocator.role("group", { name: `Result for: ${second!.prompt}` }),
							button("Not yet"),
						),
					)
					.toHaveAttribute("aria-pressed", "false")
					.expect(Locator.text("Next: "))
					.toHaveCount(1)
					.click(button("Back"))
					.emitted(
						CheckPageEvents.RequestedPage({
							path: `practice/level/k1/unit/${unit.number}/week/${week.inUnit}`,
						}),
					)
					.click(button("See progress"))
					.emitted(CheckPageEvents.RequestedPage({ path: "progress/k1" }))
			}),
		))

	test("an answer saves through the shared check notes; pressing the one that is on keeps it", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene(
					{ unit: unit.number, week: week.inUnit },
					recordCheck(emptyProgress("k1"), place, first!, "emerging"),
				)
				// The answers are uicontext's ToggleGroup, a headless kit child: a scene stands in for its
				// press with the event it emits.
				const got = RecordCheck.set({ place, item: first!, status: "got-it" })
				s.childEmit(
					KitToggleGroup,
					first!.id,
					ToggleGroupEvents.Toggled({ value: ["got-it"] }),
				).expectExact(got)
				s.resolve(got, Component.noop)
				const kept = RecordCheck.set({ place, item: first!, status: "emerging" })
				s.childEmit(
					KitToggleGroup,
					first!.id,
					ToggleGroupEvents.Toggled({ value: [] }),
				).expectExact(kept)
				s.resolve(kept, Component.noop)
			}),
		))

	test("a unit's check and the level's readiness check", () =>
		run(
			Effect.gen(function* () {
				const u = yield* scene({ unit: unit.number, week: null })
				u.expect(
					HtmlLocator.role("heading", {
						name: `Unit ${unit.number} check: ${unit.title}`,
						level: 1,
					}),
				).toExist()
				const l = yield* scene({ unit: null, week: null })
				l.expect(HtmlLocator.role("heading", { name: "Pre-K 3: the year-end check", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("group", { name: `Result for: ${level.readiness[0]!.prompt}` }))
					.toExist()
					.click(button("Back"))
					.emitted(CheckPageEvents.RequestedPage({ path: "practice/level/k1" }))
			}),
		))

	test("a place that isn't there shows the not-found page", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene({ unit: 99, week: null })
				s.expect(HtmlLocator.role("heading", { name: "Page not found" }))
					.toExist()
					.click(button("Go to Today"))
					.emitted(CheckPageEvents.RequestedPage({ path: "" }))
			}),
		))
})
