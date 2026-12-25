import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { factOf, type FactsKept } from "../../engine/facts"
import { levelTracks } from "../../parent/year"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Attempts, Facts, Log, Played, SaveFacts, Settings } from "../atoms"
import { FactsMessage, FactsPageNoDeps, ReadTime } from "./FactsPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string) => HtmlLocator.role("button", { name })

/** Grade 3 math ticked as far as the lesson on times 2, 5 and 10. */
const taught = () => {
	const { steps } = levelTracks("g3").find((t) => t.id === "math")!
	return steps
		.slice(0, steps.findLastIndex((s) => s.lessonId === "g3-m03-l01") + 1)
		.map((s) => ({ day: "2026-09-30", key: s.key, minutes: s.minutes }))
}

const scene = Effect.fnUntraced(function* (
	level: "k2" | "g3",
	log: ReturnType<typeof taught> = [],
) {
	const s = yield* HtmlScene.make(FactsPageNoDeps, { today: "2026-10-01" })
	return s
		.shared(Settings, {
			...DEFAULT_SETTINGS,
			name: "Maya",
			current: { ...DEFAULT_SETTINGS.current, level },
		})
		.shared(Facts, {})
		.shared(Attempts, [])
		.shared(Played, {})
		.shared(Log, log)
})

describe("Math facts", () => {
	test("a round: right ones go straight on, a miss is shown and comes back, and each is saved at once", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("g3", taught())
				let now = 1000
				const shown = () =>
					s
						.resolve(ReadTime, FactsMessage.Shown({ now }))
						.resolve(HtmlCommand.Focus, { found: true })
				/** Every answer is saved as it is given, so leaving in the middle loses none. */
				let kept: FactsKept = {}
				const saved = () => {
					const save = s.pending.find((p) => "value" in (p.command.args as object))
					const { value } = save!.command.args as { readonly value: FactsKept }
					expect(Object.keys(value)).toHaveLength(1)
					kept = { ...kept, ...value }
					s.resolve(SaveFacts.set(value), Component.noop)
				}
				s.click(button("Start"))
				let missed = ""
				let asked = 0
				for (;;) {
					shown()
					const ask = Locator.textOf(s.get(Locator.attr("id", "fact-ask")))
					const fact = /^(\d+) ([×÷+−]) (\d+)$/.exec(ask)!
					const id = [Number(fact[1]), Number(fact[3])].sort((a, b) => b - a).join("x")
					const answer = factOf(ask.includes("×") ? id : ask.replace(/ /g, "").replace("−", "-"))!
						.fact.answer
					now += 1500
					asked++
					if (!missed) {
						missed = ask
						s.click(button("9"))
							.click(button("9"))
							.click(button("9"))
							.click(button("Check"))
							.resolve(ReadTime, FactsMessage.Answered({ now }))
						saved()
						s.resolve(HtmlCommand.Focus, { found: true })
						expect(Locator.textOf(s.root)).toContain(`${ask} = ${answer}`)
						s.click(button("Next"))
						continue
					}
					for (const d of String(answer)) s.click(button(d))
					s.resolve(ReadTime, FactsMessage.Answered({ now }))
					saved()
					if (asked === 20) break
				}
				s.resolve(HtmlCommand.Focus, { found: true })
				expect(Locator.textOf(s.root)).toContain("19 of 20")
				expect(Locator.textOf(s.root)).toContain(missed)
				expect(Object.keys(kept).length).toBe(19)
			}),
		))

	test("a set says which lesson it waits for", () =>
		run(
			Effect.gen(function* () {
				const before = Locator.textOf((yield* scene("g3")).root)
				expect(before).toContain("a round uses the facts from the grades before")
				expect(before).not.toContain("Learning now")
				const after = Locator.textOf((yield* scene("g3", taught())).root)
				expect(after).toContain("Learning now")
				expect(after).toContain("Joins in after the lesson Nines, sevens and square facts.")
			}),
		))

	test("before Kindergarten there is nothing to drill", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("k2")
				s.expect(button("Start")).toBeAbsent()
				expect(Locator.textOf(s.root)).toContain("count real things together")
			}),
		))
})
