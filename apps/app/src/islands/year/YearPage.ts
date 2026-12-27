/**
 * The year: every unit of the child's level in the weeks it falls in, side by side for each subject, so a
 * family can see the whole road and where they are on it. The weeks are a guide and nothing is ever late:
 * Today always offers the next thing not done (packages/curriculum year.ts).
 */
import {
	doneKeys,
	LEVEL_NAMES,
	nextSteps,
	unitWeeks,
	weekReached,
	weeksLeft,
	YEAR_WEEKS,
	type Track,
	type UnitWeeks,
} from "@playhouse/curriculum"
import { Badge } from "@playhouse/uicontext/Badge"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { Progress } from "@playhouse/uicontext/Progress"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseUnit } from "../../course/data"
import { fillText } from "../../course/personalize"
import { addDays } from "../../engine/mastery"
import {
	dateIn,
	gradeReached,
	levelTracks,
	startsOf,
	touchedBefore,
	weeksToReach,
} from "../../parent/year"
import { Attempts, Log, Played, Settings } from "../atoms"
import { ChoiceRow } from "../shared/ChoiceRow"
import { setupOf } from "../../state/setup"
import { KnownUnit } from "../shared/KnownUnit"
import { sx } from "../sx"

export const YearPageMessage = UiSchema.TaggedEnum({ PickedTrack: { track: Schema.String } })
type H = Html.H<typeof YearPageMessage.Type>

const styles = stylex.create({
	switch: { marginBlock: 16 },
	dates: { marginBlock: 16 },
	list: { listStyle: "none", padding: 0, margin: 0, display: "grid" },
	row: {
		display: "grid",
		gridTemplateColumns: { default: "112px 1fr", "@media (max-width: 480px)": "1fr" },
		columnGap: 16,
		rowGap: 2,
		paddingBlock: 14,
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: "var(--border)",
	},
	weeks: { fontSize: "0.8125rem", color: "var(--muted-foreground)", paddingTop: 2 },
	head: { display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4 },
	title: { fontSize: "0.9375rem", fontWeight: 600, margin: 0 },
	theme: { marginTop: 4, marginInline: 0, marginBottom: 6, maxWidth: "62ch" },
	learn: { fontSize: "0.8125rem" },
	bar: { maxWidth: 260, marginTop: 6 },
})

const weeksOf = (u: UnitWeeks) =>
	u.from === u.to ? `Week ${u.from}` : `Weeks ${u.from} to ${u.to}`

/** The first sentence of a unit's theme: enough to know what it is. */
const firstSentence = (text: string) => /^.*?[.?!](?=\s|$)/.exec(text)?.[0] ?? text

function UnitRow(h: H, u: UnitWeeks, name: string, here: boolean) {
	const unit = courseUnit(u.unitId)
	if (!unit) return null
	const title = fillText(unit.title, name)
	const href = `#/unit/${encodeURIComponent(u.unitId)}`
	return sx(h.li, undefined, styles.row)
		.key(u.unitId)
		.attr("aria-current", here ? "step" : undefined)
		.children(
			sx(h.span, undefined, styles.weeks).children(weeksOf(u)),
			h.div.children(
				sx(h.div, undefined, styles.head).children(
					sx(h.h2, undefined, styles.title).children(h.a.attr("href", href).children(title)),
					u.done === u.steps
						? Badge(h, { tone: "success", pill: true }).children("Done")
						: here
							? Badge(h, { tone: "info", pill: true }).children("You are here")
							: null,
				),
				unit.theme &&
					sx(h.p, undefined, ps.small, ps.muted, styles.theme).children(
						fillText(firstSentence(unit.theme), name),
					),
				sx(h.a, undefined, ps.link, styles.learn)
					// begins with the words on the page, so voice control finds it by them
					.attrs({ href: `${href}?at=learn`, "aria-label": `Learn it yourself first: ${title}` })
					.children("Learn it yourself first"),
				u.done > 0 && u.done < u.steps
					? sx(h.div, undefined, styles.bar).children(
							Progress(h, {
								key: "bar",
								label: `${title}: ${u.done} of ${u.steps} days done`,
								hideLabel: true,
								value: Math.round((u.done / u.steps) * 100),
								valueText: `${u.done} of ${u.steps} days`,
							}),
						)
					: null,
			),
		)
}

