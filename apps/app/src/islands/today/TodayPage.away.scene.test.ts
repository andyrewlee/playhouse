/** What Today says to a family that comes back after weeks away: nothing is late, and no pile is counted. */
import { test } from "bun:test"
import type { LogEntry } from "@playhouse/curriculum"
import { Effect } from "effect"
import { HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { Account } from "../../account/Account"
import { emptyProgress } from "../../engine/progress"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { withSetup } from "../../state/setup"
import { Attempts, Log, Played, ProgressNotes, SelfChecks, Settings } from "../atoms"
import { TodayPageNoDeps } from "./TodayPage"

const BACK = "Back after a break? Nothing is late"
const HARD = "Tears, a sick day"

const open = (last: string) =>
	Effect.runPromise(
		Effect.scoped(
			Effect.gen(function* () {
				const log: LogEntry[] = [{ day: last, key: "g2-m01-l01:1", minutes: 20 }]
				const s = yield* HtmlScene.make(TodayPageNoDeps, {
					now: "2026-12-16T15:00:00.000Z",
					screenMs: 0,
				})
				s.shared(Log, log)
					.shared(Settings, withSetup(DEFAULT_SETTINGS, { level: "g2" }))
					.shared(Account, { _tag: "SignedOut", reachable: true, was: null })
					.shared(Attempts, [])
					.shared(Played, {})
					.shared(SelfChecks, [])
					.shared(ProgressNotes, emptyProgress())
				const [shown, not] = last < "2026-12-03" ? [BACK, HARD] : [HARD, BACK]
				s.expect(Locator.text(shown, { exact: false })).toExist()
				s.expect(Locator.text(not, { exact: false })).toBeAbsent()
			}),
		),
	)

test("after five weeks away, the line about hard days is about coming back", async () => {
	await open("2026-11-11")
})

test("in an ordinary week it is as it was", async () => {
	await open("2026-12-15")
})
