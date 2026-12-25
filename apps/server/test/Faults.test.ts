/** What a strict reading of the family's object found: what a change made elsewhere must not undo or lose. */
import { expect, test } from "bun:test"
import { AGENT_HEADER, APP_URL_HEADER, CONNECT_PATH } from "@playhouse/family/api"
import { family } from "./helpers.ts"

const AGENT = `agent_${"a".repeat(32)}`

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
	return { ...at, kid, tool }
}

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
