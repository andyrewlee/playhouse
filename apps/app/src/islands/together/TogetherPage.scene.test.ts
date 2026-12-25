import { describe, expect, test } from "bun:test"
import type { Book, Idea, Together } from "@playhouse/curriculum"
import { Effect, type Scope } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Attempts, Log, Played, Settings } from "../atoms"
import { LoadTogether, TogetherMessage, TogetherPageNoDeps } from "./TogetherPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string) => HtmlLocator.role("button", { name })
const idea = (title: string): Idea => ({
	title,
	do: "Paint it with {{child_name}}.",
	need: ["paper", "paint"],
	minutes: 20,
	learn: "Colors mix.",
})
const book = (title: string, more: Partial<Book> = {}): Book => ({
	title,
	by: "A Writer",
	year: 2001,
	kind: "story",
	why: "It is funny.",
	...more,
})
const together: Together = {
	weeks: [1, 2].map((n) => ({
		art: idea(`Art ${n}`),
		music: idea(`Song ${n}`),
		body: idea(`Dance ${n}`),
	})),
	books: {
		level: "k3",
		together: [book("The Fox", { easy: true, care: "The fox gets lost." })],
		alone: [book("Hop")],
		units: [],
	},
}
const scene = Effect.gen(function* () {
	const s = yield* HtmlScene.make(TogetherPageNoDeps, {
		today: "2026-10-01",
		level: "k3",
		english: "g1",
		world: "k3",
	})
	return s
		.shared(Attempts, [])
		.shared(Played, {})
		.shared(Log, [])
		.shared(Settings, {
			...DEFAULT_SETTINGS,
			name: "Maya",
			current: { ...DEFAULT_SETTINGS.current, level: "k3" },
		})
})

describe("Books, art and music", () => {
	test("this week's ideas, another week's, and the books", () =>
		run(
			Effect.gen(function* () {
				const s = (yield* scene).resolve(LoadTogether, TogetherMessage.Loaded({ together }))
				let words = Locator.textOf(s.root)
				expect(words).toContain("This week")
				expect(words).toContain("Art 1")
				expect(words).toContain("Paint it with Maya.")
				expect(words).toContain("The fox gets lost.")
				expect(words).toContain("Hop")
				expect(words).toContain("Books for Grade 1, the grade your child does English in.")
				s.click(button("Later week"))
				words = Locator.textOf(s.root)
				expect(words).toContain("Week 2")
				expect(words).toContain("Dance 2")
				expect(words).not.toContain("Art 1")
			}),
		))

	test("says so when it can't be loaded, and tries again", () =>
		run(
			Effect.gen(function* () {
				const s = (yield* scene).resolve(LoadTogether, TogetherMessage.Failed())
				expect(Locator.textOf(s.root)).toContain("couldn't be loaded")
				s.click(button("Try again")).resolve(LoadTogether, TogetherMessage.Loaded({ together }))
				expect(Locator.textOf(s.root)).toContain("Art 1")
			}),
		))
})
