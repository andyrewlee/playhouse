/** The app itself, loaded by main.ts once it knows whose course this is. */
import { Effect, Layer } from "effect"
// Before the app: where each level's part of the course comes from (course/parts.ts).
import "./course/level-chunks"
import { loadClips } from "./engine/clips"
import { appLayer } from "./shell/host"

export const start = (root: HTMLElement): void => {
	Layer.launch(appLayer(root)).pipe(Effect.runFork)
	// The grown-up's recorded letter sounds, from this device, so lessons can play them.
	void loadClips()
}
