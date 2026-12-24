import { describe, expect, test } from "bun:test"
import {
	CONTENT_SECURITY_POLICY,
	PERMISSIONS_POLICY,
	SECURITY_HEADERS,
	contentSecurityPolicy,
	headersFile,
} from "../src/SecurityHeaders.ts"

const directives = (policy: string): Map<string, string> =>
	new Map(
		policy.split("; ").map((d) => {
			const [name = "", ...rest] = d.split(" ")
			return [name, rest.join(" ")]
		}),
	)

describe("content security policy", () => {
	test("only the site's own origin, nothing inline but hashed scripts", () => {
		const csp = directives(contentSecurityPolicy(["abc="]))
		expect(csp.get("default-src")).toBe("'self'")
		expect(csp.get("script-src")).toBe("'self' 'sha256-abc='")
		expect(csp.get("connect-src")).toBe("'self'")
		expect(csp.get("object-src")).toBe("'none'")
		expect(csp.get("frame-ancestors")).toBe("'none'")
	})

	test("allows the lessons app's own service worker and web app manifest", () => {
		const csp = directives(CONTENT_SECURITY_POLICY)
		expect(csp.get("worker-src")).toBe("'self'")
		expect(csp.get("manifest-src")).toBe("'self'")
		expect(csp.get("img-src")).toContain("'self'")
	})

	test("recorded letter sounds can play from blob: URLs", () => {
		const csp = directives(CONTENT_SECURITY_POLICY)
		expect(csp.get("media-src")?.split(" ")).toEqual(expect.arrayContaining(["'self'", "blob:"]))
	})

	test("the _headers file carries the same policy", () => {
		expect(headersFile()).toContain(
			`content-security-policy: ${SECURITY_HEADERS["content-security-policy"]}`,
		)
		expect(headersFile().startsWith("/*\n")).toBe(true)
	})
})

describe("permissions policy", () => {
	const features = new Map(
		PERMISSIONS_POLICY.split(", ").map((f) => f.split("=") as [string, string]),
	)

	test("the microphone is allowed for the site's own origin only, for recording letter sounds", () => {
		expect(features.get("microphone")).toBe("(self)")
		expect(SECURITY_HEADERS["permissions-policy"]).toContain("microphone=(self)")
	})

	test("the camera can be used by the app itself, for the moving games, and nobody else", () => {
		expect(features.get("camera")).toBe("(self)")
	})

	test("everything else stays off", () => {
		for (const f of ["geolocation", "payment", "usb"]) {
			expect(features.get(f)).toBe("()")
		}
	})
})
