import { addressOf } from "@playhouse/door/Limits"
import { CODE_PATH, emailOf, PERSON_HEADER, PROVE_PATH } from "@playhouse/family/api"
import type { AskCode, ProveCode } from "@playhouse/family/api"
import { browserCookie, browserIn, newBrowser } from "./Browser.ts"
import { scramble } from "./Scramble.ts"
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

/** Cloudflare's codes for a site whose own email set-up is at fault, whoever is written to. */
const SITE_FAULTS =
	/^E_(?:SENDER_|EMAIL_SENDING_NOT_READY|RECIPIENT_NOT_ALLOWED|RECIPIENT_PLAN_RESTRICTED|ACCOUNT_SUSPENDED|DAILY_LIMIT_EXCEEDED)/u
const isSiteFault = (error: unknown): boolean =>
	typeof error === "object" &&
	error !== null &&
	"code" in error &&
	typeof error.code === "string" &&
	SITE_FAULTS.test(error.code)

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
 * Eight digits, each as likely as any other. Strangers may have twenty sent to an address in an hour and
 * try each five times: with six digits, a year of that opens more than half of accounts; with eight,
 * fewer than one in a hundred, after 175,000 emails to its parent.
 */
export const newCode = (): string => {
	const limit = 4_200_000_000
	let drawn: number
	do drawn = crypto.getRandomValues(new Uint32Array(1))[0]!
	while (drawn >= limit)
	return String(drawn % 100_000_000).padStart(8, "0")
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
<p>For the grown-up, new here or back again. We'll email you a code. It's free, and there is no password.</p>
${problem(words)}
${form(
	then,
	`<label class="field">Your email<input name="email" type="email" autocomplete="email" required autofocus maxlength="254"></label>
<div class="row"><button class="main">Email me a code</button></div>`,
)}`,
	)

const askCode = (
	then: string,
	email: string,
	status = 200,
	words?: string,
	about = `We sent an eight-digit code to <strong>${escape(email)}</strong>. It works for ten minutes, in this browser.`,
) =>
	page(
		status,
		"Enter your code",
		`<h1>Enter your code</h1>
<p>${about}</p>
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
	const ask = (path: string, body: AskCode | ProveCode) =>
		parts.server.fetch(
			new Request(`https://playhouse.internal${path}`, {
				method: "POST",
				headers: { [PERSON_HEADER]: email, "content-type": "application/json" },
				body: JSON.stringify(body),
			}),
		)
	const codeOf = (code: string) => scramble(`code:${email}:${code}`, parts.secret)
	const browserOf = (id: string) => scramble(`browser:${id}`, parts.secret)
	const from = await browserIn(request, email, parts.secret)

	if (given.has("code")) {
		const code = textIn(given, "code").replaceAll(/\s/gu, "")
		const proved =
			from !== undefined &&
			(await ask(PROVE_PATH, { digest: await codeOf(code), browser: await browserOf(from.id) })).ok
		if (!proved)
			return askCode(
				then,
				email,
				403,
				"That code didn't work. Check it, or start again for a new one.",
			)
		const headers = new Headers({ location: then, "cache-control": "no-store" })
		headers.append("set-cookie", await sessionCookie(email, parts.secret, parts.now()))
		headers.append("set-cookie", await browserCookie(from.id, email, parts.secret))
		return new Response(null, { status: 303, headers })
	}

	if (parts.mail === undefined)
		return askEmail(
			then,
			503,
			"Sign-in isn't set up here yet: this site has no address to send email from.",
		)
	const { id, known, cookie } = from ?? newBrowser()
	const code = parts.newCode()
	const kept = await ask(CODE_PATH, {
		digest: await codeOf(code),
		browser: await browserOf(id),
		address: await scramble(`address:${addressOf(request)}`, parts.secret),
		known,
	})
	if (!kept.ok)
		return askCode(
			then,
			email,
			429,
			`Too many codes were asked for, so we didn't send a new one. Try again in an hour${known ? "" : ", or in a browser you have signed in with before"}.`,
			"If you got a code here in the last ten minutes, it still works.",
		)
	try {
		await parts.mail.mailer.send({
			from: parts.mail.from,
			to: email,
			subject: `${code} is your Playhouse code`,
			text: `Your Playhouse sign-in code is ${code}. It works for ten minutes, in the browser that asked for it.\n\nIf you didn't ask for it, you can ignore this email.\n`,
		})
	} catch (error) {
		console.error("a sign-in code could not be emailed", error)
		return askEmail(
			then,
			502,
			isSiteFault(error)
				? "This site's email isn't ready to send to you yet, so no code was sent. If the site is yours, its README says what to check."
				: "The code couldn't be emailed. Check the address and try again.",
		)
	}
	const answer = askCode(then, email)
	answer.headers.append("set-cookie", cookie)
	return answer
}
