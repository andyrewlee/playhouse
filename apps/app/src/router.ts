/**
 * Navigation for code outside the app's components (tests, old callers): `go("lessons")`. The
 * app's shell (shell/host.ts) hands its router here while it runs; with no app mounted, `go` moves
 * the hash, which is where the app reads its address from.
 */
let navigate: ((href: string) => void) | null = null

/** Called by the app's shell when its router starts (and with null when it stops). */
export function setNavigator(next: ((href: string) => void) | null): void {
	navigate = next
}

/** The app's address for a path like "lesson/k1-u01-l1" (a leading "#/" or "/" is fine). */
export const hrefOf = (path: string): string => `#/${path.replace(/^#?\/?/, "")}`

/** Go to a path like "lesson/k1-u01-l1" (no leading #/ needed). */
export function go(path: string): void {
	const href = hrefOf(path)
	if (navigate) navigate(href)
	else window.location.hash = href
	window.scrollTo?.(0, 0)
}
