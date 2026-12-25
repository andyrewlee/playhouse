/** How to print is said once on each page that opens PDFs, and nowhere else. */
import { test } from "bun:test"
import { Effect, type Scope } from "effect"
import { HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { COURSE } from "../../course/data"
import { loadLibrary, type Kind } from "../../course/library"
import { DEFAULT_SETTINGS } from "../../engine/settings"
import { Attempts, Log, Played, Settings, Warmups } from "../atoms"
import { LibraryMessage, LibraryPageNoDeps, LoadLibrary } from "../library/LibraryPage"
import { LessonPageNoDeps } from "./LessonPage"
import { UnitPage } from "./UnitPage"

const run = <A>(effect: Effect.Effect<A, never, Scope.Scope>) =>
	Effect.runPromise(Effect.scoped(effect))
const NOTE = Locator.text("Print at full size (100%), and on one side if you will cut it.")

test("a lesson says it once, whether it has mats to print, practice pages or both", () =>
	run(
		Effect.gen(function* () {
			// k1-u01-m1 has mats and practice pages
			for (const id of ["k1-u01-l1", "k1-u01-m1"]) {
				const s = yield* HtmlScene.make(LessonPageNoDeps, { id, today: "2026-12-16" })
				s.shared(Settings, DEFAULT_SETTINGS)
					.shared(Attempts, [])
					.shared(Played, {})
					.shared(Log, [])
					.expect(NOTE)
					.toHaveCount(1)
			}
		}),
	))

test("a unit says it when it has something to print", () =>
	run(
		Effect.gen(function* () {
			const units = [...COURSE.units.values()]
			for (const has of [true, false]) {
				const { id } = units.find((u) => u.manipulativePdfs.length > 0 === has && !u.pages?.length)!
				const s = yield* HtmlScene.make(UnitPage, { id })
				s.shared(Settings, DEFAULT_SETTINGS)
					.shared(Attempts, [])
					.shared(Played, {})
					.shared(Warmups, {})
					.shared(Log, [])
					.expect(NOTE)
					.toHaveCount(has ? 1 : 0)
			}
		}),
	))

test("the library says it over the worksheets, not over lessons or games", async () => {
	const index = await loadLibrary()
	const said = (kind: Kind) =>
		run(
			Effect.gen(function* () {
				const props = { q: "", grade: "g2", subject: null, kind } as const
				const s = yield* HtmlScene.make(LibraryPageNoDeps, props)
				s.shared(Settings, DEFAULT_SETTINGS)
					.shared(Attempts, [])
					.shared(Played, {})
					.shared(Log, [])
					.resolve(LoadLibrary, LibraryMessage.Loaded({ index }))
					.expect(NOTE)
					.toHaveCount(kind === "worksheets" ? 1 : 0)
			}),
		)
	for (const kind of ["worksheets", "lessons", "games"] as const) await said(kind)
})
