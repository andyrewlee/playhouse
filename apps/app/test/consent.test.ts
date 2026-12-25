/** The page where a parent allows an agent: only the browser that started the sign-in may answer it. */
import { describe, expect, test } from "bun:test"
import {
	browserGiven,
	newWaitingId,
	readWaiting,
	writeWaiting,
	type WaitingStore,
} from "@playhouse/family/waiting"
import { handleConsent } from "../gate/Consent.ts"

const HOME = "https://playhouse.example"
const ADA = { person: "ada@example.com", since: 5 }
const COOKIE = "__Host-oauth-consent-1234"

const waitingSignIn = async () => {
	const kept = new Map<string, string>()
	const store: WaitingStore = {
		get: async (key) => kept.get(key) ?? null,
		put: async (key, value) => void kept.set(key, value),
		delete: async (key) => void kept.delete(key),
	}
	const id = newWaitingId()
	await writeWaiting(store, id, {
		handle: "handle",
		door: HOME,
		client: { name: "Claude", domain: null, redirectHost: "claude.example", loopback: false },
		scope: ["playhouse"],
		browser: await browserGiven(`${COOKIE}=secret; Path=/; Secure; HttpOnly`),
	})
	const look = (cookie: string) =>
		handleConsent(new Request(`${HOME}/connect?sign-in=${id}`, { headers: { cookie } }), store, ADA)
	const allow = (cookie: string) =>
		handleConsent(
			new Request(`${HOME}/connect`, {
				method: "POST",
				headers: { cookie, origin: HOME },
				body: new URLSearchParams({ "sign-in": id, answer: "allow" }),
			}),
			store,
			ADA,
		)
	return { look, allow, answer: async () => (await readWaiting(store, id))?.answer }
}

describe("allowing an agent", () => {
	test("works in the browser it was started in", async () => {
		const { look, allow, answer } = await waitingSignIn()
		expect(await (await look(`a=1; ${COOKIE}=secret`)).text()).toContain("Let Claude personalize")
		expect((await allow(`${COOKIE}=secret`)).status).toBe(303)
		expect(await answer()).toEqual({
			approved: true,
			person: "ada@example.com",
			signedIn: 5,
			mayWrite: false,
		})
	})

	test("a link a stranger started and sent on can't be answered", async () => {
		const { look, allow, answer } = await waitingSignIn()
		for (const cookie of ["", `${COOKIE}=guess`]) {
			expect((await look(cookie)).status).toBe(403)
			expect((await allow(cookie)).status).toBe(403)
		}
		expect(await answer()).toBeUndefined()
	})
})
