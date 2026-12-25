/**
 * Hand to child, in Effect UI: a simple full-screen home with big tiles for today's lesson, the
 * review game and a few lessons to play again. A press-and-hold button takes the grown-up back to
 * Today. Once today's screen time is used up (engine/screentime.ts), or there is nothing to play,
 * it says so calmly and suggests playing away from the screen.
 *
 * Elm style, like the grown-up pages: the state is the app's own atoms (settings, the attempt log
 * and the lessons played), read through UiAtom, so the Model is empty and the view works out the
 * tiles from them. A tile, or the hold, asks the host for another page.
 */
import type { CourseLesson, LevelId, LogEntry } from "@playhouse/curriculum"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { courseLesson } from "../../course/data"
import { fillText } from "../../course/personalize"
import { dayOf, type Attempt } from "../../engine/mastery"
import type { Played } from "../../engine/played"
import { dailyCapMs } from "../../engine/screentime"
import type { Settings as AppSettings } from "../../engine/settings"
import { reviewGame } from "../../parent/review"
import { childLessons, nextOnScreen, schoolDay, taughtLessons } from "../../parent/year"
import { Attempts, Log, Played as PlayedAtom, Settings } from "../atoms"
import { sx } from "../sx"
import { kid, KidCalm, KidTiles, KidTop, type KidTile, type TileColor } from "./Kid"

const TILE_COLORS: ReadonlyArray<TileColor> = ["blue", "green", "purple", "orange", "red", "yellow"]

const STRAND_ICON: Record<CourseLesson["strand"], string> = {
	literacy: "🔤",
	math: "🔢",
	science: "🔬",
	history: "🗺️",
	social: "😊",
	motor: "✋",
	world: "🌍",
}

export const KidHomePageMessage = UiSchema.TaggedEnum({
	ClickedTile: { path: Schema.String },
	HeldGrownUps: {},
})

type KidHomePageMessage = typeof KidHomePageMessage.Type

/** Events for the host: open another page of the app. */
export const KidHomePageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

/** What the home offers, from the child's level and record. */
export interface KidHomeChoice {
	readonly level: LevelId
	/** Today's lesson, when it has a screen part. */
	readonly next: CourseLesson | undefined
	/** The 1-tap review game has something due. */
	readonly review: boolean
	/** Lessons played lately, newest first (at most 4). */
	readonly again: ReadonlyArray<string>
}

/** Today's lesson, the review game and the lessons to play again, as Hand to child offers them. */
export function kidHomeChoice(
	settings: AppSettings,
	attempts: Attempt[],
	played: Played,
	day: string,
	log: readonly LogEntry[] = [],
): KidHomeChoice {
	const level = settings.current.level
	const plan = childLessons(settings)
	// The first of today's lessons that has its screen part today, or the next one that does.
	const step = nextOnScreen(schoolDay({ settings, attempts, played, log }, day))
	const next = step?.lessonId ? courseLesson(step.lessonId) : undefined
	const levelIds = new Set(plan.map((l) => l.id))
	const again = Object.entries(played)
		.filter(([id]) => levelIds.has(id))
		.sort((a, b) => b[1].last.localeCompare(a[1].last))
		.map(([id]) => id)
		.slice(0, 4)
	const review =
		reviewGame(attempts, level, day, {
			lessons: plan,
			taught: taughtLessons(settings, log),
		}) !== null
	return { level, next, review, again }
}

/** The tiles, at most six: today's lesson, the review game, the moving games, then lessons to play again. */
export function kidHomeTiles(choice: KidHomeChoice, name: string) {
	const tiles: { key: string; label: string; icon: string; path: string }[] = []
	const { next } = choice
	if (next?.interactive?.screens.length)
		tiles.push({
			key: "next",
			label: fillText(next.title, name, "child"),
			icon: STRAND_ICON[next.strand] ?? "⭐",
			path: `child-lesson/${encodeURIComponent(next.id)}`,
		})
	if (choice.review)
		tiles.push({ key: "review", label: "Review game", icon: "🔁", path: "child-review" })
	if (tiles.length > 0)
		tiles.push({ key: "games", label: "Games", icon: "🤸", path: "child-games" })
	for (const id of choice.again) {
		const l = courseLesson(id)
		if (!l?.interactive?.screens.length || l.id === next?.id) continue
		tiles.push({
			key: id,
			label: fillText(l.title, name, "child"),
			icon: STRAND_ICON[l.strand] ?? "⭐",
			path: `child-lesson/${encodeURIComponent(id)}`,
		})
	}
	return tiles.slice(0, 6)
}

export const KidHomePage = Html.component({
	name: "KidHomePage",
	props: Schema.Struct({
		/** This device's date and time when the page opened, as an ISO string. */
		now: Schema.String,
		/** Screen time used today, in milliseconds, when the page opened. */
		screenMs: Schema.Finite,
	}),
	model: Schema.Null,
	message: KidHomePageMessage,
	events: KidHomePageEvents,
	reads: { settings: Settings, attempts: Attempts, played: PlayedAtom, log: Log },
}).make({
	init: () => null,
	update: {
		ClickedTile: ($, { path }) => $.emit(KidHomePageEvents.RequestedPage({ path })),
		HeldGrownUps: ($) => $.emit(KidHomePageEvents.RequestedPage({ path: "" })),
	},
	view: (h) => {
		const { settings, attempts, played, log } = h.reads
		const name = settings.name.trim()
		const choice = kidHomeChoice(settings, attempts, played, dayOf(h.props.now), log)
		const over = h.props.screenMs >= dailyCapMs(choice.level)
		const tiles = kidHomeTiles(choice, name)
		return sx(h.div, "kid-home", kid.screen).children(
			KidTop(h, name, KidHomePageMessage.HeldGrownUps()),
			over || tiles.length === 0
				? KidCalm(h, {
						title: over ? "That's all the screen time for today." : "Nothing to play right now.",
						line: "Let's play away from the screen!",
					})
				: KidTiles(
						h,
						tiles.map((t, i): KidTile<KidHomePageMessage> => ({
							key: t.key,
							label: t.label,
							icon: t.icon,
							color: TILE_COLORS[i % TILE_COLORS.length]!,
							onPress: KidHomePageMessage.ClickedTile({ path: t.path }),
						})),
					),
		)
	},
})
