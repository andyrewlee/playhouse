import { describe, expect, test } from "bun:test"
import type { AskCode } from "@playhouse/family/api"
import {
	AGENT_HEADER,
	APP_URL_HEADER,
	CODE_PATH,
	CONNECT_PATH,
	KEEP_OUT,
	PROVE_PATH,
	SIGN_OUT_PATH,
	SIGNED_IN_HEADER,
	STILL_PATH,
	SIGNED_OUT_HEADER,
	ZONE_HEADER,
} from "@playhouse/family/api"
import { courses, family } from "./helpers.ts"

const AGENT = `agent_${"a".repeat(32)}`
const course = await courses.withLevelsOf(["k2"])
const LESSON = course.levels.find((level) => level.id === "k2")!.units[0]!.lessons[0]!

/** A family with an agent connected, and the agent's calls. */
const withAgent = async (mayWrite = true) => {
	const home = await family()
	const connected = await home.ask(CONNECT_PATH, "POST", {
		agent: AGENT,
		client: "Claude",
		mayWrite,
	})
	expect(connected.status).toBe(200)
	const rpc = (method: string, params: unknown = {}) =>
		home.ask(
			"/mcp",
			"POST",
			{ jsonrpc: "2.0", id: 1, method, params },
			{
				[AGENT_HEADER]: AGENT,
				[APP_URL_HEADER]: "https://playhouse.example",
				accept: "application/json, text/event-stream",
				"mcp-protocol-version": "2025-06-18",
			},
		)
	const tool = async (name: string, args: unknown = {}) => {
		const reply = (await (await rpc("tools/call", { name, arguments: args })).json()) as any
		return {
			text: (reply.result?.content[0].text ?? JSON.stringify(reply.error)) as string,
			failed: reply.result?.isError !== false,
		}
	}
	return { ...home, rpc, tool }
}
const mia = { name: "Mia", level: "k2", interests: ["dinosaurs"] }
const leo = { name: "Leo", level: "g3" }

