/**
 * Kids, Changes and Connect in a simulated browser, over a stand-in for the server: signed out they
 * say what signing in gives; signed in a kid is added, a change is put back, an agent is let go.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, describe, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { act, mountApp, sleep } = await import("../shell/testing")
const { pretendAccount } = await import("../account/Account")
const { newDevice } = await import("../account/Device")
const { KEEP_OUT } = await import("@playhouse/family/api")
const { GATE_KEY } = await import("../shell/ParentGate")
const { audit } = await import("../a11y-audit")

const KID = {
	id: "kid1",
	name: "Mia",
	level: "k2" as const,
	interests: ["dinosaurs"],
	notes: "",
	changes: 1,
}
const AGENT = {
	id: "agent1",
	client: "Claude Code",
	mayWrite: false,
	connectedAt: "2026-12-20T10:00:00.000Z",
	lastUsedAt: null,
}
const CHANGE = {
	at: "2026-12-21T10:00:00.000Z",
	kind: "lesson",
	id: "k2-u01-l01",
	title: "Dinosaur rhymes",
	summary: "New pictures",
	by: "Claude Code",
	stands: true,
}
let asked: Array<{ line: string; body: string }> = []
let answers: Record<string, unknown> = {}
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
	const request = new Request(
		new URL(String(input instanceof Request ? input.url : input), "http://localhost/"),
		input instanceof Request ? input : init,
	)
	const line = `${request.method} ${new URL(request.url).pathname}`
	asked.push({ line, body: await request.text() })
	if (line in answers && answers[line] === null) return new Response(null, { status: 204 })
	return line in answers ? Response.json(answers[line]) : new Response("no", { status: 503 })
}) as typeof fetch

const family = (kids: ReadonlyArray<typeof KID>) => ({
	person: "ada@example.com",
	kids,
	agents: [AGENT],
	pictures: [],
})
const signIn = (kids: ReadonlyArray<typeof KID>) =>
	pretendAccount({
		_tag: "SignedIn",
		device: {
			...newDevice("ada@example.com", "https://playhouse.example/mcp", family(kids)),
			kid: kids[0]?.id ?? null,
		},
	})

let app: Awaited<ReturnType<typeof mountApp>> | null = null
const open = async (path: string) => {
	await app?.unmount()
	window.location.hash = `#/${path}`
	const el = document.createElement("div")
	document.body.replaceChildren(el)
	app = await mountApp(el)
	await act(() => sleep(60))
}
const main = () => document.querySelector("#main")!
const press = async (name: string, within: ParentNode = document) => {
	const button = [...within.querySelectorAll<HTMLButtonElement>("button")].find(
		(b) =>
			(b.getAttribute("aria-label") ?? b.textContent?.trim()) === name ||
			b.textContent?.startsWith(`${name}Sav`),
	)
	if (!button) throw new Error(`No button "${name}" in: ${main().textContent}`)
	await act(async () => {
		button.click()
		await sleep(60)
	})
}

beforeEach(() => {
	localStorage.clear()
	asked = []
	answers = {
		"GET /api/kids/kid1/changes": [CHANGE, { ...CHANGE, summary: "Changed title", stands: false }],
		"GET /api/family": family([KID]),
	}
})

describe("signed out", () => {
	test("each page says what signing in is for, and comes back to itself", async () => {
		pretendAccount({ _tag: "SignedOut", reachable: true, was: null })
		for (const path of ["kids", "changes", "connect"]) {
			await open(path)
			const link = main().querySelector<HTMLAnchorElement>('a[href^="/sign-in"]')!
			expect(decodeURIComponent(link.getAttribute("href")!)).toBe(`/sign-in?then=/#/${path}`)
			expect(audit(document.body)).toEqual([])
		}
	})
	test("a copy with no server offers no sign-in", async () => {
		pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
		await open("connect")
		expect(document.querySelector('a[href^="/sign-in"]')).toBeNull()
	})
})

describe("signed in", () => {
	test("a kid needs a name, and is added with their level", async () => {
		signIn([])
		await open("kids")
		expect(main().textContent).toContain("Who are you teaching?")
		// With nobody there yet, the form is open already.
		await press("Add kid")
		expect(main().textContent).toContain("Give them a name")
		expect(asked.filter((a) => a.line === "POST /api/kids")).toHaveLength(0)
		const input = document.querySelector<HTMLInputElement>("#kid-name")!
		await act(async () => {
			input.value = "Mia"
			input.dispatchEvent(new Event("input", { bubbles: true }))
		})
		expect(audit(document.body)).toEqual([])
		await press("Add kid")
		const post = asked.find((a) => a.line === "POST /api/kids")!
		expect(JSON.parse(post.body)).toMatchObject({ name: "Mia", interests: [] })
		// the stand-in refuses, so the form stays and says so
		expect(main().textContent).toContain("Check your connection")
		expect(document.querySelector<HTMLInputElement>("#kid-name")!.value).toBe("Mia")
	})

	test("signing out everywhere asks first, and says when it didn't work", async () => {
		signIn([KID])
		// settings are behind the question for grown-ups, answered once a visit
		sessionStorage.setItem(GATE_KEY, "1")
		await open("settings")
		await press("Sign out everywhere")
		const dialog = document.querySelector("[role$=dialog][data-open]")!
		expect(dialog.textContent).toContain("Agents you connected stay connected")
		const line = "POST /api/sign-out-everywhere"
		expect(asked.some((a) => a.line === line)).toBe(false)
		await press("Sign out everywhere", dialog)
		expect(asked.filter((a) => a.line === line)).toHaveLength(1)
		// the stand-in refuses: still signed in, and told so
		expect(main().textContent).toContain("Check your connection")
		expect(audit(document.body)).toEqual([])
		pretendAccount({ _tag: "SignedOut", reachable: true, was: null })
		await open("settings")
		expect(main().textContent).not.toContain("Sign out everywhere")
	})

	test("the notes say what to leave out", async () => {
		signIn([KID])
		await open("kids")
		await press("Edit Mia", main())
		const notes = document.querySelector("#kid-notes")!
		const said = notes.getAttribute("aria-describedby")!.split(" ")
		expect(said.map((id) => document.getElementById(id)?.textContent).join(" ")).toContain(KEEP_OUT)
	})

	test("same-name siblings have distinct edit and removal controls, including the confirmation", async () => {
		signIn([KID, { ...KID, id: "kid2" }])
		await open("kids")
		expect(main().querySelector('[aria-label="Edit Mia · Pre-K 4 · 1 of 2"]')).not.toBeNull()
		await press("Remove Mia · Pre-K 4 · 2 of 2", main())
		expect(document.body.textContent).toContain("Remove Mia · Pre-K 4 · 2 of 2?")
		expect(asked.some((a) => a.line.startsWith("DELETE"))).toBe(false)
	})
	test("a sibling cannot replace a draft, including after a failed save", async () => {
		signIn([KID, { ...KID, id: "kid2", name: "Kai" }])
		await open("kids")
		await press("Edit Kai", main())
		const input = main().querySelector<HTMLInputElement>("#kid-name")!
		await act(async () => {
			input.value = "Robin"
			input.dispatchEvent(new Event("input", { bubbles: true }))
		})
		for (const label of ["Add a kid", "Edit Mia", "Remove Mia", "Delete my account"]) {
			const action = [...main().querySelectorAll("button")].find(
				(b) => (b.getAttribute("aria-label") ?? b.textContent.trim()) === label,
			)
			expect(action?.disabled).toBe(true)
		}
		await press("Save", main())
		expect(input.isConnected).toBe(true)
		expect(input.value).toBe("Robin")
		expect(input.form?.textContent).toContain("Check your connection")
		expect(input.disabled).toBe(false)
		await press("Cancel", main())
		await press("Add a kid", main())
		expect(main().querySelector<HTMLInputElement>("#kid-name")?.value).toBe("")
	})
	test("save includes the final interest, checks its length and ignores a duplicate", async () => {
		signIn([KID])
		await open("kids")
		await press("Edit Mia", main())
		const input = main().querySelector<HTMLInputElement>("#kid-interest")!
		const enter = async (value: string) => {
			await act(async () => {
				input.value = value
				input.dispatchEvent(new Event("input", { bubbles: true }))
			})
			await press("Save", main())
		}
		const edits = () => asked.filter((a) => a.line === "PATCH /api/kids/kid1")
		await enter("x".repeat(61))
		expect(edits()).toHaveLength(0)
		expect(main().textContent).toContain("60 characters or fewer")
		await enter("  sea turtles  ")
		expect(JSON.parse(edits()[0]!.body).interests).toEqual(["dinosaurs", "sea turtles"])
		await enter("DINOSAURS")
		expect(JSON.parse(edits()[1]!.body).interests).toEqual(["dinosaurs"])
	})
	test("removing a kid asks first", async () => {
		signIn([KID])
		await open("kids")
		await press("Remove Mia", main())
		expect(asked.some((a) => a.line.startsWith("DELETE"))).toBe(false)
		expect(document.body.textContent).toContain("This can't be undone")
	})

	test("deleting the account asks first, then takes everything off this device", async () => {
		signIn([KID])
		localStorage.setItem("playhouse-log-v1", "[]")
		await open("kids")
		await press("Delete my account", main())
		expect(document.body.textContent).toContain("Print each child's school records first")
		expect(asked.some((a) => a.line.startsWith("DELETE"))).toBe(false)
		expect(audit(document.body)).toEqual([])
		answers["DELETE /api/family"] = null
		// a press alone does nothing: the parent types their email first
		await press("Delete everything")
		expect(asked.some((a) => a.line.startsWith("DELETE"))).toBe(false)
		const typed = document.querySelector<HTMLInputElement>("#delete-confirm")!
		await act(async () => {
			typed.value = "Ada@example.com"
			typed.dispatchEvent(new Event("input", { bubbles: true }))
		})
		await press("Delete everything")
		expect(JSON.parse(asked.find((a) => a.line === "DELETE /api/family")!.body)).toEqual({
			confirm: "Ada@example.com",
		})
		expect(asked.map((a) => a.line)).toContain("DELETE /api/family")
		expect(localStorage.getItem("playhouse-log-v1")).toBeNull()
		expect(localStorage.getItem("playhouse-account-v1")).toBeNull()
	})

	test("changes say what, who and when, and one can be put back", async () => {
		signIn([KID])
		await open("changes")
		expect(main().textContent).toContain("Dinosaur rhymes")
		expect(main().textContent).toContain("Claude Code")
		expect(audit(document.body)).toEqual([])
		// two changes to one lesson, one way back
		expect(main().textContent).toContain("Changed title")
		expect(main().querySelectorAll('[aria-label^="Put all of"]')).toHaveLength(1)
		answers["POST /api/kids/kid1/revert"] = []
		await press("Put all of Dinosaur rhymes back as the course has it")
		expect(JSON.parse(asked.find((a) => a.line.endsWith("/revert"))!.body)).toEqual({
			id: "k2-u01-l01",
		})
	})

	test("connect gives this Playhouse's address and lists agents; letting one go asks first", async () => {
		signIn([KID])
		await open("connect")
		expect(main().textContent).toContain(
			"claude mcp add --transport http playhouse https://playhouse.example/mcp",
		)
		expect(main().textContent).toContain("Can only look")
		expect(audit(document.body)).toEqual([])
		await press("Disconnect Claude Code")
		expect(asked.some((a) => a.line.startsWith("DELETE"))).toBe(false)
		await press("Disconnect")
		expect(asked.map((a) => a.line)).toContain("DELETE /api/agents/agent1")
	})
})
