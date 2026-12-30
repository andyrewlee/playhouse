/** What an old version, another program or a half-written save left in storage never stops a page. */
import { afterAll, expect, test } from "bun:test"

const store = new Map<string, string>()
const before = globalThis.localStorage
globalThis.localStorage = {
	getItem: (key: string) => store.get(key) ?? null,
	setItem: (key: string, value: string) => void store.set(key, value),
	removeItem: (key: string) => void store.delete(key),
} as Storage
afterAll(() => {
	globalThis.localStorage = before
})

const { loadPlayed, markPlayed } = await import("./played")
const { loadDone, loadSettings, markDone, saveSettings, DEFAULT_SETTINGS } =
	await import("./settings")
const { loadWarmups } = await import("./warmup")
const { loadAttempts } = await import("./mastery")

const BROKEN = ["null", "7", '"x"', "[null]", '{"a":null}', "{", '[{"a":1}]']

test("a broken record reads as nothing kept", () => {
	for (const raw of BROKEN) {
		store.set("playhouse-course-played-v1", raw)
		store.set("playhouse-done-v1", raw)
		store.set("playhouse-warmup-v1", raw)
		store.set("playhouse-attempts-v1", raw)
		store.set("playhouse-settings-v1", raw)
		expect([raw, loadPlayed(), loadDone(), loadWarmups(), loadAttempts()]).toEqual([
			raw,
			{},
			{},
			{},
			[],
		])
		expect(loadSettings().current).toEqual(DEFAULT_SETTINGS.current)
	}
})

test("a full store never stops the end of a game or a change of settings", () => {
	store.clear()
	const { setItem } = localStorage
	localStorage.setItem = () => {
		throw new DOMException("full", "QuotaExceededError")
	}
	expect(markDone("k1/1/1/0")).toEqual({ "k1/1/1/0": 1 })
	expect(() => saveSettings(DEFAULT_SETTINGS)).not.toThrow()
	localStorage.setItem = setItem
})

test("the good parts of a record are kept beside a broken one", () => {
	const good = { times: 2, last: "2026-12-24" }
	store.set("playhouse-course-played-v1", JSON.stringify({ one: good, two: null }))
	expect(loadPlayed()).toEqual({ one: good })
	expect(markPlayed("one", "2026-12-25").one).toEqual({ times: 3, last: "2026-12-25" })
	const row = { attempt_id: "a", skill_id: "g1-m01-l01", timestamp: "2026-12-24T15:00:00.000Z" }
	store.set("playhouse-attempts-v1", JSON.stringify([row, null, { attempt_id: "b" }]))
	expect(loadAttempts() as unknown).toEqual([row])
})

test("a full device does not mark a lesson or check saved, and a retry works", async () => {
	store.clear()
	const { AtomRegistry } = await import("effect/reactivity")
	const atoms = await import("../state/atoms")
	const r = AtomRegistry.make()
	const entry = { day: "2026-12-26", key: "k1-u01-l1:1", minutes: 12 }
	const notes = { ...r.get(atoms.progressAtom), currentUnit: 3 }
	const write = localStorage.setItem
	try {
		localStorage.setItem = () => {
			throw new DOMException("full", "QuotaExceededError")
		}
		r.set(atoms.toggleLogAtom, entry)
		r.set(atoms.progressAtom, notes)
		expect(r.get(atoms.logAtom)[0]?.key).toBe(entry.key)
		expect(AtomRegistry.make().get(atoms.logAtom)).toEqual([])
		expect(r.get(atoms.progressAtom).currentUnit).toBe(3)
		expect(AtomRegistry.make().get(atoms.progressAtom).currentUnit).toBe(1)
		expect(r.get(atoms.logFailedAtom)).toBe(true)
		expect(r.get(atoms.progressFailedAtom)).toBe(true)
	} finally {
		localStorage.setItem = write
	}
	const other = AtomRegistry.make()
	other.set(atoms.progressAtom, { ...other.get(atoms.progressAtom), checks: { reading: "got-it" } })
	other.set(atoms.toggleLogAtom, { ...entry, key: "second" })
	r.refresh(atoms.progressAtom)
	r.refresh(atoms.logAtom)
	expect(r.get(atoms.progressAtom).currentUnit).toBe(3)
	expect(r.get(atoms.progressAtom).checks.reading).toBe("got-it")
	expect(r.get(atoms.logAtom)).toHaveLength(2)
	r.set(atoms.retryRecordsAtom, undefined)
	expect(r.get(atoms.logFailedAtom)).toBe(false)
	expect(r.get(atoms.progressFailedAtom)).toBe(false)
	const reload = AtomRegistry.make()
	expect(
		reload
			.get(atoms.logAtom)
			.map((row) => row.key)
			.sort(),
	).toEqual([entry.key, "second"])
	expect(reload.get(atoms.progressAtom).checks.reading).toBe("got-it")
	expect(reload.get(atoms.progressAtom).currentUnit).toBe(3)
})

test("two tabs marking or removing the same work before a refresh do not undo each other", async () => {
	store.clear()
	const { AtomRegistry } = await import("effect/reactivity")
	const { logAtom, toggleLogAtom } = await import("../state/atoms")
	const a = AtomRegistry.make()
	const b = AtomRegistry.make()
	const entry = { day: "2026-12-26", key: "other:garden", title: "Garden", minutes: 45 }
	expect(b.get(logAtom)).toEqual([])
	a.set(toggleLogAtom, entry)
	b.set(toggleLogAtom, { ...entry, minutes: 30 })
	expect(b.get(logAtom)).toMatchObject([entry])
	expect(AtomRegistry.make().get(logAtom)).toMatchObject([entry])
	a.set(toggleLogAtom, entry)
	b.set(toggleLogAtom, { ...entry, minutes: 0 })
	expect(b.get(logAtom)).toEqual([])
	expect(AtomRegistry.make().get(logAtom)).toEqual([])
})

test("assessment edits in another tab preserve corrections and respect an explicit clear", async () => {
	store.clear()
	const { AtomRegistry } = await import("effect/reactivity")
	const { progressAtom, recordCheckAtom, recordLessonCheckAtom, clearProgressAtom } =
		await import("../state/atoms")
	const { COURSE } = await import("../course/data")
	const { checkKey } = await import("./progress")
	const unit = COURSE.levels.get("g8")!.units[0]!
	const place = { level: "g8" as const, unit: unit.number, week: 0 }
	const [first, second] = unit.checks
	const key = checkKey(place, first!.id)
	const a = AtomRegistry.make()
	const b = AtomRegistry.make()
	a.set(recordCheckAtom, { place, item: first!, status: "got-it" })
	expect(b.get(progressAtom).checks[key]).toBe("got-it")
	a.set(recordCheckAtom, { place, item: first!, status: "not-yet" })
	b.set(recordCheckAtom, { place, item: second!, status: "got-it" })
	const reload = () => AtomRegistry.make().get(progressAtom)
	expect(reload().checks[key]).toBe("not-yet")
	a.set(recordLessonCheckAtom, {
		place,
		lesson: { key: "example", title: "Example", standards: [] },
		correct: 1,
		total: 2,
	})
	expect(reload().checks[checkKey(place, second!.id)]).toBe("got-it")
	expect(reload().entries).toHaveLength(3)
	a.set(clearProgressAtom, "g8")
	b.set(recordCheckAtom, { place, item: second!, status: "emerging" })
	expect(reload().checks).toEqual({ [checkKey(place, second!.id)]: "emerging" })
	expect(reload().entries).toHaveLength(1)
})