describe("a family", () => {
	test("keeps its kids, and forgets everything about one who is removed", async () => {
		const { json, ask } = await family()
		const added = await json("/api/kids", "POST", mia)
		expect(added.kids).toMatchObject([
			{ name: "Mia", level: "k2", interests: ["dinosaurs"], changes: 0 },
		])
		const { id } = added.kids[0]
		expect(added.addedKid).toBe(id)
		const changed = await json(`/api/kids/${id}`, "PATCH", { level: "k3", notes: "Shy at first." })
		expect(changed.kids).toMatchObject([{ name: "Mia", level: "k3", notes: "Shy at first." }])
		await ask(`/api/kids/${id}/state/settings`, "PUT", { value: { rate: 1 } })
		expect((await json(`/api/kids/${id}`, "DELETE")).kids).toEqual([])
		expect((await ask(`/api/kids/${id}/state`)).status).toBe(400)
	})

	test("an agent puts one subject in another grade, the plan follows, and it goes back", async () => {
		const { json, tool, ask } = await withAgent()
		const { id } = (await json("/api/kids", "POST", leo)).kids[0]
		await ask(`/api/kids/${id}/state/settings`, "PUT", { value: { rate: 0.8 } })
		const maths = async () =>
			JSON.parse((await tool("get_plan", { day: "2026-09-07" })).text).today.flatMap(
				(b: { subject?: string; lesson?: string }) => (b.subject === "math" ? [b.lesson] : []),
			) as string[]
		expect((await maths())[0]).toStartWith("g3-m")
		expect((await tool("update_kid", { subjects: { math: "g4" } })).failed).toBe(false)
		expect((await maths())[0]).toStartWith("g4-m")
		const state = await json(`/api/kids/${id}/state`)
		expect(JSON.stringify(state)).toContain('"rate":0.8')
		expect((await tool("update_kid", { subjects: { math: "k1" } })).failed).toBe(true)
		await tool("update_kid", { subjects: { math: "g3" } })
		expect((await maths())[0]).toStartWith("g3-m")
	})

	test("before Kindergarten only math can come from a later level", async () => {
		const { json, tool } = await withAgent()
		await json("/api/kids", "POST", mia)
		const set = async (subjects: object) => (await tool("update_kid", { subjects })).failed
		expect(await set({ math: "k3" })).toBe(false)
		expect((await tool("get_plan", { day: "2026-09-07" })).text).toContain("k3-m01-l01")
		expect(await set({ math: "k1" })).toBe(true)
		expect(await set({ english: "k3" })).toBe(true)
		expect(await set({ math: "k2" })).toBe(false)
	})

	test("can be deleted whole, and its agent is turned away", async () => {
		const { json, ask, rpc, tool, left } = await withAgent()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		await ask(`/api/kids/${id}/state/played`, "PUT", { value: { x: 1 } })
		await tool("edit_lesson", { id: LESSON.id, title: "Dino Rhymes" })
		await ask(CODE_PATH, "POST", { digest: "waiting", browser: "b", address: "a", known: false })
		expect(left()).toMatchObject({ code: 1, code_sent: 1 })
		for (const confirm of [undefined, {}, { confirm: "" }, { confirm: "eve@example.com" }])
			expect((await ask("/api/family", "DELETE", confirm)).status).toBe(400)
		expect((await json("/api/family")).kids).toHaveLength(1)
		const confirm = "Ada@example.com"
		expect((await ask("/api/family", "DELETE", { confirm })).status).toBeLessThan(300)
		// the database's own steps, and when it ended
		expect(Object.keys(left()).toSorted()).toEqual(["ended", "steps"])
		expect((await rpc("tools/list")).status).toBe(401)
		expect((await ask(PROVE_PATH, "POST", { digest: "waiting", browser: "b" })).status).toBe(403)
	})

	test("an agent can't fill the family's room, or hand it pages that take for ever", async () => {
		const { json, ask, tool } = await withAgent()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const lessons = course.levels.flatMap((l) => l.units.flatMap((u) => u.lessons)).slice(0, 8)
		const big = (lesson: string, letter = "a") =>
			tool("set_lesson_section", {
				id: lesson,
				heading: "Hands-on",
				markdown: letter.repeat(450_000),
			})
		const saved = []
		for (const { id: lesson } of lessons) saved.push(await big(lesson))
		expect(saved.map((each) => each.failed)).toEqual([...Array<boolean>(6).fill(false), true, true])
		expect(saved.at(-1)!.text).toContain("as big as a browser can keep")
		expect((await json("/api/family")).kids[0].changes).toBe(6)
		// what is there can be put back, and then there is room again
		expect((await tool("revert", { id: lessons[0]!.id })).failed).toBe(false)
		expect((await big(lessons[6]!.id)).failed).toBe(false)

		const page = (text: string, more = 1) => ({
			id: LESSON.id,
			pages: [
				{
					kind: "questions",
					title: "Q",
					items: Array.from({ length: more }, () => ({ type: "problem", text })),
				},
			],
		})
		expect((await tool("set_worksheets", page("a".repeat(201)))).text).toContain("Put spaces")
		// as many pages, items and letters as each may have
		const full = page("How many? ".repeat(59), 30)
		const all = { ...full, pages: Array.from({ length: 20 }, () => full.pages[0]) }
		expect((await tool("set_worksheets", all)).text).toContain("too much for")
		const long = "a ".repeat(200)
		for (const [name, given] of [
			["edit_lesson", { id: LESSON.id, title: long }],
			["edit_lesson", { id: LESSON.id, title: "Hi", note: "a ".repeat(400) }],
			["set_lesson_section", { id: LESSON.id, heading: long, markdown: "Hi" }],
			["edit_unit", { unit: "k2-u01", theme: long }],
		] as const)
			expect((await tool(name, given)).text).toContain("letters or fewer")
		const many = { id: LESSON.id, screens: Array<object>(101).fill({}) }
		expect((await tool("set_lesson_screens", many)).text).toContain("At most 100 screens")

		// of a flood of answers, the newest stay
		const state = `/api/kids/${id}/state`
		const value = Array.from({ length: 1300 }, (_, i) => ({
			attempt_id: `a${i}`,
			skill_id: LESSON.id,
			timestamp: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(),
			asked: "a".repeat(9800),
		}))
		await ask(`${state}/attempts`, "PUT", { value })
		const { attempts } = await json(state)
		expect(attempts.length).toBeGreaterThan(1100)
		expect(attempts.length).toBeLessThan(1250)
		expect(attempts.at(-1).attempt_id).toBe("a1299")
	})

	test("once deleted, no sign-in from before brings it back, and a new one starts empty", async () => {
		const { json, ask, wait, now, left } = await family()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const before = { [SIGNED_IN_HEADER]: String(now()) }
		wait(60_000)
		await ask("/api/family", "DELETE", { confirm: "ada@example.com" })
		wait(60_000)
		const agent = { agent: AGENT, client: "Claude", mayWrite: true }
		for (const [path, method, body] of [
			["/api/family", "GET", undefined],
			["/api/kids", "POST", mia],
			[`/api/kids/${id}/state/played`, "PUT", { value: { x: 1 } }],
			["/api/family", "DELETE", { confirm: "ada@example.com" }],
			[CONNECT_PATH, "POST", agent],
		] as const)
			for (const signedIn of [before, { [SIGNED_IN_HEADER]: "" }, { [SIGNED_IN_HEADER]: "x" }])
				expect((await ask(path, method, body, signedIn)).status).toBe(410)
		expect(Object.keys(left()).toSorted()).toEqual(["ended", "steps"])
		expect(await json("/api/family")).toMatchObject({ kids: [], agents: [], pictures: [] })
		expect((await json("/api/kids", "POST", leo)).kids).toHaveLength(1)
	})

	test("a sign-in ends when its parent signs out, alone or with all the others", async () => {
		const { json, ask, wait, now, left } = await family()
		const sign = () => {
			wait(60_000)
			return { [SIGNED_IN_HEADER]: String(now()) }
		}
		const [phone, laptop, tablet] = [sign(), sign(), sign()]
		const statuses = async (path = "/api/family", method = "GET", body?: unknown) =>
			Promise.all(
				[phone, laptop, tablet].map(async (by) => (await ask(path, method, body, by)).status),
			)
		await ask("/api/kids", "POST", mia, phone)
		expect((await ask(SIGN_OUT_PATH, "POST", { which: "this" }, phone)).status).toBe(200)
		expect(await statuses()).toEqual([401, 200, 200])
		expect(await statuses(STILL_PATH, "POST")).toEqual([401, 200, 200])
		// a copy of it can change nothing, let no agent in and sign nobody else out
		const agent = { agent: AGENT, client: "Claude", mayWrite: true }
		expect((await ask("/api/kids", "POST", leo, phone)).status).toBe(401)
		expect((await ask(CONNECT_PATH, "POST", agent, phone)).status).toBe(401)
		expect((await ask(SIGN_OUT_PATH, "POST", { which: "all" }, phone)).status).toBe(401)
		expect(await statuses()).toEqual([401, 200, 200])
		const ended = await (await ask("/api/family", "GET", undefined, phone)).json()
		expect(ended).toMatchObject({ _tag: "SignInEnded" })

		await ask(CONNECT_PATH, "POST", agent, laptop)
		expect((await ask(SIGN_OUT_PATH, "POST", { which: "all" }, laptop)).status).toBe(200)
		expect(await statuses()).toEqual([401, 401, 401])
		// nothing of the family's is lost, its agents stay, and a new sign-in works
		wait(60_000)
		const after = await json("/api/family")
		expect([after.kids.length, after.agents.length]).toEqual([1, 1])
		expect(left().signed_out).toBeUndefined()
	})

	test("refuses a kid with no name or a level that isn't one", async () => {
		const { ask } = await family()
		expect((await ask("/api/kids", "POST", { name: "  ", level: "k2" })).status).toBe(400)
		expect((await ask("/api/kids", "POST", { name: "Mia", level: "g12" })).status).toBe(400)
	})

	test("adds up answers from two devices, and keeps the last of the rest", async () => {
		const { json, ask } = await family()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const answer = (attempt_id: string, result = "correct", hint_level = 0) => ({
			attempt_id,
			skill_id: LESSON.id,
			timestamp: `2026-12-14T10:00:0${attempt_id.at(-1)}Z`,
			result,
			hint_level,
		})
		const state = `/api/kids/${id}/state`
		await ask(`${state}/attempts`, "PUT", { value: [answer("a1"), answer("a2", "incorrect", 3)] })
		await ask(`${state}/attempts`, "PUT", {
			value: [answer("a2"), answer("a3", "correct", 1), { junk: 1 }],
		})
		await ask(`${state}/played`, "PUT", { value: { x: 1 } })
		await ask(`${state}/played`, "PUT", { value: { x: 2 } })
		const kept = await json(state)
		expect(kept.attempts.map((each: any) => each.attempt_id)).toEqual(["a1", "a2", "a3"])
		expect(kept.attempts[1].result).toBe("incorrect")
		expect(kept.played).toEqual({ x: 2 })
		expect((await ask(`${state}/nonsense`, "PUT", { value: 1 })).status).toBe(400)
		// far more than any child's work is refused in words, and what was there stays
		const huge = { x: "y".repeat(1_900_001) }
		expect((await ask(`${state}/played`, "PUT", { value: huge })).status).toBe(400)
		await ask(`${state}/attempts`, "PUT", { value: [{ ...answer("a4"), note: huge.x }] })
		expect((await json(state)).played).toEqual({ x: 2 })
		expect((await json(state)).attempts).toHaveLength(3)
	})

	test("eleven years of checks can still be read, merged and cleared", async () => {
		const { json, ask } = await family()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const state = `/api/kids/${id}/state`
		const entries = Array.from({ length: 5000 }, (_, i) => ({
			date: "2026-09-08",
			source: `check:${i}`,
			note: "測試 🌱 ".repeat(55),
			status: "got-it",
		}))
		expect(JSON.stringify(entries).length).toBeGreaterThan(1_900_000)
		const put = (list: unknown[], replace = false) =>
			ask(`${state}/progress`, "PUT", {
				value: { entries: list },
				...(replace ? { replace: true } : {}),
			})
		expect((await put(entries)).ok).toBe(true)
		const last = { date: "2026-09-09", note: "Next day" }
		expect((await put([last])).ok).toBe(true)
		const saved = (await json(state)).progress.entries
		expect(saved).toHaveLength(entries.length + 1)
		expect(saved[0]).toEqual(entries[0])
		expect(saved.at(-1)).toEqual(last)
		expect((await put([], true)).ok).toBe(true)
		expect((await json(state)).progress.entries).toEqual([])
	})

	test("two devices that both send their own copy lose nothing, and a list cleared on purpose stays clear", async () => {
		const { json, ask } = await family()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const state = `/api/kids/${id}/state`
		const put = async (key: string, value: unknown, replace?: true) =>
			expect(
				(await ask(`${state}/${key}`, "PUT", { value, ...(replace ? { replace } : {}) })).status,
			).toBeLessThan(300)
		const fact = (box: number, at: number) => ({ box, last: "2026-12-02", at })
		const read = (n: string) => ({ id: n, day: "2026-12-02", wcpm: 40 })
		const note = (source: string, status: string, at: string) => ({
			date: "2026-12-02",
			at,
			source,
			status,
			milestones: [],
		})
		const notes = (entries: unknown[], checks: object) => ({
			level: "k2",
			currentUnit: 1,
			currentWeek: 1,
			entries,
			milestones: {},
			checks,
		})
		const [early, late] = ["2026-12-02T09:00:00.000Z", "2026-12-02T10:00:00.000Z"]
		// the tablet
		await put("facts", { "3+3": fact(3, 2) })
		await put("played", { a: { times: 2, last: "2026-12-02" } })
		await put("done", { "k2/1/1/0": 2 })
		await put("fluency", [read("r1")])
		await put("progress", notes([note("check:x", "got-it", late)], { x: "got-it" }))
		// the laptop, which never heard of any of it, or has it as it was before
		await put("facts", { "3+3": fact(0, 1), "4+4": fact(1, 1) })
		await put("played", {
			a: { times: 1, last: "2026-12-01" },
			b: { times: 1, last: "2026-12-02" },
		})
		await put("done", { "k2/1/1/0": 1, "k2/1/1/1": 1 })
		await put("fluency", [read("r2")])
		await put(
			"progress",
			notes([note("check:x", "not-yet", early), note("check:y", "emerging", early)], {
				x: "not-yet",
				y: "emerging",
			}),
		)
		const kept = await json(state)
		expect(kept.facts).toEqual({ "3+3": fact(3, 2), "4+4": fact(1, 1) })
		expect(kept.played).toEqual({
			a: { times: 2, last: "2026-12-02" },
			b: { times: 1, last: "2026-12-02" },
		})
		expect(kept.done).toEqual({ "k2/1/1/0": 2, "k2/1/1/1": 1 })
		expect(kept.fluency.map((r: any) => r.id).sort()).toEqual(["r1", "r2"])
		expect(kept.progress.checks).toEqual({ x: "got-it", y: "emerging" })
		expect(kept.progress.entries).toHaveLength(2)
		await put("done", {}, true)
		expect((await json(state)).done).toEqual({})
	})
})

