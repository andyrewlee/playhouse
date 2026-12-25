import { describe, expect, test } from "bun:test"
import { contentSecurityPolicy, scriptHash } from "@playhouse/infra/SecurityHeaders"
import {
	AGENT_HEADER,
	CODE_PATH,
	PERSON_HEADER,
	PROVE_PATH,
	ZONE_HEADER,
} from "@playhouse/family/api"
import { THEME_SCRIPT } from "@playhouse/ui/theme-script"
import { COOKIE, personIn, sessionCookie } from "../gate/Session.ts"
import { handleSignIn, newCode } from "../gate/SignIn.ts"
import { handle, type Env } from "../worker.ts"

const HOME = "https://playhouse.example"
const SECRET = "a secret for tests"

/** A worker's surroundings, noting what each part was asked. */
const around = (files: Record<string, string> = {}, more: Partial<Env> = {}) => {
	const seen = { assets: [] as string[], server: [] as Request[], door: [] as Request[] }
	const env: Env = {
		ASSETS: {
			fetch: async (request) => {
				const path = new URL(request.url).pathname
				seen.assets.push(path)
				const body = files[path]
				return body === undefined
					? new Response("not found", { status: 404 })
					: new Response(body, { headers: { "content-type": "text/html" } })
			},
		},
		SERVER: {
			fetch: async (request) => {
				seen.server.push(request)
				return Response.json({ from: "server" })
			},
		},
		DOOR: {
			fetch: async (request) => {
				seen.door.push(request)
				return new Response("door")
			},
		},
		OAUTH_KV: { get: async () => null, put: async () => {}, delete: async () => {} } as never,
		SESSION_SECRET: SECRET,
		...more,
	}
	return { env, seen }
}
const page = (path: string, init: RequestInit = {}) =>
	new Request(`${HOME}${path}`, { headers: { accept: "text/html" }, ...init })
const signedIn = async (person = "ada@example.com") =>
	(await sessionCookie(person, SECRET, Date.now())).split(";")[0]!

describe("the library, open to anyone", () => {
	test("answers /healthz without touching anything", async () => {
		const { env, seen } = around()
		const res = await handle(page("/healthz"), env)
		expect(await res.text()).toBe("ok\n")
		expect(seen).toEqual({ assets: [], server: [], door: [] })
	})

	test("serves the app with the security headers, signed out", async () => {
		const res = await handle(page("/"), around({ "/": "<html>app</html>" }).env)
		expect(await res.text()).toBe("<html>app</html>")
		const policy = res.headers.get("content-security-policy") ?? ""
		expect(policy).toBe(contentSecurityPolicy([await scriptHash(THEME_SCRIPT)]))
		expect(policy).toMatch(/script-src 'self' 'sha256-[A-Za-z0-9+/=]+'/)
		for (const rule of ["default-src 'self'", "connect-src 'self'", "frame-ancestors 'none'"])
			expect(policy).toContain(rule)
		expect(res.headers.get("x-content-type-options")).toBe("nosniff")
		expect(res.headers.get("x-frame-options")).toBe("DENY")
		expect(res.headers.get("referrer-policy")).toBe("no-referrer")
		expect(res.headers.get("permissions-policy")).toContain("camera=(self)")
		expect(res.headers.get("permissions-policy")).toContain("microphone=(self)")
	})

	test("falls back to the app for a deep link, and not for a missing file", async () => {
		const { env } = around({ "/": "<html>app</html>" })
		expect(await (await handle(page("/some/page"), env)).text()).toBe("<html>app</html>")
		expect((await handle(page("/missing.js", { headers: { accept: "*/*" } }), env)).status).toBe(
			404,
		)
		expect((await handle(page("/", { method: "POST" }), env)).status).toBe(405)
	})

	test("hands agents' paths to the door", async () => {
		const { env, seen } = around()
		for (const path of [
			"/mcp",
			"/authorize?x=1",
			"/oauth/token",
			"/register",
			"/.well-known/oauth-authorization-server",
		])
			await handle(page(path), env)
		expect(seen.door).toHaveLength(5)
		expect(seen.server).toHaveLength(0)
	})
})

