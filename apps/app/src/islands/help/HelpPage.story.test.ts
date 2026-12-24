/**
 * The Help page's `update`, driven message by message with Effect UI's Story: no view, no DOM.
 * Its one message is a press on a link in "On this page".
 */
import { describe, expect, test } from "bun:test"
import { Effect, type Scope } from "effect"
import { Story } from "effect/ui/testing"
import { HtmlCommand } from "effect/ui/html"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Settings } from "../atoms"
import { HelpPage, HelpPageMessage } from "./HelpPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))

describe("Help page update (Story)", () => {
	test("a link in On this page scrolls to its section and moves focus to its heading", () =>
		run(
			Effect.gen(function* () {
				const s = (yield* Story.make(HelpPage, {})).shared(Settings, DEFAULT_SETTINGS)
				s.send(HelpPageMessage.ClickedSection({ id: "screens" })).expectExact(
					HtmlCommand.ScrollIntoView,
					HtmlCommand.Focus,
				)
				expect(s.pending.map((p) => p.command.args)).toMatchObject([
					{ options: { block: "start" } },
					{ options: { preventScroll: true } },
				])
				s.resolve(HtmlCommand.ScrollIntoView, { found: true })
				s.resolve(HtmlCommand.Focus, { found: true })
				expect(s.model).toBeNull()
			}),
		))
})
