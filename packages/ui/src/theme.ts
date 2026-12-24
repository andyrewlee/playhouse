import { STORAGE_KEY } from "./theme-script"

export type Theme = "light" | "dark"

/** The event `applyTheme` sends on window, for anything showing the current theme. */
export const THEME_CHANGE_EVENT = "playhouse:theme"

/** Light or dark grown-up pages: on <html> now, and kept on this device for the next visit. */
export const applyTheme = (theme: Theme): void => {
	const root = document.documentElement
	root.classList.remove("light", "dark")
	root.classList.add(theme)
	root.style.colorScheme = theme
	window.dispatchEvent(new Event(THEME_CHANGE_EVENT))
	try {
		localStorage.setItem(STORAGE_KEY, theme)
	} catch {
		// private mode: the theme still applies for this visit
	}
}
