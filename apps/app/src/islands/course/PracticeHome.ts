/**
 * The practice games home in Effect UI (`#/practice`): this week's games and child mode, every
 * level, and the ways to free play and settings. It reads the settings (for this week) through the
 * shared atom; a press asks the host for another page.
 */
import { LEVEL_NAMES } from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { personalize } from "../../course/personalize"
import { findUnit, findWeek, practiceLevels } from "../../data"
import { Settings } from "../atoms"
import { Crumbs } from "../shared/Crumbs"
import { sx } from "../sx"
import { practice, PracticePageEvents, PracticePageMessage } from "./practiceParts"

const go = (path: string) => PracticePageMessage.ClickedPage({ path })

export const PracticeHome = Html.component({
	name: "PracticeHome",
	props: Schema.Struct({}),
	model: Schema.Null,
	message: PracticePageMessage,
	events: PracticePageEvents,
	reads: { settings: Settings },
}).make({
	init: () => null,
	update: {
		ClickedPage: ($, { path }) => $.emit(PracticePageEvents.RequestedPage({ path })),
	},
	view: (h) => {
		const { level, unit, week } = h.reads.settings.current
		const w = findWeek(level, unit, week)
		const u = findUnit(level, unit)
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, [["All lessons", "#/library"], ["Practice games"]]),
			sx(h.header, undefined, practice.hero).children(
				h.h1.children("Practice games"),
				h.p.children("Extra practice games made from the course lessons, week by week."),
			),
			sx(h.section, undefined, ps.card, practice.today).children(
				h.div.children(
					sx(h.p, undefined, ps.eyebrow).children("Today"),
					h.h2.children(
						`${LEVEL_NAMES[level]} · Unit ${unit}${u ? `: ${u.title}` : ""} · Week ${week}`,
					),
					w && sx(h.p, undefined, ps.muted).children(w.focus),
					w &&
						sx(h.p, undefined, ps.small, ps.muted).children(
							`${w.games.length === 1 ? "1 game" : `${w.games.length} games`} from this week's lessons`,
						),
				),
				sx(h.div, undefined, ps.actions).children(
					Button(h, { tone: "primary", size: "lg" })
						.on("click", go(`child/${level}/${unit}/${week}`))
						.children("Start child mode"),
					Button(h)
						.on("click", go(`practice/level/${level}/unit/${unit}/week/${week}`))
						.children("See this week"),
				),
			),
			sx(h.h2, undefined, ps.sectionTitle).children("Levels"),
			sx(h.div, undefined, ps.levelGrid).children(
				practiceLevels().map((l) =>
					sx(h.button, undefined, ps.card, ps.levelCard)
						.key(l.id)
						.attr("type", "button")
						.on("click", go(`practice/level/${l.id}`))
						.children(
							sx(h.span, undefined, ps.levelBadge).children(l.name),
							sx(h.span, undefined, ps.levelAges).children(`Ages ${l.ages}`),
							h.span.children(personalize(l.summary, h.reads.settings.name, "parent")),
							sx(h.span, undefined, ps.small, ps.muted).children(`${l.units.length} units`),
						),
				),
			),
			sx(h.div, undefined, ps.homeLinks).children(
				Button(h).on("click", go("free")).children("Free play: make your own lesson"),
				Button(h).on("click", go("settings")).children("Settings"),
			),
			sx(h.p, undefined, ps.footnote).children(
				"No ads or tracking. Signed in, their progress is saved to your family; signed out, it stays on this device.",
			),
		)
	},
})
