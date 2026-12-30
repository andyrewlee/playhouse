/**
 * A unit's practice games page in Effect UI (`#/practice/level/<id>/unit/<n>[/week/<w>]`): the
 * end-of-unit check, the weeks, and the chosen week's checks and games with how often each was
 * played. "Make this our week" writes the week into the shared settings.
 *
 * It keeps no state of its own: the settings, the played games and the check notes come through
 * the shared atoms, and a press asks the host for another page.
 */
import { LEVEL_IDS } from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { findLevel, findUnit } from "../../data"
import { isCheckable, kindMeta, lessonTitle } from "../../engine/meta"
import { Done, ProgressNotes, Settings } from "../atoms"
import { Crumbs } from "../shared/Crumbs"
import { Codes } from "../shared/TeachersEdition"
import { sx } from "../sx"
import { NotFoundView } from "./NotFoundPage"
import { styles } from "./parts"
import { checkSummary, practice, PracticePageEvents } from "./practiceParts"

export const PracticeUnitMessage = UiSchema.TaggedEnum({
	ClickedPage: { path: Schema.String },
	/** "Make this our week" on the week shown. */
	ClickedOurWeek: { week: Schema.Finite },
})

type PracticeUnitMessage = typeof PracticeUnitMessage.Type

const go = (path: string) => PracticeUnitMessage.ClickedPage({ path })

/** A card that leads to a check: what it is and how far it got, then its button. */
const CheckCard = (
	h: Html.H<PracticeUnitMessage>,
	title: string,
	summary: string,
	label: string,
	path: string,
) =>
	sx(h.div, undefined, ps.card, ps.cta).children(
		h.div.children(
			h.strong.children(title),
			sx(h.span, undefined, ps.block, ps.small, ps.muted).children(summary),
		),
		Button(h).on("click", go(path)).children(label),
	)

export const PracticeUnit = Html.component({
	name: "PracticeUnit",
	props: Schema.Struct({
		level: Schema.Literals(LEVEL_IDS),
		unit: Schema.Finite,
		week: Schema.Finite,
	}),
	model: Schema.Null,
	message: PracticeUnitMessage,
	events: PracticePageEvents,
	reads: { settings: Settings, done: Done, progress: ProgressNotes },
}).make({
	init: () => null,
	update: {
		ClickedPage: ($, { path }) => $.emit(PracticePageEvents.RequestedPage({ path })),
		ClickedOurWeek: ($, { week }) =>
			$.run(
				Settings.set({
					...$.reads.settings,
					current: { level: $.props.level, unit: $.props.unit, week },
				}),
			),
	},
	view: (h) => {
		const { settings, done, progress } = h.reads
		const level = findLevel(h.props.level)
		const unit = findUnit(h.props.level, h.props.unit)
		if (!level || !unit) return NotFoundView(h, go(""))
		const week = unit.weeks.find((w) => w.inUnit === h.props.week) ?? unit.weeks[0]
		const isCurrent =
			settings.current.level === level.id &&
			settings.current.unit === unit.number &&
			settings.current.week === week?.inUnit
		const base = `practice/level/${level.id}/unit/${unit.number}`
		return sx(h.div, undefined, ps.page).children(
			Crumbs(h, [
				["Practice games", "#/practice"],
				[level.name, `#/practice/level/${level.id}`],
				[`Unit ${unit.number}`, `#/${base}`],
			]),
			sx(h.header, undefined, styles.levelHead).children(
				h.h1.children(`Unit ${unit.number}: ${unit.title}`),
				unit.theme && unit.theme !== unit.title && h.p.children(unit.theme),
				sx(h.div, undefined, ps.actions).children(
					Button(h)
						.on("click", go(`unit/${encodeURIComponent(unit.id)}`))
						.children("Unit lessons"),
				),
			),
			unit.assessment.length > 0 &&
				CheckCard(
					h,
					"End-of-unit check",
					checkSummary(progress, level.id, unit.number, 0, unit.assessment),
					"Open unit check",
					`check/${level.id}/${unit.number}`,
				),
			sx(h.div, undefined, ps.tabs)
				.attrs({ role: "group", "aria-label": "Weeks" })
				.children(
					unit.weeks.map((w) => {
						const on = w.inUnit === week?.inUnit
						return sx(h.button, undefined, ps.tab, on && ps.tabOn)
							.key(String(w.inUnit))
							.attrs({ type: "button", "aria-current": on ? "page" : undefined })
							.on("click", go(`${base}/week/${w.inUnit}`))
							.children(`Week ${w.inUnit}`)
					}),
				),
			week &&
				h.section.children(
					sx(h.div, undefined, practice.weekHead).children(
						h.div.children(
							h.h2.children(week.focus),
							week.letters.length > 0 &&
								sx(h.p, undefined, ps.muted).children(`Letters: ${week.letters.join(", ")}`),
							Codes(h, week.standards),
						),
						sx(h.div, undefined, ps.actions).children(
							Button(h, { tone: "primary", size: "lg" })
								.on("click", go(`child/${level.id}/${unit.number}/${week.inUnit}`))
								.children("Child mode"),
							Button(h)
								.disabled(isCurrent)
								.on("click", PracticeUnitMessage.ClickedOurWeek({ week: week.inUnit }))
								.children(isCurrent ? "This is our week" : "Make this our week"),
						),
					),
					week.checks.length > 0 &&
						CheckCard(
							h,
							"Check for understanding",
							checkSummary(progress, level.id, unit.number, week.inUnit, week.checks),
							"Open week check",
							`check/${level.id}/${unit.number}/${week.inUnit}`,
						),
					sx(h.h3, undefined, ps.subTitle).children("Practice games"),
					sx(h.div, undefined, ps.stack).children(
						week.games.length === 0
							? [
									sx(h.p, undefined, ps.muted)
										.key("none")
										.children(
											"No practice games this week. These lessons are best done hands-on; open them from Unit lessons.",
										),
								]
							: week.games.map((game) => {
									const spec = game.spec
									const meta = kindMeta(spec.kind)
									const key = `${level.id}/${unit.number}/${week.inUnit}/${game.index}`
									const times = done[key]
									return sx(h.div, undefined, ps.card, practice.gameRow)
										.key(key)
										.children(
											sx(h.span, undefined, practice.icon)
												.attr("aria-hidden", "true")
												.children(meta.icon),
											sx(h.div, undefined, practice.gameBody).children(
												h.strong.children(lessonTitle(spec)),
												times
													? sx(h.span, undefined, practice.played).children(
															` · played ${times === 1 ? "once" : `${times} times`}`,
														)
													: null,
												sx(h.span, undefined, ps.block, ps.small, ps.muted).children(
													`${meta.name} · practices ${game.from.map((f) => f.title).join("; ")}`,
												),
												Codes(h, game.standards),
												sx(h.span, undefined, practice.tip).children(`Tip: ${meta.tip}`),
											),
											sx(h.div, undefined, practice.gameActions).children(
												Button(h, { tone: "primary" })
													.on("click", go(`play/${key}`))
													.children("Play"),
												isCheckable(spec) &&
													Button(h, { size: "sm" })
														.on("click", go(`check-play/${key}`))
														.children("Quick check"),
											),
										)
								}),
					),
				),
		)
	},
})
