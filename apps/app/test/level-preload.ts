/**
 * The tests see the whole course, as before the app split it by level: every part the content build
 * wrote is added to the app's store straight from disk (course/parts.ts). The tests of the store and
 * the gate make their own stores.
 */
import { readdirSync, readFileSync } from "node:fs"
import type { LevelPart } from "@playhouse/curriculum"
import { PARTS } from "../src/course/parts"

const dir = new URL("../../../packages/content/generated/app/", import.meta.url)
for (const name of readdirSync(dir)) {
	if (/^level-.+\.json$/.test(name))
		PARTS.add(JSON.parse(readFileSync(new URL(name, dir), "utf8")) as LevelPart)
}
