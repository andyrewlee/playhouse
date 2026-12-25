import * as Effect from "effect/Effect"
import {
	CONSENT_PATH,
	readWaitingWhen,
	RETURN_PATH,
	startedHere,
	writeWaiting,
} from "@playhouse/family/waiting"
import type { Waiting, WaitingStore } from "@playhouse/family/waiting"
import { escape, fromThisSite, page, textIn } from "./Page.ts"
import type { Session } from "./Session.ts"
import { SIGN_IN_PATH } from "./SignIn.ts"

/**
 * The page where a parent allows their agent. It names the agent, who publishes it, where its
 * access goes, and what it may do, and warns when that is an app on this computer.
 */

const expired = () =>
	page(
		400,
		"Sign-in expired",
		"<h1>This sign-in has expired</h1><p>Start again from your agent.</p>",
	)

const startedElsewhere = () =>
	page(
		403,
		"Started somewhere else",
		"<h1>This wasn't started in this browser</h1><p>Nothing was connected. If someone sent you this link, close it: saying yes could let their agent see your family. To connect your own agent, start from it and use the browser it opens.</p>",
	)

const consent = (id: string, { client }: Waiting, person: string) =>
	page(
		200,
		`Connect ${client.name}?`,
		`<h1>Let ${escape(client.name)} personalize your kids' lessons?</h1>
${
	client.domain === null
		? "<p>This app registered itself, so its name is not verified.</p>"
		: `<p>Published by <strong>${escape(client.domain)}</strong>.</p>`
}
<p>It will see your kids' names, levels, interests and notes, and how they did on lessons, in the family of <strong>${escape(person)}</strong>. What it changes is only for your family, and you can undo it.</p>
<p>Access goes to <strong>${escape(client.redirectHost)}</strong>.</p>
${
	client.loopback
		? `<p class="warn">This sends access to an app on your computer. Continue only if you just started connecting from it.</p>`
		: ""
}
<form method="post" action="${CONSENT_PATH}">
	<input type="hidden" name="sign-in" value="${escape(id)}">
	<label class="choice"><input type="checkbox" name="may-write" checked> <span><strong>Let it change lessons.</strong> Off, it can only read.</span></label>
	<div class="row">
		<button name="answer" value="deny">Don't allow</button>
		<button class="main" name="answer" value="allow">Allow</button>
	</div>
</form>`,
	)

export const handleConsent = async (
	request: Request,
	store: WaitingStore,
	session: Session | undefined,
): Promise<Response> => {
	const url = new URL(request.url)
	if (request.method !== "GET" && request.method !== "POST")
		return new Response(null, { status: 405, headers: { allow: "GET, POST" } })
	if (session === undefined) {
		const to = new URL(SIGN_IN_PATH, url)
		to.searchParams.set("then", `${url.pathname}${url.search}`)
		return new Response(null, {
			status: 303,
			headers: { location: `${to.pathname}${to.search}`, "cache-control": "no-store" },
		})
	}
	const { person, since } = session
	const read = (id: string) =>
		Effect.runPromise(
			readWaitingWhen(store, id, () => true),
			{ signal: request.signal },
		)
	if (request.method === "GET") {
		const id = url.searchParams.get("sign-in") ?? ""
		const waiting = await read(id)
		if (waiting === null || waiting.answer !== undefined) return expired()
		return (await startedHere(request, waiting)) ? consent(id, waiting, person) : startedElsewhere()
	}
	if (!fromThisSite(request))
		return page(403, "Refused", "<h1>Refused</h1><p>That answer did not come from this page.</p>")
	const form = await request.formData()
	const id = textIn(form, "sign-in")
	const waiting = await read(id)
	if (waiting === null || waiting.answer !== undefined) return expired()
	if (!(await startedHere(request, waiting))) return startedElsewhere()
	await writeWaiting(store, id, {
		...waiting,
		answer: {
			approved: form.get("answer") === "allow",
			person,
			signedIn: since,
			mayWrite: form.get("may-write") !== null,
		},
	})
	const back = new URL(RETURN_PATH, waiting.door)
	back.searchParams.set("sign-in", id)
	return new Response(null, {
		status: 303,
		headers: { location: back.toString(), "cache-control": "no-store" },
	})
}
