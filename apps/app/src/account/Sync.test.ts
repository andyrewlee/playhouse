/**
 * A kid's work on two devices and the server, over a stand-in for the server: answers from both
 * sides are kept, work done offline is sent later and only once, and a version an agent changed is
 * brought here.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, describe, expect, test } from "bun:test"
import { type Kid, Refused, type StateKey, type Version } from "@playhouse/family/api"
import { mergeWork } from "@playhouse/family/work"
import { Effect, Layer } from "effect"
import type { FamilyClient as FamilyClientId } from "./Client"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { FamilyClient } = await import("./Client")
const {
	DEVICE_KEY,
	FAMILY_STORE_KEY,
	fingerprint,
	forgetKid,
	newDevice,
	readDevice,
	keepDevice,
	STORED,
	unsent,
} = await import("./Device")
const { cleared } = await import("../engine/cleared")
const { clearDone } = await import("../engine/settings")
const { mergeAttempts, send, takeUp, uploads, version } = await import("./Sync")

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
/** A part the server says no to. */
let refused: StateKey | null = null
let latest: typeof Version.Type = {
	mark: "",
	edits: { version: 1, lessons: {}, units: {} },
	pictures: [],
}
const offline = Effect.fail("offline")
const client = Layer.succeed(FamilyClient, {
	state: () => (reachable ? Effect.sync(() => ({ ...kept }) as never) : offline),
	putState: ({
		params,
		payload,
	}: {
		params: { key: StateKey }
		payload: { value: unknown; replace?: true }
	}) =>
		params.key === refused
			? Effect.fail(new Refused({ message: "That is more than Playhouse can keep." }))
			: reachable
				? Effect.sync(() => {
						puts.push(params.key)
						// answers are kept one by one there; the rest is joined as the server's store does
						kept[params.key] =
							params.key === "attempts"
								? mergeAttempts(payload.value, kept.attempts)
								: payload.replace
									? payload.value
									: mergeWork(params.key, kept[params.key], payload.value)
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
	refused = null
	latest = { mark: "", edits: { version: 1, lessons: {}, units: {} }, pictures: [] }
})

describe("a kid's work", () => {
	test("large histories stay below the door limit including multi-byte notes", () => {
		const rows = Array.from({ length: 11000 }, (_, i) => ({
			...row(String(i), 1),
			note: "語".repeat(300),
		}))
		const batches = uploads("attempts", rows)
		expect(batches.length).toBeGreaterThan(1)
		for (const value of batches)
			expect(new TextEncoder().encode(JSON.stringify({ value })).length).toBeLessThan(10_000_000)
		expect(batches.flat().every((r, i) => r === rows[i])).toBe(true)
		expect(batches.flat()).toHaveLength(rows.length)
		expect(uploads("log", rows)).toHaveLength(1)
	})
	test("long records reopen offline and sync again without sending compressed text", async () => {
		const { loadProgress, saveProgress, emptyProgress } = await import("../engine/progress")
		const { loadLog, toggleLog } = await import("../engine/log")
		const { loadAttempts, saveAttempts } = await import("../engine/mastery")
		const note = "本を読む 🦉".repeat(40_000)
		const progress = { ...emptyProgress(), entries: [{ date: "2026-01-01", note }] }
		kept.progress = progress
		kept.log = Array.from({ length: 5000 }, (_, i) => ({
			day: "2026-01-01",
			key: `lesson-${i}:1`,
			minutes: 20,
		}))
		const first = await run(takeUp(device))
		expect(loadProgress().entries[0]?.note).toBe(note)
		expect(loadLog()).toHaveLength(5000)
		expect((await run(takeUp(first.device))).changed).toEqual([])
		saveProgress({ ...loadProgress(), currentUnit: 2 })
		toggleLog({ day: "2026-01-02", key: "next:1", minutes: 10 })
		saveAttempts([{ ...row("first", 1), skill_id: "one", note }])
		expect(loadAttempts()[0]?.note).toBe(note)
		const sent = await run(send(first.device, () => {}))
		expect(kept.progress).toMatchObject({ ...progress, currentUnit: 2 })
		expect(kept.log).toHaveLength(5001)
		expect(kept.attempts).toEqual(loadAttempts())
		expect(unsent(sent)).toEqual([])
	})
	test("a part the server won't take is said, and doesn't keep the parts after it from being sent", async () => {
		refused = "attempts"
		localStorage.setItem(STORED.attempts, JSON.stringify([row("a", 1)]))
		localStorage.setItem(STORED.done, JSON.stringify({ "k2-m01-l01": 2 }))
		let after = device
		const sent = run(send(device, (now) => void (after = now as typeof device)))
		expect(await sent.catch((error: unknown) => String(error))).toContain("more than Playhouse")
		expect(puts).toEqual(["done"])
		expect(unsent(after).map(([key]) => key)).toEqual(["attempts"])
	})
	test("what this device was sent stays its own when another version of the app wrote down the family", () => {
		const { agents: _, ...family } = device.family
		localStorage.setItem(DEVICE_KEY, JSON.stringify({ ...device, family, sent: { done: "x" } }))
		expect(readDevice()).toMatchObject({ person: device.person, kid: MIA.id, sent: { done: "x" } })
	})
	test("two logs join as one: each answer once, oldest first, anything else left out", () => {
		const joined = mergeAttempts([row("b", 2), row("c", 3)], [row("a", 1), row("b", 2), "junk"])
		expect(joined.map((r) => r.attempt_id)).toEqual(["a", "b", "c"])
		expect(mergeAttempts(undefined, null)).toEqual([])
	})

	test("answers given here before signing in are kept beside the server's, then sent", async () => {
		kept = { attempts: [row("there", 1)] }
		localStorage.setItem(STORED.attempts, JSON.stringify([row("here", 2)]))
		const { device: taken } = await run(takeUp(device))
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
		let { device: now } = await run(takeUp(device))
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
		now = (await run(takeUp(now))).device
		expect(JSON.parse(localStorage.getItem(STORED.played)!)).toEqual({ a: { times: 2 } })
		now = await run(send(now, () => {}))
		expect(kept.played).toEqual({ a: { times: 2 } })
		await run(send(now, () => {}))
		expect(puts.filter((key) => key === "played")).toHaveLength(1)
	})

	test("two devices that stay signed in keep each other's work", async () => {
		// the tablet and the laptop both have the same start
		const fact = (box: number, last: string) => ({ box, last })
		kept = {
			facts: { "2+2": fact(1, "2026-12-01") },
			played: { a: { times: 1, last: "2026-12-01" } },
		}
		const { device: start } = await run(takeUp(device))
		const laptop = Object.fromEntries(Object.entries(localStorage))
		// the tablet: a new fact and a new lesson, sent
		localStorage.setItem(
			STORED.facts,
			JSON.stringify({ "2+2": fact(1, "2026-12-01"), "3+3": fact(3, "2026-12-02") }),
		)
		localStorage.setItem(
			STORED.played,
			JSON.stringify({ a: { times: 1, last: "2026-12-01" }, b: { times: 1, last: "2026-12-02" } }),
		)
		await run(send(start, () => {}))
		// the laptop never heard of it, and sends its own
		localStorage.clear()
		for (const [key, value] of Object.entries(laptop)) localStorage.setItem(key, value as string)
		localStorage.setItem(
			STORED.facts,
			JSON.stringify({ "2+2": fact(1, "2026-12-01"), "4+4": fact(3, "2026-12-02") }),
		)
		localStorage.setItem(
			STORED.played,
			JSON.stringify({ a: { times: 1, last: "2026-12-01" }, c: { times: 1, last: "2026-12-02" } }),
		)
		await run(send(start, () => {}))
		expect(Object.keys(kept.facts as object).sort()).toEqual(["2+2", "3+3", "4+4"])
		expect(Object.keys(kept.played as object).sort()).toEqual(["a", "b", "c"])
		// and once it looks, it has all of it, with nothing more to send
		const { device: laptopNow, changed } = await run(takeUp(start))
		expect(changed.sort()).toEqual(["facts", "played"])
		expect(localStorage.getItem(STORED.played)).toBe(JSON.stringify(kept.played))
		expect(unsent(laptopNow).filter(([key]) => key !== "settings")).toEqual([])
	})

	test("a delayed clear cannot acknowledge or send another child's work", async () => {
		clearDone()
		let here = true
		await run(
			send(
				device,
				() => {
					here = false
					localStorage.clear()
					clearDone()
					localStorage.setItem(
						STORED.played,
						JSON.stringify({ other: { times: 2, last: "2026-12-08" } }),
					)
				},
				() => here,
			),
		)
		expect(cleared()).toContain("done")
		expect(puts).toEqual(["done"])
		expect(kept.played).toBeUndefined()
	})
	test("a list cleared here is cleared everywhere, and stays so", async () => {
		kept = { done: { "k2/1/1/0": 3 } }
		let { device: now } = await run(takeUp(device))
		clearDone()
		now = (await run(takeUp(now))).device
		expect(localStorage.getItem(STORED.done)).toBeNull()
		now = await run(send(now, () => {}))
		expect(kept.done).toEqual({})
		// the other device, which hasn't changed it, clears too
		localStorage.setItem(STORED.done, JSON.stringify({ "k2/1/1/0": 3 }))
		const other = { ...now, sent: { ...now.sent, done: fingerprint('{"k2/1/1/0":3}') } }
		await run(takeUp(other))
		expect(localStorage.getItem(STORED.done)).toBe("{}")
	})

	test("an answer from the server that comes too late changes nothing here", async () => {
		kept = { played: { a: { times: 1, last: "2026-12-01" } } }
		const { changed } = await run(takeUp(device, () => false))
		expect(changed).toEqual([])
		expect(localStorage.getItem(STORED.played)).toBeNull()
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
