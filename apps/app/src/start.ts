/** The app itself, loaded by main.ts once it knows whose course this is. */
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
// Before the app: where each level's part of the course comes from (course/parts.ts).
import "./course/level-chunks"
import { onWork, watchPendingRecords } from "./account/Account"
import { followTabs } from "./account/tabs"
import { loadClips } from "./engine/clips"
import { appLayer } from "./shell/host"
import { WORK_ATOMS, logFailedAtom, progressFailedAtom } from "./state/atoms"

export const start = (root: HTMLElement): void => {
	Layer.launch(
		Layer.unwrap(
			Effect.map(AtomRegistry.AtomRegistry, (registry) => {
				// Another device's work came in: show it in place, with no new page.
				onWork((changed) => {
					for (const key of changed) registry.refresh<unknown>(WORK_ATOMS[key])
				})
				watchPendingRecords(() => registry.get(logFailedAtom) || registry.get(progressFailedAtom))
				followTabs(registry)
				return appLayer(root, { registry })
			}),
		).pipe(Layer.provide(AtomRegistry.layer)),
	).pipe(Effect.runFork)
	// The grown-up's recorded letter sounds, from this device, so lessons can play them.
	void loadClips()
}
