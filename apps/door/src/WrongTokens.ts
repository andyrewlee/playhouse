import { OAuthError } from "@cloudflare/workers-oauth-provider"
import { addressOf, wrongTokenTooOften } from "./Limits.ts"
import type { Limiters } from "./Limits.ts"

const MINUTE = 60_000
/** The most of each kept in mind. This takes the edge off a flood: forgetting now and then is fine. */
const MOST = 5000

const turned = () =>
	new OAuthError("temporarily_unavailable", {
		description: "Too many sign-ins that don't work came from this address. Wait a minute.",
		statusCode: 429,
		headers: { "Retry-After": "60" },
	})

/**
 * An address that keeps sending tokens that don't work is turned away for a minute, before anything is
 * looked up for it. An agent whose token has worked here goes on, though it shares the address: agents
 * that run in the cloud share a few between them. Kept in this copy of the worker only.
 */
export const makeWrongTokens = (now: () => number) => {
	const away = new Map<string, number>()
	const worked = new Set<string>()
	const nameOf = async (token: string) =>
		btoa(
			String.fromCharCode(
				...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))),
			),
		)
	return async <Found>(
		request: Request,
		limiters: Limiters,
		token: string,
		look: () => Promise<Found | null>,
	): Promise<Found | null> => {
		const address = addressOf(request)
		const name = await nameOf(token)
		if (!worked.has(name) && (away.get(address) ?? 0) > now()) throw turned()
		const found = await look()
		if (found !== null) {
			if (worked.size >= MOST) worked.clear()
			worked.add(name)
			return found
		}
		worked.delete(name)
		if (!(await wrongTokenTooOften(request, limiters))) return null
		if (away.size >= MOST) away.clear()
		away.set(address, now() + MINUTE)
		throw turned()
	}
}
