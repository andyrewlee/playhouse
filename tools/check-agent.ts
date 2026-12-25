/**
 * Connects to a running local stack the way an agent does, and personalizes a lesson: registers,
 * signs in with PKCE, answers the consent page, trades the code, calls tools, and is disconnected.
 * It adds a kid called "Check kid" and removes them again.
 *
 *   bun run dev            (in another terminal)
 *   bun tools/check-agent.ts [http://localhost:1360]
 */
const base = process.argv[2] ?? "http://localhost:1360"
const redirect = "http://127.0.0.1:9/callback"
const say = (what: string) => console.log(`ok  ${what}`)
const must = (condition: unknown, what: string): void => {
	if (!condition) throw new Error(`FAILED: ${what}`)
	say(what)
}
const json = async (response: Response) => (await response.json()) as any
const app = (path: string, method = "GET", body?: unknown) =>
	fetch(`${base}${path}`, {
		method,
		headers: { origin: base, "content-type": "application/json" },
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
	})

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")

/** Another project may be at this address: look before sending anything. */
const me = await fetch(`${base}/api/me`)
	.then((r) => (r.ok ? json(r) : null))
	.catch(() => null)
if (typeof me?.mcp !== "string") {
	console.error(
		`${base} isn't a running Playhouse. Give its address: bun tools/check-agent.ts <address>`,
	)
	process.exit(1)
}

export const connect = async (mayWrite: boolean) => {
	const client = await json(
		await fetch(`${base}/register`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				client_name: "Check agent",
				redirect_uris: [redirect],
				token_endpoint_auth_method: "none",
				grant_types: ["authorization_code", "refresh_token"],
				response_types: ["code"],
			}),
		}),
	)
	must(client.client_id, "the agent registers itself")
	const verifier = b64(crypto.getRandomValues(new Uint8Array(32)))
	const challenge = b64(
		new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
	)
	const cookies = new Map<string, string>()
	const visit = async (url: string, init: RequestInit = {}) => {
		const response = await fetch(url, {
			redirect: "manual",
			...init,
			headers: {
				...Object.fromEntries(new Headers(init.headers)),
				cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
			},
		})
		for (const line of response.headers.getSetCookie()) {
			const [pair = ""] = line.split(";")
			const at = pair.indexOf("=")
			cookies.set(pair.slice(0, at), pair.slice(at + 1))
		}
		return response
	}
	const ask = new URL(`${base}/authorize`)
	for (const [name, value] of Object.entries({
		response_type: "code",
		client_id: client.client_id,
		redirect_uri: redirect,
		scope: "playhouse offline_access",
		state: "s1",
		code_challenge: challenge,
		code_challenge_method: "S256",
		resource: `${base}/mcp`,
	}))
		ask.searchParams.set(name, value)
	const sent = await visit(ask.toString())
	const consentUrl = sent.headers.get("location") ?? ""
	must(
		consentUrl.startsWith(`${base}/connect?`),
		"the parent's browser is sent to the consent page",
	)
	const page = await (await visit(consentUrl)).text()
	must(
		page.includes("Check agent") && page.includes("127.0.0.1"),
		"it names the agent and where access goes",
	)
	const form = new URLSearchParams({
		"sign-in": new URL(consentUrl).searchParams.get("sign-in") ?? "",
		answer: "allow",
		...(mayWrite ? { "may-write": "on" } : {}),
	})
	const forged = await visit(`${base}/connect`, {
		method: "POST",
		body: form,
		headers: { origin: "https://elsewhere.example" },
	})
	must(forged.status === 403, "another site can't answer for the parent")
	const answered = await visit(`${base}/connect`, {
		method: "POST",
		body: form,
		headers: { origin: base },
	})
	const back = await visit(answered.headers.get("location") ?? "")
	const code = new URL(back.headers.get("location") ?? "").searchParams.get("code")
	must(code, "the agent gets its code")
	const tokens = await json(
		await fetch(`${base}/oauth/token`, {
			method: "POST",
			body: new URLSearchParams({
				grant_type: "authorization_code",
				code: code ?? "",
				redirect_uri: redirect,
				client_id: client.client_id,
				code_verifier: verifier,
				resource: `${base}/mcp`,
			}),
		}),
	)
	must(tokens.access_token, "and trades it for a token")
	let id = 0
	const rpc = (method: string, params: unknown) =>
		fetch(`${base}/mcp`, {
			method: "POST",
			headers: {
				authorization: `Bearer ${tokens.access_token}`,
				"content-type": "application/json",
				accept: "application/json, text/event-stream",
				"mcp-protocol-version": "2025-06-18",
				// what a caller claims about itself is never believed
				"x-playhouse-person": "someone-else@example.com",
			},
			body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
		})
	const tool = async (
		name: string,
		args: unknown = {},
	): Promise<{ text: string; failed: boolean }> => {
		const reply = await json(await rpc("tools/call", { name, arguments: args }))
		if (reply.error) return { text: JSON.stringify(reply.error), failed: true }
		return { text: reply.result.content[0].text, failed: reply.result.isError === true }
	}
	return { rpc, tool }
}

