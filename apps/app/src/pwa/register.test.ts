import { describe, expect, test } from "bun:test"
import { canRegister } from "./register"

describe("service worker registration", () => {
	const prod = { prod: true, mode: "production" }
	const https = { protocol: "https:", hostname: "lessons.example" }

	test("only in a production build over https or on localhost", () => {
		expect(canRegister(prod, https, true)).toBe(true)
		expect(canRegister(prod, { protocol: "http:", hostname: "localhost" }, true)).toBe(true)
		expect(canRegister(prod, { protocol: "http:", hostname: "127.0.0.1" }, true)).toBe(true)
		expect(canRegister(prod, { protocol: "http:", hostname: "192.168.1.20" }, true)).toBe(false)
		expect(canRegister(prod, { protocol: "file:", hostname: "" }, true)).toBe(false)
	})

	test("never in development, in the single-file build, or where browsers lack service workers", () => {
		expect(canRegister({ prod: false, mode: "development" }, https, true)).toBe(false)
		expect(canRegister({ prod: true, mode: "single" }, https, true)).toBe(false)
		expect(canRegister(prod, https, false)).toBe(false)
	})
})
