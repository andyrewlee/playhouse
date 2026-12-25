import * as Effect from "effect/Effect"
import {
	AuthorizationError,
	CimdFetchError,
	OAuthAuthorizationServer,
	OAuthResourceServer,
} from "@cloudflare/workers-oauth-provider"
import {
	AGENT_HEADER,
	APP_URL_HEADER,
	CONNECT_PATH,
	dropClaims,
	FORGET_PATH,
	MCP_PATH,
	PERSON_HEADER,
	SIGNED_IN_HEADER,
	SIGNED_OUT_HEADER,
} from "@playhouse/family/api"
import {
	browserGiven,
	CONSENT_PATH,
	newWaitingId,
	readWaitingWhen,
	RETURN_PATH,
	waitingKey,
	writeWaiting,
} from "@playhouse/family/waiting"
import type { WaitingStore } from "@playhouse/family/waiting"
import { familyTooOften, MOST_BYTES, slowDown, tooBig, tooOften, within } from "./Limits.ts"
import type { Limiters } from "./Limits.ts"
import { makeWrongTokens } from "./WrongTokens.ts"

/**
 * The door agents come through. An MCP client (Claude Code, say) reaches /mcp, is told where to
 * sign in, registers itself, and sends the parent's browser to /authorize. The door sends that
 * browser on to the app's consent page, where the parent is signed in. When they allow it, the door
 * connects a new agent to their family and hands the client its tokens. Its calls then reach the
 * server stamped as that agent, for that parent. Nothing else can stamp them: whatever a caller
 * claims about itself is taken off first.
 *
 * It has no address of its own: the app's worker hands it the paths that are its, so a parent has
 * one address to know, and the app, the door and the consent page share an origin.
 */
export interface Env extends Limiters {
	/** The sign-in library's store; the door itself reads and writes only who is waiting. */
	readonly OAUTH_KV: WaitingStore
	readonly SERVER: { readonly fetch: (request: Request) => Promise<Response> }
}

/** What a grant carries: the parent who allowed it, and the agent it made. */
interface Grant {
	readonly person: string
	readonly agent: string
}

const SCOPE = "playhouse"
const SCOPES = [SCOPE, "offline_access"]

const wrongTokens = makeWrongTokens(Date.now)

const roles = new Map<
	string,
	{ readonly auth: OAuthAuthorizationServer<Env>; readonly mcp: OAuthResourceServer<Env, Grant> }
>()

const madeFor = (note: unknown, agent: string) =>
	typeof note === "object" && note !== null && "agent" in note && note.agent === agent

/**
 * The parent as the sign-in library knows them. It writes this into every code and token, and a code
 * travels in an address, so it is a digest of their email and never the email itself.
 */
const holderOf = async (person: string) =>
	[...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(person)))]
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("")

/** Ends a parent's grants with their tokens: one agent's, or all of them. */
const endGrants = async (
	env: Env,
	auth: OAuthAuthorizationServer<Env>,
	person: string,
	agent?: string,
) => {
	const oauth = auth.getOAuthApi(env)
	const holder = await holderOf(person)
	let cursor: string | undefined
	// a parent has a few grants; the bound only stops a store that repeats a page
	for (let page = 0; page < 20; page++) {
		const grants = await oauth.listUserGrants(holder, {
			limit: 50,
			...(cursor === undefined ? {} : { cursor }),
		})
		for (const grant of grants.items)
			if (agent === undefined || madeFor(grant.metadata, agent))
				await oauth.revokeGrant(grant.id, holder)
		cursor = grants.cursor
		if (cursor === undefined) break
	}
}

/** The parent is deleting their account: no agent keeps a sign-in, and their email leaves the store. */
const forget = async (request: Request, env: Env, auth: OAuthAuthorizationServer<Env>) => {
	const person = request.headers.get(PERSON_HEADER)
	if (request.method !== "POST" || person === null) return new Response("Refused", { status: 400 })
	try {
		await endGrants(env, auth, person)
		return new Response("Forgotten")
	} catch (error) {
		Effect.runSync(Effect.logWarning("a parent's grants could not be ended", error))
		return new Response("Try again", { status: 503 })
	}
}

/** The parent disconnected this agent: its grant ends too, so its next refresh fails. */
const endGrant = async (
	env: Env,
	auth: OAuthAuthorizationServer<Env>,
	origin: string,
	{ person, agent }: Grant,
) => {
	try {
		await endGrants(env, auth, person, agent)
	} catch (error) {
		Effect.runSync(Effect.logWarning("a disconnected agent's grant could not be ended", error))
	}
	return new Response("This sign-in has ended. Connect again.", {
		status: 401,
		headers: {
			"WWW-Authenticate": `Bearer error="invalid_token", error_description="This sign-in has ended", resource_metadata="${origin}/.well-known/oauth-protected-resource${MCP_PATH}"`,
		},
	})
}