describe("/api", () => {
	test("names the parent from the signed session alone", async () => {
		const { env, seen } = around()
		const forged = {
			[PERSON_HEADER]: "eve@example.com",
			[AGENT_HEADER]: "agent_x",
			[ZONE_HEADER]: "Mars",
		}
		expect((await handle(page("/api/family", { headers: forged }), env)).status).toBe(401)
		expect(seen.server).toHaveLength(0)
		await handle(page("/api/family", { headers: { ...forged, cookie: await signedIn() } }), env)
		const asked = seen.server[0]!
		expect(asked.headers.get(PERSON_HEADER)).toBe("ada@example.com")
		expect(asked.headers.has(AGENT_HEADER)).toBe(false)
		expect(asked.headers.has("cookie")).toBe(false)
		expect(asked.headers.has(ZONE_HEADER)).toBe(false)
		const placed = Object.assign(page("/api/family", { headers: { cookie: await signedIn() } }), {
			cf: { timezone: "America/Denver" },
		})
		await handle(placed, env)
		expect(seen.server[1]!.headers.get(ZONE_HEADER)).toBe("America/Denver")
	})

	test("refuses other sites", async () => {
		const { env, seen } = around()
		const cookie = await signedIn()
		const post = (headers: Record<string, string>) =>
			handle(
				page("/api/kids", { method: "POST", body: "{}", headers: { cookie, ...headers } }),
				env,
			)
		expect((await post({})).status).toBe(403)
		expect((await post({ origin: "https://elsewhere.example" })).status).toBe(403)
		const read = page("/api/family", { headers: { cookie, "sec-fetch-site": "cross-site" } })
		expect((await handle(read, env)).status).toBe(403)
		expect(seen.server).toHaveLength(0)
		expect((await post({ origin: HOME })).status).toBe(200)
	})

	test("takes only so much at once, and only so often from one family", async () => {
		const { env, seen } = around()
		const cookie = await signedIn()
		const put = (body: BodyInit, headers: Record<string, string> = {}) =>
			handle(
				page("/api/kids/k/state/log", {
					method: "PUT",
					body,
					headers: { cookie, origin: HOME, ...headers },
				}),
				env,
			)
		expect((await put("{}", { "content-length": "10000001" })).status).toBe(413)
		// a body that doesn't say how long it is, is counted
		let left = 11
		const long = new ReadableStream({
			pull: (stream) => (left-- > 0 ? stream.enqueue(new Uint8Array(1_000_000)) : stream.close()),
		})
		expect((await put(long)).status).toBe(413)
		expect(seen.server).toHaveLength(0)
		expect((await put("{}")).status).toBe(200)
		expect(await seen.server[0]!.text()).toBe("{}")

		const keys: string[] = []
		const limit = async ({ key }: { readonly key: string }) => {
			keys.push(key)
			return { success: false }
		}
		const busy = around({}, { FAMILY_LIMIT: { limit } })
		const read = (path: string, headers = {}) => handle(page(path, { headers }), busy.env)
		expect((await read("/api/family", { cookie })).status).toBe(429)
		expect((await read("/")).status).not.toBe(429)
		expect(keys).toEqual(["playhouse.example:app:ada@example.com"])
	})

	test("a local run's person counts only on this computer", async () => {
		const { env } = around({}, { LOCAL_PERSON: "me@example.com" })
		const me = async (origin: string) =>
			(await (await handle(new Request(`${origin}/api/me`), env)).json()) as {
				person: string | null
			}
		expect(await me("http://localhost:1360")).toEqual({
			person: "me@example.com",
			mcp: "http://localhost:1360/mcp",
		} as never)
		expect((await me(HOME)).person).toBeNull()
	})
})

