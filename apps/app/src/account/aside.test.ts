/**
 * Signing in on a device that already has work on it, over a stand-in for the server: a family's
 * first kid takes the work over, but with kids already there it waits until the parent says whose it is.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, describe, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { act, mountApp, sleep } = await import("../shell/testing")
const { accountNow, openAccount, pretendAccount } = await import("./Account")
const { asideFor, ASIDE_KEY, thingsIn } = await import("./Aside")
const { STORED } = await import("./Device")
const { audit } = await import("../a11y-audit")

const ADA = "ada@example.com"
const kid = (id: string, name: string, level: string) => ({
	id,
	name,
	level,
	interests: [],
	notes: "",
	changes: 0,
})
const LOG = [
	{ day: "2026-12-24", key: "g6-m01-l01:1", minutes: 45, at: "2026-12-24T15:00:00.000Z" },
]
let kids: ReturnType<typeof kid>[] = []
let puts: Array<{ path: string; value: unknown }> = []
let up = true
let refuseLog = false
/** How long the server takes over a kid's work. */
let slow = 0

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
	const request = new Request(
		new URL(String(input instanceof Request ? input.url : input), "http://localhost/"),
		input instanceof Request ? input : init,
	)
	const { pathname } = new URL(request.url)
	if (!up) return new Response("no", { status: 503 })
	if (request.method === "PUT") {
		if (refuseLog && pathname.endsWith("/log")) return new Response(null, { status: 503 })
		puts.push({ path: pathname, value: ((await request.json()) as { value: unknown }).value })
		return new Response(null, { status: 204 })
	}
	if (pathname === "/api/me") return Response.json({ person: ADA, mcp: "http://localhost/mcp" })
	if (pathname === "/api/family")
		return Response.json({ person: ADA, kids, agents: [], pictures: [] })
	if (pathname.endsWith("/state")) {
		await sleep(slow)
		return Response.json({})
	}
	if (pathname.endsWith("/version"))
		return Response.json({
			mark: "",
			edits: { version: 1, lessons: {}, units: {} },
			pictures: [],
		})
	return new Response("no", { status: 404 })
}) as typeof fetch

const open = async () => {
	const el = document.createElement("div")
	document.body.replaceChildren(el)
	window.location.hash = "#/kids"
	const app = await mountApp(el)
	await act(() => sleep(60))
	return app
}
const press = async (name: string) => {
	const found = [...document.querySelectorAll<HTMLButtonElement>("#main button")].find(
		(b) => b.textContent?.trim() === name,
	)
	if (!found) throw new Error(`No "${name}" in ${document.querySelector("#main")?.textContent}`)
	await act(async () => {
		found.click()
		await sleep(60)
	})
}

beforeEach(() => {
	localStorage.clear()
	pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
	kids = [kid("wren", "Wren", "g1"), kid("ivy", "Ivy", "g6")]
	puts = []
	up = true
	refuseLog = false
	slow = 0
	localStorage.setItem(STORED.log, JSON.stringify(LOG))
})

describe("work done before signing in", () => {
	test("goes to nobody until the parent says whose it is, then to that kid", async () => {
		await openAccount()
		expect(accountNow()).toMatchObject({ _tag: "SignedIn", device: { kid: "wren" } })
		expect(localStorage.getItem(STORED.log)).toBeNull()
		expect(thingsIn(asideFor(ADA)!)).toEqual(["g6-m01-l01"])

		const app = await open()
		const text = () => document.querySelector("#main")!.textContent!
		expect(text()).toContain("Whose work is this?")
		expect(audit(document.body)).toEqual([])
		up = false
		await press("Ivy")
		expect(asideFor(ADA)).not.toBeNull()
		up = true
		await press("Ivy")
		expect(puts).toEqual([{ path: "/api/kids/ivy/state/log", value: LOG }])
		expect(asideFor(ADA)).toBeNull()
		expect(text()).not.toContain("Whose work is this?")
		await app.unmount()
	})

	test("a partial import can only be retried for the child the parent chose", async () => {
		localStorage.setItem(
			STORED.attempts,
			JSON.stringify([
				{ attempt_id: "first", timestamp: "2026-12-24T12:00:00.000Z", skill_id: "g6-m01-l01" },
			]),
		)
		await openAccount()
		const app = await open()
		refuseLog = true
		await press("Ivy")
		expect(puts.some((p) => p.path.endsWith("/ivy/state/attempts"))).toBe(true)
		expect(asideFor(ADA)?.destination).toBe("ivy")
		expect(
			[...document.querySelectorAll("#main button")].some((b) => b.textContent?.trim() === "Wren"),
		).toBe(false)
		expect(document.querySelector("#main")?.textContent).toContain("Some work may already be saved")
		refuseLog = false
		await press("Ivy")
		expect(puts.every((p) => p.path.includes("/ivy/"))).toBe(true)
		expect(asideFor(ADA)).toBeNull()
		await app.unmount()
	})
	test("can be left out, once it is meant", async () => {
		await openAccount()
		const app = await open()
		await press("Leave it out")
		await press("Keep it")
		expect(asideFor(ADA)).not.toBeNull()
		await press("Leave it out")
		await press("Remove it for good")
		expect(localStorage.getItem(ASIDE_KEY)).toBeNull()
		expect(document.querySelector("#main")!.textContent).not.toContain("Whose work is this?")
		expect(puts).toEqual([])
		await app.unmount()
	})

	test("a new family's work stays for its first kid, and a clean device asks nothing", async () => {
		kids = []
		await openAccount()
		expect(JSON.parse(localStorage.getItem(STORED.log)!)).toEqual(LOG)
		expect(asideFor(ADA)).toBeNull()

		localStorage.clear()
		pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
		kids = [kid("wren", "Wren", "g1")]
		await openAccount()
		expect(accountNow()).toMatchObject({ device: { kid: "wren" } })
		expect(asideFor(ADA)).toBeNull()
	})

	test("another child can be taught from the Kids page", async () => {
		localStorage.clear()
		await openAccount()
		const app = await open()
		await press("Teach Ivy now")
		await act(() => sleep(200))
		expect(accountNow()).toMatchObject({ device: { kid: "ivy" } })
		expect(document.querySelector("#main")!.textContent).not.toBe("")
		await app.unmount()
	})

	test("while another child's day comes, the page can't be ticked; if it can't come, it goes on", async () => {
		localStorage.clear()
		await openAccount()
		const app = await open()
		const page = () => document.querySelector("#main")!
		up = false
		await press("Teach Ivy now")
		expect(document.querySelector(".app-cover")).toBeNull()
		expect(page().hasAttribute("inert")).toBe(false)
		expect(page().textContent).toContain("Check your connection")
		up = true
		slow = 400
		await press("Teach Ivy now")
		expect(document.querySelector(".app-cover")?.textContent).toBe("Getting Ivy's day ready...")
		expect(page().hasAttribute("inert")).toBe(true)
		await act(() => sleep(600))
		expect(accountNow()).toMatchObject({ device: { kid: "ivy" } })
		await app.unmount()
	})

	test("another person signing in is never asked about it", () => {
		localStorage.setItem(ASIDE_KEY, JSON.stringify({ person: ADA, parts: { log: LOG } }))
		expect(asideFor("bo@example.com")).toBeNull()
	})

	test("when the server can't be reached, the page says so and the work stays", async () => {
		up = false
		await openAccount()
		const app = await open()
		expect(document.querySelector("#main")!.textContent).toContain(
			"Playhouse can't be reached right now",
		)
		expect(JSON.parse(localStorage.getItem(STORED.log)!)).toEqual(LOG)
		await app.unmount()
	})
})
