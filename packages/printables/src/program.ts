/**
 * The Effect side of the printables CLI (print.ts): typed errors, environment config, and loaders that
 * decode the learner profile and the course with their schemas. The PDF renderers stay plain async functions.
 *
 * Environment (a flag on the command line wins):
 *   PLAYHOUSE_PROFILE   learner profile JSON, like --profile
 *   PLAYHOUSE_OUT       output folder, like --out
 *   PLAYHOUSE_COURSE    course.json for `print`, like --course
 */
import type { Course, LearnerProfile } from "@playhouse/curriculum"
import { LearnerProfileSchema, decodeCourse } from "@playhouse/curriculum/schema"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"

// ---------------------------------------------------------------------------------------------
// Errors

/** Bad command-line flags. The CLIs print usage and exit with code 2. */
export class UsageError extends Schema.TaggedError<UsageError, { readonly brand: unique symbol }>()(
	"UsageError",
	{ message: Schema.String },
) {}

/** The learner profile couldn't be read or doesn't match the profile schema. */
export class ProfileError extends Schema.TaggedError<
	ProfileError,
	{ readonly brand: unique symbol }
>()("ProfileError", {
	path: Schema.String,
	message: Schema.String,
}) {}

/** course.json exists but couldn't be read or doesn't match the course schema. */
export class CourseLoadError extends Schema.TaggedError<
	CourseLoadError,
	{ readonly brand: unique symbol }
>()("CourseLoadError", {
	path: Schema.String,
	message: Schema.String,
}) {}

/** The family's changes file (family.ts) can't be read. */
export class FamilyFileError extends Schema.TaggedError<
	FamilyFileError,
	{ readonly brand: unique symbol }
>()("FamilyFileError", {
	path: Schema.String,
	message: Schema.String,
}) {}

/** Rendering or writing PDFs failed. */
export class RenderError extends Schema.TaggedError<
	RenderError,
	{ readonly brand: unique symbol }
>()("RenderError", { message: Schema.String }) {}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e))

// ---------------------------------------------------------------------------------------------
// Config

/** Defaults from the environment, used when the matching flag is left off. */
export const PrintablesConfig = Config.all({
	profile: Config.option(Config.String("PLAYHOUSE_PROFILE")),
	out: Config.option(Config.String("PLAYHOUSE_OUT")),
	course: Config.option(Config.String("PLAYHOUSE_COURSE")),
})

export const fromEnv = (v: Option.Option<string>): string | undefined =>
	Option.getOrUndefined(v)?.trim() || undefined

/** Run a flag parser, turning its thrown message into a UsageError. */
export const parseWith = <A>(parse: (argv: string[]) => A, argv: string[]) =>
	Effect.try({ try: () => parse(argv), catch: (e) => new UsageError({ message: messageOf(e) }) })

// ---------------------------------------------------------------------------------------------
// Loaders

const decodeProfile = Schema.decodeUnknownEffect(LearnerProfileSchema, { errors: "all" })

/** Defaults a hand-written profile may leave out. */
export const withProfileDefaults = (raw: unknown): unknown =>
	raw && typeof raw === "object" && !Array.isArray(raw)
		? { interests: [], level: "k1", pace: "steady", ...(raw as object) }
		: raw

/** Read and decode a learner profile. An empty name is dropped, so pages fall back to "your child". */
export const loadProfileEffect = (path: string) =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const fail = (message: string) => new ProfileError({ path, message })
		const text = yield* fs.readFileString(path).pipe(Effect.mapError((e) => fail(e.message)))
		const json = yield* Effect.try({
			try: () => JSON.parse(text) as unknown,
			catch: (e) => fail(`not valid JSON: ${messageOf(e)}`),
		})
		const profile = yield* decodeProfile(withProfileDefaults(json)).pipe(
			Effect.mapError((e) => fail(e.message)),
		)
		const { name, ...rest } = profile
		return (name?.trim() ? { ...rest, name } : rest) as LearnerProfile
	})

/** Read and decode course.json. A missing file is an empty course, so a fresh checkout still prints the guides. */
export const loadCourseEffect = (path: string) =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const fail = (message: string) => new CourseLoadError({ path, message })
		if (!(yield* fs.exists(path).pipe(Effect.mapError((e) => fail(e.message))))) {
			return { generatedAt: "", levels: [] } satisfies Course
		}
		const text = yield* fs.readFileString(path).pipe(Effect.mapError((e) => fail(e.message)))
		const json = yield* Effect.try({
			try: () => JSON.parse(text) as unknown,
			catch: (e) => fail(`not valid JSON: ${messageOf(e)}`),
		})
		return (yield* decodeCourse(json).pipe(Effect.mapError((e) => fail(e.message)))) as Course
	})

/** Run a renderer, turning a rejection into a RenderError. */
export const render = <A>(run: () => Promise<A>) =>
	Effect.tryPromise({ try: run, catch: (e) => new RenderError({ message: messageOf(e) }) })

/**
 * How the CLIs end on an error the family can fix: a UsageError prints the usage and exits 2; a bad profile or
 * course prints one plain line and exits 1. Anything else (a RenderError, a defect) goes to the runtime's logger.
 */
export const cliErrors =
	(usage: string) =>
	<A, E, R>(
		program: Effect.Effect<A, E | UsageError | ProfileError | CourseLoadError | FamilyFileError, R>,
	) =>
		program.pipe(
			Effect.catchIf(
				(e): e is UsageError => e instanceof UsageError,
				(e) => Console.error(`${e.message}\n${usage}`).pipe(Effect.andThen(exitWith(2))),
			),
			Effect.catchIf(
				(e): e is ProfileError | CourseLoadError | FamilyFileError =>
					e instanceof ProfileError || e instanceof CourseLoadError || e instanceof FamilyFileError,
				(e) =>
					Console.error(
						`${e instanceof ProfileError ? "Learner profile" : e instanceof FamilyFileError ? "Family changes file" : "Course"} ${e.path} can't be used:\n${e.message}`,
					).pipe(Effect.andThen(exitWith(1))),
			),
		)

const exitWith = (code: number) => Effect.sync(() => void (process.exitCode = code))
