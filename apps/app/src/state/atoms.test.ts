import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { beforeEach, describe, expect, test } from "bun:test"

if (typeof window === "undefined") GlobalRegistrator.register({ url: "http://localhost/" })

const { AtomRegistry } = await import("effect/reactivity")
const atoms = await import("./atoms")

describe("app state atoms", () => {
	beforeEach(() => localStorage.clear())

	test("settings load defaults and write through to localStorage only", () => {
		const r = AtomRegistry.make()
		expect(r.get(atoms.settingsAtom)).toEqual(atoms.DEFAULT_SETTINGS)
		r.set(atoms.setLevelAtom, "k2")
		expect(r.get(atoms.settingsAtom).current.level).toBe("k2")
		expect(JSON.parse(localStorage.getItem("playhouse-settings-v1") ?? "{}").current.level).toBe(
			"k2",
		)
		// A new registry (a reload) reads the saved value back.
		expect(AtomRegistry.make().get(atoms.settingsAtom).current.level).toBe("k2")
	})

	test("attempts are stamped with review boxes and saved", () => {
		const r = AtomRegistry.make()
		const row = {
			attempt_id: "a1",
			learner_id: "local",
			skill_id: "k1-u01-l1",
			item_id: "x",
			timestamp: new Date().toISOString(),
			prompt_type: "app",
			correct: true,
			hint_level: 0,
			response_time_ms: 900,
			box_before: 0,
			box_after: 0,
			session_id: "s",
		} as unknown as import("../engine/mastery").Attempt
		r.set(atoms.addAttemptsAtom, { rows: [row], skill: "k1-u01-l1", level: "k1" })
		expect(r.get(atoms.attemptsAtom)).toHaveLength(1)
		expect(JSON.parse(localStorage.getItem("playhouse-attempts-v1") ?? "[]")).toHaveLength(1)
		r.set(atoms.addAttemptsAtom, { rows: [], skill: "k1-u01-l1", level: "k1" })
		expect(r.get(atoms.attemptsAtom)).toHaveLength(1)
	})

	test("checks record progress and clearing empties it", () => {
		const r = AtomRegistry.make()
		const item = {
			id: "c1",
			prompt: "Count 3",
			lookFor: "3",
			ifNotYet: "",
			standards: ["K.CC.B.4.a"],
		}
		r.set(atoms.recordCheckAtom, {
			place: { level: "k1", unit: 1, week: 1 },
			item,
			status: "got-it",
		})
		expect(r.get(atoms.progressAtom).entries).toHaveLength(1)
		expect(localStorage.getItem("playhouse-progress-v1")).toContain("Count 3")
		r.set(atoms.clearProgressAtom, "k1")
		expect(r.get(atoms.progressAtom).entries).toHaveLength(0)
		expect(localStorage.getItem("playhouse-progress-v1")).toBeNull()
	})

	test("screen time adds up for today", () => {
		const r = AtomRegistry.make()
		expect(r.get(atoms.screenTimeAtom)).toBe(0)
		r.set(atoms.screenTimeAtom, 60_000)
		r.set(atoms.screenTimeAtom, 30_000)
		expect(r.get(atoms.screenTimeAtom)).toBe(90_000)
	})

	test("played and done marks are counted", () => {
		const r = AtomRegistry.make()
		r.set(atoms.markPlayedAtom, { id: "k1-u01-l1", day: "2026-11-30" })
		r.set(atoms.markPlayedAtom, { id: "k1-u01-l1", day: "2026-11-30" })
		expect(r.get(atoms.playedAtom)["k1-u01-l1"]?.times).toBe(2)
		r.set(atoms.markDoneAtom, "k1/1/1/0")
		expect(r.get(atoms.doneAtom)["k1/1/1/0"]).toBe(1)
	})
})
