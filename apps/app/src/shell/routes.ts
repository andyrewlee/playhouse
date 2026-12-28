/**
 * Every address of the app, as an Effect UI route union. The router keeps them in the URL's
 * fragment (`#/lesson/k1-u01-l1`, BrowserRouter.layerHash), so the single-file build works from
 * any address with no server and the old #/ links keep working.
 *
 * Paths with more parts than a template names (`/practice/level/k1/unit/2/week/1`,
 * `/play/k1/1/1/0`) end in `*`, and the page reads the rest (`params["*"]`). Anything else is
 * `NotFound`, the catch-all, which ranks last.
 */
import { Schema } from "effect"
import { Route } from "effect/ui"

const id = { params: { id: Schema.String } }
/** What the library shows: `#/library?q=cat&grade=g3&subject=math&kind=games`. */
const library = {
	search: {
		q: Schema.optional(Schema.String),
		grade: Schema.optional(Schema.String),
		subject: Schema.optional(Schema.String),
		kind: Schema.optional(Schema.String),
	},
}
/** A part of the page to start at: `#/unit/g3-m01?at=activities`. */
const report = { search: { level: Schema.optional(Schema.String) } }
const at = { search: { at: Schema.optional(Schema.String) } }

export const AppRoute = Route.union({
	Index: Route.make("/"),
	Today: Route.make("/today"),
	Year: Route.make("/year"),
	Together: Route.make("/together"),
	Words: Route.make("/words"),
	/** Word work of another grade, for a child who needs to go back a way. */
	WordsOf: Route.make("/words/:level", { params: { level: Schema.String } }),
	Mix: Route.make("/mix"),
	Book: Route.make("/book"),
	Records: Route.make("/records"),
	Compare: Route.make("/compare"),
	Facts: Route.make("/facts"),
	Setup: Route.make("/setup"),
	Library: Route.make("/library", library),
	Lessons: Route.make("/lessons", library),
	Search: Route.make("/search", library),
	Kids: Route.make("/kids"),
	Changes: Route.make("/changes"),
	Connect: Route.make("/connect"),
	Standards: Route.make("/standards", report),
	Help: Route.make("/help", at),
	SkillMap: Route.make("/skill-map"),
	SkillMapAt: Route.make("/skill-map/:level/:strand", {
		params: { level: Schema.String, strand: Schema.String },
	}),
	Progress: Route.make("/progress", report),
	OneMinuteRead: Route.make("/one-minute-read"),
	Review: Route.make("/review"),
	ChildReview: Route.make("/child-review"),
	ChildLesson: Route.make("/child-lesson/:id", id),
	Level: Route.make("/level/:id", { ...id, ...at }),
	Unit: Route.make("/unit/:id", { ...id, ...at }),
	UnitCrossword: Route.make("/unit/:id/crossword", id),
	Warmup: Route.make("/warmup/:id", id),
	ComputerPlay: Route.make("/computer-play"),
	Lesson: Route.make("/lesson/:id", { ...id, ...at }),
	LessonPlay: Route.make("/lesson/:id/play", id),
	LessonMore: Route.make("/lesson/:id/more", id),
	LessonsLesson: Route.make("/lessons/:id", id),
	LessonsLessonPlay: Route.make("/lessons/:id/play", id),
	PracticeHome: Route.make("/practice"),
	Practice: Route.make("/practice/*"),
	Play: Route.make("/play/*"),
	ChildPlay: Route.make("/child-play/*"),
	CheckPlay: Route.make("/check-play/*"),
	Check: Route.make("/check/*", at),
	ProgressLevel: Route.make("/progress/:level", { params: { level: Schema.String } }),
	ChildHome: Route.make("/child"),
	Child: Route.make("/child/*"),
	Free: Route.make("/free"),
	FreePlay: Route.make("/free-play"),
	Games: Route.make("/games"),
	GamesLesson: Route.make("/games/:id", id),
	ChildGames: Route.make("/child-games"),
	ChildGamesLesson: Route.make("/child-games/:id", id),
	Game: Route.make("/game/:style/:id", { params: { style: Schema.String, id: Schema.String } }),
	ChildGame: Route.make("/child-game/:style/:id", {
		params: { style: Schema.String, id: Schema.String },
	}),
	Settings: Route.make("/settings"),
	Sounds: Route.make("/sounds"),
	NotFound: Route.make("/*"),
})

export type AppRoute = typeof AppRoute.Type

/** The route's path, without the `#` and the search: `/lesson/k1-u01-l1/play`. */
export const pathOf = (route: AppRoute): string =>
	AppRoute.printPath(route).replace(/^#/, "") || "/"

/** The library's search and filters in the address, on the pages that show it. */
export const libraryOf = (route: AppRoute) =>
	route._tag === "Library" || route._tag === "Lessons" || route._tag === "Search"
		? route.search
		: null

/** The search box's text: the library's search, "" elsewhere. */
export const queryOf = (route: AppRoute): string => libraryOf(route)?.q ?? ""
