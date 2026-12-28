import { describe, expect, test } from "bun:test"
import { Account } from "./account/Account"
import { practiceLevels } from "./data"
import { DEFAULT_SETTINGS } from "./engine/settings"
import { generateRounds } from "./engine/rounds"
import { ChildModePage } from "./islands/child/ChildModePage"
import { FreePlayPage } from "./islands/child/FreePlayPage"
import { LessonPlayerPage } from "./islands/child/LessonPlayerPage"
import { Art } from "./islands/shared/Art"
import { emptyProgress, recordCheck } from "./engine/progress"
import { AtomRegistry } from "effect/reactivity"
import { CheckNotesPage } from "./islands/check/CheckNotesPage"
import { CheckPage } from "./islands/check/CheckPage"
import { PracticeHome } from "./islands/course/PracticeHome"
import { PracticeLevel } from "./islands/course/PracticeLevel"
import { PracticeUnit } from "./islands/course/PracticeUnit"
import { escapeText, ProbeMessage, renderPage, renderView } from "./islands/testing"
import { progressAtom, settingsAtom } from "./state/atoms"
import { Effect } from "effect"
import { HtmlScene } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { Settings } from "./islands/atoms"
import { SettingsPageNoDeps } from "./islands/settings/SettingsPage"
import { stepLines } from "./parent/steps"

/** Every level's practice games (the test preload adds every level's part first). */
const levels = practiceLevels()

/** A registry whose check notes (and settings) are these, for a page that reads them. */
const withNotes = (progress = emptyProgress(), settings = DEFAULT_SETTINGS) =>
	AtomRegistry.make({
		initialValues: [
			[progressAtom, progress],
			[settingsAtom, settings],
		],
	})

