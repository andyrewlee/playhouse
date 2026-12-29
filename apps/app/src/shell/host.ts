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
 * The first page moves only to the part its address names, if it names one.
 */
export function onPageShown(moved: boolean, place = 0, first = false): void {
	const main = document.getElementById("main")
	const h1 = main?.querySelector("h1")
	const title = h1?.textContent?.trim()
	document.title = title ? `${title} · ${TITLE}` : TITLE
	// "#/unit/g3-m01?at=activities" goes on to that part of the page.
	const at = /[?&]at=([\w-]+)/.exec(location.hash)?.[1]
	if (!moved) {
		// Moving between two sections of the same page changes only the query.
		// The router keeps that move quiet, but the named section still needs to open.
		if (at) goToPart(at, first ? undefined : document.activeElement)
		return
	}
	window.scrollTo?.(0, 0)
	main?.closest('[data-shell-region="main"]')?.scrollTo?.(0, 0)
	// A child screen focuses its own prompt; a parent page focuses its heading.
	if (!main || main.classList.contains("app-child")) return
	const part = at ? partOf(at) : null
	const start = part ?? h1 ?? main
	focusOn(start)
	if (place > 0) keepPlace(place)
	else if (part) part.scrollIntoView?.()
	else if (at) goToPart(at, start)
}

/** The part an address names: "checks" is also the one under the heading "checks-title". */
const partOf = (at: string): HTMLElement | null =>
	document.getElementById(at) ?? document.getElementById(`${at}-title`)

function focusOn(target: HTMLElement): void {
	// A folded section opens when a link leads to it.
	if (target instanceof HTMLDetailsElement) target.open = true
	if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1")
	target.focus({ preventScroll: true })
}

/**
 * The part may still be on its way, with its level: look for it for a few seconds, unless the reader has
 * gone on from where the page `start`ed them.
 */
function goToPart(at: string, start?: Element | null, tries = 300, hash = location.hash): void {
	if (location.hash !== hash) return
	if (start?.isConnected && document.activeElement !== start) return
	const main = document.getElementById("main")
	if (main?.classList.contains("app-child")) return
	const part = partOf(at)
	if (part) {
		focusOn(part)
		part.scrollIntoView?.()
	} else if (tries > 0) requestAnimationFrame(() => goToPart(at, start, tries - 1, hash))
}

const scroller = () =>
	document.getElementById("main")?.closest<HTMLElement>('[data-shell-region="main"]') ?? null

/** Going back returns to where the page was left, once enough of it is there to scroll that far. */
function keepPlace(top: number, tries = 40): void {
	const box = scroller()
	if (!box) return
	box.scrollTop = top
	if (Math.abs(box.scrollTop - top) > 2 && tries > 0)
		requestAnimationFrame(() => keepPlace(top, tries - 1))
}

/** The page title and focus after each navigation, the hash followed, and `go()` wired up. */
const ShellDuties = Layer.effectDiscard(
	Effect.gen(function* () {
		const router = yield* Router.Router
		const run = Effect.runForkWith(yield* Effect.context<never>())
		// Where each page of this visit was left, by its place in the history: a page is left by a
		// press on it, or by the browser's own back and forward buttons.
		const places = new Map<number, number>()
		// The shell closes its drawer for links. A search submitted with Enter has no link.
		const submitted = (event: Event) => {
			if (!(event.target instanceof HTMLElement) || !event.target.matches('form[role="search"]'))
				return
			const drawer = event.target.closest<HTMLElement>('[data-shell-region="sidebar"][popover]')
			if (drawer?.hidePopover && drawer.matches(":popover-open")) drawer.hidePopover()
		}
		const leaving = () => {
			const box = scroller()
			if (box) places.set(router.location().index, box.scrollTop)
		}
		yield* Effect.acquireRelease(
			Effect.sync(() => {
				document.addEventListener("click", leaving, true)
				document.addEventListener("submit", submitted, true)
				window.addEventListener("popstate", leaving, true)
			}),
			() =>
				Effect.sync(() => {
					document.removeEventListener("click", leaving, true)
					document.removeEventListener("submit", submitted, true)
					window.removeEventListener("popstate", leaving, true)
				}),
		)
		yield* router.settled.pipe(
			Stream.runForEach((settled) =>
				Effect.sync(() => {
					const { action, index } = settled.location
					onPageShown(
						action !== "initial" && !settled.quiet,
						action === "pop" ? places.get(index) : 0,
						action === "initial",
					)
				}),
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
