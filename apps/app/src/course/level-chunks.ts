/**
 * Registers the built level parts with the app's store (course/parts.ts). Imported only by main.ts,
 * because `import.meta.glob` is Vite's: each `level-<id>.json` the content build writes becomes its
 * own chunk, loaded the first time a page needs that level (and kept by the service worker for
 * offline use once loaded). The single-file build inlines them all. A new level's part is picked up
 * by the glob with no change here.
 */
import type { LevelPart, Together } from "@playhouse/curriculum"
import { PARTS } from "./parts"
import { setTogetherLoader } from "./together"

const DIR = "../../../../packages/content/generated/app/"

const parts = import.meta.glob<LevelPart>(
	"../../../../packages/content/generated/app/level-*.json",
	{ import: "default" },
)

PARTS.setLoader((level) => {
	const load = parts[`${DIR}level-${level}.json`]
	return load ? load() : Promise.reject(new Error(`No part was built for level ${level}.`))
})

const together = import.meta.glob<Together>(
	"../../../../packages/content/generated/app/together-*.json",
	{ import: "default" },
)

setTogetherLoader((level) => {
	const load = together[`${DIR}together-${level}.json`]
	return load ? load() : Promise.reject(new Error(`No books were built for level ${level}.`))
})
