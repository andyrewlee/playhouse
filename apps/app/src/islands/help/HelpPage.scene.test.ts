/**
 * What the grown-up reads and presses on the Help page, through the real view with Effect UI's
 * HtmlScene: headings and links found by role and accessible name, as a screen reader finds them.
 */
import { describe, expect, test } from "bun:test"
import type { LevelId } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { HtmlCommand } from "effect/ui/html"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { courseLevel } from "../../course/data"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Settings } from "../atoms"
import { HELP_SECTIONS, HelpPage } from "./HelpPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

const scene = Effect.fnUntraced(function* (level: LevelId) {
	const s = yield* HtmlScene.make(HelpPage, {})
	return s.shared(Settings, {
		...DEFAULT_SETTINGS,
		current: { ...DEFAULT_SETTINGS.current, level },
	})
})

const link = (name: string | RegExp) => HtmlLocator.role("link", { name })

describe("Help page view (HtmlScene)", () => {
	test("the title, every section in order and a link to each", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1")
				s.expect(HtmlLocator.role("heading", { name: "How to teach", level: 1 })).toExist()
				expect(s.all(HtmlLocator.role("heading", { level: 2 })).map(Locator.textOf)).toEqual(
					HELP_SECTIONS.map(([, title]) => title),
				)
				const toc = HtmlLocator.role("navigation", { name: "On this page" })
				s.expect(Locator.inside(toc, HtmlLocator.role("link"))).toHaveCount(HELP_SECTIONS.length)
				for (const [id, title] of HELP_SECTIONS)
					s.expect(Locator.inside(toc, link(title)))
						.toHaveAttribute("href", `#help-${id}`)
						.expect(HtmlLocator.role("region", { name: title }))
						.toHaveAttribute("id", `help-${id}`)
			}),
		))

	test("the links to other pages keep their hash addresses", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1")
				for (const [name, href] of [
					["Today", "#/today"],
					["Where should we start?", "#/setup"],
					["Standards page", "#/standards"],
					["School records", "#/records"],
					["Compare with public school", "#/compare"],
					["Progress", "#/progress"],
				] as const)
					s.expect(link(name)).toHaveAttribute("href", href)
			}),
		))

	test("the printables for the family's level", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k2")
				const k2 = courseLevel("k2")!
				s.expect(HtmlLocator.role("heading", { name: `${k2.name} units`, level: 3 }))
					.toExist()
					.expect(Locator.inside(Locator.className("printable-units"), HtmlLocator.role("link")))
					.toHaveCount(k2.units.length)
					.expect(link(`Unit 1: ${k2.units[0]!.title}`))
					.toHaveAttribute("href", `#/unit/${encodeURIComponent(k2.units[0]!.id)}`)
				expect(Locator.textOf(s.root)).not.toContain("—")
			}),
		))

	test("a link in On this page stays on the page: it scrolls and focuses, the hash is untouched", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k1")
				s.click(link("Screen time"))
					.expectDefaultPrevented()
					.expectExact(HtmlCommand.ScrollIntoView, HtmlCommand.Focus)
					.resolve(HtmlCommand.ScrollIntoView, { found: true })
					.resolve(HtmlCommand.Focus, { found: true })
					// The heading takes focus from a script only: Tab never stops on it.
					.expect(HtmlLocator.role("heading", { name: "Screen time", level: 2 }))
					.toHaveAttribute("tabindex", "-1")
			}),
		))
})
