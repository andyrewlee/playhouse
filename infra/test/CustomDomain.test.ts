import { describe, expect, test } from "bun:test"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { customDomain } from "../src/CustomDomain.ts"
import { headersFile } from "../src/SecurityHeaders.ts"

const read = (env: Record<string, string>) =>
	Effect.runPromise(customDomain.parse(ConfigProvider.fromEnv({ env })))

describe("custom domain", () => {
	test("unset and empty leave attached hostnames alone", async () => {
		expect(await read({})).toEqual({})
		expect(await read({ PLAYHOUSE_DOMAIN: "" })).toEqual({})
	})

	test("none detaches and a hostname attaches, lower-cased", async () => {
		expect(await read({ PLAYHOUSE_DOMAIN: "none" })).toEqual({ domain: null })
		expect(await read({ PLAYHOUSE_DOMAIN: "Learn.Example.com" })).toEqual({
			domain: "learn.example.com",
		})
	})

	test("rejects a bad hostname", async () => {
		const bad = await read({ PLAYHOUSE_DOMAIN: "https://learn.example.com" }).then(
			() => "accepted",
			() => "rejected",
		)
		expect(bad).toBe("rejected")
	})
})

describe("security headers", () => {
	test("render as a _headers file for every path", () => {
		const file = headersFile()
		expect(file.startsWith("/*\n")).toBe(true)
		expect(file).toContain("  x-content-type-options: nosniff\n")
		expect(file).toContain("  content-security-policy: default-src 'self';")
	})
})
