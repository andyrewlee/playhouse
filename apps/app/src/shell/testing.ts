/**
 * For tests in a simulated browser (happy-dom): the whole app, or one page, mounted with Effect UI's
 * BrowserHost into an element, as the app mounts itself.
 *
 *   const app = await mountApp(host)            // the app at location.hash
 *   await act(() => button.click())              // then look at the page
 *   await app.unmount()
 *
 *   const page = await mountPage(progressPage("2026-12-16"), host)
 *
 * `act` runs a step and then waits for Effect UI to finish what the step set off (Commands,
 * renders, navigation), as React's `act` did for the earlier React app. A mounted page reads and writes the
 * app's atoms through its own AtomRegistry (a fresh one over this device's localStorage unless one
 * is given), and a page it asks for (`RequestedPage`) is opened with `go()` (router.ts), unless
 * `onEmit` handles its events.
 */
import { Effect, Exit, Layer, Scope } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { BrowserHost } from "effect/ui/html"
import { go } from "../router"
import { appLayer } from "./host"
import type { Page } from "./pages"

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Runs `step`, then waits for Effect UI to flush what it set off. */
export async function act(step?: () => unknown): Promise<void> {
	await step?.()
	await sleep(0)
	await sleep(0)
}

export interface Mounted {
	/** The element it is mounted in. */
	readonly host: HTMLElement
	/** The atoms the app or page reads and writes. */
	readonly registry: AtomRegistry.AtomRegistry
	/** Unmounts it: its listeners go, and any Command still running is interrupted. */
	readonly unmount: () => Promise<void>
}

/**
 * Closes the scope as leaving a page does: without waiting on a step that can't be cut short (a
 * microphone the browser is still opening lets go once it opens), so it waits a moment at most.
 */
const closer = (scope: Scope.Closeable) => async () => {
	await Promise.race([Effect.runPromise(Scope.close(scope, Exit.void)), sleep(50)])
	await sleep(0)
}

/** The whole app (shell/App.ts), with its hash router, at the address in `location.hash`. */
export async function mountApp(host: HTMLElement): Promise<Mounted> {
	const scope = Scope.makeUnsafe()
	const registry = AtomRegistry.make()
	await Effect.runPromise(Layer.buildWithScope(appLayer(host, { registry }), scope))
	await act()
	return { host, registry, unmount: closer(scope) }
}

/** An event a page emits: `{ _tag: "RequestedPage", path: "progress" }` and the like. */
export interface PageEvent {
	readonly _tag: string
	readonly path?: string | undefined
}

/** One page, mounted as the app mounts it. */
export async function mountPage(
	page: Page,
	host: HTMLElement,
	options: {
		readonly onEmit?: ((event: PageEvent) => void) | undefined
		readonly registry?: AtomRegistry.AtomRegistry | undefined
	} = {},
): Promise<Mounted> {
	const scope = Scope.makeUnsafe()
	const registry = options.registry ?? AtomRegistry.make()
	const onEmit =
		options.onEmit ??
		((event: PageEvent) => {
			if (event._tag === "RequestedPage") go(event.path ?? "")
		})
	await Effect.runPromise(
		(
			BrowserHost.mountEffect(page.component as never, page.props as never, host, {
				head: false,
				onEmit,
			} as never) as Effect.Effect<unknown, never, Scope.Scope | AtomRegistry.AtomRegistry>
		).pipe(Scope.provide(scope), Effect.provideService(AtomRegistry.AtomRegistry, registry)),
	)
	await act()
	return { host, registry, unmount: closer(scope) }
}
