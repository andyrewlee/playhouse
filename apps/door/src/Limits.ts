import * as Effect from "effect/Effect"

/**
 * How often one address may ask for what costs something before anyone has signed in, how often one
 * family may ask once they have, and how much anyone may send at a time. Cloudflare counts per place
 * and roughly: this takes the edge off a flood, and proves nothing.
 */
export interface Limiter {
	readonly limit: (options: { readonly key: string }) => Promise<{ readonly success: boolean }>
}

/** Each limit is a binding, with how many calls it lets through in how many seconds. */
export const LIMITS = {
	/** Starting a sign-in, or registering an app for one: a person does it now and then. */
	SIGN_IN_LIMIT: { namespaceId: 7_250_001, simple: { limit: 10, period: 60 } },
	/** What an app asks on its own, and how many of an address's tokens may be wrong. */
	CALL_LIMIT: { namespaceId: 7_250_002, simple: { limit: 120, period: 60 } },
	/**
	 * What one signed-in family asks, their devices and their agents counted apart. An open app asks
	 * about 40 times a minute; an agent caught in a loop asks without end.
	 */
	FAMILY_LIMIT: { namespaceId: 7_250_003, simple: { limit: 600, period: 60 } },
} as const
type LimitName = keyof typeof LIMITS
/** Where a limit's binding is missing, nothing is counted by it. */
export type Limiters = { readonly [Name in LimitName]?: Limiter }

const COUNTED: Readonly<Record<string, LimitName>> = {
	"POST /register": "SIGN_IN_LIMIT",
	"GET /authorize": "SIGN_IN_LIMIT",
	"POST /oauth/token": "CALL_LIMIT",
	// asked of the app's worker, for the parent's own sign-in
	"POST /sign-in": "SIGN_IN_LIMIT",
}

/**
 * The address a call comes from. One home or server has a whole /64 of the newer addresses to itself,
 * so those count as one.
 */
export const addressOf = (request: Request): string => {
	const address = request.headers.get("cf-connecting-ip") ?? "unknown"
	if (!address.includes(":")) return address
	const [start = "", end] = address.toLowerCase().split("::")
	const groups = start === "" ? [] : start.split(":")
	const last = end === undefined || end === "" ? [] : end.split(":")
	const gap = end === undefined ? 0 : Math.max(0, 8 - groups.length - last.length)
	return [...groups, ...Array.from({ length: gap }, () => "0"), ...last].slice(0, 4).join(":")
}

/** Whether this call is one too many. Each address is counted on its own, for each path. */
export const tooOften = async (request: Request, limiters: Limiters): Promise<boolean> => {
	const url = new URL(request.url)
	const name = COUNTED[`${request.method} ${url.pathname}`]
	if (name === undefined) return false
	// the host is part of the count, because a namespace is the whole account's
	return over(limiters[name], `${url.host}:${url.pathname}:${addressOf(request)}`)
}

/** Whether this family has asked too often, by its app or by its agents. */
export const familyTooOften = (
	request: Request,
	limiters: Limiters,
	person: string,
	by: "app" | "agent",
): Promise<boolean> => over(limiters.FAMILY_LIMIT, `${new URL(request.url).host}:${by}:${person}`)

/** Counts a token that didn't work, and says whether its address has now sent too many. */
export const wrongTokenTooOften = (request: Request, limiters: Limiters): Promise<boolean> =>
	over(limiters.CALL_LIMIT, `${new URL(request.url).host}:wrong-token:${addressOf(request)}`)

export const slowDown = () =>
	new Response("Too many requests. Wait a minute, then try again.", {
		status: 429,
		headers: { "retry-after": "60" },
	})

const over = async (limiter: Limiter | undefined, key: string): Promise<boolean> => {
	if (limiter === undefined) return false
	try {
		return !(await limiter.limit({ key })).success
	} catch (error) {
		// a count that can't be kept never closes the door
		Effect.runSync(Effect.logWarning("a call could not be counted", error))
		return false
	}
}

/** The most one request may carry, in bytes. */
export const MOST_BYTES = {
	/** A child's whole list of answers, after years of them: what a browser can keep. */
	app: 10_000_000,
	/** A lesson's screens, or a picture. */
	agent: 2_000_000,
	/** A sign-in form, or an app registering itself. */
	form: 64_000,
} as const

/** The request, if it carries no more than `most` bytes; undefined when it does. */
export const within = async (request: Request, most: number): Promise<Request | undefined> => {
	if (request.body === null) return request
	const said = request.headers.get("content-length")
	// the network holds a request to the length it gives
	if (said !== null) return Number(said) <= most ? request : undefined
	const parts: Array<Uint8Array> = []
	let size = 0
	const reader = (request.body as ReadableStream<Uint8Array>).getReader()
	for (let next = await reader.read(); !next.done; next = await reader.read()) {
		size += next.value.length
		if (size > most) {
			await reader.cancel()
			return undefined
		}
		parts.push(next.value)
	}
	return new Request(request.url, {
		method: request.method,
		headers: request.headers,
		signal: request.signal,
		body: new Blob(parts as Array<Uint8Array<ArrayBuffer>>),
	})
}

export const tooBig = () => new Response("That is too much to send at once.", { status: 413 })
