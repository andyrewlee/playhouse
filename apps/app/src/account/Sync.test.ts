/**
 * A kid's work on two devices and the server, over a stand-in for the server: answers from both
 * sides are kept, work done offline is sent later and only once, and a version an agent changed is
 * brought here.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import type { Kid, Version } from "@playhouse/family/api"
import { Effect, Layer } from "effect"
import type { FamilyClient as FamilyClientId } from "./Client"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { FamilyClient } = await import("./Client")
const { FAMILY_STORE_KEY, forgetKid, newDevice, readDevice, keepDevice, STORED, unsent } =
	await import("./Device")
const { mergeAttempts, send, takeUp, version } = await import("./Sync")

const MIA: Kid = { id: "kid1", name: "Mia", level: "k2", interests: [], notes: "", changes: 0 }
const device = {
	...newDevice("ada@example.com", "http://localhost/mcp", {
		person: "ada@example.com",
		kids: [MIA],
		agents: [],
		pictures: [],
	}),
	kid: MIA.id,
}
const row = (id: string, day: number) => ({
	attempt_id: id,
	timestamp: `2026-12-0${day}T10:00:00.000Z`,
})

let kept: Record<string, unknown> = {}
let puts: string[] = []
let reachable = true
let latest: typeof Version.Type = {
	mark: "",
	edits: { version: 1, lessons: {}, units: {} },
	pictures: [],
}
const offline = Effect.fail("offline")
const client = Layer.succeed(FamilyClient, {
	state: () => (reachable ? Effect.sync(() => ({ ...kept }) as never) : offline),
	putState: ({ params, payload }: { params: { key: string }; payload: { value: unknown } }) =>
		reachable
			? Effect.sync(() => {
					puts.push(params.key)
					kept[params.key] = payload.value
				})
			: offline,
	version: () => Effect.sync(() => latest),
} as never)
const run = <A, E>(effect: Effect.Effect<A, E, FamilyClientId>) =>
	Effect.runPromise(Effect.provide(effect, client))

beforeEach(() => {
	localStorage.clear()
	kept = {}
	puts = []
	reachable = true
	latest = { mark: "", edits: { version: 1, lessons: {}, units: {} }, pictures: [] }
})

describe("a kid's work", () => {
	test("two logs join as one: each answer once, oldest first, anything else left out", () => {
		const joined = mergeAttempts([row("b", 2), row("c", 3)], [row("a", 1), row("b", 2), "junk"])
		expect(joined.map((r) => r.attempt_id)).toEqual(["a", "b", "c"])
		expect(mergeAttempts(undefined, null)).toEqual([])
	})

	test("answers given here before signing in are kept beside the server's, then sent", async () => {
		kept = { attempts: [row("there", 1)] }
		localStorage.setItem(STORED.attempts, JSON.stringify([row("here", 2)]))
		const taken = await run(takeUp(device))
		expect(JSON.parse(localStorage.getItem(STORED.attempts)!)).toHaveLength(2)
		expect(unsent(taken).map(([key]) => key)).toContain("attempts")
		await run(send(taken, () => {}))
		expect(kept.attempts).toHaveLength(2)
	})

	test("the kid's own name and level are the ones the lessons use", async () => {
		await run(takeUp(device))
		const settings = JSON.parse(localStorage.getItem(STORED.settings)!)
		expect([settings.name, settings.current.level, settings.setup.done]).toEqual([
			"Mia",
			"k2",
			true,
		])
	})

	test("work done offline waits, is sent once, and isn't overwritten meanwhile", async () => {
		kept = { played: { a: { times: 1 } } }
		let now = await run(takeUp(device))
		now = await run(send(now, () => {}))
		puts = []
		localStorage.setItem(STORED.played, JSON.stringify({ a: { times: 2 } }))
		reachable = false
		expect(
			(
				await Effect.runPromiseExit(
					Effect.provide(
						send(now, () => {}),
						client,
					),
				)
			)._tag,
		).toBe("Failure")
		reachable = true
		now = await run(takeUp(now))
		expect(JSON.parse(localStorage.getItem(STORED.played)!)).toEqual({ a: { times: 2 } })
		now = await run(send(now, () => {}))
		expect(kept.played).toEqual({ a: { times: 2 } })
		await run(send(now, () => {}))
		expect(puts.filter((key) => key === "played")).toHaveLength(1)
	})

	test("a version an agent changed is brought here, and an unchanged one isn't", async () => {
		expect((await run(version(device))).moved).toBe(false)
		latest = {
			mark: "7",
			edits: { version: 1, lessons: { "k2-u01-l01": { title: "Dinosaur rhymes" } }, units: {} },
			pictures: [{ name: "rex", label: "our dog Rex", version: 1 }],
		} as typeof Version.Type
		const { device: next, moved } = await run(version(device))
		expect([moved, next.mark, next.pictures.length]).toEqual([true, "7", 1])
		expect(localStorage.getItem(FAMILY_STORE_KEY)).toContain("Dinosaur rhymes")
		expect((await run(version(next))).moved).toBe(false)
	})

	test("the device's record is read back, a damaged one is no record, and a kid can be forgotten", () => {
		keepDevice(device)
		expect(readDevice()).toEqual(device)
		localStorage.setItem("playhouse-account-v1", "{")
		expect(readDevice()).toBeNull()
		for (const key of Object.values(STORED)) localStorage.setItem(key, "1")
		localStorage.setItem("someone-elses", "1")
		forgetKid()
		expect(Object.values(STORED).some((key) => localStorage.getItem(key) !== null)).toBe(false)
		expect(localStorage.getItem("someone-elses")).toBe("1")
	})
})