describe("a session", () => {
	const ask = (cookie: string, secret = SECRET, now = Date.now()) =>
		personIn(new Request(HOME, { headers: { cookie } }), secret, now)

	test("is believed only as it was signed, until it ends", async () => {
		const cookie = await signedIn()
		expect(await ask(`other=1; ${cookie}`)).toBe("ada@example.com")
		const [body, signature] = cookie.slice(COOKIE.length + 1).split(".")
		const eve = btoa(
			JSON.stringify({ person: "eve@example.com", ends: Date.now() * 2 }),
		).replaceAll("=", "")
		expect(await ask(`${COOKIE}=${eve}.${signature}`)).toBeUndefined()
		expect(await ask(`${COOKIE}=${body}`)).toBeUndefined()
		expect(await ask(cookie, "another secret")).toBeUndefined()
		expect(await ask(cookie, "")).toBeUndefined()
		expect(await ask(cookie, SECRET, Date.now() + 91 * 86_400_000)).toBeUndefined()
	})
})

describe("signing in", () => {
	const start = (mailed = true) => {
		const sent: Array<{ readonly to: string; readonly text: string }> = []
		let kept = ""
		const post = (fields: Record<string, string>, origin = HOME) =>
			handleSignIn(
				new Request(`${HOME}/sign-in`, {
					method: "POST",
					headers: { origin },
					body: new URLSearchParams(fields),
				}),
				{
					server: {
						fetch: async (request) => {
							const { digest } = (await request.json()) as { readonly digest: string }
							const { pathname } = new URL(request.url)
							if (pathname === CODE_PATH) kept = digest
							return new Response(null, {
								status: pathname === PROVE_PATH && digest !== kept ? 403 : 200,
							})
						},
					},
					secret: SECRET,
					mail: mailed
						? { from: "hi@playhouse.example", mailer: { send: async (mail) => sent.push(mail) } }
						: undefined,
					now: Date.now,
					newCode: () => "012345",
				},
			)
		return { post, sent, kept: () => kept }
	}

	test("emails a code, and signs in the address it was sent to", async () => {
		const { post, sent, kept } = start()
		// oxlint-disable-next-line unicorn/no-thenable -- the form field
		const asked = await (await post({ email: " Ada@Example.com ", then: "/#/kids" })).text()
		expect(asked).toContain("Enter your code")
		expect(asked).toContain('href="/sign-in?then=%2F%23%2Fkids"')
		expect(sent).toMatchObject([{ to: "ada@example.com" }])
		expect(sent[0]!.text).toContain("012345")
		expect(kept()).not.toContain("012345")
		expect((await post({ email: "ada@example.com", code: "999999" })).status).toBe(403)
		expect((await post({ email: "eve@example.com", code: "012345" })).status).toBe(403)
		const done = await post({
			email: "ada@example.com",
			code: "012 345",
			// oxlint-disable-next-line unicorn/no-thenable -- the form field
			then: "/connect?sign-in=x",
		})
		expect(done.status).toBe(303)
		expect(done.headers.get("location")).toBe("/connect?sign-in=x")
		const cookie = done.headers.get("set-cookie") ?? ""
		for (const part of ["HttpOnly", "Secure", "SameSite=Lax"]) expect(cookie).toContain(part)
		expect(
			await personIn(
				new Request(HOME, { headers: { cookie: cookie.split(";")[0]! } }),
				SECRET,
				Date.now(),
			),
		).toBe("ada@example.com")
	})

	test("never leads off this site", async () => {
		const { post } = start()
		await post({ email: "ada@example.com" })
		for (const then of [
			"https://evil.example",
			"//evil.example",
			"/\\evil.example",
			"javascript:1",
			"/\t/evil.example",
		]) {
			// oxlint-disable-next-line unicorn/no-thenable -- the form field
			const to = (await post({ email: "ada@example.com", code: "012345", then })).headers.get(
				"location",
			)!
			expect(new URL(to, HOME).origin).toBe(HOME)
		}
	})

	test("refuses other sites and bad addresses, and says when email isn't set up", async () => {
		const { post, sent } = start()
		expect((await post({ email: "ada@example.com" }, "https://elsewhere.example")).status).toBe(403)
		expect((await post({ email: "ada" })).status).toBe(400)
		expect((await post({ email: 'a"><script>@x.com' })).status).toBe(400)
		expect(sent).toHaveLength(0)
		expect((await start(false).post({ email: "ada@example.com" })).status).toBe(503)
	})

	test("codes are six digits", () => {
		for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^\d{6}$/)
	})
})
