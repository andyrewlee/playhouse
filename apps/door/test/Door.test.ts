/**
 * An agent's sign-in through the door from end to end, over a store in memory and a stand-in for the
 * server: only the browser that started it is known again, and its calls carry the parent who said yes.
 */
import { expect, mock, test } from "bun:test"
import {
	AGENT_HEADER,
	CONNECT_PATH,
	FORGET_PATH,
	PERSON_HEADER,
	SIGNED_IN_HEADER,
} from "@playhouse/family/api"
import { readWaiting, startedHere, writeWaiting } from "@playhouse/family/waiting"
import type { Env } from "../src/Door.worker.ts"

// the sign-in library names this at its top, for a kind of Worker the door isn't
void mock.module("cloudflare:workers", () => ({ WorkerEntrypoint: class {} }))
const { default: door } = await import("../src/Door.worker.ts")

const HOME = "https://playhouse.example"
const BACK = "http://127.0.0.1:9/callback"

const store = () => {
	const kept = new Map<string, string>()
	return {
		/** Everything in it, as text. */
		all: () => JSON.stringify([...kept]),
		get: async (key: string, how?: string | { readonly type?: string }) => {
			const found = kept.get(key) ?? null
			const type = typeof how === "string" ? how : how?.type
			return found !== null && type === "json" ? JSON.parse(found) : found
		},
		put: async (key: string, value: string) => void kept.set(key, value),
		delete: async (key: string) => void kept.delete(key),
		list: async ({ prefix = "" }: { readonly prefix?: string } = {}) => ({
			keys: [...kept.keys()].filter((key) => key.startsWith(prefix)).map((name) => ({ name })),
			list_complete: true,
		}),
	}
}
const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")

