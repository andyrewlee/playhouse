/**
 * `bun run build`: import every level under content/ (k1 to k3, and g1 to g5 once they exist), check the course against CourseSchema and write generated/course.json, and the lessons app's split of it into
 * generated/app (an outline of every level, and one file per level with its guides, screens and checks).
 * Content warnings are printed and don't fail the build; a schema mismatch or an unreadable file does.
 */
import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import { REPO_ROOT } from "./index"
import {
	ContentSourceLive,
	ImportWarnings,
	ImportWarningsLive,
	buildCourseEffect,
	readTogether,
	summarize,
	writeAppCourse,
	writeCourse,
} from "./pipeline"

const SHOWN_WARNINGS = 20

const program = Effect.gen(function* () {
	const path = yield* Path.Path
	const course = yield* buildCourseEffect(REPO_ROOT)
	const out = path.join(import.meta.dir, "..", "generated", "course.json")
	yield* writeCourse(out, course)
	const appDir = path.join(import.meta.dir, "..", "generated", "app")
	yield* writeAppCourse(
		appDir,
		course,
		yield* readTogether(
			REPO_ROOT,
			course.levels.map((l) => l.id),
		),
	)
	for (const line of summarize(course)) yield* Console.log(line)
	const { warnings } = yield* ImportWarnings
	if (warnings.length) {
		yield* Console.log(`${warnings.length} import warnings (first ${SHOWN_WARNINGS}):`)
		for (const w of warnings.slice(0, SHOWN_WARNINGS)) yield* Console.log("  - " + w)
	}
	yield* Console.log(`wrote ${out}`)
	yield* Console.log(`wrote the app's outline and per-level parts to ${appDir}`)
})

const Live = Layer.mergeAll(ContentSourceLive, ImportWarningsLive).pipe(
	Layer.provideMerge(BunServices.layer),
)

BunRuntime.runMain(program.pipe(Effect.provide(Live)))
