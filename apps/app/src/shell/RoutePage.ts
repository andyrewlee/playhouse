/**
 * The page for an address: what each route of shell/routes.ts shows, with its props.
 *
 * The app mounts one RoutePage per visit (a new address is a new visit), inside the level gate, so
 * nothing here runs before the levels the page needs have loaded. What a page reads from the device
 * when it opens (pages.ts), and anything picked at random or from the clock (a game's seed, the
 * grown-up's sum), is worked out once per visit: `once` keeps it for the visit, so the page's props
 * stay put while it is open. Everything else follows the app's atoms as they change, and a page
 * whose props change mounts afresh, as each page is keyed by its props.
 *
 * Every page asks for another page with a `RequestedPage` event, which this passes up to the app.
 */
import type { LessonSpec, LevelId, LogEntry } from "@playhouse/curriculum"
import { Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { courseLesson, courseUnit } from "../course/data"
import { canMove, movingGame } from "../course/movinggames"
import { lessonPath } from "../course/paths"
import { findGame, isLevelId } from "../data"
import { computingPractice } from "../engine/computing"
import { isMoving } from "../engine/gradegames"
import { dayOf, type Attempt } from "../engine/mastery"
import type { Played as PlayedRecord } from "../engine/played"
import { seedFrom } from "../engine/rng"
import { offerSelfCheck, type SelfCheck } from "../engine/selfcheck"
import type { Settings as AppSettings } from "../engine/settings"
import { warmupGame } from "../engine/warmup"
import { CheckNotesPage } from "../islands/check/CheckNotesPage"
import { CheckPage } from "../islands/check/CheckPage"
import { ChildModePage } from "../islands/child/ChildModePage"
import { FreePlayPage } from "../islands/child/FreePlayPage"
import { LevelPage } from "../islands/course/LevelPage"
import { PracticeHome } from "../islands/course/PracticeHome"
import { PracticeLevel } from "../islands/course/PracticeLevel"
import { PracticeUnit } from "../islands/course/PracticeUnit"
import { UnitPage } from "../islands/course/UnitPage"
import { GamesPage } from "../islands/play/GamesPage"
import { kidHomeChoice } from "../islands/child/KidHomePage"
import { ComparePage } from "../islands/compare/ComparePage"
import { HelpPage } from "../islands/help/HelpPage"
import { ChangesPage } from "../islands/changes/ChangesPage"
import { ConnectPage } from "../islands/connect/ConnectPage"
import { KidsPage } from "../islands/kids/KidsPage"
import { LibraryPage, libraryProps } from "../islands/library/LibraryPage"
import { NothingToReviewPage } from "../islands/player/NothingToReview"
import { SkillMapPage } from "../islands/skill-map/SkillMapPage"
import { StandardsPage } from "../islands/standards/StandardsPage"
import { Attempts, CustomLesson, Log, Played, SelfChecks, Settings } from "../islands/atoms"
import { isStrand, strandsOf } from "../parent/skillmap"
import { planOrder } from "../parent/plan"
import {
	childLessons,
	lessonProgress,
	levelTracks,
	startsOf,
	minuteReadLevel,
	schoolDay,
	taughtLessons,
	wordDaysDone,
} from "../parent/year"
import { reviewGame } from "../parent/review"
import { ParentGate, gateSum, passedGate } from "./ParentGate"
import {
	freeGame,
	gamePage,
	kidHomePage,
	lessonPage,
	movingPage,
	notFoundPage,
	oneMinuteReadPage,
	page,
	playerPage,
	progressPage,
	setupPage,
	settingsPage,
	soundsPage,
	crosswordPage,
	factsPage,
	freshPage,
	todayPage,
	togetherPage,
	weeklyPage,
	recordsPage,
	yearPage,
	type Page,
} from "./pages"
import { setupOf } from "../state/setup"
import { AppRoute } from "./routes"

/** What the page reads from the app's atoms. */
export interface Reads {
	readonly settings: AppSettings
	readonly attempts: Attempt[]
	readonly played: PlayedRecord
	readonly log: readonly LogEntry[]
	readonly selfChecks: SelfCheck[]
	readonly customLesson: LessonSpec | null
}

/** Keeps a value for the visit: `once("seed", () => Date.now())`. */
export type Once = <A>(name: string, make: () => A) => A

/** A page, and whether the grown-up check stands in front of it. */
export interface Opened {
	readonly page: Page
	readonly gate?: { readonly a: number; readonly b: number; readonly passed: boolean } | undefined
}

function num(x: string | undefined, fallback = 1): number {
	const n = Number(x)
	return Number.isFinite(n) && n > 0 ? n : fallback
}

/** The path split into parts. */
const parts = (path: string): string[] => path.split("/").filter(Boolean)

const plain = (p: Page): Opened => ({ page: p })

/** The one-minute read, in the grade the child reads words in. */
function minuteRead(reads: Reads): Page {
	const { settings, attempts, played, log } = reads
	const { starts, strands, placedLevel } = setupOf(settings)
	const level = minuteReadLevel(reads, dayOf(new Date().toISOString()))
	const placement = startsOf(reads, levelTracks(settings.current.level, settings))
	const start = [
		placement.english,
		placement.phonics,
		placedLevel === level ? strands?.phonics : undefined,
	].find((id) => id?.startsWith(level + "-"))
	return oneMinuteReadPage(attempts, played, {
		level,
		completed: lessonProgress({ settings, attempts, played, log }).done,
		wordDays: wordDaysDone(reads, level),
		start: start ?? starts[level],
	})
}

/** The 1-tap Review game: due lessons plus one or two new ones; each answer counts for its own lesson. */
function review(back: string, reads: Reads, once: Once): Opened {
	const level = reads.settings.current.level
	// Worked out once, so the game doesn't change under the child as answers are saved.
	return once("review", () => {
		const game = reviewGame(reads.attempts, level, dayOf(new Date().toISOString()), {
			lessons: childLessons(reads.settings),
			taught: taughtLessons(reads.settings, reads.log),
		})
		if (!game) return plain(page(NothingToReviewPage, { back }))
		return plain(
			playerPage({
				lesson: game.lesson,
				level,
				settings: reads.settings,
				handedToChild: back === "child",
				back,
				record: { _tag: "Review", origins: game.origins },
			}),
		)
	})
}

/** The unit's warm-up check (engine/warmup.ts): results are diagnostic, saved apart from the attempt log. */
function warmup(id: string, reads: Reads, once: Once): Opened {
	const unit = courseUnit(id)
	const items = once("warmup", () => (unit ? warmupGame(unit.lessons) : []))
	if (!unit || items.length === 0) return plain(notFoundPage())
	return once("player", () => {
		const first = unit.lessons[0]!
		const lesson = {
			...first,
			id: `warmup-${unit.id}`,
			title: `Warm-up check: ${unit.title}`,
			review: [],
			prerequisites: [],
			checks: [],
			teacherEdition: [],
			interactive: {
				screens: [
					...items.map((it) => it.screen),
					{
						type: "done" as const,
						say: "All done! Thank you for showing me.",
						offscreen: "Tell a grown-up which one was the trickiest.",
					},
				],
				parentIntro:
					"A quick warm-up before the unit: no help and no teaching, just a look at what your child already knows.",
			},
		}
		return plain(
			playerPage({
				lesson,
				level: unit.level,
				settings: reads.settings,
				mode: "warmup",
				back: `unit/${encodeURIComponent(unit.id)}`,
				record: { _tag: "Warmup", unitId: unit.id, lessons: items.map((it) => it.lessonId) },
			}),
		)
	})
}

/** A lesson's screen part; a lesson with none shows its page. */
function lessonPlay(id: string, reads: Reads, once: Once): Opened {
	// Decided once, so the card stays up to say "Saved" after it is answered.
	const offer = once("offer", () =>
		offerSelfCheck(
			reads.selfChecks,
			dayOf(new Date().toISOString()),
			reads.settings.selfCheck !== false,
		),
	)
	const lesson = courseLesson(id)
	if (!lesson?.interactive?.screens.length) return plain(once("page", () => lessonPage(id)))
	return once("player", () =>
		plain(
			playerPage({
				lesson,
				level: lesson.level,
				settings: reads.settings,
				back: lessonPath(id),
				...(onToday(id, reads) ? { finished: "today" } : {}),
				record: { _tag: "Lesson", id },
				selfCheck: offer,
			}),
		),
	)
}

/** Whether a lesson is on today's list, so its screens lead back there to tick it off. */
function onToday(id: string, reads: Reads): boolean {
	const { settings, attempts, played, log } = reads
	if (!setupOf(settings).done) return false
	const { plan } = schoolDay({ settings, attempts, played, log }, dayOf(new Date().toISOString()))
	return plan.blocks.some((b) => b.kind === "step" && b.step.lessonId === id)
}

/** /practice/level/<level>[/unit/<n>[/week/<n>]]. */
function practice(rest: string): Opened {
	const r = parts(rest)
	if (r.length === 0) return plain(page(PracticeHome, {}))
	const level = r[1]
	if (r[0] !== "level" || !isLevelId(level)) return plain(notFoundPage())
	if (r[2] === "unit") {
		const unit = num(r[3])
		const week = r[4] === "week" ? num(r[5]) : 1
		return plain(page(PracticeUnit, { level, unit, week }))
	}
	return plain(page(PracticeLevel, { level }))
}

/** /play/<level>/<unit>/<week>/<index> and /child-play/… and /check-play/…: a practice game. */
function game(from: "play" | "child-play" | "check-play", rest: string, reads: Reads, once: Once) {
	const r = parts(rest)
	const level = r[0]
	if (!isLevelId(level)) return plain(notFoundPage())
	const [u, w, i] = [num(r[1]), num(r[2]), Number(r[3] ?? 0)]
	const key = `${level}/${u}/${w}/${i}`
	const found = findGame(level, u, w, i)
	if (!found) return plain(notFoundPage())
	const ref = { _tag: "Practice", level, unit: u, week: w, index: i } as const
	// The seed is kept from the visit's start, so a seed from the clock doesn't restart the game.
	const dayBump = once("day", () => Math.floor(Date.now() / 86_400_000))
	const week = `practice/level/${level}/unit/${u}/week/${w}`
	if (isMoving(found.spec))
		return plain(
			movingPage(found.spec, reads.settings, {
				lesson: found.from[0]?.id ?? null,
				seed: seedFrom(key) + dayBump,
				back: from === "child-play" ? `child/${level}/${u}/${w}` : week,
				done: key,
			}),
		)
	if (from === "check-play")
		return plain(
			gamePage(ref, reads.settings, {
				mode: "check",
				seed: seedFrom(key) + dayBump + 7,
				back: week,
			}),
		)
	return plain(
		gamePage(ref, reads.settings, {
			seed: seedFrom(key) + dayBump,
			back: from === "child-play" ? `child/${level}/${u}/${w}` : week,
		}),
	)
}

/** The lesson whose games are offered when none is named: the next one, or one with questions. */
function lessonToPlay(reads: Reads): string {
	const choice = kidHomeChoice(
		reads.settings,
		reads.attempts,
		reads.played,
		dayOf(new Date().toISOString()),
		reads.log,
	)
	const { next, level } = choice
	if (next && canMove(next)) return next.id
	return (planOrder(level).find(canMove) ?? next)?.id ?? ""
}

/** One moving game with one lesson's questions: /game/<style>/<lesson>. */
function moving(style: string, id: string, child: boolean, reads: Reads, once: Once): Opened {
	const lesson = courseLesson(id)
	const spec = lesson && movingGame(style, lesson)
	if (!spec) return plain(notFoundPage())
	const seed = once("seed", () => Date.now() % 100000)
	const back = `${child ? "child-games" : "games"}/${encodeURIComponent(id)}`
	return plain(movingPage(spec, reads.settings, { lesson: id, seed, back }))
}

function check(rest: string, at?: string): Opened {
	const r = parts(rest)
	const level = r[0]
	if (!isLevelId(level)) return plain(notFoundPage())
	if (r[1] === "ready")
		return plain(page(CheckPage, { level, unit: null, week: null, sitting: r.slice(2).join("/") }))
	const unit = r[1] ? num(r[1]) : undefined
	const week = unit && r[2] ? num(r[2]) : undefined
	return plain(
		page(CheckPage, { level, unit: unit ?? null, week: week ?? null, ...(at && { at }) }),
	)
}

function child(rest: string, once: Once): Opened {
	const r = parts(rest)
	const level = r[0]
	if (r.length === 0) return plain(once("page", () => kidHomePage()))
	if (!isLevelId(level)) return plain(notFoundPage())
	return plain(page(ChildModePage, { level: level as LevelId, unit: num(r[1]), week: num(r[2]) }))
}

/** Settings and the sound recorder are for grown-ups: the sum to ask is picked once per visit. */
function gated(p: Page, once: Once): Opened {
	return { page: p, gate: once("gate", () => ({ ...gateSum(), passed: passedGate() })) }
}

/** The page an address shows, with the atoms as they are now. */
export function openRoute(route: AppRoute, reads: Reads, once: Once): Opened {
	const { settings } = reads
	switch (route._tag) {
		case "Index":
			// A family that has started lands on today's list; a first visit gets the welcome there.
			return plain(once("page", () => todayPage()))
		case "Today":
			return plain(once("page", () => todayPage()))
		case "Setup":
			return plain(once("page", () => setupPage(settings)))
		case "Library":
		case "Lessons":
		case "Search":
			return plain(
				page(
					LibraryPage,
					libraryProps(route.search, setupOf(settings).done ? settings.current.level : null),
				),
			)
		case "Year":
			return plain(once("page", () => yearPage()))
		case "Together": {
			const { level } = settings.current
			const { subjects = {} } = setupOf(settings)
			const { english, world } = subjects
			return plain(once(`page ${level} ${english} ${world}`, () => togetherPage(level, subjects)))
		}
		case "Words": {
			const level = setupOf(settings).subjects?.english ?? settings.current.level
			return plain(once(`words ${level}`, () => weeklyPage("words", level)))
		}
		case "WordsOf": {
			const { level } = route.params
			if (!isLevelId(level)) return plain(notFoundPage())
			return plain(once(`words ${level}`, () => weeklyPage("words", level)))
		}
		case "Mix": {
			const { subjects, catchUp } = setupOf(settings)
			// catching up, the mix waits for the child's own grade
			const level = catchUp?.math
				? settings.current.level
				: (subjects?.math ?? settings.current.level)
			return plain(once(`mix ${level}`, () => weeklyPage("mix", level)))
		}
		case "Book": {
			const level = setupOf(settings).subjects?.english ?? settings.current.level
			return plain(once(`book ${level}`, () => weeklyPage("book", level)))
		}
		case "Records":
			return plain(once("page", () => recordsPage()))
		case "Facts":
			return plain(once("page", () => factsPage()))
		case "Compare":
			return plain(page(ComparePage, {}))
		case "Kids":
			return plain(page(KidsPage, {}))
		case "Changes":
			return plain(page(ChangesPage, {}))
		case "Connect":
			return plain(page(ConnectPage, {}))
		case "Standards":
			return plain(
				page(StandardsPage, isLevelId(route.search.level) ? { level: route.search.level } : {}),
			)
		case "Help":
			return plain(page(HelpPage, {}))
		case "SkillMap":
		case "SkillMapAt": {
			const { level, strand } = route._tag === "SkillMapAt" ? route.params : {}
			const lv: LevelId = isLevelId(level) ? level : settings.current.level
			const st = isStrand(strand) ? strand : (strandsOf(lv)[0] ?? "literacy")
			return plain(page(SkillMapPage, { level: lv, strand: st }))
		}
		case "Progress":
			return plain(
				once("page", () =>
					progressPage(undefined, isLevelId(route.search.level) ? route.search.level : undefined),
				),
			)
		case "OneMinuteRead":
			return plain(once("page", () => minuteRead(reads)))
		case "Review":
			return review("", reads, once)
		case "ChildReview":
			return review("child", reads, once)
		case "ChildLesson": {
			const { id } = route.params
			const lesson = courseLesson(id)
			if (!lesson?.interactive?.screens.length) return plain(notFoundPage())
			return once("player", () =>
				plain(
					playerPage({
						lesson,
						level: lesson.level,
						settings,
						handedToChild: true,
						back: "child",
						record: { _tag: "Lesson", id },
					}),
				),
			)
		}
		case "Level":
			return plain(page(LevelPage, { id: route.params.id }))
		case "Unit":
			return plain(page(UnitPage, { id: route.params.id }))
		case "UnitCrossword": {
			const { id } = route.params
			return plain(once("page", () => crosswordPage(id)))
		}
		case "Warmup":
			return warmup(route.params.id, reads, once)
		case "ComputerPlay":
			// "Thinking like a computer": a fresh practice set at the child's level. Not scored for mastery.
			return once("player", () => {
				const level = settings.current.level
				const lesson = computingPractice(level, Date.now() % 100000)
				return plain(playerPage({ lesson, level, settings, back: "free" }))
			})
		case "Lesson":
		case "LessonsLesson": {
			const { id } = route.params
			return plain(once("page", () => lessonPage(id)))
		}
		case "LessonPlay":
		case "LessonsLessonPlay":
			return lessonPlay(route.params.id, reads, once)
		case "LessonMore": {
			const { id } = route.params
			return plain(once("page", () => freshPage(id)))
		}
		case "PracticeHome":
			return plain(page(PracticeHome, {}))
		case "Practice":
			return practice(route.params["*"])
		case "Play":
			return game("play", route.params["*"], reads, once)
		case "ChildPlay":
			return game("child-play", route.params["*"], reads, once)
		case "CheckPlay":
			return game("check-play", route.params["*"], reads, once)
		case "Check":
			return check(route.params["*"], route.search.at)
		case "ProgressLevel": {
			const { level } = route.params
			if (!isLevelId(level)) return plain(notFoundPage())
			return plain(page(CheckNotesPage, { level }))
		}
		case "ChildHome":
			return child("", once)
		case "Child":
			return child(route.params["*"], once)
		case "Free":
			return plain(page(FreePlayPage, {}))
		case "FreePlay": {
			const custom = reads.customLesson
			if (!custom) return plain(page(FreePlayPage, {}))
			const seed = once("seed", () => Date.now() % 100000)
			return plain(gamePage(freeGame(custom), settings, { seed, back: "free" }))
		}
		case "Games":
		case "ChildGames":
			return plain(
				page(GamesPage, {
					lesson: once("lesson", () => lessonToPlay(reads)),
					child: route._tag === "ChildGames",
				}),
			)
		case "GamesLesson":
		case "ChildGamesLesson":
			return plain(
				page(GamesPage, { lesson: route.params.id, child: route._tag === "ChildGamesLesson" }),
			)
		case "Game":
		case "ChildGame":
			return moving(route.params.style, route.params.id, route._tag === "ChildGame", reads, once)
		case "Settings":
			return gated(
				once("page", () => settingsPage()),
				once,
			)
		case "Sounds":
			return gated(
				once("page", () => soundsPage()),
				once,
			)
		case "NotFound":
			return plain(notFoundPage())
	}
}

// ---------------------------------------------------------------- the component

/** The values kept for each visit, for the latest few visits (a new visit is a new address). */
const visits = new Map<string, Map<string, unknown>>()

function onceFor(visit: string): Once {
	let kept = visits.get(visit)
	if (!kept) {
		kept = new Map()
		visits.set(visit, kept)
		// Keep only the latest few: a visit's page is gone once the address changes.
		for (const old of visits.keys()) if (visits.size > 4) visits.delete(old)
	}
	const store = kept
	return <A>(name: string, make: () => A): A => {
		if (!store.has(name)) store.set(name, make())
		return store.get(name) as A
	}
}

export const RoutePageMessage = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

/** Events for the app: open another page. */
export const RoutePageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

/** A page component, called as a child of this view: `Page(h, { key, props, onEmit })`. */
type Child = (h: unknown, options: unknown) => View.Node<typeof RoutePageMessage.Type>

export const RoutePage = Html.component({
	name: "RoutePage",
	props: Schema.Struct({ route: AppRoute, visit: Schema.String }),
	model: Schema.Null,
	message: RoutePageMessage,
	events: RoutePageEvents,
	reads: {
		settings: Settings,
		attempts: Attempts,
		played: Played,
		log: Log,
		selfChecks: SelfChecks,
		customLesson: CustomLesson,
	},
}).make({
	init: () => null,
	update: {
		RequestedPage: ($, { path }) => $.emit(RoutePageEvents.RequestedPage({ path })),
	},
	view: (h) => {
		const opened = openRoute(h.props.route, h.reads, onceFor(h.props.visit))
		const { component, props } = opened.page
		// Keyed by its props, so a page whose props change mounts afresh.
		const shown = (component as Child)(h, {
			key: JSON.stringify(props),
			props,
			onEmit: {
				RequestedPage: (event: { readonly path: string }) =>
					RoutePageMessage.RequestedPage({ path: event.path }),
			},
		})
		if (!opened.gate) return shown
		return ParentGate(h, { key: "gate", props: opened.gate, slots: { page: shown } })
	},
})
