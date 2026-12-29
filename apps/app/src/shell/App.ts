/**
 * The app's root, in Effect UI: uicontext's AppShell with the sidebar (Sidebar.ts) around the
 * grown-up pages, and the page, behind the level gate (LevelGate), with the wiggle-break reminder
 * over the practice games (BreakReminder).
 *
 * The root holds the route. The first one comes in through its props and every later one as a
 * message from the Router (BrowserRouter.layerHash, in shell/host.ts), each with a new visit id, so
 * a new address mounts a fresh page (shell/RoutePage.ts). Pages ask for other pages with a
 * `RequestedPage` event, which the root turns into a navigation.
 *
 * Child screens (the practice games, the course players and Hand to child) take the whole screen:
 * no shell, and <main> in child mode.
 */
import type { LevelId } from "@playhouse/curriculum"
import { AppShell } from "@playhouse/uicontext/AppShell"
import { only } from "@playhouse/uicontext/Emit"
import { Effect, Schema, Stream } from "effect"
import { Command, Router, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { levelsForPage } from "../course/parts"
import { dayOf } from "../engine/mastery"
import { touchedSet } from "../parent/plan"
import { setupOf } from "../state/setup"
import { hrefOf } from "../router"
import { minuteReadLevel, yearLessons } from "../parent/year"
import { Cover } from "../account/Account"
import { AccountNotice } from "../islands/account/AccountNotice"
import { Covered } from "../islands/account/Covered"
import { Attempts, Log, Played, Settings } from "../islands/atoms"
import { BreakReminder } from "./BreakReminder"
import { LevelGate } from "./LevelGate"
import { RoutePage } from "./RoutePage"
import { AppRoute, libraryOf, pathOf, queryOf } from "./routes"
import { Brand, PageRef, Sidebar } from "./Sidebar"

/** Child play routes: full screen, no grown-up chrome. */
const PLAY_HEADS = new Set(["play", "child-play", "free-play", "check-play", "game", "child-game"])

/** Course screen players (they keep their own screen-time limits, so no break reminder on top). */
const SCREEN_HEADS = new Set(["review", "child-review", "child-lesson", "warmup", "computer-play"])

/** Pages that read only the course's outline, so they open without waiting for a level. */
const OUTLINE_HEADS = new Set(["library", "lessons", "search", "kids", "changes", "connect"])

/** Pages laid out for a day: what is on today's list, and the day a tick goes down on. */
const DATED_HEADS = new Set(
	"today year together words mix book records progress child lesson lessons facts".split(" "),
)

const today = () => dayOf(new Date().toISOString())

/** Something a page laid out afresh would take away: an open dialog, a round of facts, or words being typed. */
const inHand = () =>
	document.querySelector("dialog[open], .fact-ask") !== null ||
	/^(?:input|textarea|select)$/iu.test(document.activeElement?.tagName ?? "")

/** A page can stay open overnight: tells the app once its day is over and nothing is in hand on it. */
const nextDay = Stream.suspend(() => {
	const opened = today()
	return Stream.merge(
		Stream.tick("30 seconds"),
		Stream.fromEventListener(document, "visibilitychange"),
	).pipe(
		Stream.filter(() => today() !== opened && !inHand()),
		Stream.take(1),
	)
})

/** The path split into parts. */
const parts = (path: string): string[] => path.split("/").filter(Boolean)

function isCoursePlay(p: string[]): boolean {
	return (
		((p[0] === "lesson" || p[0] === "lessons") && p[2] === "play") || SCREEN_HEADS.has(p[0] ?? "")
	)
}

/** Whether a page is laid out for a day. A lesson being played is not: it goes on past midnight. */
const isDated = (p: string[]): boolean =>
	p.length === 0 || (DATED_HEADS.has(p[0]!) && !isCoursePlay(p))

/** Where the "All done" of a break goes: the child's own home when the child started the game there. */
function breakHome(p: string[]): string {
	if (p[0] === "child-game") return "child"
	return p[0] === "child-play" && p[1] ? `child/${p.slice(1, 4).join("/")}` : ""
}

let visits = 0

/** A new visit's id: every new address is a visit, and its page mounts afresh. */
export const newVisit = (): string => `${++visits}-${Math.random().toString(36).slice(2, 8)}`

/** Opens another page of the app by its path, as pages ask for it ("lessons?q=cat"). */
export class OpenPage extends Command.Service<OpenPage>()("app/OpenPage", {
	args: { path: Schema.String },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const router = yield* Router.Router
			return ({ path }) => router.navigate(hrefOf(path)).pipe(Effect.asVoid)
		}),
	)
}

