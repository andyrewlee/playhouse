import { emailOf } from "@playhouse/family/api"

/**
 * Who is signed in, as a cookie this worker signs: the parent's email and when it ends. A key change
 * signs everyone out. That the cookie is good says who made it; whether it still counts, the family's
 * own object knows: it turns away a sign-in that was signed out, and all made before the account was
 * deleted or everyone was signed out.
 */
export const COOKIE = "__Host-playhouse"
const DAYS = 90

const base64url = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "")
const fromBase64url = (text: string): Uint8Array<ArrayBuffer> | undefined => {
	try {
		return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
			c.charCodeAt(0),
		)
	} catch {
		return undefined
	}
}

const keyOf = (secret: string, usage: "sign" | "verify") =>
	crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		[usage],
	)

export const sessionCookie = async (person: string, secret: string, now: number) => {
	const body = base64url(
		new TextEncoder().encode(JSON.stringify({ person, ends: now + DAYS * 86_400_000 })),
	)
	const signature = await crypto.subtle.sign(
		"HMAC",
		await keyOf(secret, "sign"),
		new TextEncoder().encode(body),
	)
	return `${COOKIE}=${body}.${base64url(new Uint8Array(signature))}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86_400}`
}

export const endedCookie = `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`

export interface Session {
	readonly person: string
	/** When they signed in, in milliseconds. */
	readonly since: number
}

export const sessionIn = async (
	request: Request,
	secret: string,
	now: number,
): Promise<Session | undefined> => {
	const cookie = (request.headers.get("cookie") ?? "")
		.split(";")
		.map((each) => each.trim())
		.find((each) => each.startsWith(`${COOKIE}=`))
		?.slice(COOKIE.length + 1)
	const [body = "", signature = ""] = cookie?.split(".") ?? []
	const bytes = fromBase64url(signature)
	const said = fromBase64url(body)
	if (secret === "" || bytes === undefined || said === undefined) return undefined
	const good = await crypto.subtle.verify(
		"HMAC",
		await keyOf(secret, "verify"),
		bytes,
		new TextEncoder().encode(body),
	)
	if (!good) return undefined
	const { person, ends } = JSON.parse(new TextDecoder().decode(said)) as {
		readonly person: unknown
		readonly ends: unknown
	}
	const email = emailOf(person)
	return typeof ends === "number" && ends > now && email !== undefined
		? { person: email, since: ends - DAYS * 86_400_000 }
		: undefined
}
