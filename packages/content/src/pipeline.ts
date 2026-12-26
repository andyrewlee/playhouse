/**
 * The content build as an Effect program.
 *
 *   ContentSource  loads content/ once through Effect's FileSystem into an in-memory snapshot.
 *   ImportWarnings collects the importers' warnings (a half-written lesson warns, it never fails the build).
 *   buildCourseEffect runs the K1, K2 and K3 importers on the snapshot, then decodes the result with CourseSchema,
 *                  so a course.json that doesn't match the model fails the build instead of reaching the app.
 */
import { libraryOf } from "./library"
import {
	BandSchema,
	BooksSchema,
	MixSchema,
	ReadingSchema,
	ReadAloudSchema,
	WordsSchema,
	bandOf,
	splitCourse,
	type Course,
	type LevelId,
	type Together,
} from "@playhouse/curriculum"
import { officialText } from "@playhouse/curriculum/official"
import { CourseSchema, decodeCourse } from "@playhouse/curriculum/schema"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as Schema from "effect/Schema"
import { buildCourse } from "./index"
import { withPlainLevels } from "./plain-levels"
import { snapshotFiles, TEXT_FILE, type ContentFiles } from "./lib/files"
import { ImportReport } from "./lib/util"

// ---------------------------------------------------------------------------------------------
// Errors

/** A file or folder under content/ couldn't be read. */
export class ContentReadError extends Schema.TaggedError<
	ContentReadError,
	{ readonly brand: unique symbol }
>()("ContentReadError", {
	path: Schema.String,
	message: Schema.String,
}) {}

/** The imported course doesn't match the course schema. */
export class CourseInvalid extends Schema.TaggedError<
	CourseInvalid,
	{ readonly brand: unique symbol }
>()("CourseInvalid", {
	message: Schema.String,
}) {}

/** course.json couldn't be written. */
export class CourseWriteError extends Schema.TaggedError<
	CourseWriteError,
	{ readonly brand: unique symbol }
>()("CourseWriteError", {
	path: Schema.String,
	message: Schema.String,
}) {}

// ---------------------------------------------------------------------------------------------
// Services

export interface ContentSourceShape {
	/** Every file under root: text for Markdown, JSON and YAML, existence only for PDFs and pictures. */
	readonly snapshot: (root: string) => Effect.Effect<ContentFiles, ContentReadError>
}

export class ContentSource extends Context.Service<ContentSource, ContentSourceShape>()(
	"rfk/content/ContentSource",
) {}

/** Reads through Effect's FileSystem and Path, so it runs on Bun (BunServices.layer) or any other platform layer. */
export const ContentSourceLive = Layer.effect(
	ContentSource,
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const path = yield* Path.Path
		const readError = (p: string) => (e: { readonly message: string }) =>
			new ContentReadError({ path: p, message: e.message })

		const snapshot = (root: string) =>
			Effect.gen(function* () {
				const files = new Map<string, string | null>()
				const dirs = new Map<string, readonly string[]>()
				if (!(yield* fs.exists(root).pipe(Effect.mapError(readError(root)))))
					return snapshotFiles({ files, dirs })
				const visit = (dir: string): Effect.Effect<void, ContentReadError> =>
					Effect.gen(function* () {
						const entries = yield* fs
							.readDirectoryEntries(dir)
							.pipe(Effect.mapError(readError(dir)))
						const kept = entries.filter((e) => e.name !== "__pycache__" && !e.name.startsWith("."))
						dirs.set(dir, kept.map((e) => e.name).sort())
						yield* Effect.forEach(
							kept,
							(e) => {
								const p = path.join(dir, e.name)
								if (e.type === "Directory") return visit(p)
								if (!TEXT_FILE.test(e.name)) return Effect.sync(() => void files.set(p, null))
								return fs.readFileString(p).pipe(
									Effect.mapError(readError(p)),
									Effect.map((text) => void files.set(p, text)),
								)
							},
							{ concurrency: 16, discard: true },
						)
					})
				yield* visit(root)
				return snapshotFiles({ files, dirs })
			}).pipe(Effect.withSpan("ContentSource.snapshot", { attributes: { root } }))

		return { snapshot }
	}),
)

/** The import report for one build. */
export class ImportWarnings extends Context.Service<ImportWarnings, ImportReport>()(
	"rfk/content/ImportWarnings",
) {}

export const ImportWarningsLive = Layer.sync(ImportWarnings)(() => new ImportReport())

// ---------------------------------------------------------------------------------------------
// Programs

/** Each level's units numbered 1, 2, 3 as a parent reads them: the source numbers leave gaps between subjects. */
export const withUnitsCounted = (course: Course): Course => ({
	...course,
	levels: course.levels.map((level) => ({
		...level,
		units: level.units
			.toSorted((a, b) => a.number - b.number)
			.map((unit, i) => ({ ...unit, number: i + 1 })),
	})),
})

/** Import every level from repoRoot/content and check the result against CourseSchema. */
export const buildCourseEffect = Effect.fn("buildCourse")(function* (
	repoRoot: string,
	generatedAt?: string,
) {
	const source = yield* ContentSource
	const report = yield* ImportWarnings
	const path = yield* Path.Path
	const files = yield* source.snapshot(path.join(repoRoot, "content"))
	const course = yield* Effect.sync(() =>
		withUnitsCounted(withPlainLevels(buildCourse(repoRoot, report, files, generatedAt))),
	)
	yield* checkCourse(course)
	return course
})

