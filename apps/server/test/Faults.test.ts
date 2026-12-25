/** What a strict reading of the family's object found: each of these failed once. */
import { expect, test } from "bun:test"
import { AGENT_HEADER, APP_URL_HEADER, CONNECT_PATH, ZONE_HEADER } from "@playhouse/family/api"
import { family } from "./helpers.ts"

const AGENT = `agent_${"a".repeat(32)}`
const NEW_YORK = { [ZONE_HEADER]: "America/New_York" }

/** A family with one child in Grade 3, an agent, and the agent's calls. */
const home = async () => {
	const at = await family()
	await at.ask(CONNECT_PATH, "POST", { agent: AGENT, client: "Claude", mayWrite: true })
	const made = await at.json("/api/kids", "POST", { name: "Leo", level: "g3" })
	const kid = made.kids[0].id as string
	const tool = async (name: string, args: unknown = {}) => {
		const reply = await at.ask(
			"/mcp",
			"POST",
			{ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
			{
				[AGENT_HEADER]: AGENT,
				[APP_URL_HEADER]: "https://playhouse.example",
				accept: "application/json, text/event-stream",
				"mcp-protocol-version": "2025-06-18",
			},
		)
		const { result, error } = (await reply.json()) as any
		return {
			text: (result?.content[0].text ?? JSON.stringify(error)) as string,
			failed: result?.isError !== false,
		}
	}
	const put = (key: string, value: unknown) =>
		at.ask(`/api/kids/${kid}/state/${key}`, "PUT", { value })
	const state = () => at.json(`/api/kids/${kid}/state`)
	return { ...at, kid, tool, put, state }
}

test("a lesson played in the evening counts as that day's, not tomorrow's", async () => {
	const { ask, tool, put, wait, kid } = await home()
	// Monday, eight in the evening in New York: already Tuesday in UTC
	wait(15 * 3_600_000)
	await ask("/api/family", "GET", undefined, NEW_YORK)
	const lesson = JSON.parse((await tool("get_plan")).text).today.find((b: any) => b.lesson).lesson
	await put("attempts", [
		{ attempt_id: "a", skill_id: lesson, timestamp: "2026-12-15T01:00:00.000Z", result: "correct" },
	])
	wait(13 * 3_600_000)
	const tuesday = JSON.parse((await tool("get_plan")).text)
	expect(tuesday.day).toBe("2026-12-15")
	expect(tuesday.today.map((b: any) => b.lesson)).not.toContain(lesson)
	expect(kid).toBeTruthy()
})

test("a mark comes off even when the device that made it has a fast clock", async () => {
	const { tool, put, now, state } = await home()
	const plan = JSON.parse((await tool("get_plan")).text)
	const { key } = plan.today[0]
	const fast = new Date(now() + 600_000).toISOString()
	await put("log", [{ day: plan.day, key, minutes: 20, at: fast }])
	const off = await tool("mark_done", { key, remove: true })
	expect(off.text).toContain("Took off")
	expect((await state()).log).toMatchObject([{ key, off: true }])
})

test("a lesson changed long ago can still be put back from the list of changes", async () => {
	const { tool, json, kid, wait } = await home()
	await tool("edit_lesson", { id: "g3-m01-l01", title: "Dinosaur groups" })
	for (let i = 0; i < 101; i++) {
		wait(60_000)
		await tool("edit_lesson", { id: "g3-m01-l02", title: `Try ${i}` })
	}
	const changes = (await json(`/api/kids/${kid}/changes`)) as any[]
	expect(changes.filter((each) => each.stands).map((each) => each.id)).toEqual([
		"g3-m01-l02",
		"g3-m01-l01",
	])
}, 60_000)

test("undoing a subject's grade leaves the grade the parent set since", async () => {
	const { tool, put, state, wait } = await home()
	await tool("update_kid", { subjects: { math: "g2" } })
	wait(60_000)
	const { settings } = await state()
	const { stampSettings } = await import("@playhouse/curriculum")
	const subjects = { ...settings.setup.subjects, english: "g4" }
	await put(
		"settings",
		stampSettings(
			settings,
			{ ...settings, setup: { ...settings.setup, subjects } },
			Date.parse("2026-12-14T10:01:00Z"),
		),
	)
	expect((await tool("undo")).failed).toBe(false)
	expect((await state()).settings.setup.subjects).toEqual({ english: "g4" })
})

test("records asked for backwards are refused, not answered with nothing", async () => {
	const { tool } = await home()
	expect((await tool("get_records", { from: "2026-12-01", to: "2026-11-01" })).failed).toBe(true)
})

test("undo from the page doesn't take back a change the parent hasn't seen", async () => {
	const { tool, json, ask, kid, wait } = await home()
	await tool("edit_lesson", { id: "g3-m01-l01", title: "Dinosaur groups" })
	const [seen] = (await json(`/api/kids/${kid}/changes`)) as any[]
	wait(60_000)
	await tool("edit_lesson", { id: "g3-m01-l02", title: "Rockets" })
	const undo = (at: string) => ask(`/api/kids/${kid}/undo?seen=${encodeURIComponent(at)}`, "POST")
	const no = await undo(seen.at)
	expect(no.status).toBe(400)
	expect(await no.text()).toContain("after this page was opened")
	const [newest] = (await json(`/api/kids/${kid}/changes`)) as any[]
	expect((await undo(newest.at)).status).toBe(200)
	expect(await json(`/api/kids/${kid}/changes`)).toHaveLength(1)
})

test("changes made to one lesson at the same time are all kept", async () => {
	const { tool } = await home()
	const id = "g3-m01-l01"
	const done = await Promise.all([
		tool("set_lesson_section", { id, heading: "For Grandma", markdown: "Hello." }),
		tool("set_lesson_section", { id, heading: "For Grandpa", markdown: "Hello." }),
		tool("edit_lesson", { id, title: "Dinosaur groups" }),
	])
	expect(done.map((each) => each.failed)).toEqual([false, false, false])
	const { text } = await tool("list_changes")
	expect(JSON.parse(text).lessons[0].changed).toHaveLength(3)
})
