import { describe, expect, test } from "bun:test"
import { withPlainLevels } from "../src/plain-levels"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { buildCourse, ImportReport, REPO_ROOT, snapshotFiles } from "../src/index"
import {
	withUnitsCounted,
	ContentSource,
	ContentSourceLive,
	ImportWarnings,
	ImportWarningsLive,
	buildCourseEffect,
	checkCourse,
	appCourse,
	writeAppCourse,
} from "../src/pipeline"
import { joinCourse, type LevelPart } from "@playhouse/curriculum"

// `bun run test:quick` sets QUICK=1 to skip the slowest whole-course tests; `bun run test` runs everything.
const QUICK = process.env.QUICK === "1"

const Live = Layer.mergeAll(ContentSourceLive, ImportWarningsLive).pipe(
	Layer.provideMerge(BunServices.layer),
)
const run = <A, E>(
	eff: Effect.Effect<A, E, ContentSource | ImportWarnings | BunServices.BunServices>,
) => Effect.runPromise(eff.pipe(Effect.provide(Live)))

describe("content pipeline", () => {
	test.skipIf(QUICK)(
		"the Effect build gives the same course as the plain importers, and it passes the schema",
		async () => {
			const [course, warnings] = await run(
				Effect.gen(function* () {
					const course = yield* buildCourseEffect(REPO_ROOT, "t")
					return [course, (yield* ImportWarnings).warnings] as const
				}),
			)
			const plain = withUnitsCounted(
				withPlainLevels(buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")),
			)
			expect(JSON.stringify(course)).toBe(JSON.stringify(plain))
			expect(course.levels.map((l) => l.id).slice(0, 3)).toEqual(["k1", "k2", "k3"])
			for (const l of course.levels) {
				expect(l.units.length).toBeGreaterThan(0)
				// a parent counts them 1, 2, 3, with no gap between subjects
				expect(l.units.map((u) => u.number)).toEqual(l.units.map((_, i) => i + 1))
			}
			expect(Array.isArray(warnings)).toBe(true)
		},
	)

	test("the snapshot keeps text and only notes binary files", async () => {
		const files = await run(
			Effect.flatMap(ContentSource, (s) => s.snapshot(join(REPO_ROOT, "content", "k1"))),
		)
		const levelJson = join(REPO_ROOT, "content", "k1", "level.json")
		expect(files.exists(levelJson)).toBe(true)
		expect(JSON.parse(files.readText(levelJson)).id).toBe("k1")
		expect(files.isDirectory(join(REPO_ROOT, "content", "k1", "units"))).toBe(true)
	})

	test("a missing content folder is an empty snapshot, and the levels warn instead of failing", async () => {
		const root = mkdtempSync(join(tmpdir(), "rfk-empty-"))
		const [course, warnings] = await run(
			Effect.gen(function* () {
				const course = yield* buildCourseEffect(root, "t")
				return [course, (yield* ImportWarnings).warnings] as const
			}),
		)
		expect(course.levels.every((l) => l.units.length === 0)).toBe(true)
		expect(warnings.length).toBeGreaterThan(0)
	})

	test("a stub ContentSource feeds the importers from memory", async () => {
		const dir = "/mem/content/k1"
		const files = snapshotFiles({
			files: new Map([
				[
					`${dir}/level.json`,
					JSON.stringify({ id: "k1", name: "K1", ages: "3 to 4", summary: "", guide: [] }),
				],
			]),
			dirs: new Map([
				["/mem/content", ["k1"]],
				[dir, ["level.json"]],
			]),
		})
		const Stub = Layer.mergeAll(
			Layer.succeed(ContentSource)({ snapshot: () => Effect.succeed(files) }),
			ImportWarningsLive,
		).pipe(Layer.provideMerge(BunServices.layer))
		const course = await Effect.runPromise(
			buildCourseEffect("/mem", "t").pipe(Effect.provide(Stub)),
		)
		expect(course.levels[0]!.ages).toBe("3 to 4")
	})

	test("a course that breaks the schema fails with CourseInvalid", async () => {
		const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
		course.levels[0]!.units[0]!.lessons[0]!.standards.push("K.CC.4a")
		const exit = await Effect.runPromiseExit(checkCourse(course))
		expect(Exit.isFailure(exit)).toBe(true)
		expect(String(exit)).toContain("CourseInvalid")
		expect(String(exit)).toContain("K.CC.4a")
	})
	test("K1 and K2 lessons carry pre-K standards, and K3 and grade lessons don't", () => {
		const course = buildCourse(REPO_ROOT, new ImportReport())
		for (const level of course.levels) {
			const lessons = level.units.flatMap((u) => u.lessons)
			if (level.id !== "k1" && level.id !== "k2") expect(lessons.some((l) => l.prek)).toBe(false)
			else
				expect(lessons.filter((l) => l.prek?.length).length).toBeGreaterThan(lessons.length * 0.8)
		}
	})
	test("the app's split of the real course joins back into it, one file per level", async () => {
		const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
		const dir = join(mkdtempSync(join(tmpdir(), "rfk-app-")), "app")
		await run(writeAppCourse(dir, course))
		const names = readdirSync(dir).sort()
		expect(names).toEqual(
			["library.json", "outline.json", ...course.levels.map((l) => `level-${l.id}.json`)].sort(),
		)
		const read = (name: string) => JSON.parse(readFileSync(join(dir, name), "utf8"))
		const parts: LevelPart[] = course.levels.map((l) => read(`level-${l.id}.json`))
		// Everything but the print-only spec comes back.
		expect(joinCourse({ outline: read("outline.json"), parts })).toEqual(appCourse(course))
		const lessons = appCourse(course).levels.flatMap((l) => l.units.flatMap((u) => u.lessons))
		expect(lessons.some((l) => "printableSpec" in l)).toBe(false)
		expect(lessons.filter((l) => l.interactive).length).toBeGreaterThan(lessons.length / 2)
		// The outline is the small part: one level's pages are most of the course.
		const size = (name: string) => readFileSync(join(dir, name)).length
		const partBytes = course.levels.reduce((n, l) => n + size(`level-${l.id}.json`), 0)
		expect(size("outline.json") * 4).toBeLessThan(partBytes)
	})

	test("writing the split again removes a level's file that is no longer in the course", async () => {
		const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
		const dir = join(mkdtempSync(join(tmpdir(), "rfk-app-")), "app")
		await run(writeAppCourse(dir, course))
		writeFileSync(join(dir, "level-zz.json"), "{}")
		await run(writeAppCourse(dir, course))
		expect(readdirSync(dir)).not.toContain("level-zz.json")
	})
})
