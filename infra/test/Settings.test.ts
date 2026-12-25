import { describe, expect, test } from "bun:test"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { mailFrom } from "../src/Mail.ts"
import { isProtected, PRODUCTION_STAGE } from "../src/Protection.ts"
import { problemsWithSettings } from "../src/Settings.ts"

const from = (env: Record<string, string>) => ConfigProvider.fromEnv({ env })
const READY = { PLAYHOUSE_MAIL_FROM: "hello@example.com" }

describe("settings, before a deployment", () => {
	test("an address to send codes from is all it takes, and none is an answer", () => {
		expect(problemsWithSettings(READY)).toEqual([])
		expect(problemsWithSettings({ PLAYHOUSE_MAIL_FROM: "none" })).toEqual([])
		expect(
			problemsWithSettings({
				...READY,
				PLAYHOUSE_DOMAIN: "learn.example.com",
				CLOUDFLARE_API_TOKEN: "t",
				CLOUDFLARE_ACCOUNT_ID: "a",
			}),
		).toEqual([])
	})

	test("each mistake is named with what to write instead", () => {
		expect(problemsWithSettings({})[0]).toStartWith("PLAYHOUSE_MAIL_FROM is empty")
		for (const PLAYHOUSE_MAIL_FROM of ["Playhouse <hello@example.com>", "hello@example", "yes"])
			expect(problemsWithSettings({ PLAYHOUSE_MAIL_FROM })[0]).toContain("only the address")
		expect(
			problemsWithSettings({ ...READY, PLAYHOUSE_DOMAIN: "https://learn.example.com" })[0],
		).toContain("no https://")
		expect(problemsWithSettings({ ...READY, CLOUDFLARE_API_TOKEN: "t" })[0]).toContain(
			"CLOUDFLARE_ACCOUNT_ID is empty",
		)
		expect(problemsWithSettings({ ...READY, CLOUDFLARE_ACCOUNT_ID: "a" })).toHaveLength(1)
	})

	test("the stack reads the sender the same way", async () => {
		const read = (env: Record<string, string>) => Effect.runPromise(mailFrom.parse(from(env)))
		expect(await read({})).toBeUndefined()
		expect(await read({ PLAYHOUSE_MAIL_FROM: "none" })).toBeUndefined()
		expect(await read(READY)).toBe("hello@example.com")
	})

	test("families on the production stage are kept unless that is turned off by name", async () => {
		const read = (stage: string, env: Record<string, string> = {}) =>
			Effect.runPromise(isProtected(stage).parse(from(env)))
		expect(await read(PRODUCTION_STAGE)).toBe(true)
		expect(await read(PRODUCTION_STAGE, { PLAYHOUSE_PROTECT: "yes" })).toBe(true)
		expect(await read(PRODUCTION_STAGE, { PLAYHOUSE_PROTECT: "off" })).toBe(false)
		expect(await read("dev_someone")).toBe(false)
	})
})