describe("screens render", () => {
	test("practice games home lists every level", async () => {
		const html = await renderPage(PracticeHome, {}, withNotes())
		expect(html).toContain("Practice games")
		for (const l of levels) expect(html).toContain(l.name)
	})

	test("practice summaries address the family even without a saved name", async () => {
		for (const name of ["", "Mia"]) {
			const registry = withNotes(emptyProgress(), { ...DEFAULT_SETTINGS, name })
			for (const html of [
				await renderPage(PracticeHome, {}, registry),
				await renderPage(PracticeLevel, { level: "k1" }, registry),
			]) {
				expect(html).not.toContain("{{child_name}}")
				expect(html).toContain((name || "your child") + " walks into")
			}
		}
	})

	test("level, unit and child screens render for each level's first week with games", async () => {
		for (const l of levels) {
			const u = l.units.find((x) => x.weeks.some((w) => w.games.length > 0))
			if (!u) continue
			const w = u.weeks.find((x) => x.games.length > 0)!
			expect(await renderPage(PracticeLevel, { level: l.id })).toContain(escapeText(u.title))
			const unitHtml = await renderPage(
				PracticeUnit,
				{ level: l.id, unit: u.number, week: w.inUnit },
				withNotes(),
			)
			expect(unitHtml).toContain(`Week ${w.inUnit}`)
			expect(unitHtml).toContain("Play")
			expect(
				await renderPage(
					ChildModePage,
					{ level: l.id, unit: u.number, week: w.inUnit },
					withNotes(emptyProgress(), { ...DEFAULT_SETTINGS, name: "Sam" }),
				),
			).toContain("Hi, Sam!")
		}
	})

	test("level page links to the course, and to the readiness check when the level has one", async () => {
		// K1 to K3 and the finished grades (G1 to G5) have readiness items; a grade level has none until the grade is finished.
		for (const id of ["k1", "k2", "k3", "g1", "g2", "g3", "g4", "g5"])
			expect(levels.find((l) => l.id === id)!.readiness.length).toBeGreaterThan(0)
		for (const l of levels) {
			const html = await renderPage(PracticeLevel, { level: l.id })
			expect(html).toContain(`${l.name} lessons`)
			if (l.readiness.length > 0) expect(html).toContain("Year-end check")
			else expect(html).not.toContain("Year-end check")
			for (const u of l.units) expect(html).toContain(escapeText(u.title))
		}
	})

	test("a week page lists its games with the lessons they come from, codes and checks", async () => {
		for (const l of levels) {
			const u = l.units.find((x) => x.weeks.some((w) => w.games.length > 0 && w.checks.length > 0))
			if (!u) continue
			const w = u.weeks.find((x) => x.games.length > 0 && x.checks.length > 0)!
			const html = await renderPage(
				PracticeUnit,
				{ level: l.id, unit: u.number, week: w.inUnit },
				withNotes(emptyProgress(l.id)),
			)
			expect(html).toContain("Unit lessons")
			expect(html).toContain("Practice games")
			expect(html).toContain(escapeText(w.games[0]!.from[0]!.title))
			// Standard codes show as chips with their wording on hover.
			expect(html).toMatch(/<span class="[^"]*\bstd-chip" title="[^"]+"><span[^>]*>[A-Z]/)
			expect(html).toContain("Open week check")
			if (u.assessment.length) expect(html).toContain("Open unit check")
		}
	})

	test("check screens render for a week, a unit and a level, with saved status", async () => {
		const l = levels[0]!
		const u = l.units.find(
			(x) => x.weeks.some((w) => w.checks.length > 0) && x.assessment.length > 0,
		)!
		const week = u.weeks.find((w) => w.checks.length > 0)!
		const item = week.checks[0]!
		const progress = recordCheck(
			emptyProgress(),
			{ level: l.id, unit: u.number, week: week.inUnit },
			item,
			"not-yet",
		)
		const weekHtml = await renderPage(
			CheckPage,
			{ level: l.id, unit: u.number, week: week.inUnit },
			withNotes(progress),
		)
		expect(weekHtml).toContain(`Week ${week.inUnit} check`)
		expect(weekHtml).toContain(escapeText(item.lookFor))
		expect(weekHtml).toContain("Getting there")
		expect(weekHtml).toContain('aria-pressed="true"')
		expect(weekHtml).toContain("Next: ")
		const unitHtml = await renderPage(
			CheckPage,
			{ level: l.id, unit: u.number, week: null },
			withNotes(progress),
		)
		expect(unitHtml).toContain(escapeText(stepLines(u.assessment[0]!.prompt)))
		const levelHtml = await renderPage(
			CheckPage,
			{ level: l.id, unit: null, week: null },
			withNotes(progress),
		)
		expect(levelHtml).toContain("year-end check")
		expect(levelHtml).toContain(escapeText(l.readiness[0]!.lookFor))
	})

	test("progress screen shows milestones, standards and the export button", async () => {
		const l = levels[0]!
		const item = l.units[0]!.assessment[0]!
		const progress = recordCheck(emptyProgress(), { level: l.id, unit: 1, week: 0 }, item, "got-it")
		const html = await renderPage(CheckNotesPage, { level: l.id }, withNotes(progress))
		expect(html).toContain("Export progress (JSON)")
		expect(html).toContain("Got it")
		expect(html).toContain(item.standards[0]!)
	})

	test("free play and settings render", async () => {
		expect(await renderPage(FreePlayPage, {}, withNotes())).toContain("Make your own lesson")
		// Settings is an Effect UI page (islands/settings): its view, through a Scene.
		await Effect.runPromise(
			Effect.scoped(
				Effect.gen(function* () {
					const s = yield* HtmlScene.make(SettingsPageNoDeps, {
						today: "2026-12-16",
						dark: false,
						speech: true,
					})
					s.shared(Settings, DEFAULT_SETTINGS)
						.shared(Account, { _tag: "SignedOut", reachable: true, was: null })
						.expect(Locator.text("Pace"))
						.toExist()
				}),
			),
		)
	})

	test("every lesson's first question renders with big choices", async () => {
		const { name, rate, pace, sound } = DEFAULT_SETTINGS
		for (const l of levels) {
			for (const u of l.units) {
				for (const w of u.weeks) {
					for (let index = 0; index < w.games.length; index++) {
						const html = await renderPage(LessonPlayerPage, {
							game: { _tag: "Practice", level: l.id, unit: u.number, week: w.inUnit, index },
							mode: "play",
							seed: 1,
							back: "",
							name,
							rate,
							pace,
							sound,
						})
						expect(html).toContain('class="choice')
					}
				}
			}
		}
	})

	test("every visual in generated rounds renders", async () => {
		const count = { counted: [], onCount: () => ProbeMessage.Noop() }
		// Many rounds show the same picture: each different one is drawn once.
		const drawn = new Set<string>()
		const isNew = (place: string, visual: unknown) => {
			const key = place + JSON.stringify(visual)
			return drawn.has(key) ? false : drawn.add(key) !== undefined
		}
		for (const l of levels)
			for (const u of l.units)
				for (const w of u.weeks)
					for (const { spec } of w.games) {
						for (const r of generateRounds(spec, { pace: "stretch", seed: 2 })) {
							const stimulus = r.stimulus
							if (stimulus && isNew(`stimulus ${r.countable}`, stimulus))
								expect(
									(
										await renderView((h) =>
											Art(h, stimulus, {
												place: "stimulus",
												count: r.countable ? count : undefined,
											}),
										)
									).length,
								).toBeGreaterThan(10 + "<div></div>".length)
							for (const c of r.choices.filter((c) => isNew("choice", c.visual)))
								expect(
									(await renderView((h) => Art(h, c.visual, { place: "choice" }))).length,
								).toBeGreaterThan(5 + "<div></div>".length)
						}
					}
		expect(drawn.size).toBeGreaterThan(100)
	}, 30_000)
})
