import * as Effect from "effect/Effect"

/**
 * How often one address may ask for what costs something before anyone has signed in. Cloudflare
 * counts per place and roughly: this takes the edge off a flood, and proves nothing. A call that
 * carries a sign-in (/mcp) is never counted.
 */
export interface Limiter {
	readonly limit: (options: { readonly key: string }) => Promise<{ readonly success: boolean }>
}

/** Each limit is a binding, with how many calls it lets through in how many seconds. */
export const LIMITS = {
	/** Starting a sign-in, or registering an app for one: a person does it now and then. */
	SIGN_IN_LIMIT: { namespaceId: 7_250_001, simple: { limit: 10, period: 60 } },
	/** What an app asks on its own. */
	CALL_LIMIT: { namespaceId: 7_250_002, simple: { limit: 120, period: 60 } },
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

/** Whether this call is one too many. Each address is counted on its own, for each path. */
export const tooOften = async (request: Request, limiters: Limiters): Promise<boolean> => {
	const url = new URL(request.url)
	const name = COUNTED[`${request.method} ${url.pathname}`]
	const limiter = name === undefined ? undefined : limiters[name]
	if (limiter === undefined) return false
	const address = request.headers.get("cf-connecting-ip") ?? "unknown"
	try {
		// the host is part of the count, because a namespace is the whole account's
		return !(await limiter.limit({ key: `${url.host}:${url.pathname}:${address}` })).success
	} catch (error) {
		// a count that can't be kept never closes the door
		Effect.runSync(Effect.logWarning("a call could not be counted", error))
		return false
	}
}
