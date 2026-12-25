/**
 * The Worker in front of everything: the one public address.
 *
 * - /mcp and the sign-in an agent does go to the door, which names its own callers.
 * - /sign-in and /connect are the parent's: signing in, and allowing an agent.
 * - /api is the app asking about its family. The parent is named here, from the signed session
 *   alone; whatever a request claims about itself is taken off first.
 * - Everything else is the built app and the printables, with the security headers. The library is
 *   open: none of that needs a sign-in.
 */
import {
	SECURITY_HEADERS,
	contentSecurityPolicy,
	scriptHash,
} from "@playhouse/infra/SecurityHeaders"
import {
	confirmsDelete,
	dropClaims,
	FORGET_PATH,
	MCP_PATH,
	NOT_CONFIRMED,
	PERSON_HEADER,
	SIGN_OUT_PATH,
	SIGNED_IN_HEADER,
	STILL_PATH,
	ZONE_HEADER,
} from "@playhouse/family/api"
import type { Me } from "@playhouse/family/api"
import { CONSENT_PATH } from "@playhouse/family/waiting"
import type { WaitingStore } from "@playhouse/family/waiting"
import {
	familyTooOften,
	MOST_BYTES,
	slowDown,
	tooBig,
	tooOften,
	within,
} from "@playhouse/door/Limits"
import type { Limiters } from "@playhouse/door/Limits"
import { THEME_SCRIPT } from "@playhouse/ui/theme-script"
import { handleConsent } from "./gate/Consent.ts"
import { fromThisSite } from "./gate/Page.ts"
import { endedCookie, sessionIn } from "./gate/Session.ts"
import type { Session } from "./gate/Session.ts"
import { handleSignIn, newCode, SIGN_IN_PATH } from "./gate/SignIn.ts"
import type { Mailer } from "./gate/SignIn.ts"

interface Fetcher {
	readonly fetch: (request: Request) => Promise<Response>
}

export interface Env extends Limiters {
	readonly ASSETS: Fetcher
	readonly SERVER: Fetcher
	readonly DOOR: Fetcher
	readonly OAUTH_KV: WaitingStore
	/** What sessions are signed with. */
	readonly SESSION_SECRET: string
	readonly MAIL?: Mailer
	/** The address codes are sent from. Without it nobody can sign in. */
	readonly MAIL_FROM?: string
	/** A local run is signed in as this person. The stack never sets it on a deployment. */
	readonly LOCAL_PERSON?: string
}

const DOOR_PATHS = new Set([
	MCP_PATH,
	"/authorize",
	"/authorize/answered",
	"/oauth/token",
	"/register",
])
const isDoors = (path: string) => DOOR_PATHS.has(path) || path.startsWith("/.well-known/oauth-")

const isLocal = (hostname: string) => hostname === "localhost" || hostname.endsWith(".localhost")

// index.html carries one inline script, the theme script from @playhouse/ui, so the policy allows
// exactly that script by its hash and no other inline code.
let pageHeaders: Promise<Readonly<Record<string, string>>> | undefined
export const appHeaders = (): Promise<Readonly<Record<string, string>>> =>
	(pageHeaders ??= scriptHash(THEME_SCRIPT).then((hash) => ({
		...SECURITY_HEADERS,
		"content-security-policy": contentSecurityPolicy([hash]),
	})))

const withSecurityHeaders = async (response: Response): Promise<Response> => {
	const headers = new Headers(response.headers)
	for (const [name, value] of Object.entries(await appHeaders())) headers.set(name, value)
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	})
}

const wantsPage = (request: Request): boolean =>
	(request.method === "GET" || request.method === "HEAD") &&
	(request.headers.get("accept") ?? "").includes("text/html")

const sessionOf = async (request: Request, env: Env): Promise<Session | undefined> =>
	env.LOCAL_PERSON !== undefined && isLocal(new URL(request.url).hostname)
		? { person: env.LOCAL_PERSON, since: Date.now() }
		: sessionIn(request, env.SESSION_SECRET, Date.now())

/** Asks the family's own object about a sign-in. */
const askSignIn = (env: Env, path: string, { person, since }: Session, body: object = {}) =>
	env.SERVER.fetch(
		new Request(`https://playhouse.internal${path}`, {
			method: "POST",
			headers: {
				[PERSON_HEADER]: person,
				[SIGNED_IN_HEADER]: String(since),
				"content-type": "application/json",
			},
			body: JSON.stringify(body),
		}),
	)

/** The parent signed in, if their sign-in hasn't been ended since. */
const stillOn = async (request: Request, env: Env): Promise<Session | undefined> => {
	const session = await sessionOf(request, env)
	return session !== undefined && (await askSignIn(env, STILL_PATH, session)).ok
		? session
		: undefined
}

/**
 * Ends this sign-in, or all of the parent's. The cookie goes only once the server has let go of it:
 * until then somebody with a copy is still signed in, and the parent should know.
 */
const signOut = async (request: Request, env: Env, which: "this" | "all"): Promise<Response> => {
	const session = await sessionOf(request, env)
	if (session === undefined && which === "all")
		return Response.json({ error: "Signed out" }, { status: 401 })
	const ended = session && (await askSignIn(env, SIGN_OUT_PATH, session, { which }))
	if (ended !== undefined && !ended.ok)
		return Response.json(
			{ error: "You are still signed in. Try again." },
			{ status: ended.status === 401 ? 401 : 503 },
		)
	return new Response(null, {
		status: 204,
		// the family's own pictures are kept by the browser for a year otherwise
		headers: { "set-cookie": endedCookie, "clear-site-data": '"cache"' },
	})
}