/** Decode the course exactly as it will be written (through JSON), failing on any mismatch with the schema. */
export const checkCourse = (course: Course) =>
	decodeCourse(JSON.parse(JSON.stringify(course))).pipe(
		Effect.asVoid,
		Effect.mapError((e) => new CourseInvalid({ message: e.message })),
	)

/**
 * Write one built file so that whoever is reading it, such as a running app or its tests, never sees
 * it missing or half written: left alone when it already says this, otherwise swapped in whole.
 */
const settle = (file: string, text: string) =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const now = yield* fs.readFileString(file).pipe(Effect.orElseSucceed(() => null))
		if (now === text) return
		const next = `${file}.${process.pid}.tmp`
		yield* fs.writeFileString(next, text)
		yield* fs.rename(next, file)
	})

/** Write course.json, creating its folder. */
export const writeCourse = (out: string, course: Course) =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const path = yield* Path.Path
		const fail = (e: { readonly message: string }) =>
			new CourseWriteError({ path: out, message: e.message })
		yield* fs.makeDirectory(path.dirname(out), { recursive: true }).pipe(Effect.mapError(fail))
		yield* settle(out, JSON.stringify(course, null, 1)).pipe(Effect.mapError(fail))
	})

/**
 * The course as the lessons app sees it: without each lesson's `printableSpec`, which only the
 * printables read (the app links the rendered PDFs instead).
 */
export const appCourse = (course: Course): Course => ({
	...course,
	levels: course.levels.map((level) => ({
		...level,
		units: level.units.map((unit) => ({
			...unit,
			lessons: unit.lessons.map(({ printableSpec: _print, ...lesson }) => lesson),
		})),
	})),
})

/**
 * Write the lessons app's split of the course into `dir` (generated/app): `outline.json`, every level
 * with its part left out, `library.json` (library.ts), and one `level-<id>.json` per level (see @playhouse/curriculum split.ts), all of
 * `appCourse(course)`. Files left over from a level that is gone are removed, so the app never loads
 * a stale part.
 */
export const writeAppCourse = (
	dir: string,
	course: Course,
	together: ReadonlyMap<string, Together> = new Map(),
) =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const path = yield* Path.Path
		const fail = (e: { readonly message: string }) =>
			new CourseWriteError({ path: dir, message: e.message })
		const { outline, parts } = splitCourse(appCourse(course), officialText)
		const files = new Map<string, string>([
			["outline.json", JSON.stringify(outline)],
			["library.json", JSON.stringify(libraryOf(course))],
			...[...together].map(
				([level, part]) => [`together-${level}.json`, JSON.stringify(part)] as const,
			),
			...parts.map((part) => [`level-${part.level}.json`, JSON.stringify(part)] as const),
		])
		yield* fs.makeDirectory(dir, { recursive: true }).pipe(Effect.mapError(fail))
		for (const [name, text] of files)
			yield* settle(path.join(dir, name), text).pipe(Effect.mapError(fail))
		for (const name of yield* fs.readDirectory(dir).pipe(Effect.mapError(fail)))
			if (!files.has(name))
				yield* fs
					.remove(path.join(dir, name), { recursive: true, force: true })
					.pipe(Effect.mapError(fail))
	})

/** A family's art, music, moving and books for each level. A file that isn't there yet leaves its part empty. */
export const readTogether = (root: string, levels: readonly LevelId[]) =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const path = yield* Path.Path
		const read = <A>(schema: Schema.Codec<A, unknown>, ...parts: string[]) => {
			const file = path.join(root, "content", ...parts)
			return Effect.gen(function* () {
				if (!(yield* fs.exists(file))) return undefined
				return yield* Schema.decodeEffect(Schema.fromJsonString(schema))(
					yield* fs.readFileString(file),
				)
			}).pipe(Effect.mapError((e) => new CourseWriteError({ path: file, message: e.message })))
		}
		const out = new Map<string, Together>()
		const stories = yield* read(Schema.Array(ReadAloudSchema), "read-aloud.json")
		for (const level of levels) {
			const { band, year } = bandOf(level)
			const weekly = yield* read(BandSchema, "weekly", `${band}.json`)
			const books = yield* read(BooksSchema, "books", `${level}.json`)
			const words = yield* read(WordsSchema, "words", `${level}.json`)
			const mix = yield* read(MixSchema, "mix", `${level}.json`)
			const reading = yield* read(ReadingSchema, "reading", `${level}.json`)
			out.set(level, {
				weeks: weekly?.years[year]?.weeks ?? [],
				...(level.startsWith("k") && stories ? { readAloud: stories } : {}),
				books: books ?? { level, together: [], alone: [], units: [] },
				...(words ? { words: words.weeks } : {}),
				...(mix
					? {
							mix: mix.weeks.map((w) => ({
								...w,
								problems: w.problems.map(({ ask, answer, from, how }) => ({
									ask,
									answer,
									from,
									...(how ? { how } : {}),
								})),
							})),
						}
					: {}),
				...(reading ? { reading: reading.books } : {}),
			})
		}
		return out
	})

/** Count of units, lessons and screens per level, for the build log. */
export const summarize = (course: Course): string[] =>
	course.levels.map((l) => {
		const lessons = l.units.reduce((n, u) => n + u.lessons.length, 0)
		const screens = l.units.reduce(
			(n, u) => n + u.lessons.reduce((m, x) => m + (x.interactive?.screens.length ?? 0), 0),
			0,
		)
		return `${l.id}: ${l.units.length} units, ${lessons} lessons, ${screens} interactive screens`
	})

export { CourseSchema }
