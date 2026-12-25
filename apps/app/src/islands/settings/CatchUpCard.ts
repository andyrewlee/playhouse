/**
 * Catching up, in Settings: math by the units the child's grade stands on, a second math lesson, and word
 * lessons from a lower grade, each with the day it would reach the child's own grade. Nothing before Grade 1.
 */
import {
	LEVEL_IDS,
	LEVEL_NAMES,
	levelsUpTo,
	SUBJECT_LEVELS,
	type LevelId,
} from "@playhouse/curriculum"
import { FormField, Select } from "@playhouse/uicontext/FormControls"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { gradeReached, mathWays } from "../../parent/year"
import { setupOf, withCatchUp } from "../../state/setup"
import { Attempts, Log, Played, Settings } from "../atoms"
import { SettingCheck } from "../shared/SettingCheck"
import { sx } from "../sx"

const Message = UiSchema.TaggedEnum({
	PickedMath: { way: Schema.Literals(["stay", "quick", "every"]) },
	ToggledExtra: { on: Schema.Boolean },
	PickedWords: { level: Schema.NullOr(Schema.Literals(LEVEL_IDS)) },
})

type Message = typeof Message.Type

const LAST_WORDS = LEVEL_IDS.indexOf("g5")

/** The grades below a child's own that have word lessons, which end in Grade 5; none before Grade 1. */
export const lowerGrades = (own: LevelId): LevelId[] => {
	const [first] = SUBJECT_LEVELS
	return first ? levelsUpTo(first, own).filter((l) => LEVEL_IDS.indexOf(l) <= LAST_WORDS) : []
}

/** What math leaves out below the child's grade, in words. */
export const leftOut = (level: LevelId): string =>
	`Below ${LEVEL_NAMES[level]} it leaves out most of the shapes, measuring and charts. If a ${LEVEL_NAMES[level]} lesson needs one, its page links back to it.`

export const NO_SHAME =
	"Catching up can take more than a year. That's no shame, and your child is learning all the way."

export const CatchUpCard = Html.component({
	name: "CatchUpCard",
	props: Schema.Struct({ today: Schema.String }),
	model: Schema.Null,
	message: Message,
	reads: { settings: Settings, attempts: Attempts, played: Played, log: Log },
}).make({
	init: () => null,
	update: {
		PickedMath: ($, { way }) => {
			const settings = $.reads.settings
			const { math: _, ...rest } = setupOf(settings).catchUp ?? {}
			const math = way === "quick" ? true : way
			return $.run(Settings.set(withCatchUp(settings, math === "stay" ? rest : { ...rest, math })))
		},
		ToggledExtra: ($, { on }) => {
			const settings = $.reads.settings
			const { extraMath: _, ...rest } = setupOf(settings).catchUp ?? {}
			return $.run(Settings.set(withCatchUp(settings, on ? { ...rest, extraMath: true } : rest)))
		},
		PickedWords: ($, { level }) => {
			const settings = $.reads.settings
			const { reading: _, ...rest } = setupOf(settings).catchUp ?? {}
			return $.run(Settings.set(withCatchUp(settings, level ? { ...rest, reading: level } : rest)))
		},
	},
	view: (h) => {
		const { settings } = h.reads
		const own = settings.current.level
		const lower = lowerGrades(own)
		if (lower.length === 0) return h.div.children()
		const { subjects, catchUp = {} } = setupOf(settings)
		const math = subjects?.math
		const behind = math !== undefined && LEVEL_IDS.indexOf(math) < LEVEL_IDS.indexOf(own)
		const goal = settings.weeklyGoal > 0 ? settings.weeklyGoal : 5
		const pace = `with a lesson done every day it is planned, ${goal} days a week and no weeks off`
		const mathBy = catchUp.math ? gradeReached(h.reads, "math", h.props.today) : null
		const wordsBy = catchUp.reading ? gradeReached(h.reads, "phonics", h.props.today) : null
		const line = (text: string) => sx(h.p, undefined, ps.small, ps.muted).children(text)
		return sx(h.div, undefined, ps.card, ps.form).children(
			h.div.children(
				h.b("Catching up"),
				line(
					behind
						? NO_SHAME
						: `${NO_SHAME} For math, first pick the grade it should start from, above.`,
				),
			),
			behind &&
				FormField(
					h,
					{
						id: "set-catch-up",
						label: `Getting math from ${LEVEL_NAMES[math]} to ${LEVEL_NAMES[own]}`,
						description: `We suggest the faster way: only the units ${LEVEL_NAMES[own]} is built on. ${leftOut(own)}`,
					},
					(attrs) =>
						Select(h)
							.attrs(attrs)
							.value(catchUp.math === true ? "quick" : (catchUp.math ?? "stay"))
							.on("change", ({ value }) =>
								Message.PickedMath({
									way: value === "quick" || value === "every" ? value : "stay",
								}),
							)
							.children(
								h.option
									.key("stay")
									.attr("value", "stay")
									.children(`Only ${LEVEL_NAMES[math]} for now`),
								// Short, for a closed list on a phone shows only one line.
								mathWays(h.reads, h.props.today).map(({ way, weeks }) => {
									const value = way === true ? "quick" : way
									const time = weeks > 0 ? `, about ${weeks} weeks` : ""
									const label = `${way === true ? "Faster" : "Every unit"}${time}`
									return h.option.key(value).attr("value", value).children(label)
								}),
							),
				),
			catchUp.math &&
				SettingCheck<Message>(h, {
					id: "set-extra-math",
					label: "A second math lesson on four days a week",
					description:
						"About 30 minutes more, best at another time of day. Turn it off if it wears them out.",
					checked: catchUp.extraMath === true,
					onToggle: (on) => Message.ToggledExtra({ on }),
				}),
			mathBy !== null && line(`Reaches ${LEVEL_NAMES[own]} math about ${mathBy}, ${pace}.`),
			FormField(
				h,
				{
					id: "set-word-lessons",
					label: "Word lessons from a lower grade",
					description: `For a child who can't read words smoothly yet: one lesson a day, 15 to 30 minutes. The rest of their English keeps its grade, so read its texts aloud to them.`,
				},
				(attrs) =>
					Select(h)
						.attrs(attrs)
						.value(catchUp.reading ?? "")
						.on("change", ({ value }) =>
							Message.PickedWords({ level: lower.find((l) => l === value) ?? null }),
						)
						.children(
							h.option.key("none").attr("value", "").children("Not needed"),
							lower.map((id) => h.option.key(id).attr("value", id).children(LEVEL_NAMES[id])),
						),
			),
			wordsBy !== null &&
				line(`Finishes the lower grades' word lessons about ${wordsBy}, ${pace}.`),
		)
	},
})
