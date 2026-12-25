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
import { Effect, Schema } from "effect"
import { Command, Router, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { levelsForPage } from "../course/parts"
import { touchedSet } from "../parent/plan"
import { hrefOf } from "../router"
import { readLevelOf } from "../state/setup"
import { Cover } from "../account/Account"
import { AccountNotice } from "../islands/account/AccountNotice"
import { Covered } from "../islands/account/Covered"
import { Attempts, Played, Settings } from "../islands/atoms"
import { BreakReminder } from "./BreakReminder"
import { LevelGate } from "./LevelGate"
import { RoutePage } from "./RoutePage"
import { AppRoute, pathOf, queryOf } from "./routes"
import { Brand, PageRef, Sidebar } from "./Sidebar"

/** Child play routes: full screen, no grown-up chrome. */
const PLAY_HEADS = new Set(["play", "child-play", "free-play", "check-play", "game", "child-game"])

/** Course screen players (they keep their own screen-time limits, so no break reminder on top). */
const SCREEN_HEADS = new Set(["review", "child-review", "child-lesson", "warmup", "computer-play"])

/** Pages that read only the course's outline, so they open without waiting for a level. */
const OUTLINE_HEADS = new Set(["library", "lessons", "search", "kids", "changes", "connect"])

/** The path split into parts. */
const parts = (path: string): string[] => path.split("/").filter(Boolean)

function isCoursePlay(p: string[]): boolean {
	return (
		((p[0] === "lesson" || p[0] === "lessons") && p[2] === "play") || SCREEN_HEADS.has(p[0] ?? "")
	)
}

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
	RequestedPage: { path: Schema.String },
})

const AppState = Schema.Struct({ route: AppRoute, visit: Schema.String })

export const App = Html.component({
	name: "App",
	props: AppState,
	model: AppState,
	message: AppMessage,
	reads: { settings: Settings, attempts: Attempts, played: Played, cover: Cover },
}).make({
	init: ($) => ({ route: $.props.route, visit: $.props.visit }),
	update: {
		// The same address again keeps its page.
		ChangedRoute: ($, { route, visit }) =>
			AppRoute.print(route) === AppRoute.print($.model.route)
				? { ...$.model, route }
				: { route, visit },
		RequestedPage: ($, { path }) => $.run(OpenPage.make({ path })),
	},
	subscriptions: ({ model }) => [
		Router.subscription(AppRoute, model.route, (route) =>
			AppMessage.ChangedRoute({ route, visit: newVisit() }),
		),
	],
	view: (h, model) => {
		const { settings, attempts, played, cover } = h.reads
		const { route } = model
		const path = pathOf(route)
		const p = parts(path)
		const coursePlay = isCoursePlay(p)
		const playing = PLAY_HEADS.has(p[0] ?? "") || coursePlay
		const child = playing || p[0] === "child" || p[0] === "child-games"
		const query = queryOf(route)
		const requested = {
			RequestedPage: (e: { readonly path: string }) => AppMessage.RequestedPage({ path: e.path }),
		}
		const levels = OUTLINE_HEADS.has(p[0] ?? "")
			? []
			: levelsForPage(
					path,
					settings.current.level as LevelId,
					touchedSet(attempts, played),
					undefined,
					readLevelOf(settings),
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
		if (child)
			return h.main
				.key("child")
				.attrs({ id: "main", tabindex: "-1" })
				.class("app app-child", calm)
				.children(page)
		return AppShell(h, {
			key: "shell",
			props: { label: "Playhouse", title: "Playhouse", storageKey: "playhouse-shell" },
			onEmit: only({}),
			slots: {
				sidebarHeader: Brand(h),
				sidebar: Sidebar(h, {
					key: query,
					props: {
						// the bare address opens Today (RoutePage.ts)
						head: p[0] ?? "today",
						query,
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