/** The door's issuer is its own origin, so it needs no setting that names itself. */
const rolesFor = (origin: string) => {
	const known = roles.get(origin)
	if (known !== undefined) return known
	const resource = `${origin}${MCP_PATH}`
	const auth = new OAuthAuthorizationServer<Env>({
		issuer: origin,
		resources: [resource],
		defaultResource: resource,
		scopesSupported: SCOPES,
		clientIdMetadataDocumentEnabled: true,
		clientRegistrationEndpoint: "/register",
		accessTokenTTL: 60 * 60,
		refreshTokenTTL: 90 * 24 * 60 * 60,
	})
	const mcp = new OAuthResourceServer<Env, Grant>({
		resourceMetadata: { resource, authorization_servers: [origin], resource_name: "Playhouse" },
		requiredScopes: [SCOPE],
		validateToken: (env, request) => (asked, token) =>
			wrongTokens(request, env, token, () => auth.validateToken(asked, token, env)),
		handler: {
			fetch: async (request, env, ctx) => {
				if (await familyTooOften(request, env, ctx.props.person, "agent")) return slowDown()
				const forwarded = new Request(request)
				forwarded.headers.delete("authorization")
				forwarded.headers.set(PERSON_HEADER, ctx.props.person)
				forwarded.headers.set(AGENT_HEADER, ctx.props.agent)
				forwarded.headers.set(APP_URL_HEADER, origin)
				const response = await env.SERVER.fetch(forwarded)
				return response.status === 401 && response.headers.has(SIGNED_OUT_HEADER)
					? endGrant(env, auth, origin, ctx.props)
					: response
			},
		},
	})
	const made = { auth, mcp }
	roles.set(origin, made)
	return made
}

const escape = (value: string) => value.replaceAll(/[&<>"']/gu, (c) => `&#${c.charCodeAt(0)};`)

const page = (status: number, message: string) =>
	new Response(
		`<!doctype html><meta charset="utf-8"><title>Playhouse</title><p>${escape(message)}</p>`,
		{
			status,
			headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
		},
	)

/** GET /authorize: check the request, then send the browser to the consent page. */
const authorize = async (request: Request, env: Env, auth: OAuthAuthorizationServer<Env>) => {
	const oauth = auth.getOAuthApi(env)
	const parsed = await oauth.parseAuthRequest(request)
	const details = await oauth.describeConsent(parsed)
	const consent = await oauth.beginConsent(parsed)
	const id = newWaitingId()
	await writeWaiting(env.OAUTH_KV, id, {
		handle: consent.handle,
		door: new URL(request.url).origin,
		client: {
			name: details.clientName,
			domain: details.clientDomain ?? null,
			redirectHost: details.redirectHost,
			loopback: details.redirectIsLoopback,
		},
		scope: details.scope,
		browser: await browserGiven(consent.headers.get("Set-Cookie") ?? ""),
	})
	const to = new URL(CONSENT_PATH, request.url)
	to.searchParams.set("sign-in", id)
	consent.headers.set("Location", to.toString())
	return new Response(null, { status: 302, headers: consent.headers })
}

/** GET /authorize/answered: the parent said yes or no on the consent page. */
const answered = async (request: Request, env: Env, auth: OAuthAuthorizationServer<Env>) => {
	const oauth = auth.getOAuthApi(env)
	const id = new URL(request.url).searchParams.get("sign-in") ?? ""
	const waiting = await Effect.runPromise(
		readWaitingWhen(env.OAUTH_KV, id, ({ answer }) => answer !== undefined),
		{ signal: request.signal },
	)
	if (waiting?.answer === undefined)
		return page(400, "This sign-in has expired or was already used. Start again from your agent.")
	await env.OAUTH_KV.delete(waitingKey(id))
	if (!waiting.answer.approved) {
		const denied = await oauth.denyConsent(request, waiting.handle)
		return new Response(null, { status: 302, headers: denied.headers })
	}
	// the browser that started this sign-in proves itself here, before anything is connected
	const approved = await oauth.approveConsent(request, waiting.handle)
	const person = waiting.answer.person
	const agent = `agent_${newWaitingId().slice(0, 32)}`
	const connected = await env.SERVER.fetch(
		new Request(`https://playhouse.internal${CONNECT_PATH}`, {
			method: "POST",
			headers: {
				[PERSON_HEADER]: person,
				[SIGNED_IN_HEADER]: String(waiting.answer.signedIn),
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				agent,
				client: waiting.client.name.slice(0, 200),
				mayWrite: waiting.answer.mayWrite ?? false,
			}),
		}),
	)
	if (!connected.ok)
		return page(403, `Playhouse couldn't connect this agent. ${await connected.text()}`)
	const { redirectTo } = await oauth.completeAuthorization({
		request: approved.request,
		userId: await holderOf(person),
		metadata: { agent, client: waiting.client.name },
		scope: approved.request.scope,
		props: { person, agent } satisfies Grant,
	})
	approved.headers.set("Location", redirectTo)
	return new Response(null, { status: 302, headers: approved.headers })
}

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url)
		if (await tooOften(request, env)) return slowDown()
		const sent = await within(
			request,
			url.pathname === MCP_PATH ? MOST_BYTES.agent : MOST_BYTES.form,
		)
		if (sent === undefined) return tooBig()
		const { auth, mcp } = rolesFor(url.origin)
		// asked by the app's worker itself, which hands none of the public's requests to this path
		if (url.pathname === FORGET_PATH) return forget(sent, env, auth)
		const clean = new Request(sent)
		dropClaims(clean.headers)
		try {
			if (url.pathname === "/authorize" && request.method === "GET")
				return await authorize(clean, env, auth)
			if (url.pathname === RETURN_PATH && request.method === "GET")
				return await answered(clean, env, auth)
			if (
				url.pathname === MCP_PATH ||
				url.pathname.startsWith("/.well-known/oauth-protected-resource")
			)
				return await mcp.fetch(clean, env, ctx)
			return await auth.fetch(clean, env, ctx)
		} catch (error) {
			if (error instanceof AuthorizationError)
				return error.redirectTo === undefined
					? page(400, error.description ?? "This sign-in could not be completed.")
					: Response.redirect(error.redirectTo, 302)
			if (error instanceof CimdFetchError) return page(400, "This app could not be verified.")
			throw error
		}
	},
}
