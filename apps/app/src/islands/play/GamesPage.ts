/**
 * Games: pick a lesson, pick a way to play it. The same tiles for a grown-up (with the lesson to
 * choose, in the shell) and for a child handed the device (`child`, big tiles and nothing else).
 */
import type { PlaySpec } from "@playhouse/curriculum"
import { LEVEL_NAMES } from "@playhouse/family/api"
import { ButtonLink } from "@playhouse/uicontext/Button"
import { Select } from "@playhouse/uicontext/FormControls"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { color, corner, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseLesson } from "../../course/data"
import { canMove, movingGames, type MovingGame } from "../../course/movinggames"
import { fillText } from "../../course/personalize"
import { planOrder } from "../../parent/plan"
import { Settings } from "../atoms"
import { kid, KidCalm, KidTiles, KidTop, type TileColor } from "../child/Kid"
import { NotFoundView } from "../course/NotFoundPage"
import { sx } from "../sx"

export const GamesMessage = UiSchema.TaggedEnum({
	PickedLesson: { id: Schema.String },
	ClickedGame: { id: Schema.String },
	HeldGrownUps: {},
	ClickedHome: {},
	ClickedToday: {},
})
type GamesMessage = typeof GamesMessage.Type
type H = Html.H<GamesMessage>

export const GamesEvents = UiSchema.TaggedEnum({ RequestedPage: { path: Schema.String } })

/** A picture of how each style is played. */
const ICONS: Readonly<Record<string, string>> = {
	pop: "🫧",
	slice: "🍉",
	catch: "🧺",
	fly: "🚀",
	hop: "🐇",
	moves: "🤸",
	hold: "🧊",
	peek: "🫣",
	orbit: "🪐",
	march: "👣",
}
const COLORS: readonly TileColor[] = ["blue", "red", "green", "purple", "orange", "yellow"]

/** And of what a game for one skill asks. */
const ASKS: Partial<Record<PlaySpec["ask"]["from"], string>> = {
	numbers: "🔢",
	sums: "➕",
	count: "👣",
	"line-up": "📶",
	facts: "✏️",
	words: "🔤",
}

const iconOf = (game: MovingGame) => ICONS[game.id] ?? ASKS[game.spec.ask.from] ?? "⭐"

export const GamesPage = Html.component({
	name: "GamesPage",
	props: Schema.Struct({ lesson: Schema.String, child: Schema.Boolean }),
	model: Schema.Null,
	message: GamesMessage,
	events: GamesEvents,
	reads: { settings: Settings },
}).make({
	init: () => null,
	update: {
		PickedLesson: ($, { id }) =>
			$.emit(GamesEvents.RequestedPage({ path: `games/${encodeURIComponent(id)}` })),
		ClickedGame: ($, { id }) =>
			$.emit(
				GamesEvents.RequestedPage({
					path: `${$.props.child ? "child-game" : "game"}/${id}/${encodeURIComponent($.props.lesson)}`,
				}),
			),
		HeldGrownUps: ($) => $.emit(GamesEvents.RequestedPage({ path: "child" })),
		ClickedHome: ($) => $.emit(GamesEvents.RequestedPage({ path: "child" })),
		ClickedToday: ($) => $.emit(GamesEvents.RequestedPage({ path: "" })),
	},
	view: (h) => {
		const lesson = courseLesson(h.props.lesson)
		if (!lesson) return NotFoundView(h, GamesMessage.ClickedToday())
		const name = h.reads.settings.name.trim()
		const games = movingGames(lesson)
		if (h.props.child)
			return sx(h.div, "child-games", kid.screen).children(
				KidTop(h, name, GamesMessage.HeldGrownUps(), GamesMessage.ClickedHome()),
				games.length === 0 &&
					KidCalm(h, {
						title: "No games for this lesson.",
						line: "Let's play away from the screen!",
					}),
				KidTiles(
					h,
					games.map((game, i) => ({
						key: game.id,
						label: game.spec.title,
						icon: iconOf(game),
						color: COLORS[i % COLORS.length]!,
						onPress: GamesMessage.ClickedGame({ id: game.id }),
					})),
				),
			)
		const lessons = planOrder(lesson.level).filter((each) => each.id === lesson.id || canMove(each))
		return sx(h.div, undefined, ps.page).children(
			PageHeader(h, {
				title: "Games",
				description:
					"Get moving with any lesson's questions. Play by touch, or stand up and use the camera. Your agent can make new ones.",
			}),
			sx(h.label, undefined, s.pick).children(
				sx(h.span, undefined, s.pickLabel).children(`Lesson, ${LEVEL_NAMES[lesson.level]}`),
				Select(h)
					.attrs({ "aria-label": "Lesson" })
					.value(lesson.id)
					.on("change", ({ value }) => GamesMessage.PickedLesson({ id: value }))
					.children(
						lessons.map((each) =>
							h.option.key(each.id).attrs({ value: each.id }).children(fillText(each.title, name)),
						),
					),
			),
			games.length === 0
				? sx(h.p, undefined, ps.muted).children(
						"This lesson has no questions a moving game can ask. It is best done hands-on. Pick another one above.",
					)
				: sx(h.ul, "games-list", s.list).children(games.map((game) => Tile(h, game, lesson.id))),
		)
	},
})

const Tile = (h: H, game: MovingGame, lesson: string) =>
	sx(h.li, undefined, s.tile)
		.key(game.id)
		.children(
			sx(h.span, undefined, s.icon).attr("aria-hidden", "true").children(iconOf(game)),
			sx(h.h2, undefined, s.name).children(game.spec.title),
			sx(h.p, undefined, s.about).children(game.about),
			ButtonLink(h, `#/game/${game.id}/${encodeURIComponent(lesson)}`, {
				tone: game.own ? "primary" : undefined,
			})
				.attr("aria-label", `Play ${game.spec.title}`)
				.children("Play"),
		)

const s = stylex.create({
	pick: { display: "grid", gap: space.xs, maxWidth: 480, marginBlock: space.lg },
	pickLabel: { fontSize: font.meta, color: color.muted },
	list: {
		listStyleType: "none",
		margin: 0,
		padding: 0,
		display: "grid",
		gap: space.md,
		gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
	},
	tile: {
		display: "grid",
		gap: space.sm,
		justifyItems: "start",
		alignContent: "start",
		gridTemplateRows: "auto auto 1fr auto",
		padding: space.lg,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: color.line,
		borderRadius: corner.card,
		backgroundColor: color.panel,
	},
	icon: { fontSize: "2rem", lineHeight: 1 },
	name: { margin: 0, fontSize: font.base, fontWeight: weight.semibold },
	about: { margin: 0, fontSize: font.meta, color: color.muted },
})