describe("sign-in codes", () => {
	const codes = async () => {
		const { ask, wait } = await family()
		return {
			wait,
			prove: async (digest: string, browser = "parent") =>
				(await ask(PROVE_PATH, "POST", { digest, browser })).status,
			send: async (digest: string, more: Partial<AskCode> = {}) =>
				(
					await ask(CODE_PATH, "POST", {
						digest,
						browser: "parent",
						address: "home",
						known: false,
						...more,
					})
				).status,
		}
	}

	test("work once, for ten minutes, for five tries, and five an hour from one address", async () => {
		const { wait, prove, send } = await codes()
		expect(await prove("")).toBe(403)
		expect(await send("")).toBe(400)
		expect(await send("one")).toBe(200)
		expect(await prove("other")).toBe(403)
		expect(await prove("one")).toBe(200)
		expect(await prove("one")).toBe(403)

		await send("two")
		for (let i = 0; i < 5; i++) await prove("guess")
		expect(await prove("two")).toBe(403)

		await send("three")
		wait(10 * 60_000 + 1)
		expect(await prove("three")).toBe(403)

		// asked for again before the first came: either will do
		await send("four")
		await send("five")
		expect(await send("six")).toBe(429)
		expect(await prove("four")).toBe(200)
		expect(await prove("five")).toBe(403)
		wait(61 * 60_000)
		expect(await send("seven")).toBe(200)
	})

	test("a stranger can't lock the parent out, or guess at the parent's code", async () => {
		const { prove, send } = await codes()
		await send("mine")
		// one stranger asks till they are refused, and guesses
		const eve = { browser: "eve", address: "elsewhere" }
		for (let i = 0; i < 5; i++) expect(await send(`eve${i}`, eve)).toBe(200)
		expect(await send("eve", eve)).toBe(429)
		expect(await send("eve", { ...eve, browser: "another" })).toBe(429)
		for (let i = 0; i < 30; i++) expect(await prove("guess", "eve")).toBe(403)
		// even the right code is nothing in a browser that didn't ask for it
		expect(await prove("mine", "eve")).toBe(403)
		expect(await send("mine too")).toBe(200)
		expect(await prove("mine")).toBe(200)

		// many strangers at once use up what is for browsers nobody knows, and no more
		const sent: Array<number> = []
		for (let i = 0; i < 20; i++)
			sent.push(await send(`e${i}`, { browser: `b${i}`, address: `a${i}` }))
		expect(sent.filter((status) => status === 200)).toHaveLength(13)
		expect(await send("new")).toBe(429)
		for (let i = 0; i < 5; i++) expect(await send(`known${i}`, { known: true })).toBe(200)
		expect(await send("known", { known: true })).toBe(429)
		expect(await prove("known0")).toBe(200)
	})
})