export const YearPage = Html.component({
	name: "YearPage",
	props: Schema.Struct({ today: Schema.String }),
	model: Schema.Struct({ track: Schema.NullOr(Schema.String) }),
	message: YearPageMessage,
	reads: { settings: Settings, attempts: Attempts, played: Played, log: Log },
}).make({
	init: () => ({ track: null }),
	update: { PickedTrack: ($, { track }) => $.evolve({ track }) },
	view: (h, model) => {
		const { settings, attempts, played, log } = h.reads
		const level = settings.current.level
		const { catchUp } = setupOf(settings)
		const tracks = levelTracks(level, settings)
		const track: Track | undefined = tracks.find((t) => t.id === model.track) ?? tracks[0]
		if (!track) return sx(h.div, undefined, ps.page).children(h.h1.children("The year"))
		const done = doneKeys(tracks, log, touchedBefore(attempts, played, addDays(h.props.today, 1)))
		const from = startsOf({ settings, attempts, played, log }, tracks)[track.id]
		const days = settings.weeklyGoal > 0 ? settings.weeklyGoal : 5
		const left = weeksLeft(track, done, days, from)
		const reached = gradeReached({ settings, attempts, played, log }, track.id, h.props.today)
		const far = weeksToReach({ settings, attempts, played, log }, track.id, h.props.today) > 52
		const units = unitWeeks(track, done)
		const here = nextSteps(track, done, 1, from)[0]?.unitId
		return sx(h.div, undefined, ps.page).children(
			PageHeader(h, {
				title: "The year",
				description: `${LEVEL_NAMES[level]}, in ${YEAR_WEEKS} weeks of 5 days. Nothing here is ever late: Today always has the next thing to do, and the next grade can begin in any month.`,
			}),
			tracks.length > 1
				? sx(h.div, undefined, styles.switch)
						.key("switch")
						.children(
							ChoiceRow(h, {
								label: "Subject",
								value: track.id,
								options: tracks.map((t) => ({ value: t.id, label: t.name })),
								onChange: (id) => YearPageMessage.PickedTrack({ track: id }),
							}),
						)
				: null,
			sx(h.p, undefined, ps.muted, styles.dates).children(
				`${track.name}: ${track.perWeek} ${track.perWeek > 5 ? "lessons" : track.perWeek === 1 ? "day" : "days"} a week${track.perWeek < 5 && track.id !== "world" && track.id !== "lessons" ? ", and practice on the others" : ""}. ${track.catchUp ? (reached ? `It reaches ${LEVEL_NAMES[level]} about ${reached}.${far ? " That's more than a year away, and it's no shame." : ""}` : `It has reached ${LEVEL_NAMES[level]}.`) : `You are in week ${weekReached(track, done, from)}.`}${left > 0 ? ` At ${days} school days a week with no weeks off, its lessons last until about ${dateIn(h.props.today, left)}.` : ""}`,
			),
			track.id === "math" &&
				catchUp?.math &&
				sx(h.p, undefined, ps.muted, styles.dates)
					.key("way")
					.children(
						catchUp.math === "every"
							? `Before ${LEVEL_NAMES[level]}, you chose every unit. `
							: `Before ${LEVEL_NAMES[level]}, you chose only the units it is built on. `,
						h.a.attr("href", "#/settings").children("Change it in Settings"),
						".",
					),
			track.catchUp &&
				KnownUnit(h, { key: "known", props: { today: h.props.today, track: track.id } }),
			sx(h.ol, undefined, styles.list).children(
				units.map((u) => UnitRow(h, u, settings.name, u.unitId === here)),
			),
		)
	},
})
