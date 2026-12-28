/**
 * A level's practice games page in Effect UI (`#/practice/level/<id>`): links to the level's
 * lessons, its progress and its readiness check, then its units. A press asks the host for another
 * page; the summary uses the name in settings.
 */
import { LEVEL_IDS } from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { personalize } from "../../course/personalize"
import { findLevel } from "../../data"
import { Settings } from "../atoms"
import { Crumbs } from "../shared/Crumbs"
import { sx } from "../sx"
import { styles } from "./parts"
import { NotFoundView } from "./NotFoundPage"
import { PracticePageEvents, PracticePageMessage } from "./practiceParts"

const go = (path: string) => PracticePageMessage.ClickedPage({ path })

export const PracticeLevel = Html.component({
	name: "PracticeLevel",
	props: Schema.Struct({ level: Schema.Literals(LEVEL_IDS) }),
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
		const level = findLevel(h.props.level)
		if (!level) return NotFoundView(h, go(""))
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, [
				["Practice games", "#/practice"],
				[level.name, `#/practice/level/${level.id}`],
			]),
			sx(h.header, undefined, styles.levelHead).children(
				h.h1.children(
					level.name,
					" ",
					sx(h.span, undefined, ps.muted).children(`· ages ${level.ages}`),
				),
				h.p.children(personalize(level.summary, h.reads.settings.name, "parent")),
				sx(h.div, undefined, ps.actions).children(
					Button(h)
						.on("click", go(`level/${level.id}`))
						.children(`${level.name} lessons`),
					Button(h)
						.on("click", go(`progress/${level.id}`))
						.children("Progress"),
					level.readiness.length > 0 &&
						Button(h)
							.on("click", go(`check/${level.id}`))
							.children("Year-end check"),
				),
			),
			sx(h.p, undefined, ps.muted).children(
				"Each unit's games come from its lessons: the same letters, words and numbers, for a few extra minutes of play.",
			),
			sx(h.h2, undefined, ps.sectionTitle).children("Units"),
			sx(h.div, undefined, ps.stack).children(
				level.units.map((u) => {
					const games = u.weeks.reduce((n, w) => n + w.games.length, 0)
					return sx(h.button, undefined, ps.card, ps.unitButton)
						.key(u.id)
						.attr("type", "button")
						.on("click", go(`practice/level/${level.id}/unit/${u.number}`))
						.children(
							sx(h.span, undefined, ps.unitNum).children(String(u.number)),
							h.span.children(
								h.strong.children(u.title),
								u.theme &&
									u.theme !== u.title &&
									sx(h.span, undefined, ps.block, ps.muted).children(u.theme),
								sx(h.span, undefined, ps.block, ps.small, ps.muted).children(
									games === 1 ? "1 game" : `${games} games`,
								),
							),
						)
				}),
			),
		)
	},
})
