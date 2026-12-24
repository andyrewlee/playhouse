/**
 * The skill map page: each strand's chain over the real course, what is ready next from the
 * progress on this device, and the links between lessons ("Builds on" and "Leads to").
 */
import { describe, expect, test } from "bun:test"
import { COURSE } from "./course/data"
import { parentAttempt, type Attempt, type MasteryState } from "./engine/mastery"
import { planOrder } from "./parent/plan"
import {
	buildsOn,
	byUnit,
	countStatus,
	leadsTo,
	lessonsToRate,
	prerequisiteMet,
	skillChain,
	skillMapPath,
	skillStatus,
	strandsOf,
} from "./parent/skillmap"
import type { LevelId } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { Locator } from "effect/ui/testing"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { LessonPage } from "./islands/course/LessonPage"
import { renderPage } from "./islands/testing"
import { SkillMapPage } from "./islands/skill-map/SkillMapPage"
import { StandardsPage } from "./islands/standards/StandardsPage"
import { Attempts, ProgressNotes, Settings } from "./islands/atoms"
import { DEFAULT_SETTINGS } from "./engine/settings"
import { emptyProgress } from "./engine/progress"

const lesson = (id: string) => COURSE.lessons.get(id)!
const states = (pairs: [string, MasteryState][]) => new Map<string, MasteryState>(pairs)

describe("the skill map logic", () => {
	test("every level teaches literacy and math, and every lesson but the first few builds on another", () => {
		for (const level of ["k1", "k2", "k3"] as const) {
			expect(strandsOf(level)).toContain("literacy")
			expect(strandsOf(level)).toContain("math")
		}
		const bare = [...COURSE.lessons.values()].filter((l) => buildsOn(l).length === 0)
		expect(bare.length).toBeGreaterThan(0)
		expect(bare.every((l) => l.unitId === "k1-u01")).toBe(true)
	})

	test("leads to is the reverse of builds on", () => {
		const m2 = lesson("k1-u01-m2")
		expect(buildsOn(m2).map((l) => l.id)).toContain("k1-u01-m1")
		expect(leadsTo("k1-u01-m1").map((l) => l.id)).toContain("k1-u01-m2")
		for (const next of leadsTo("k3-f03-l01")) expect(next.prerequisites).toContain("k3-f03-l01")
	})

	test("a lesson's status: secure, review and on the way from its own mastery", () => {
		const l = lesson("k3-m01-l03")
		expect(skillStatus(l, states([[l.id, "secure"]]))).toBe("secure")
		expect(skillStatus(l, states([[l.id, "slipping"]]))).toBe("review")
		expect(skillStatus(l, states([[l.id, "emerging"]]))).toBe("on-the-way")
		expect(skillStatus(l, states([[l.id, "developing"]]))).toBe("on-the-way")
	})

	test("ready next once everything it builds on is going well; earlier levels count unless worked on", () => {
		const l = lesson("k3-m01-l03")
		const same = buildsOn(l).filter((p) => p.level === l.level)
		const earlier = buildsOn(l).filter((p) => p.level !== l.level)
		expect(same.length).toBeGreaterThan(0)
		expect(earlier.length).toBeGreaterThan(0)
		expect(skillStatus(l, states([]))).toBe("to-come")
		const going = states(same.map((p) => [p.id, "developing"]))
		expect(skillStatus(l, going)).toBe("ready")
		expect(prerequisiteMet(earlier[0]!, l, states([]))).toBe(true)
		expect(prerequisiteMet(earlier[0]!, l, states([[earlier[0]!.id, "emerging"]]))).toBe(false)
		going.set(earlier[0]!.id, "emerging")
		expect(skillStatus(l, going)).toBe("to-come")
	})

	test("a new family sees the very first lessons as ready next and nothing secure", () => {
		const chain = skillChain("k1", "math", new Map())
		const counts = countStatus(chain)
		expect(counts.secure).toBe(0)
		expect(counts.ready).toBeGreaterThan(0)
		expect(chain.filter((n) => n.status === "ready").every((n) => n.buildsOn.length === 0)).toBe(
			true,
		)
		expect(chain.map((n) => n.lesson.id)).toEqual(
			planOrder("k1")
				.filter((l) => l.strand === "math")
				.map((l) => l.id),
		)
		expect(byUnit(chain).reduce((n, g) => n + g.nodes.length, 0)).toBe(chain.length)
	})

	test("the lessons to rate include what the chain builds on from earlier levels", () => {
		const ids = new Set(lessonsToRate("k2", "literacy").map((l) => l.id))
		expect([...ids].some((id) => id.startsWith("k1-"))).toBe(true)
	})
})