test("an agent is connected for the parent who said yes, in the browser it was started in", async () => {
	const kv = store()
	const asked: Request[] = []
	const env = {
		OAUTH_KV: kv,
		SERVER: {
			fetch: async (request: Request) => {
				asked.push(request)
				return new Response("ok")
			},
		},
	} as unknown as Env
	const context = { waitUntil: () => {}, passThroughOnException: () => {} }
	const ask = (path: string, init: RequestInit = {}) =>
		door.fetch(new Request(new URL(path, HOME).href, init), env, context as never)

	const client = (await (
		await ask("/register", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				client_name: "Claude",
				redirect_uris: [BACK],
				token_endpoint_auth_method: "none",
				grant_types: ["authorization_code", "refresh_token"],
				response_types: ["code"],
			}),
		})
	).json()) as { readonly client_id: string }
	const verifier = "v".repeat(43)
	const challenge = base64url(
		new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
	)
	const query = new URLSearchParams({
		response_type: "code",
		client_id: client.client_id,
		redirect_uri: BACK,
		scope: "playhouse offline_access",
		state: "s",
		code_challenge: challenge,
		code_challenge_method: "S256",
		resource: `${HOME}/mcp`,
	})
	const started = await ask(`/authorize?${query.toString()}`)
	const id = new URL(started.headers.get("location")!).searchParams.get("sign-in")!
	const cookie = started.headers.get("set-cookie")!.split(";")[0]!
	const waiting = (await readWaiting(kv, id))!
	const from = (cookies: string) =>
		startedHere(new Request(HOME, { headers: { cookie: cookies } }), waiting)
	expect(await from(`a=1; ${cookie}`)).toBe(true)
	expect(await from("a=1")).toBe(false)
	expect(await from(`${cookie}0`)).toBe(false)

	const person = "ada@example.com"
	await writeWaiting(kv, id, {
		...waiting,
		answer: { approved: true, person, signedIn: 5, mayWrite: true },
	})
	const answered = await ask(`/authorize/answered?sign-in=${id}`, { headers: { cookie } })
	const code = new URL(answered.headers.get("location")!).searchParams.get("code")!
	expect(new URL(asked[0]!.url).pathname).toBe(CONNECT_PATH)
	expect(asked[0]!.headers.get(PERSON_HEADER)).toBe(person)
	expect(asked[0]!.headers.get(SIGNED_IN_HEADER)).toBe("5")

	const tokens = (await (
		await ask("/oauth/token", {
			method: "POST",
			body: new URLSearchParams({
				grant_type: "authorization_code",
				code,
				redirect_uri: BACK,
				client_id: client.client_id,
				code_verifier: verifier,
				resource: `${HOME}/mcp`,
			}),
		})
	).json()) as { readonly access_token: string; readonly refresh_token: string }
	// what a parent's agent keeps, and what passed through its address bar, doesn't say who they are
	for (const given of [code, tokens.access_token, tokens.refresh_token])
		expect(given).not.toContain("ada")
	const call = (headers: Record<string, string>, body = "{}") =>
		ask("/mcp", { method: "POST", headers, body })
	const claims = { [PERSON_HEADER]: "eve@example.com", [AGENT_HEADER]: "agent_x" }
	expect((await call(claims)).status).toBe(401)
	expect(asked).toHaveLength(1)
	const signed = { ...claims, authorization: `Bearer ${tokens.access_token}` }
	expect((await call(signed)).status).toBe(200)
	expect(asked[1]!.headers.get(PERSON_HEADER)).toBe(person)
	expect(asked[1]!.headers.get(AGENT_HEADER)).toStartWith("agent_")
	expect(asked[1]!.headers.get(AGENT_HEADER)).not.toBe("agent_x")
	expect(asked[1]!.headers.has("authorization")).toBe(false)
	expect((await call(signed, "x".repeat(2_000_001))).status).toBe(413)

	// an address that keeps sending wrong ones is turned away before anything is looked up for it
	let left = 3
	const counted: string[] = []
	Object.assign(env, {
		CALL_LIMIT: {
			limit: async ({ key }: { readonly key: string }) => {
				counted.push(key)
				return { success: left-- > 0 }
			},
		},
	})
	const wrong = (address: string, token = "eve:grant:secret") =>
		call({ authorization: `Bearer ${token}`, "cf-connecting-ip": address })
	const statuses = []
	for (let i = 0; i < 5; i++) statuses.push((await wrong("192.0.2.1")).status)
	expect(statuses).toEqual([401, 401, 401, 429, 429])
	expect(counted).toHaveLength(4)
	expect((await wrong("192.0.2.1", "ada:grant:other")).headers.get("retry-after")).toBe("60")
	// a real agent that shares the address goes on, and other addresses are counted by themselves
	expect((await call({ ...signed, "cf-connecting-ip": "192.0.2.1" })).status).toBe(200)
	left = 1
	expect((await wrong("192.0.2.2")).status).toBe(401)
	// no token at all is how every agent begins
	expect((await call({ "cf-connecting-ip": "192.0.2.1" })).status).toBe(401)
	left = Number.POSITIVE_INFINITY

	// a parent deletes their account: their agents' sign-ins go, and nobody else's
	const forget = (headers: Record<string, string>) => ask(FORGET_PATH, { method: "POST", headers })
	expect((await forget({})).status).toBe(400)
	expect((await forget({ [PERSON_HEADER]: "da@example.com" })).status).toBe(200)
	expect((await call(signed)).status).toBe(200)
	const kept = () => kv.all().match(/grant:|token:/gu)?.length ?? 0
	expect(kept()).toBeGreaterThan(0)
	expect((await forget({ [PERSON_HEADER]: person })).status).toBe(200)
	expect(kept()).toBe(0)
	expect(kv.all()).not.toContain(person)
	expect((await call(signed)).status).toBe(401)
	const again = await ask("/oauth/token", {
		method: "POST",
		body: new URLSearchParams({
			grant_type: "refresh_token",
			refresh_token: tokens.refresh_token,
			client_id: client.client_id,
		}),
	})
	expect(again.status).toBe(400)
})
