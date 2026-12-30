/**
 * Child mode for one practice week, in Effect UI (`/child/<level>/<unit>/<week>`): a big tile for
 * each of the week's games, and a press-and-hold button that takes the grown-up back to the week's
 * page. A tile starts its game (`/child-play/...`), which comes back here when it ends.
 *
 * The Model is empty: the games come from the course (data.ts), the child's name from the shared
 * settings atom.
 */
import { LEVEL_IDS } from "@playhouse/curriculum"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { findWeek } from "../../data"
import { kindMeta, lessonTitle } from "../../engine/meta"
import { Settings } from "../atoms"
import { NotFoundView } from "../course/NotFoundPage"
import { sx } from "../sx"
import { kid, KidTiles, KidTop, type TileColor } from "./Kid"

const TILE_COLORS: ReadonlyArray<TileColor> = ["red", "blue", "yellow", "green", "purple", "orange"]

export const ChildModePageMessage = UiSchema.TaggedEnum({
	ClickedGame: { index: Schema.Finite },
	HeldGrownUps: {},
	ClickedToday: {},
})

/** Events for the host: open another page of the app. */
export const ChildModePageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

export const ChildModePageProps = Schema.Struct({
	level: Schema.Literals(LEVEL_IDS),
	unit: Schema.Finite,
	week: Schema.Finite,
})

export const ChildModePage = Html.component({
	name: "ChildModePage",
	props: ChildModePageProps,
	model: Schema.Null,
	message: ChildModePageMessage,
	events: ChildModePageEvents,
	reads: { settings: Settings },
}).make({
	init: () => null,
	update: {
		ClickedGame: ($, { index }) => {
			const { level, unit, week } = $.props
			return $.emit(
				ChildModePageEvents.RequestedPage({ path: `child-play/${level}/${unit}/${week}/${index}` }),
			)
		},
		HeldGrownUps: ($) => {
			const { level, unit, week } = $.props
			return $.emit(
				ChildModePageEvents.RequestedPage({
					path: `practice/level/${level}/unit/${unit}/week/${week}`,
				}),
			)
		},
		ClickedToday: ($) => $.emit(ChildModePageEvents.RequestedPage({ path: "" })),
	},
	view: (h) => {
		const { level, unit, week } = h.props
		const w = findWeek(level, unit, week)
		if (!w) return NotFoundView(h, ChildModePageMessage.ClickedToday())
		return sx(h.div, "child-mode", kid.screen).children(
			KidTop(h, h.reads.settings.name.trim(), ChildModePageMessage.HeldGrownUps()),
			KidTiles(
				h,
				w.games.map(({ spec, index }, i) => ({
					key: `${level}/${unit}/${week}/${index}`,
					label: lessonTitle(spec),
					icon: kindMeta(spec.kind).icon,
					color: TILE_COLORS[i % TILE_COLORS.length]!,
					onPress: ChildModePageMessage.ClickedGame({ index }),
				})),
			),
		)
	},
})
