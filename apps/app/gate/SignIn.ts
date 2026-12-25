import { CODE_PATH, emailOf, PERSON_HEADER, PROVE_PATH } from "@playhouse/family/api"
import { escape, fromThisSite, page, textIn } from "./Page.ts"
import { sessionCookie } from "./Session.ts"

export const SIGN_IN_PATH = "/sign-in"

/** Cloudflare's own email binding, as far as this uses it. */
export interface Mailer {
	readonly send: (message: {
		readonly from: string
		readonly to: string
		readonly subject: string
		readonly text: string
	}) => Promise<unknown>
}

export interface SignInParts {
	readonly server: { readonly fetch: (request: Request) => Promise<Response> }
	/** What signs a session, and keeps a stored code from being read back. */
	readonly secret: string
	readonly mail: { readonly from: string; readonly mailer: Mailer } | undefined
	readonly now: () => number
	readonly newCode: () => string
}

/** Where to go once signed in: a path on this site, or the app. */
const pathAfter = (asked: string | null): string => {
	if (asked === null || !/^\/(?![/\\])/u.test(asked)) return "/"
	try {
		const url = new URL(asked, "https://playhouse.internal")
		return url.origin === "https://playhouse.internal"
			? `${url.pathname}${url.search}${url.hash}`
			: "/"
	} catch {
		return "/"
	}
}

/**
 * Eight digits, each as likely as any other. A stranger may have five sent to an address in an hour and
 * try each five times: with six digits, a year of that opens one account in five.
 */
export const newCode = (): string => {
	const limit = 4_200_000_000
	let drawn: number
	do drawn = crypto.getRandomValues(new Uint32Array(1))[0]!
	while (drawn >= limit)
	return String(drawn % 100_000_000).padStart(8, "0")
}

const digestOf = async (email: string, code: string, secret: string) => {
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	)
	const digest = await crypto.subtle.sign(
		"HMAC",
		key,
		new TextEncoder().encode(`code:${email}:${code}`),
	)
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

const form = (then: string, inner: string) =>
	`<form method="post" action="${SIGN_IN_PATH}"><input type="hidden" name="then" value="${escape(then)}">${inner}</form>`
const problem = (words: string | undefined) =>
	words === undefined ? "" : `<p class="warn" role="alert">${escape(words)}</p>`

const askEmail = (then: string, status = 200, words?: string) =>
	page(
		status,
		"Sign in",
		`<h1>Sign in to Playhouse</h1>
<p>For the grown-up. We'll email you a code, and make your family's space if you're new.</p>
${problem(words)}
${form(
	then,
	`<label class="field">Your email<input name="email" type="email" autocomplete="email" required autofocus maxlength="254"></label>
<div class="row"><button class="main">Email me a code</button></div>`,
)}`,
	)

const askCode = (then: string, email: string, status = 200, words?: string) =>
	page(
		status,
		"Enter your code",
		`<h1>Enter your code</h1>
<p>We sent an eight-digit code to <strong>${escape(email)}</strong>. It works for ten minutes.</p>
${problem(words)}
${form(
	then,
	`<input type="hidden" name="email" value="${escape(email)}">
<label class="field">Code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{8,11}" required autofocus></label>
<div class="row"><button class="main">Sign in</button></div>`,
)}
<p>No email? Look in your spam folder, or <a href="${SIGN_IN_PATH}?then=${escape(encodeURIComponent(then))}">start again</a> with a new code or another address.</p>`,
	)

export const handleSignIn = async (request: Request, parts: SignInParts): Promise<Response> => {
	if (request.method === "GET")
		return askEmail(pathAfter(new URL(request.url).searchParams.get("then")))
	if (request.method !== "POST")
		return new Response(null, { status: 405, headers: { allow: "GET, POST" } })
	if (!fromThisSite(request))
		return page(403, "Refused", "<h1>Refused</h1><p>That didn't come from this page.</p>")
	const given = await request.formData()
	const then = pathAfter(textIn(given, "then"))
	const email = emailOf(given.get("email"))
	if (email === undefined) return askEmail(then, 400, "That doesn't look like an email address.")
	const ask = (path: string, digest: string) =>
		parts.server.fetch(
			new Request(`https://playhouse.internal${path}`, {
				method: "POST",
				headers: { [PERSON_HEADER]: email, "content-type": "application/json" },
				body: JSON.stringify({ digest }),
			}),
		)

	if (given.has("code")) {
		const code = textIn(given, "code").replaceAll(/\s/gu, "")
		const proved = await ask(PROVE_PATH, await digestOf(email, code, parts.secret))
		if (!proved.ok)
			return askCode(
				then,
				email,
				403,
				"That code didn't work. Check it, or start again for a new one.",
			)
		return new Response(null, {
			status: 303,
			headers: {
				location: then,
				"cache-control": "no-store",
				"set-cookie": await sessionCookie(email, parts.secret, parts.now()),
			},
		})
	}

	if (parts.mail === undefined)
		return askEmail(
			then,
			503,
			"Sign-in isn't set up here yet: this site has no address to send email from.",
		)
	const code = parts.newCode()
	const kept = await ask(CODE_PATH, await digestOf(email, code, parts.secret))
	if (!kept.ok)
		return askEmail(then, 429, "Too many codes were sent to that address. Try again in an hour.")
	try {
		await parts.mail.mailer.send({
			from: parts.mail.from,
			to: email,
			subject: `${code} is your Playhouse code`,
			text: `Your Playhouse sign-in code is ${code}. It works for ten minutes.\n\nIf you didn't ask for it, you can ignore this email.\n`,
		})
	} catch (error) {
		console.error("a sign-in code could not be emailed", error)
		return askEmail(then, 502, "The code couldn't be emailed. Check the address and try again.")
	}
	return askCode(then, email)
}