describe("an agent", () => {
	test("changes one kid's version and not the other's, and the parent can undo it", async () => {
		const { json, tool } = await withAgent()
		await json("/api/kids", "POST", mia)
		const created = await json("/api/kids", "POST", leo)
		const [first, second] = created.kids
		expect(created.addedKid).toBe(second.id)
		expect((await tool("edit_lesson", { id: LESSON.id, title: "Dino Rhymes" })).text).toContain(
			"Say which kid",
		)
		const saved = await tool("edit_lesson", { kid: "mia", id: LESSON.id, title: "Dino Rhymes" })
		expect(saved).toMatchObject({ failed: false })
		expect(saved.text).toContain(`https://playhouse.example/#/lesson/${LESSON.id}`)
		const before = await json(`/api/kids/${first.id}/version`)
		expect(before.edits.lessons[LESSON.id].title).toBe("Dino Rhymes")
		expect((await json(`/api/kids/${second.id}/version`)).edits.lessons).toEqual({})
		expect(await json(`/api/kids/${first.id}/changes`)).toMatchObject([
			{
				id: LESSON.id,
				title: "Dino Rhymes",
				summary: "Changed the title",
				by: "Claude",
				kind: "lesson",
			},
		])
		expect(await json(`/api/kids/${first.id}/undo`, "POST")).toEqual([])
		const after = await json(`/api/kids/${first.id}/version`)
		expect(after.edits.lessons).toEqual({})
		expect(after.mark).not.toBe(before.mark)
	})

	test("one request saved as several changes: each says why, and undo says what came before", async () => {
		const { json, tool } = await withAgent()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		await tool("edit_lesson", { id: LESSON.id, title: "Dino Rhymes", note: "loves dinosaurs" })
		await tool("edit_lesson", { id: LESSON.id, durationMin: 10, note: "too long for her" })
		const changes = await json(`/api/kids/${id}/changes`)
		expect(changes.map((each: { summary: string }) => each.summary)).toEqual([
			"Changed how long it takes: too long for her",
			"Changed the title: loves dinosaurs",
		])
		const undone = (await tool("undo")).text
		expect(undone).toContain("too long for her")
		expect(undone).toContain("The change before it, by Claude")
		expect(undone).toContain("loves dinosaurs")
		expect((await tool("undo")).text).toContain("Nothing else is left to undo")
		expect((await json(`/api/kids/${id}/version`)).edits.lessons).toEqual({})
	})

	test("sees the family's own titles in the plan, and takes days off for one kid", async () => {
		const { json, ask, tool, now } = await withAgent()
		await json("/api/kids", "POST", mia)
		const [first, second] = (await json("/api/kids", "POST", leo)).kids
		const plan = async (kid: string) =>
			JSON.parse((await tool("get_plan", { kid, day: "2026-12-14" })).text)
		const { lesson } = (await plan("Mia")).today.find((b: { lesson?: string }) => b.lesson)
		await tool("edit_lesson", { kid: "Mia", id: lesson, title: "Dino Day" })
		const after = await plan("Mia")
		const named = (b: { lesson?: string }) => b.lesson === lesson
		expect(after.today.find(named).what).toContain("Dino Day")
		expect(after.week[0].planned.find(named).what).toContain("Dino Day")
		await ask(`/api/kids/${first.id}/state/settings`, "PUT", { value: { rate: 0.7 } })
		const away = await tool("set_days_off", {
			kid: "Mia",
			days: ["2026-12-15", "2026-12-16"],
			why: "Trip to the lake",
		})
		expect(away.failed).toBe(false)
		expect((await plan("Mia")).week.map((d: { off?: string }) => d.off ?? "")).toEqual([
			"",
			"Trip to the lake",
			"Trip to the lake",
			"",
			"",
		])
		expect((await json(`/api/kids/${first.id}/state`)).settings).toEqual({
			rate: 0.7,
			daysOff: { "2026-12-15": "Trip to the lake", "2026-12-16": "Trip to the lake" },
			changedAt: { "daysOff.2026-12-15": now(), "daysOff.2026-12-16": now() },
		})
		const gone = JSON.parse((await tool("get_plan", { kid: "Mia", day: "2026-12-15" })).text)
		expect(gone.today).toEqual([])
		expect(gone.waiting.length).toBeGreaterThan(0)
		// a device that had not sent its own settings yet does not know of the trip
		await ask(`/api/kids/${first.id}/state/settings`, "PUT", { value: { rate: 0.9, daysOff: {} } })
		const kept = (await json(`/api/kids/${first.id}/state`)).settings
		expect(kept.rate).toBe(0.9)
		expect(Object.keys(kept.daysOff)).toEqual(["2026-12-15", "2026-12-16"])
		expect((await json(`/api/kids/${second.id}/state`)).settings).toBeUndefined()
	})

	test("finds a word anywhere in a level's lessons, and refuses a parameter it doesn't know", async () => {
		const { json, tool } = await withAgent()
		await json("/api/kids", "POST", leo)
		const found = JSON.parse(
			(await tool("list_lessons", { level: "g3", anywhere: "Timer" })).text,
		) as { count: number; lessons: Array<{ id: string }> }
		expect(found.count).toBeGreaterThan(10)
		const one = (await tool("get_lesson", { id: found.lessons[0]!.id })).text
		expect(one.toLowerCase()).toContain("timer")
		expect((await tool("list_lessons", { anywhere: "timer" })).text).toContain("a level or a unit")
		const slip = await tool("list_lessons", { level: "g3", words: "timer" })
		expect([slip.failed, slip.text]).toEqual([true, expect.stringContaining("words")])
	})

	test("reads every kind of thing, for a family with two kids too", async () => {
		const { json, tool } = await withAgent()
		await json("/api/kids", "POST", mia)
		await json("/api/kids", "POST", leo)
		const on = { kid: "Mia" }
		for (const [name, args] of [
			["list_kids", {}],
			["get_progress", on],
			["list_levels", on],
			["list_units", { ...on, level: "k2" }],
			["list_lessons", { ...on, search: "K.CC" }],
			["get_lesson", { ...on, id: LESSON.id }],
			["get_unit", { ...on, id: LESSON.unitId }],
			["get_level", { ...on, level: "k2" }],
			["get_material_kinds", on],
			["get_material_kinds", {}],
			["get_screen_types", {}],
			["preview_lesson", { ...on, id: LESSON.id }],
			["list_changes", on],
		] as const) {
			const answer = await tool(name, args)
			expect({ name, failed: answer.failed, text: answer.text.slice(0, 80) }).toMatchObject({
				failed: false,
			})
		}
	})

	test("reads a lesson whole, though the server holds only an outline of the rest", async () => {
		const { json, tool } = await withAgent()
		await json("/api/kids", "POST", mia)
		const lesson = JSON.parse((await tool("get_lesson", { id: LESSON.id })).text)
		expect(lesson.interactive.screens).toHaveLength(LESSON.interactive!.screens.length)
		expect(lesson.teacherEdition.length).toBeGreaterThan(0)
	})

	test("keeps the family's pictures: checked, inert, and not taken away while shown", async () => {
		const { json, ask, tool } = await withAgent()
		await json("/api/kids", "POST", mia)
		const svg =
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1z"/></svg>'
		const add = (given: object) =>
			tool("add_picture", { name: "rex", label: "Rex the dog", ...given })
		expect((await add({ svg: "<p>hi</p>" })).failed).toBe(true)
		expect((await add({ base64: btoa("not a picture") })).failed).toBe(true)
		expect((await add({ svg, base64: "AAAA" })).failed).toBe(true)
		expect((await add({ name: "../rex", svg })).failed).toBe(true)
		expect((await add({ svg: svg.replace("M0", "M".repeat(300_000)) })).text).toContain("KB")
		const twice = (i: number) => `<g id="a${i + 1}"><use href="#a${i}"/><use href="#a${i}"/></g>`
		const bomb = svg.replace(
			"</svg>",
			`${Array.from({ length: 30 }, (_, i) => twice(i)).join("")}</svg>`,
		)
		expect((await add({ svg: bomb.replace("<path", '<path id="a0"') })).text).toContain("too much")
		expect((await add({ svg })).failed).toBe(false)
		// another of that name shows in every lesson, so it has to be meant
		expect((await add({ svg, label: "Cat" })).text).toContain("already has a picture")
		expect((await add({ svg, replace: true })).failed).toBe(false)
		const served = await ask("/api/pictures/rex")
		expect(await served.text()).toBe(svg)
		expect(served.headers.get("content-type")).toContain("image/svg+xml")
		// opened by itself, with a script in it, it runs none
		expect(served.headers.get("content-security-policy")).toMatch(/default-src 'none'.*sandbox/)
		expect(served.headers.get("content-security-policy")).toContain("sandbox")
		await tool("set_lesson_screens", {
			id: LESSON.id,
			screens: [
				{ type: "show", say: "Look, Rex!", show: { picture: "my:rex" } },
				{
					type: "choose",
					say: "Which is a dog?",
					options: [{ picture: "dog" }, { picture: "cat" }],
					answer: 0,
				},
				{ type: "done", say: "Bye!" },
			],
		})
		expect((await tool("remove_picture", { name: "rex" })).text).toContain(
			"still shows the picture",
		)
		await tool("undo")
		expect((await tool("remove_picture", { name: "my:rex" })).failed).toBe(false)
		expect((await ask("/api/pictures/rex")).status).toBe(404)
	})

	test("draws the family's worksheets as a PDF", async () => {
		const { json, ask, tool } = await withAgent()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const pages = `/api/kids/${id}/pages/${LESSON.id}.pdf`
		expect((await ask(pages)).status).toBe(404)
		await tool("set_worksheets", {
			id: LESSON.id,
			pages: [{ kind: "count-circle", max: 5, picture: "dog" }],
		})
		const pdf = await ask(pages)
		expect(pdf.headers.get("content-type")).toBe("application/pdf")
		/** The file's text with its two-byte letters made plain: its title is what the corner of each page says. */
		const plain = (bytes: ArrayBuffer) =>
			new TextDecoder("latin1").decode(bytes).replaceAll("\0", "")
		const first = await pdf.arrayBuffer()
		expect(plain(first).slice(0, 5)).toBe("%PDF-")
		expect(plain(first)).toContain(`Pre-K 4 · ${LESSON.title}`)
		await tool("edit_lesson", { id: LESSON.id, title: "Count with Rex" })
		expect(plain(await (await ask(pages)).arrayBuffer())).toContain("Pre-K 4 · Count with Rex")
	})

	test("prints the family's own picture, and keeps it while a page shows it", async () => {
		const { json, ask, tool, wait } = await withAgent()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><circle cx="4" cy="4" r="3"/></svg>`
		await tool("add_picture", { name: "rex", label: "Rex", svg })
		const pages = [
			{
				kind: "questions",
				title: "Rex",
				items: [{ type: "problem", text: "How many legs?", show: { picture: "my:rex" } }],
			},
		]
		expect((await tool("set_worksheets", { id: LESSON.id, pages })).failed).toBe(false)
		expect((await ask(`/api/kids/${id}/pages/${LESSON.id}.pdf`)).status).toBe(200)
		expect((await tool("remove_picture", { name: "rex" })).text).toContain(
			"still shows the picture",
		)
		expect((await tool("get_lesson", { id: LESSON.id })).text).toContain("coursePages")
		// undo brings back the picture, then the page that shows it
		await tool("revert", { id: LESSON.id })
		await tool("remove_picture", { name: "rex" })
		await tool("undo")
		await tool("undo")
		expect((await ask(`/api/kids/${id}/pages/${LESSON.id}.pdf`)).status).toBe(200)
		// a page whose picture went too long ago to come back says so
		await tool("revert", { id: LESSON.id })
		await tool("remove_picture", { name: "rex" })
		wait(31 * 24 * 3_600_000)
		await tool("update_kid", { interests: ["boats"] })
		await tool("undo")
		await tool("undo")
		const lost = await ask(`/api/kids/${id}/pages/${LESSON.id}.pdf`)
		expect([lost.status, await lost.text()]).toEqual([
			404,
			expect.stringContaining("put the lesson back under Changes"),
		])
	})

	test("learns what a kid missed, and what they chose first", async () => {
		const { json, ask, tool } = await withAgent()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const row = (attempt_id: string, more: object) => ({
			attempt_id,
			skill_id: LESSON.id,
			timestamp: "2026-12-14T10:00:00Z",
			result: "correct",
			hint_level: 0,
			...more,
		})
		await ask(`/api/kids/${id}/state/attempts`, "PUT", {
			value: [row("a1", {}), row("a2", { hint_level: 1, asked: "Find the cat.", chose: ["dog"] })],
		})
		const { missedLately, lessons } = JSON.parse((await tool("get_progress")).text)
		expect(lessons[0]).toMatchObject({ title: LESSON.title, standards: LESSON.standards })
		expect(missedLately).toEqual([
			{
				lesson: LESSON.id,
				title: LESSON.title,
				asked: "Find the cat.",
				choseFirst: ["dog"],
				gotThere: "yes",
				when: "2026-12-14T10:00:00Z",
			},
		])
	})

	test("allowed only to read changes nothing, by any tool", async () => {
		const { json, tool } = await withAgent(false)
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		for (const [name, args] of [
			["edit_lesson", { id: LESSON.id, title: "No" }],
			["update_kid", { notes: "No" }],
			["add_picture", { name: "x", label: "x", svg: "<svg></svg>" }],
			["remove_picture", { name: "x" }],
			["set_days_off", { days: ["2026-12-21"] }],
			["undo", {}],
			["revert", { id: LESSON.id }],
		] as const)
			expect((await tool(name, args)).text).toContain("read, not change")
		expect((await tool("get_lesson", { id: LESSON.id })).failed).toBe(false)
		expect(await json(`/api/kids/${id}/changes`)).toEqual([])
	})

	test("is turned away once disconnected, in a way the door understands", async () => {
		const { json, rpc } = await withAgent()
		expect((await rpc("tools/list")).status).toBe(200)
		expect((await json(`/api/agents/${AGENT}`, "DELETE")).agents).toEqual([])
		const refused = await rpc("tools/list")
		expect(refused.status).toBe(401)
		expect(refused.headers.get(SIGNED_OUT_HEADER)).toBe("agent")
	})

	test("keeps what it learns about a kid, within reason", async () => {
		const { json, tool } = await withAgent()
		await json("/api/kids", "POST", mia)
		await tool("update_kid", { interests: ["trains"], level: "Kindergarten" })
		expect((await json("/api/family")).kids[0]).toMatchObject({
			interests: ["trains"],
			level: "k3",
		})
		expect((await tool("update_kid", { notes: "x".repeat(2001) })).failed).toBe(true)
		expect((await tool("update_kid", { level: "college" })).text).toContain("There is no level")
		// a call that is refused saves none of it
		const half = await tool("update_kid", { interests: ["boats"], subjects: { math: "k1" } })
		expect(half.failed).toBe(true)
		expect((await json("/api/family")).kids[0].interests).toEqual(["trains"])
		// a subject from another grade is said where every later session looks first
		const ahead = await tool("update_kid", { level: "g2", subjects: { english: "g3" } })
		expect(ahead.text).toContain("english: Kindergarten")
		expect(JSON.parse((await tool("list_kids")).text).kids[0].subjects).toEqual({
			english: "g3 (Grade 3)",
		})
		// what was there is said, as well as kept for undo
		await tool("update_kid", { notes: "Loves birthday cake. Reads best before lunch." })
		expect((await tool("update_kid", { notes: "Reads in 3/4 time." })).text).toContain(
			"notes: Loves birthday cake.",
		)
	})

	test("an agent sets how a child catches up, and undo takes it back", async () => {
		const { json, tool } = await withAgent()
		await json("/api/kids", "POST", mia)
		const kept = async () => JSON.parse((await tool("list_kids")).text).kids[0].catchUp
		// math needs a lower grade to start from
		const early = await tool("update_kid", { level: "g6", catchUp: { math: true } })
		expect(early.failed).toBe(true)
		await tool("update_kid", { level: "g6", subjects: { math: "g4" }, catchUp: { math: true } })
		await tool("update_kid", { catchUp: { reading: "Grade 2" } })
		expect(await kept()).toEqual({ math: true, reading: "g2" })
		const plan = JSON.parse((await tool("get_plan")).text)
		expect(plan.year.find((y: { subject: string }) => y.subject === "Math")).toMatchObject({
			catchingUpTo: "Grade 6",
			passOver: ["g4-m01:check"],
		})
		expect((await tool("update_kid", { catchUp: { reading: "g7" } })).failed).toBe(true)
		await tool("undo")
		expect(await kept()).toEqual({ math: true })
		await tool("update_kid", { catchUp: { math: "every" } })
		expect(await kept()).toEqual({ math: "every" })
	})

	test("undo puts back a child's notes, level and grades, and pictures, each in its turn", async () => {
		const { json, ask, tool, wait } = await withAgent()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const kid = async () => (await json("/api/family")).kids[0]
		const math = async () =>
			(await json(`/api/kids/${id}/state`)).settings?.setup?.subjects?.math ?? null
		const undo = async () => (await tool("undo")).text
		await tool("update_kid", { notes: "Hates loud noise." })
		await tool("update_kid", { notes: "Tires fast.", level: "g2", subjects: { math: "g3" } })
		// what the parent changes is remembered too, so undo never writes over it unseen
		await ask(`/api/kids/${id}`, "PATCH", { name: "Mia", level: "g2", notes: "Mine." })
		// saying again what is there is no change
		await ask(`/api/kids/${id}`, "PATCH", { name: "Mia", level: "g2", notes: "Mine." })
		const svg = (r: number) =>
			`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><circle r="${r}"/></svg>`
		const add = (r: number, more = {}) =>
			tool("add_picture", { name: "rex", label: "Rex", svg: svg(r), ...more })
		const shown = async () => {
			const answer = await ask("/api/pictures/rex")
			return answer.status === 200 ? answer.text() : null
		}
		await add(1)
		await add(2, { replace: true })
		await tool("remove_picture", { name: "rex" })

		const listed = await json(`/api/kids/${id}/changes`)
		expect(listed.map((each: { title: string; summary: string }) => each.summary)).toEqual([
			'Took away the picture "rex"',
			'Replaced the picture "rex"',
			'Added the picture "rex"',
			"Changed the notes",
			"Changed the level from Pre-K 4 to Grade 2, the notes, a subject's grade",
			"Changed the notes",
		])
		expect(listed.some((each: { stands: boolean }) => each.stands)).toBe(false)

		expect(await undo()).toContain("Undid: Took away the picture")
		expect(await shown()).toBe(svg(2))
		await undo()
		expect(await shown()).toBe(svg(1))
		await undo()
		expect(await shown()).toBeNull()
		await undo()
		expect(await kid()).toMatchObject({ notes: "Tires fast.", level: "g2" })
		expect(await math()).toBe("g3")
		await undo()
		expect(await kid()).toMatchObject({ notes: "Hates loud noise.", level: "k2" })
		expect(await math()).toBeNull()
		// what was replaced long ago is let go at the next change
		wait(31 * 24 * 3_600_000)
		await tool("update_kid", { interests: ["boats"] })
		await undo()
		expect(await undo()).toContain("nothing to undo")
	})

	test("lets go what was replaced after 30 days, with nobody there", async () => {
		const { ask, json, tool, sleep, left } = await withAgent()
		const { id } = (await json("/api/kids", "POST", mia)).kids[0]
		const day = 24 * 3_600_000
		await tool("update_kid", { notes: "Hates loud noise." })
		await ask(`/api/kids/${id}`, "PATCH", { notes: "Mine." })
		await sleep(10 * day)
		await tool("update_kid", { interests: ["boats"] })
		await tool("edit_lesson", { id: LESSON.id, title: "Boats" })
		await sleep(20 * day - 1)
		expect(left().history).toBe(4)
		await sleep(1)
		expect(left().history).toBe(2)
		await sleep(10 * day)
		// a changed lesson stands, so what it replaced is kept
		expect(left().history).toBe(1)
	})

	test("keeps an agent's settings when a device sends older ones, and undoes them", async () => {
		const { ask, json, tool, wait } = await withAgent()
		const { id } = (await json("/api/kids", "POST", leo)).kids[0]
		const settings = async () => (await json(`/api/kids/${id}/state`)).settings
		const older = { rate: 0.8, timers: true, setup: { done: true, starts: { g3: "g3-m02" } } }
		await ask(`/api/kids/${id}/state/settings`, "PUT", { value: older })
		wait(1000)
		const said = await tool("update_kid", { subjects: { english: "g5" }, timers: false })
		expect(said.text).toContain("timers: on")
		expect(said.text).toContain('anywhere: "timer"')
		await ask(`/api/kids/${id}/state/settings`, "PUT", { value: { ...older, rate: 0.9 } })
		expect(await settings()).toMatchObject({
			rate: 0.9,
			timers: false,
			setup: { done: true, starts: { g3: "g3-m02" }, subjects: { english: "g5" } },
		})
		expect(JSON.parse((await tool("list_kids")).text).kids[0].timers).toStartWith("off")
		await tool("undo")
		await ask(`/api/kids/${id}/state/settings`, "PUT", { value: await settings() })
		expect((await settings()).timers).toBe(true)
		expect((await settings()).setup.subjects).toEqual({})
	})

	test("undo doesn't take away a picture another child's lesson shows", async () => {
		const { json, tool } = await withAgent()
		await json("/api/kids", "POST", mia)
		await json("/api/kids", "POST", leo)
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><circle r="3"/></svg>`
		await tool("add_picture", { name: "rex", label: "Rex", svg })
		const pages = [
			{
				kind: "questions",
				title: "Rex",
				items: [{ type: "problem", text: "How many legs?", show: { picture: "my:rex" } }],
			},
		]
		await tool("set_worksheets", { kid: "Leo", id: LESSON.id, pages })
		expect((await tool("undo", { kid: "Mia" })).text).toContain("Leo's lesson")
		await tool("undo", { kid: "Leo" })
		expect((await tool("undo", { kid: "Mia" })).text).toContain('Undid: Added the picture "rex"')
	})

	test("can't keep a birthdate or a last name, and is told to leave them out", async () => {
		const { json, tool, rpc } = await withAgent()
		const { tools } = (await (await rpc("tools/list")).json()).result
		const about = (name: string) =>
			JSON.stringify(tools.find((each: { readonly name: string }) => each.name === name))
		for (const name of ["update_kid", "edit_lesson", "set_week", "set_days_off", "mark_done"])
			expect(about(name)).toContain(KEEP_OUT)
		expect(about("add_picture")).toContain("never a photo of a child")
		await json("/api/kids", "POST", mia)
		for (const notes of [
			"Born 3/14/2020.",
			"Her birthday is March 14.",
			"DOB: 2020-03-14",
			"Last name: Lopez",
			"Birthday on the 14th of March",
		])
			expect({ notes, failed: (await tool("update_kid", { notes })).failed }).toEqual({
				notes,
				failed: true,
			})
		expect((await json("/api/family")).kids[0].notes).toBe("")
	})

	test("knows what day it is for the family, from the parent's own app", async () => {
		const { json, ask, tool, wait } = await withAgent()
		await json("/api/kids", "POST", mia)
		wait(16 * 3_600_000) // 2 in the morning on the 15th in UTC
		const day = async () => JSON.parse((await tool("get_plan")).text).day
		expect(await day()).toBe("2026-12-15")
		await ask("/api/family", "GET", undefined, { [ZONE_HEADER]: "America/Los_Angeles" })
		expect(await day()).toBe("2026-12-14")
	})
})
