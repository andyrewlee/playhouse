/**
 * The app in the browser: the root (shell/App.ts) mounted with BrowserHost into an element, with
 * the hash router (BrowserRouter.layerHash, routes in the URL's fragment, so the single-file build
 * works from any address with no server), one AtomRegistry for the whole app (every page reads and
 * writes the same atoms, which write through to localStorage; a new mount reads them afresh), and
 * the shell's own duties around navigation:
 *
 * - on every page: name it in the browser tab from its heading and, after the first page, start at
 *   the top and move focus to that heading (a child screen focuses its own prompt instead), so
 *   keyboard and screen reader users hear where they landed;
 * - follow an address set straight on `location.hash` (old links and tests do), and let `go()`
 *   (router.ts) navigate through the router.
 *
 *   Layer.launch(appLayer(document.getElementById("root")!)).pipe(Effect.runFork)
 */
import { Effect, Layer, Stream } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { Router } from "effect/ui"
import { BrowserHost, BrowserRouter } from "effect/ui/html"
import { setNavigator } from "../router"
import { App, newVisit, OpenPage } from "./App"
import { AppRoute } from "./routes"

const TITLE = "Playhouse"

/**
 * On every new page: name it in the browser tab and (after the first page) start at the top and
 * move focus to its heading. It runs once the router has settled, so the new page is in place.
 */
export function onPageShown(moved: boolean): void {
	const main = document.getElementById("main")
	const h1 = main?.querySelector("h1")
	const title = h1?.textContent?.trim()
	document.title = title ? `${title} · ${TITLE}` : TITLE
	if (!moved) return
	window.scrollTo?.(0, 0)
	main?.closest('[data-shell-region="main"]')?.scrollTo?.(0, 0)
	// A child screen focuses its own prompt; a parent page focuses its heading.
	if (!main || main.classList.contains("app-child")) return
	// "#/unit/g3-m01?at=activities" goes on to that part of the page.
	const at = /[?&]at=([\w-]+)/.exec(location.hash)?.[1]
	const part = at ? document.getElementById(at) : null
	// A folded section opens when a link leads to it.
	if (part instanceof HTMLDetailsElement) part.open = true
	const target = part ?? h1 ?? main
	if (target !== main && !target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1")
	target.focus({ preventScroll: true })
	part?.scrollIntoView?.()
}

/** The page title and focus after each navigation, the hash followed, and `go()` wired up. */
const ShellDuties = Layer.effectDiscard(
	Effect.gen(function* () {
		const router = yield* Router.Router
		const run = Effect.runForkWith(yield* Effect.context<never>())
		yield* router.settled.pipe(
			Stream.runForEach((settled) =>
				Effect.sync(() => onPageShown(settled.location.action !== "initial" && !settled.quiet)),
			),
			Effect.forkScoped,
		)
		const follow = () => {
			const want = window.location.hash.length > 1 ? window.location.hash : "#/"
			if (router.location().url !== want) run(router.navigate(want, { replace: true }))
		}
		yield* Effect.acquireRelease(
			Effect.sync(() => {
				window.addEventListener("hashchange", follow)
				setNavigator((href) => run(router.navigate(href)))
			}),
			() =>
				Effect.sync(() => {
					window.removeEventListener("hashchange", follow)
					setNavigator(null)
				}),
		)
	}),
)

/** The root's first props: the route the address names, as the first visit. */
const firstProps = Router.props(AppRoute).pipe(
	Effect.map(({ route }) => ({ route, visit: newVisit() })),
)

/**
 * The whole app, mounted into `container` for as long as the Layer is built, over a fresh
 * AtomRegistry (or the one given, for tests that look at the atoms).
 */
export const appLayer = (
	container: HTMLElement,
	options: { readonly registry?: AtomRegistry.AtomRegistry | undefined } = {},
) =>
	Layer.mergeAll(
		// The shell names the tab from each page's heading, so the host leaves the head alone.
		BrowserHost.mount(App, firstProps, container, { head: false }),
		ShellDuties,
	).pipe(
		Layer.provide(OpenPage.layer),
		Layer.provideMerge(
			// Focus and the tab title are the shell's (above); saved Models aren't restored, so a page
			// opened again starts afresh, as it always has.
			BrowserRouter.layerHash({ routes: AppRoute, announce: false, focus: false, restore: false }),
		),
		Layer.provide(
			options.registry
				? Layer.succeed(AtomRegistry.AtomRegistry, options.registry)
				: AtomRegistry.layer,
		),
		Layer.provide(BrowserHost.layer()),
	)