/** The time zone Cloudflare places this request in. */
const zoneOf = (request: Request): string | undefined => {
	const place: unknown = "cf" in request ? request.cf : undefined
	return typeof place === "object" &&
		place !== null &&
		"timezone" in place &&
		typeof place.timezone === "string"
		? place.timezone
		: undefined
}

/**
 * Before an account is deleted, its agents' sign-ins are ended: they are kept outside the family's own
 * object, under the parent's email. First, so that if it fails nothing is gone and the parent can try
 * again. Gives back what to answer when the account is not to be deleted.
 */
const endAgents = async (
	asked: Request,
	env: Env,
	person: string,
): Promise<Response | undefined> => {
	const given: unknown = await asked
		.clone()
		.json()
		.catch(() => undefined)
	if (!confirmsDelete(given, person))
		return Response.json({ _tag: "Refused", message: NOT_CONFIRMED }, { status: 400 })
	// a sign-in from before an earlier deletion may end nothing of the account made since
	const headers = new Headers(asked.headers)
	headers.delete("content-length")
	const known = await env.SERVER.fetch(new Request(asked.url, { headers }))
	if (!known.ok) return known
	const ended = await env.DOOR.fetch(
		new Request(`https://playhouse.internal${FORGET_PATH}`, {
			method: "POST",
			headers: { [PERSON_HEADER]: person },
		}),
	)
	return ended.ok
		? undefined
		: Response.json({ error: "Nothing was deleted. Try again." }, { status: 503 })
}

const api = async (request: Request, env: Env, url: URL): Promise<Response> => {
	const reads = request.method === "GET" || request.method === "HEAD"
	const site = request.headers.get("sec-fetch-site")
	// another site's page can't read, or change anything, as the parent signed in here
	if (reads ? site === "cross-site" || site === "same-site" : !fromThisSite(request))
		return Response.json({ error: "That didn't come from Playhouse." }, { status: 403 })
	if (request.method === "POST" && url.pathname === "/api/sign-out")
		return signOut(request, env, "this")
	if (request.method === "POST" && url.pathname === "/api/sign-out-everywhere")
		return signOut(request, env, "all")
	const session = await sessionOf(request, env)
	// what the cookie itself says: whether it still counts comes with the family, asked next
	if (url.pathname === "/api/me") {
		const me: Me = { person: session?.person ?? null, mcp: `${url.origin}${MCP_PATH}` }
		return Response.json(me, { headers: { "cache-control": "no-store" } })
	}
	if (session === undefined) return Response.json({ error: "Signed out" }, { status: 401 })
	const { person } = session
	if (await familyTooOften(request, env, person, "app")) return slowDown()
	const sent = await within(request, MOST_BYTES.app)
	if (sent === undefined) return tooBig()
	const forwarded = new Request(sent)
	dropClaims(forwarded.headers)
	forwarded.headers.delete("cookie")
	forwarded.headers.set(PERSON_HEADER, person)
	forwarded.headers.set(SIGNED_IN_HEADER, String(session.since))
	const zone = zoneOf(request)
	if (zone !== undefined) forwarded.headers.set(ZONE_HEADER, zone)
	if (request.method === "DELETE" && url.pathname === "/api/family") {
		const stopped = await endAgents(forwarded, env, person)
		if (stopped !== undefined) return stopped
	}
	const answer = await env.SERVER.fetch(forwarded)
	if (answer.headers.has("cache-control")) return answer
	const fresh = new Response(answer.body, answer)
	fresh.headers.set("cache-control", "no-store")
	return fresh
}

export const handle = async (request: Request, env: Env): Promise<Response> => {
	const url = new URL(request.url)
	if (url.pathname === "/healthz")
		return withSecurityHeaders(
			new Response("ok\n", {
				headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
			}),
		)
	// the door counts its own calls
	if (isDoors(url.pathname)) return env.DOOR.fetch(request)
	if (await tooOften(request, env)) return slowDown()
	const isApi = url.pathname.startsWith("/api/")
	const form = isApi ? request : await within(request, MOST_BYTES.form)
	if (form === undefined) return tooBig()
	if (url.pathname === SIGN_IN_PATH)
		return handleSignIn(form, {
			server: env.SERVER,
			secret: env.SESSION_SECRET,
			mail:
				env.MAIL === undefined || (env.MAIL_FROM ?? "") === ""
					? undefined
					: { from: env.MAIL_FROM ?? "", mailer: env.MAIL },
			now: Date.now,
			newCode,
		})
	if (url.pathname === CONSENT_PATH)
		return handleConsent(form, env.OAUTH_KV, await stillOn(request, env))
	if (isApi) return api(request, env, url)
	if (request.method !== "GET" && request.method !== "HEAD")
		return withSecurityHeaders(new Response(null, { status: 405, headers: { allow: "GET, HEAD" } }))
	const response = await env.ASSETS.fetch(request)
	// The asset layer already falls back to index.html for unknown paths; this keeps a deep
	// link working if that setting is ever turned off.
	if (response.status === 404 && wantsPage(request))
		return withSecurityHeaders(await env.ASSETS.fetch(new Request(new URL("/", url), request)))
	return withSecurityHeaders(response)
}

export default { fetch: handle }