export const AppMessage = UiSchema.TaggedEnum({
	ChangedRoute: { route: AppRoute, visit: Schema.String },
	/** The day the page was laid out for is over. */
	DayPassed: { visit: Schema.String },
	RequestedPage: { path: Schema.String },
})

const AppState = Schema.Struct({ route: AppRoute, visit: Schema.String })

export const App = Html.component({
	name: "App",
	props: AppState,
	model: AppState,
	message: AppMessage,
	reads: { settings: Settings, attempts: Attempts, played: Played, log: Log, cover: Cover },
}).make({
	init: ($) => ({ route: $.props.route, visit: $.props.visit }),
	update: {
		// The same address again keeps its page.
		ChangedRoute: ($, { route, visit }) =>
			AppRoute.print(route) === AppRoute.print($.model.route)
				? { ...$.model, route }
				: { route, visit },
		DayPassed: ($, { visit }) => ({ ...$.model, visit }),
		RequestedPage: ($, { path }) => $.run(OpenPage.make({ path })),
	},
	subscriptions: ({ model }) => [
		isDated(parts(pathOf(model.route))) &&
			Subscription.make("day", model.visit, () =>
				Stream.map(nextDay, () => AppMessage.DayPassed({ visit: newVisit() })),
			),
		Router.subscription(AppRoute, model.route, (route) =>
			AppMessage.ChangedRoute({ route, visit: newVisit() }),
		),
	],
	view: (h, model) => {
		const { settings, attempts, played, log, cover } = h.reads
		const { route } = model
		const path = pathOf(route)
		const p = parts(path)
		const coursePlay = isCoursePlay(p)
		const playing = PLAY_HEADS.has(p[0] ?? "") || coursePlay
		const child = playing || p[0] === "child" || p[0] === "child-games"
		const query = queryOf(route)
		const filters = new URLSearchParams()
		const library = libraryOf(route)
		for (const key of ["grade", "subject", "kind"] as const) {
			const value = library?.[key]
			if (value) filters.set(key, value)
		}
		const requested = {
			RequestedPage: (e: { readonly path: string }) => AppMessage.RequestedPage({ path: e.path }),
		}
		// Before the first screen attempt, a different subject grade has no history to load it by.
		const tried = touchedSet(attempts, played)
		if (
			["", "today", "child", "review", "child-review", "warmup", "progress", "year"].includes(
				p[0] ?? "",
			)
		)
			for (const lesson of yearLessons(settings) ?? []) tried.add(lesson.id)
		const levels = OUTLINE_HEADS.has(p[0] ?? "")
			? []
			: levelsForPage(
					path,
					settings.current.level as LevelId,
					tried,
					undefined,
					p[0] === "one-minute-read"
						? minuteReadLevel({ settings, attempts, played, log }, dayOf(new Date().toISOString()))
						: p[0] === "book" || p[0] === "together"
							? setupOf(settings).subjects?.english
							: undefined,
				)
		const page = [
			LevelGate(h, {
				props: { levels },
				slots: {
					page: RoutePage(h, {
						key: model.visit,
						props: { route, visit: model.visit },
						onEmit: requested,
					}),
				},
			}),
			BreakReminder(h, {
				props: {
					minutes: settings.breakMinutes,
					active: playing && !coursePlay,
					name: settings.name.trim(),
					home: breakHome(p),
				},
				onEmit: requested,
			}),
		]
		const calm = settings.reduceMotion ? "reduce-motion" : undefined
		// A child's page waits under the cover too while another kid's day is on its way.
		if (child && cover === null)
			return h.main
				.key("child")
				.attrs({ id: "main", tabindex: "-1" })
				.class("app app-child", calm)
				.children(page)
		return AppShell(h, {
			key: "shell",
			props: { label: "Playhouse menu", title: "Playhouse", storageKey: "playhouse-shell" },
			onEmit: only({}),
			slots: {
				sidebarHeader: Brand(h),
				sidebar: Sidebar(h, {
					key: query,
					props: {
						// the bare address opens Today (RoutePage.ts)
						head: p[0] ?? "today",
						query,
						filters: filters.toString(),
					},
					onEmit: requested,
				}),
				main: h.div.children(
					h.div
						.key("page")
						.ref(PageRef)
						.attrs({ id: "main", tabindex: "-1", inert: cover === null ? undefined : "" })
						.class("app-page", calm)
						.children([AccountNotice(h, { key: "account", props: {} }), ...page]),
					cover !== null && Covered(h, cover),
				),
			},
		})
	},
})
