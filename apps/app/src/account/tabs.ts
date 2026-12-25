/**
 * Two tabs or windows of one browser share its storage, but each has read it into its own atoms.
 * A save writes out all that a tab knows, so a tab that didn't hear of the other's work would write
 * over it. The browser tells every other tab which key was written: that part is read again here.
 */
import type { StateKey } from "@playhouse/family/api"
import type { AtomRegistry } from "effect/reactivity"
import { WORK_ATOMS } from "../state/atoms"
import { busy, elsewhere } from "./Account"
import { STORED } from "./Device"

const KEYS = Object.keys(STORED) as StateKey[]

/** Keeps this tab's atoms the same as the storage other tabs write to. Gives back how to stop. */
export const followTabs = (registry: AtomRegistry.AtomRegistry): (() => void) => {
	/** A game is drawn for its settings, so new ones wait until the child is out of it. */
	let settingsWait = false
	const read = (key: StateKey) => {
		if (key === "settings" && busy()) settingsWait = true
		else registry.refresh<unknown>(WORK_ATOMS[key])
	}
	const written = ({ key }: StorageEvent) => {
		// another kid's work is not this page's to show: Account.ts starts it again
		if (elsewhere()) return
		for (const each of KEYS) if (key === null || key === STORED[each]) read(each)
	}
	const settle = () => {
		if (!settingsWait || busy()) return
		settingsWait = false
		read("settings")
	}
	const later = () => void setTimeout(settle, 0)
	window.addEventListener("storage", written)
	window.addEventListener("hashchange", later)
	document.addEventListener("focusout", later)
	return () => {
		window.removeEventListener("storage", written)
		window.removeEventListener("hashchange", later)
		document.removeEventListener("focusout", later)
	}
}
