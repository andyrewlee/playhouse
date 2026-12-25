/**
 * For a family that is catching up: when a unit from before the child's own grade is about to begin, one line
 * to give its check first, and to go past it if they know it; and for the rest of that day, a way to undo it.
 * Nothing for any other family, or on any other day.
 */
import {
	checksToTry,
	doneKeys,
	nextSteps,
	passedOver,
	ticked,
	type Step,
} from "@playhouse/curriculum"
import * as stylex from "@stylexjs/stylex"
import { Button } from "@playhouse/uicontext/Button"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseUnit } from "../../course/data"
import { addDays } from "../../engine/mastery"
import { levelTracks, startsOf, touchedBefore, type Family } from "../../parent/year"
import { Attempts, Log, Played, Settings, ToggleLog } from "../atoms"
import { sx } from "../sx"

const Message = UiSchema.TaggedEnum({
	ClickedKnown: { unit: Schema.String },
	ClickedUndo: { unit: Schema.String },
})

const styles = stylex.create({ line: { marginBottom: 16 }, press: { minHeight: 44, marginTop: 8 } })

interface Props {
	readonly today: string
	/** Only this part of the year's lessons; all of them without it. */
	readonly track?: string | undefined
}

/**
 * The units a family could go past today, each with the check that says so, and those gone past today. Going
 * past logs no minutes, for nobody can say here how long the check took, and that also tells it from a check
 * that was done and ticked.
 */
function unitsToday(family: Family, { today, track: only }: Props) {
	const { settings, attempts, played, log } = family
	const tracks = levelTracks(settings.current.level, settings)
	const shown = tracks.filter((t) => t.catchUp && (only === undefined || t.id === only))
	if (shown.length === 0) return { toTry: [], past: [] }
	const starts = startsOf(family, tracks)
	const done = doneKeys(tracks, log, touchedBefore(attempts, played, addDays(today, 1)))
	const toTry = shown.flatMap((track) => {
		const next = nextSteps(track, done, 1, starts[track.id])[0]
		const checks = checksToTry(track, next)
		return next && checks.length > 0 ? [{ unit: next.unitId, checks }] : []
	})
	const quick = (s: Step) =>
		log.some((e) => e.day === today && e.key === s.key && !e.off && e.minutes === 0)
	const past = passedOver(shown, new Set(ticked(log).map((e) => e.key))).flatMap(
		({ unitId, checks }) => {
			const ticks = checks.filter(quick)
			return ticks.length > 0 ? [{ unit: unitId, checks: ticks }] : []
		},
	)
	return { toTry, past }
}

export const KnownUnit = Html.component({
	name: "KnownUnit",
	props: Schema.Struct({ today: Schema.String, track: Schema.optional(Schema.String) }),
	model: Schema.Null,
	message: Message,
	reads: { settings: Settings, attempts: Attempts, played: Played, log: Log },
}).make({
	init: () => null,
	update: {
		ClickedKnown: ($, { unit }) => {
			const { today } = $.props
			const checks = unitsToday($.reads, $.props).toTry.find((u) => u.unit === unit)?.checks ?? []
			const open = checks.filter((s) => !$.reads.log.some((e) => e.key === s.key && !e.off))
			return $.run(...open.map((s) => ToggleLog.set({ day: today, key: s.key, minutes: 0 })))
		},
		ClickedUndo: ($, { unit }) => {
			const { today } = $.props
			const ticks = unitsToday($.reads, $.props).past.find((u) => u.unit === unit)?.checks ?? []
			return $.run(...ticks.map((s) => ToggleLog.set({ day: today, key: s.key, minutes: 0 })))
		},
	},
	view: (h) => {
		const { toTry, past } = unitsToday(h.reads, h.props)
		const title = (unit: string) => courseUnit(unit)?.title ?? unit
		return h.div.children(
			past.map(({ unit }) =>
				sx(h.div, undefined, ps.small, styles.line)
					.key(`past-${unit}`)
					.attr("role", "status")
					.children(
						h.p.children(
							`You went past "${title(unit)}" today. If you gave its check, add the time in `,
							h.a.attr("href", "#/records").children("School records"),
							".",
						),
						Button(h, { size: "sm", style: styles.press })
							.attr("aria-label", `Undo going past "${title(unit)}"`)
							.on("click", Message.ClickedUndo({ unit }))
							.children("Undo"),
					),
			),
			toTry.map(({ unit }) =>
				sx(h.div, undefined, ps.small, styles.line)
					.key(unit)
					.children(
						h.p.children(
							`Do they know "${title(unit)}" already? `,
							h.a
								.attr("href", `#/unit/${encodeURIComponent(unit)}?at=checks`)
								.children("Give its check first"),
							". If they pass, leave out its lessons.",
						),
						Button(h, { size: "sm", style: styles.press })
							.on("click", Message.ClickedKnown({ unit }))
							.children("Go past this unit"),
					),
			),
		)
	},
})
