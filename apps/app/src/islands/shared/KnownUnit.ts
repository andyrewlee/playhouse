/**
 * For a family that is catching up: when a unit from before the child's own grade is about to begin, one line
 * to give its check first, and to go past it if they know it. Nothing for any other family, or on any other day.
 */
import { checksToTry, doneKeys, nextSteps } from "@playhouse/curriculum"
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

const Message = UiSchema.TaggedEnum({ ClickedKnown: { unit: Schema.String } })

const styles = stylex.create({ line: { marginBottom: 16 } })

/** The units a family could go past today, each with the check that says so. */
function toTry(family: Family, today: string) {
	const { settings, attempts, played, log } = family
	const tracks = levelTracks(settings.current.level, settings)
	if (!tracks.some((t) => t.catchUp)) return []
	const starts = startsOf(family, tracks)
	const done = doneKeys(tracks, log, touchedBefore(attempts, played, addDays(today, 1)))
	return tracks.flatMap((track) => {
		const next = nextSteps(track, done, 1, starts[track.id])[0]
		const checks = checksToTry(track, next)
		return next && checks.length > 0 ? [{ unit: next.unitId, checks }] : []
	})
}

export const KnownUnit = Html.component({
	name: "KnownUnit",
	props: Schema.Struct({ today: Schema.String }),
	model: Schema.Null,
	message: Message,
	reads: { settings: Settings, attempts: Attempts, played: Played, log: Log },
}).make({
	init: () => null,
	update: {
		ClickedKnown: ($, { unit }) => {
			const { today } = $.props
			const checks = toTry($.reads, today).find((u) => u.unit === unit)?.checks ?? []
			const open = checks.filter((s) => !$.reads.log.some((e) => e.key === s.key && !e.off))
			return $.run(
				...open.map((s) => ToggleLog.set({ day: today, key: s.key, minutes: s.minutes })),
			)
		},
	},
	view: (h) =>
		h.div.children(
			toTry(h.reads, h.props.today).map(({ unit }) =>
				sx(h.p, undefined, ps.small, styles.line)
					.key(unit)
					.children(
						`Do they know "${courseUnit(unit)?.title ?? unit}" already? `,
						h.a
							.attr("href", `#/unit/${encodeURIComponent(unit)}?at=checks`)
							.children("Give its check first"),
						". If they pass, ",
						Button(h, { size: "sm", emphasis: "ghost" })
							.on("click", Message.ClickedKnown({ unit }))
							.children("go past this unit"),
					),
			),
		),
})