if (import.meta.main) {
	const family = await json(
		await app("/api/kids", "POST", { name: "Check kid", level: "k2", interests: ["dogs"] }),
	)
	const kid = family.kids.find((each: any) => each.name === "Check kid")
	const said = new Set(family.agents.map((each: any) => each.id))
	try {
		const { rpc, tool } = await connect(true)
		const hello = await json(
			await rpc("initialize", {
				protocolVersion: "2025-06-18",
				capabilities: {},
				clientInfo: { name: "c", version: "1" },
			}),
		)
		must(hello.result.serverInfo.name === "playhouse", "it opens with an older client's initialize")
		const { tools } = (await json(await rpc("tools/list", {}))).result
		must(tools.length === 36, `it sees every tool (${tools.length})`)
		const on = { kid: "Check kid" }
		must((await tool("list_kids")).text.includes("Check kid"), "list_kids")
		const today = JSON.parse((await tool("get_plan", on)).text)
		must(
			today.today.length > 3 && today.link,
			`get_plan has the day (${today.today.length} things)`,
		)
		must(today.booksToReadAloud?.length > 0, "with books to read")
		const first = today.today[0].key as string
		must(!(await tool("mark_done", { ...on, key: first })).failed, "mark_done ticks the first")
		must(
			JSON.parse((await tool("get_plan", on)).text).today.find((b: any) => b.key === first)?.done,
			"and the plan shows it done",
		)
		must((await tool("get_records", on)).text.includes(first), "get_records has it")
		must(
			!(await tool("mark_done", { ...on, key: first, remove: true })).failed,
			"it can be unticked",
		)
		must(!(await tool("get_records", on)).text.includes(first), "and is gone from the record")
		must((await tool("mark_done", { ...on, key: "made-up:1" })).failed, "a made-up key is refused")
		must(
			(await tool("get_teaching_guide", { chapter: "common-core" })).text.length > 400,
			"get_teaching_guide",
		)
		const week = { ...on, level: "g1", week: 15 }
		const rex = { title: "Rex and the Cake", text: "Rex ate the cake." }
		must(
			!(await tool("set_week", { ...week, words: { story: rex } })).failed,
			"set_week gives Word work a story of their own",
		)
		const words = JSON.parse((await tool("get_week", week)).text).words
		must(words.story.title === rex.title && words.read.length > 3, "get_week has it, and the rest")
		must(!(await tool("revert", { ...on, id: "g1", what: "week 15" })).failed, "and it goes back")
		const third = { ...on, level: "g3", week: 10 }
		const beside = JSON.parse((await tool("get_week", third)).text)
		must(beside.mix.problems.length >= 18, "get_week has the math mix")
		must(beside.book.week.talk.length >= 3, "and the book talk, with questions")
		const found = JSON.parse(
			(await tool("list_lessons", { ...on, level: "k2", search: "count" })).text,
		)
		const lesson = found.lessons[0].id as string
		const before = JSON.parse((await tool("get_lesson", { ...on, id: lesson })).text)
		must(
			before.id === lesson && before.interactive.screens.length > 0,
			`get_lesson reads ${lesson} whole`,
		)
		const svg =
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="brown"/></svg>'
		must(
			(
				await tool("add_picture", { name: "rex", label: "Rex the dog", svg, replace: true })
			).text.includes("my:rex"),
			"add_picture",
		)
		must(
			(
				await tool("edit_lesson", {
					...on,
					id: lesson,
					title: "Counting with Rex",
					note: "a dog fan",
				})
			).text.includes(base),
			"edit_lesson answers with a link",
		)
		const bad = await tool("set_lesson_screens", { ...on, id: lesson, screens: [{ type: "nope" }] })
		must(bad.failed, "a screen that doesn't fit is refused")
		const missing = await tool("set_lesson_screens", {
			...on,
			id: lesson,
			screens: JSON.parse(
				JSON.stringify(before.interactive.screens).replace(
					/"picture":"[^"]+"/,
					'"picture":"my:nobody"',
				),
			),
		})
		console.log(`    ${missing.text.slice(0, 200)}`)
		must(
			!JSON.stringify(before.interactive.screens).includes('"picture"') || missing.failed,
			"a family picture that isn't there is refused",
		)
		const kinds = await tool("get_material_kinds", on)
		const example = JSON.parse(kinds.text)
		const sheet = await tool("set_worksheets", {
			...on,
			id: lesson,
			pages: [firstExample(example)],
		})
		console.log(`    ${sheet.text.slice(0, 160)}`)
		must(!sheet.failed, "set_worksheets draws and saves a page")
		for (const page of [
			{ kind: "fresh", skill: "g3-arrays", step: 3, seed: 41 },
			{ kind: "label", diagram: "plant-parts", bank: false },
			{
				kind: "crossword",
				title: "Rex's words",
				words: [
					{ word: "garden", clue: "A piece of ground where flowers and vegetables grow." },
					{ word: "acorn", clue: "The nut of an oak tree." },
					{ word: "rain", clue: "Water that falls from clouds." },
					{ word: "nest", clue: "The home a bird builds for its eggs." },
					{ word: "seed", clue: "A small thing a new plant grows from." },
				],
			},
		]) {
			const made = await tool("set_worksheets", { ...on, id: lesson, pages: [page] })
			if (made.failed) console.log(`    ${made.text.slice(0, 300)}`)
			must(!made.failed, `it makes a "${page.kind}" page with its answers`)
			const printed = await app(`/api/kids/${kid.id}/pages/${lesson}.pdf`)
			must(printed.headers.get("content-type") === "application/pdf", "which prints")
		}
		const show = { picture: "my:rex" }
		const own = await tool("set_worksheets", {
			...on,
			id: lesson,
			pages: [
				{
					kind: "questions",
					title: "Rex counts",
					items: [{ type: "problem", text: "How many legs has Rex?", show, answer: "4" }],
				},
			],
		})
		must(!own.failed, "it writes a page of questions with the family's own picture on it")
		must(before.coursePages !== undefined, "it can read the course's own pages first")
		const game = await tool("set_games", {
			...on,
			id: lesson,
			games: [
				{
					kind: "play",
					title: "Rex's bones",
					you: "slide",
					look: { hero: "my:rex", on: "balloon", place: "meadow" },
					ask: { from: "facts", op: "+", upTo: 10 },
				},
			],
		})
		must(!game.failed, "it makes a moving game with Rex in it")
		const odd = await tool("set_games", {
			...on,
			id: lesson,
			games: [{ kind: "play", title: "x", you: "hop", do: "slice", ask: { from: "lesson" } }],
		})
		must(odd.failed && odd.text.includes("do can be"), "blocks that don't fit are refused in words")
		const pdf = await app(`/api/kids/${kid.id}/pages/${lesson}.pdf`)
		must(
			pdf.headers.get("content-type") === "application/pdf" &&
				(await pdf.arrayBuffer()).byteLength > 5000,
			"the parent can print it",
		)
		const version = await json(await app(`/api/kids/${kid.id}/version`))
		must(version.edits.lessons[lesson].title === "Counting with Rex", "the app sees the change")
		const picture = await app("/api/pictures/rex")
		must(
			picture.headers.get("content-security-policy")?.includes("sandbox"),
			"the picture is served inert",
		)
		must((await tool("undo", on)).text.startsWith("Undid"), "undo")
		const changes = await json(await app(`/api/kids/${kid.id}/changes`))
		must(changes[0].by === "Check agent", "changes say which agent made them")
		must(
			(await tool("list_kids")).text.includes("someone-else") === false,
			"a claimed identity is ignored",
		)

		const reader = await connect(false)
		must(
			(await reader.tool("edit_lesson", { ...on, id: lesson, title: "No" })).text.includes(
				"read, not change",
			),
			"an agent allowed only to read can't change things",
		)

		const mine = (await json(await app("/api/family"))).agents.filter(
			(each: any) => !said.has(each.id),
		)
		for (const agent of mine) await app(`/api/agents/${agent.id}`, "DELETE")
		must((await rpc("tools/list", {})).status === 401, "a disconnected agent stops at once")
		must((await rpc("tools/list", {})).status === 401, "and stays out")
	} finally {
		await app(`/api/kids/${kid.id}`, "DELETE")
	}
	say("done")
}

/** The first worksheet example in what get_material_kinds says. */
function firstExample(kinds: any): unknown {
	const look = (value: any): any => {
		if (value === null || typeof value !== "object") return undefined
		if (typeof value.kind === "string" && value.kind !== "") return value.example ?? value
		for (const each of Object.values(value)) {
			const found = look(each)
			if (found !== undefined) return found
		}
		return undefined
	}
	return look(kinds)
}
