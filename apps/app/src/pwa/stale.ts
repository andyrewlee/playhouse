/**
 * A tab can stay open while a new version of Playhouse goes out. A level it hasn't opened yet is then
 * asked for by a name the server no longer has, and no "Try again" can bring it. A new page has the new
 * names, so the tab starts again: once, never while a child is in the middle of something, and not
 * offline, where the page would only say the same.
 */
import { busy } from "../account/Account"

const KEY = "playhouse-restarted"
/** A second failure this soon isn't about versions: the page says what is wrong instead. */
const AGAIN_MS = 60_000

export function startAgainWhenStale(restart: () => void = () => location.reload()): () => void {
	const failed = () => {
		if (!navigator.onLine || busy()) return
		try {
			if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < AGAIN_MS) return
			sessionStorage.setItem(KEY, String(Date.now()))
		} catch {
			// with nowhere to note it, it could start again for ever
			return
		}
		restart()
	}
	// Vite says so when a part of the app can't be loaded.
	window.addEventListener("vite:preloadError", failed)
	return () => window.removeEventListener("vite:preloadError", failed)
}
