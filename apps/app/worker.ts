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
import { dropClaims, MCP_PATH, PERSON_HEADER, ZONE_HEADER } from "@playhouse/family/api"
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
import { endedCookie, personIn } from "./gate/Session.ts"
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

const personOf = async (request: Request, env: Env): Promise<string | undefined> =>
	env.LOCAL_PERSON !== undefined && isLocal(new URL(request.url).hostname)
		? env.LOCAL_PERSON
		: personIn(request, env.SESSION_SECRET, Date.now())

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

const api = async (request: Request, env: Env, url: URL): Promise<Response> => {
	const reads = request.method === "GET" || request.method === "HEAD"
	const site = request.headers.get("sec-fetch-site")
	// another site's page can't read, or change anything, as the parent signed in here
	if (reads ? site === "cross-site" || site === "same-site" : !fromThisSite(request))
		return Response.json({ error: "That didn't come from Playhouse." }, { status: 403 })
	const person = await personOf(request, env)
	if (url.pathname === "/api/me") {
		const me: Me = { person: person ?? null, mcp: `${url.origin}${MCP_PATH}` }
		return Response.json(me, { headers: { "cache-control": "no-store" } })
	}
	if (url.pathname === "/api/sign-out" && request.method === "POST")
		return new Response(null, { status: 204, headers: { "set-cookie": endedCookie } })
	if (person === undefined) return Response.json({ error: "Signed out" }, { status: 401 })
	if (await familyTooOften(request, env, person, "app")) return slowDown()
	const sent = await within(request, MOST_BYTES.app)
	if (sent === undefined) return tooBig()
	const forwarded = new Request(sent)
	dropClaims(forwarded.headers)
	forwarded.headers.delete("cookie")
	forwarded.headers.set(PERSON_HEADER, person)
	const zone = zoneOf(request)
	if (zone !== undefined) forwarded.headers.set(ZONE_HEADER, zone)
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
		return handleConsent(form, env.OAUTH_KV, await personOf(request, env))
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
