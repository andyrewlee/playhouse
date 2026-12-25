import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { HtmlLocator, HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { Account } from "../../account/Account"
import { newDevice } from "../../account/Device"
import { ChangesMessage, ChangesPageNoDeps, LoadChanges } from "./ChangesPage"

const kid = { id: "kid1", name: "Mia", level: "g2", interests: [], notes: "", changes: 0 } as const
const family = { person: "ada@example.com", kids: [kid], agents: [], pictures: [] }
const device = { ...newDevice(family.person, "http://localhost/mcp", family), kid: kid.id }

describe("Changes", () => {
	test("lists what was changed about a child and in pictures, with undo and nothing to put back one by one", () =>
		Effect.runPromise(
			Effect.scoped(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(ChangesPageNoDeps, {})
					const at = "2026-12-14T10:00:00.000Z"
					const by = "Claude"
					s.shared(Account, { _tag: "SignedIn", device }).resolve(
						LoadChanges.make({}),
						ChangesMessage.Loaded({
							changes: [
								{
									at,
									by,
									kind: "picture",
									id: "rex",
									title: "Rex the dog",
									summary: 'Replaced the picture "rex"',
									stands: false,
								},
								{
									at,
									by,
									kind: "kid",
									id: kid.id,
									title: "About Mia",
									summary: "Changed the notes",
									stands: false,
								},
							],
						}),
					)
					expect(Locator.textOf(s.root)).toContain('Replaced the picture "rex"')
					s.expect(HtmlLocator.role("link", { name: "About Mia" })).toHaveAttribute(
						"href",
						"#/kids",
					)
					s.expect(HtmlLocator.role("link", { name: "Rex the dog" })).toBeAbsent()
					s.expect(HtmlLocator.role("button", { name: "Undo last change" })).toExist()
					expect(Locator.textOf(s.root)).not.toContain("back as the course has it")
				}),
			),
		))
})
