import { describe, expect, test } from "bun:test"
import { contentSecurityPolicy, scriptHash } from "@playhouse/infra/SecurityHeaders"
import {
	AGENT_HEADER,
	CODE_PATH,
	FORGET_PATH,
	PERSON_HEADER,
	SIGN_OUT_PATH,
	SIGNED_IN_HEADER,
	ZONE_HEADER,
} from "@playhouse/family/api"
import type { AskCode } from "@playhouse/family/api"
import { THEME_SCRIPT } from "@playhouse/ui/theme-script"
import { COOKIE, sessionCookie, sessionIn } from "../gate/Session.ts"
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
		// this one is the worker's own to ask
		await handle(page(FORGET_PATH, { method: "POST" }), env)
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
			[SIGNED_IN_HEADER]: "9999999999999",
		}
		expect((await handle(page("/api/family", { headers: forged }), env)).status).toBe(401)
		expect(seen.server).toHaveLength(0)
		await handle(page("/api/family", { headers: { ...forged, cookie: await signedIn() } }), env)
		const asked = seen.server[0]!
		expect(asked.headers.get(PERSON_HEADER)).toBe("ada@example.com")
		expect(asked.headers.has(AGENT_HEADER)).toBe(false)
		expect(Number(asked.headers.get(SIGNED_IN_HEADER))).toBeLessThanOrEqual(Date.now())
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

	test("an account is deleted only by its parent, on this site, with their email typed", async () => {
		const cookie = await signedIn()
		const confirm = JSON.stringify({ confirm: "ada@example.com" })
		const ask = async (
			headers: Record<string, string>,
			body = confirm,
			more: Partial<Env> = {},
		) => {
			const { env, seen } = around({}, more)
			const answer = await handle(page("/api/family", { method: "DELETE", headers, body }), env)
			const line = ({ method, url }: Request) => `${method} ${new URL(url).pathname}`
			return {
				status: answer.status,
				asked: [...seen.door, ...seen.server].map(line).toSorted(),
				door: seen.door[0],
			}
		}
		const refused = async (status: number, headers: Record<string, string>, body?: string) =>
			expect(await ask(headers, body)).toMatchObject({ status, asked: [] })
		// another site, and a page of ours on another address
		await refused(403, { cookie, origin: "https://elsewhere.example" })
		await refused(403, { cookie, origin: HOME, "sec-fetch-site": "same-site" })
		await refused(403, { cookie })
		// an agent's token is nothing here
		await refused(401, { origin: HOME, authorization: "Bearer token" })
		for (const body of ["", "{}", JSON.stringify({ confirm: "eve@example.com" })])
			await refused(400, { cookie, origin: HOME }, body)

		const done = await ask({ cookie, origin: HOME })
		expect(done).toMatchObject({
			status: 200,
			asked: ["DELETE /api/family", "GET /api/family", `POST ${FORGET_PATH}`],
		})
		expect(done.door!.headers.get(PERSON_HEADER)).toBe("ada@example.com")

		// when the agents' sign-ins can't be ended, or this sign-in is over, nothing is deleted
		const no = (status: number) => ({ fetch: async () => new Response("no", { status }) })
		expect(await ask({ cookie, origin: HOME }, confirm, { DOOR: no(503) })).toMatchObject({
			status: 503,
			asked: ["GET /api/family"],
		})
		expect(await ask({ cookie, origin: HOME }, confirm, { SERVER: no(410) })).toMatchObject({
			status: 410,
			asked: [],
		})
	})

	test("signing out takes the family's pictures out of the browser's cache", async () => {
		const out = page("/api/sign-out", { method: "POST", headers: { origin: HOME } })
		const { headers } = await handle(out, around().env)
		expect(headers.get("clear-site-data")).toBe('"cache"')
		expect(headers.get("set-cookie")).toContain("Max-Age=0")
	})

	test("signing out ends the sign-in on the server, or every one, and says when it couldn't", async () => {
		const cookie = await signedIn()
		const out = async (path: string, headers: Record<string, string>, status = 200) => {
			const seen: Request[] = []
			const SERVER = {
				fetch: async (request: Request) => {
					seen.push(request)
					return new Response("", { status })
				},
			}
			const answer = await handle(
				page(path, { method: "POST", headers }),
				around({}, { SERVER }).env,
			)
			return { status: answer.status, cleared: answer.headers.has("set-cookie"), seen }
		}
		for (const [path, which] of [
			["/api/sign-out", "this"],
			["/api/sign-out-everywhere", "all"],
		] as const) {
			const done = await out(path, { cookie, origin: HOME })
			expect(done).toMatchObject({ status: 204, cleared: true })
			const [asked] = done.seen
			expect(new URL(asked!.url).pathname).toBe(SIGN_OUT_PATH)
			expect(asked!.headers.get(PERSON_HEADER)).toBe("ada@example.com")
			expect(Number(asked!.headers.get(SIGNED_IN_HEADER))).toBeGreaterThan(0)
			expect(await asked!.json()).toEqual({ which })
			// still signed in when the server couldn't: the parent is told, not left to think it is done
			expect(await out(path, { cookie, origin: HOME }, 500)).toMatchObject({
				status: 503,
				cleared: false,
			})
			expect(await out(path, { cookie, origin: "https://elsewhere.example" })).toMatchObject({
				status: 403,
				seen: [],
			})
		}
		expect(await out("/api/sign-out", { origin: HOME })).toMatchObject({ status: 204, seen: [] })
		expect(await out("/api/sign-out-everywhere", { origin: HOME })).toMatchObject({
			status: 401,
			seen: [],
		})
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
		sessionIn(new Request(HOME, { headers: { cookie } }), secret, now)

	test("is believed only as it was signed, until it ends", async () => {
		const now = Date.now()
		const cookie = (await sessionCookie("ada@example.com", SECRET, now)).split(";")[0]!
		expect(await ask(`other=1; ${cookie}`)).toEqual({ person: "ada@example.com", since: now })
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
	const start = (mailed = true, refused?: string) => {
		const sent: Array<{ readonly to: string; readonly text: string }> = []
		const kept: Array<AskCode> = []
		const cookies = new Map<string, string>()
		let full = false
		/** Posts the form as a browser would, keeping its cookies; a stranger's has none of them. */
		const post = async (
			fields: Record<string, string>,
			{ origin = HOME, address = "192.0.2.1", stranger = false } = {},
		) => {
			const cookie = [...cookies].map((pair) => pair.join("=")).join("; ")
			const answer = await handleSignIn(
				new Request(`${HOME}/sign-in`, {
					method: "POST",
					headers: { origin, "cf-connecting-ip": address, ...(stranger ? {} : { cookie }) },
					body: new URLSearchParams(fields),
				}),
				{
					server: {
						fetch: async (request) => {
							const body = (await request.json()) as AskCode
							if (new URL(request.url).pathname === CODE_PATH) {
								if (full) return new Response(null, { status: 429 })
								kept.push(body)
								return new Response(null)
							}
							const good = kept.some(
								(code) => code.digest === body.digest && code.browser === body.browser,
							)
							return new Response(null, { status: good ? 200 : 403 })
						},
					},
					secret: SECRET,
					mail: mailed
						? {
								from: "hi@playhouse.example",
								mailer: {
									send: async (mail) => {
										if (refused !== undefined)
											throw Object.assign(new Error("refused"), { code: refused })
										sent.push(mail)
									},
								},
							}
						: undefined,
					now: Date.now,
					newCode: () => "012345",
				},
			)
			if (!stranger)
				for (const set of answer.headers.getSetCookie()) {
					const [name = "", value = ""] = set.split(";")[0]!.split("=")
					cookies.set(name, value)
				}
			return answer
		}
		return { post, sent, kept, cookies, fill: () => void (full = true) }
	}

	test("emails a code, and signs in the address it was sent to", async () => {
		const { post, sent, kept } = start()
		// oxlint-disable-next-line unicorn/no-thenable -- the form field
		const asked = await (await post({ email: " Ada@Example.com ", then: "/#/kids" })).text()
		expect(asked).toContain("Enter your code")
		expect(asked).toContain('href="/sign-in?then=%2F%23%2Fkids"')
		expect(sent).toMatchObject([{ to: "ada@example.com" }])
		expect(sent[0]!.text).toContain("012345")
		expect(JSON.stringify(kept)).not.toContain("012345")
		expect(JSON.stringify(kept)).not.toContain("192.0.2.1")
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
		const cookie = done.headers.getSetCookie()[0]!
		for (const part of ["HttpOnly", "Secure", "SameSite=Lax"]) expect(cookie).toContain(part)
		expect(
			await sessionIn(
				new Request(HOME, { headers: { cookie: cookie.split(";")[0]! } }),
				SECRET,
				Date.now(),
			),
		).toMatchObject({ person: "ada@example.com" })
	})

	test("a code that can't go says whether the address or the site is at fault", async () => {
		const wordsFor = async (code: string) => {
			const answer = await start(true, code).post({ email: "ada@example.com" })
			expect(answer.status).toBe(502)
			return answer.text()
		}
		for (const code of ["E_SENDER_DOMAIN_NOT_AVAILABLE", "E_RECIPIENT_PLAN_RESTRICTED"])
			expect(await wordsFor(code)).toContain("README")
		expect(await wordsFor("E_DELIVERY_FAILED")).toContain("Check the address")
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
		expect(
			(await post({ email: "ada@example.com" }, { origin: "https://elsewhere.example" })).status,
		).toBe(403)
		expect((await post({ email: "ada" })).status).toBe(400)
		expect((await post({ email: 'a"><script>@x.com' })).status).toBe(400)
		// its first letter is a plain "a" to whatever keeps only half of it
		expect((await post({ email: "\u0161da@example.com" })).status).toBe(400)
		expect((await post({ email: "ad\u0000a@example.com" })).status).toBe(400)
		expect(sent).toHaveLength(0)
		expect((await start(false).post({ email: "ada@example.com" })).status).toBe(503)
	})

	test("a code works in the browser that asked, which is known again once signed in", async () => {
		const { post, kept, cookies, sent, fill } = start()
		const email = "ada@example.com"
		await post({ email })
		await post({ email })
		expect(kept[1]).toEqual(kept[0]!)
		expect(kept[0]!.known).toBe(false)
		expect((await post({ email, code: "012345" }, { stranger: true })).status).toBe(403)
		expect((await post({ email, code: "012345" })).status).toBe(303)
		await post({ email })
		expect(kept[2]).toEqual({ ...kept[0]!, known: true })
		// for this parent only, and only as this worker wrote it
		await post({ email: "eve@example.com" })
		expect(kept[3]!.known).toBe(false)
		const name = "__Host-playhouse-browser"
		const good = cookies.get(name)!
		cookies.set(name, `${good.slice(0, -1)}${good.endsWith("0") ? "1" : "0"}`)
		await post({ email })
		expect(kept[4]!.known).toBe(false)

		// one home's newer addresses are one address
		await post({ email }, { address: "2001:db8::1" })
		await post({ email }, { address: "2001:db8:0:0:9::2" })
		await post({ email }, { address: "2001:db8:0:1::1" })
		expect(kept[6]!.address).toBe(kept[5]!.address)
		expect(kept[7]!.address).not.toBe(kept[5]!.address)

		// too many: nothing is sent, and a code already here can still be typed
		const before = sent.length
		fill()
		const refused = await post({ email })
		expect(refused.status).toBe(429)
		const words = await refused.text()
		expect(words).toContain('name="code"')
		expect(words).toContain("it still works")
		expect(sent).toHaveLength(before)
	})

	test("codes are too long to guess: eight digits", () => {
		for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^\d{8}$/)
	})
})
