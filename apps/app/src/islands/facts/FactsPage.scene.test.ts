import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Component } from "effect/ui"
import { HtmlCommand } from "effect/ui/html"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { factOf, type FactsKept } from "../../engine/facts"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Facts, SaveFacts, Settings } from "../atoms"
import { FactsMessage, FactsPageNoDeps, ReadTime } from "./FactsPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const button = (name: string) => HtmlLocator.role("button", { name })

const scene = Effect.fnUntraced(function* (level: "k2" | "g3") {
	const s = yield* HtmlScene.make(FactsPageNoDeps, { today: "2026-10-01" })
	return s
		.shared(Settings, {
			...DEFAULT_SETTINGS,
			name: "Maya",
			current: { ...DEFAULT_SETTINGS.current, level },
		})
		.shared(Facts, {})
})

describe("Math facts", () => {
	test("a round: right ones go straight on, a miss is shown and comes back, and the end saves", () =>
		run(
			Effect.gen(function* () {
				const s = yield* scene("g3")
				let now = 1000
				const shown = () =>
					s
						.resolve(ReadTime, FactsMessage.Shown({ now }))
						.resolve(HtmlCommand.Focus, { found: true })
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
							.resolve(HtmlCommand.Focus, { found: true })
						expect(Locator.textOf(s.root)).toContain(`${ask} = ${answer}`)
						s.click(button("Next"))
						continue
					}
					for (const d of String(answer)) s.click(button(d))
					s.resolve(ReadTime, FactsMessage.Answered({ now }))
					if (asked === 20) break
				}
				const save = s.pending.find((p) => "value" in (p.command.args as object))
				const kept = (save!.command.args as { readonly value: FactsKept }).value
				s.resolve(SaveFacts.set(kept), Component.noop).resolve(HtmlCommand.Focus, { found: true })
				expect(Locator.textOf(s.root)).toContain("19 of 20")
				expect(Locator.textOf(s.root)).toContain(missed)
				expect(Object.keys(kept).length).toBe(19)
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