// The two pages are Effect UI pages now (islands/), driven through their real views with HtmlScene.
const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const skillMap = Effect.fnUntraced(function* (
	level: LevelId,
	strand: string,
	attempts: Attempt[] = [],
) {
	const s = yield* HtmlScene.make(SkillMapPage, { level, strand })
	return s.shared(Settings, DEFAULT_SETTINGS).shared(Attempts, attempts)
})

/** The page's text, with one space between elements, as the server renderer writes it. */
const textOf = (node: Locator.Node) => Locator.textOf(node).replace(/\s+/g, " ")

describe("the skill map page", () => {
	test("shows the strand, the ready-next list and the chain with builds on and leads to", () =>
		run(
			Effect.gen(function* () {
				const s = yield* skillMap("k1", "math")
				s.expect(HtmlLocator.role("heading", { name: "Skill map", level: 1 }))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "Ready next" }))
					.toExist()
					.expect(HtmlLocator.role("heading", { name: "The chain, step by step" }))
					.toExist()
					.expect(Locator.text("Builds on"))
					.toExist()
					.expect(Locator.text("Leads to"))
					.toExist()
					.expect(HtmlLocator.role("group", { name: "Area" }))
					.toExist()
				expect(textOf(s.root)).not.toContain("—")
			}),
		))

	test("progress on this device moves a lesson to secure or on the way", () => {
		const first = "k1-u01-m1"
		const attempts = [0, 3, 7].map((d) =>
			parentAttempt({
				skill: first,
				standard: null,
				mark: "own",
				now: new Date(Date.now() - d * 86_400_000),
			}),
		)
		return run(
			Effect.gen(function* () {
				const s = yield* skillMap("k1", "math", attempts)
				s.expect(Locator.attr("data-lesson", first)).toHaveAttribute(
					"data-status",
					/^(secure|on-the-way)$/,
				)
			}),
		)
	})

	test("a strand the level doesn't teach falls back to its first strand", () =>
		run(
			Effect.gen(function* () {
				const s = yield* skillMap("k2", "motor")
				s.expect(
					HtmlLocator.role("heading", { name: "Letters, reading and writing", level: 2 }),
				).toExist()
			}),
		))

	test("the lesson page and the standards page link to the skill map", () =>
		run(
			Effect.gen(function* () {
				const l = lesson("k3-f03-l01")
				const page = yield* Effect.promise(() =>
					renderPage(LessonPage, { id: l.id, today: "2026-12-16" }),
				)
				expect(page).toContain("Builds on")
				expect(page).toContain("Leads to")
				expect(page).toContain(`#/${skillMapPath("k3", "literacy")}`)
				const std = yield* HtmlScene.make(StandardsPage, {})
				std
					.shared(Settings, {
						...DEFAULT_SETTINGS,
						current: { ...DEFAULT_SETTINGS.current, level: "k2" },
					})
					.shared(Attempts, [])
					.shared(ProgressNotes, emptyProgress("k2"))
					.expect(HtmlLocator.role("link", { name: /^See the skill map/ }))
					.toHaveAttribute("href", `#/${skillMapPath("k2", "literacy")}`)
			}),
		))
})
