import { describe, expect, test } from "bun:test"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { parsePrintArgs } from "../src/print"
import {
	CourseLoadError,
	PrintablesConfig,
	ProfileError,
	UsageError,
	fromEnv,
	loadCourseEffect,
	loadProfileEffect,
	parseWith,
} from "../src/program"

const run = <A, E>(eff: Effect.Effect<A, E, BunServices.BunServices>) =>
	Effect.runPromiseExit(eff.pipe(Effect.provide(BunServices.layer)))
const tmp = (name: string, body: string) => {
	const p = join(mkdtempSync(join(tmpdir(), "playhouse-prog-")), name)
	writeFileSync(p, body)
	return p
}
const failure = <E>(exit: Exit.Exit<unknown, E>): E | undefined =>
	Exit.isFailure(exit) && exit.cause.reasons[0]?._tag === "Fail"
		? (exit.cause.reasons[0] as { error: E }).error
		: undefined

describe("printables program", () => {
	test("bad flags become a UsageError", async () => {
		const exit = await run(parseWith(parsePrintArgs, ["--level", "k9"]))
		expect(failure(exit)).toBeInstanceOf(UsageError)
		expect(String(exit)).toContain("k9")
	})

	test("a profile decodes with defaults, and an empty name is dropped", async () => {
		const exit = await run(
			loadProfileEffect(tmp("p.json", JSON.stringify({ name: " ", favoritePictures: ["dog"] }))),
		)
		expect(Exit.isSuccess(exit)).toBe(true)
		if (Exit.isSuccess(exit))
			expect(exit.value).toEqual({
				interests: [],
				level: "k1",
				pace: "steady",
				favoritePictures: ["dog"],
			})
	})

	test("a bad profile is a ProfileError naming the field", async () => {
		const exit = await run(loadProfileEffect(tmp("p.json", JSON.stringify({ pace: "fast" }))))
		expect(failure(exit)).toBeInstanceOf(ProfileError)
		expect(String(exit)).toContain("pace")
		expect(failure(await run(loadProfileEffect(tmp("p.json", "{ nope"))))).toBeInstanceOf(
			ProfileError,
		)
	})

	test("a missing course is empty; an invalid one is a CourseLoadError", async () => {
		const empty = await run(loadCourseEffect("/nonexistent/course.json"))
		expect(Exit.isSuccess(empty) && empty.value.levels).toEqual([])
		const bad = await run(
			loadCourseEffect(
				tmp("course.json", JSON.stringify({ generatedAt: "x", levels: [{ id: "k9" }] })),
			),
		)
		expect(failure(bad)).toBeInstanceOf(CourseLoadError)
	})

	test("PLAYHOUSE_* environment variables fill the config", async () => {
		const env = await Effect.runPromise(
			Effect.provide(
				PrintablesConfig,
				ConfigProvider.layer(
					ConfigProvider.fromEnvRecord({ PLAYHOUSE_OUT: "/tmp/o", PLAYHOUSE_PROFILE: "  " }),
				),
			),
		)
		expect(fromEnv(env.out)).toBe("/tmp/o")
		expect(fromEnv(env.profile)).toBeUndefined()
		expect(fromEnv(env.course)).toBeUndefined()
	})
})
