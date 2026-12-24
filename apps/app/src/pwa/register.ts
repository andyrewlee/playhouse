/**
 * Registers the service worker (see pwa/sw.ts) so the lessons keep working offline. Only in a
 * production build that is not the single-file build, and only over https or on this computer
 * (localhost), where browsers allow service workers. Nothing is sent anywhere.
 */

export function canRegister(
	env: { prod: boolean; mode: string },
	location: { protocol: string; hostname: string },
	supported: boolean,
): boolean {
	if (!env.prod || env.mode === "single" || !supported) return false
	if (location.protocol === "https:") return true
	return (
		location.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
	)
}

export function registerServiceWorker(): void {
	if (typeof window === "undefined" || typeof navigator === "undefined") return
	const env = { prod: import.meta.env.PROD, mode: import.meta.env.MODE }
	if (!canRegister(env, window.location, "serviceWorker" in navigator)) return
	const register = () => {
		navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {
			// Offline use is a bonus: the app works the same without it.
		})
	}
	if (document.readyState === "complete") register()
	else window.addEventListener("load", register, { once: true })
}
