import { expect, test } from "bun:test"
import type { Step } from "@playhouse/curriculum"
import { preparation } from "./preparation"
const plants: Step = {
	lessonId: "g2-s02-l01",
	key: "g2-s02-l01:2",
	unitId: "g2-s02",
	track: "world",
	session: 2,
	sessions: 2,
	minutes: 25,
}
const friday = "2026-12-04"
const monday = "2026-12-07"
test("a weekend counts toward the observation week and a family can bring a finished diary", () => {
	const log = [{ day: friday, key: "g2-s02-l01:1", minutes: 20 }]
	expect(preparation({ ...plants, session: 1 }, [], friday)).toContain("four or five days")
	expect(preparation(plants, log, monday)).toContain("Friday")
	expect(preparation(plants, log, "2026-12-12")).not.toContain("Aim for")
	expect(preparation(plants, [], monday)).toContain("diary is ready")
	expect(preparation(plants, [{ ...log[0]!, off: true }], monday)).not.toContain("Aim for")
})
test("English day 2 warns about the drafts before the scoring day", () => {
	const check: Step = {
		ready: "g8",
		key: "g8-ready-english:2",
		unitId: "g8-w01",
		track: "english",
		session: 2,
		sessions: 4,
		minutes: 45,
	}
	expect(preparation(check, [], friday)).toContain("two weeks")
	expect(
		preparation({ ...check, session: 3 }, [{ day: friday, key: check.key, minutes: 45 }], monday),
	).toContain("Aim for")
	expect(preparation({ ...check, ready: "k3" }, [], friday)).toBeNull()
	expect(preparation({ ...check, track: "math" }, [], friday)).toBeNull()
})

test("lesson day still reminds parents of the work that needed an early start", () => {
	for (const [lessonId, phrase] of [
		["k1-u06-l3", "two or three times"],
		["k1-u07-l3", "twice"],
		["k3-s03-l02", "about a week after lesson 1"],
		["g3-s02-l03", "7 days"],
		["g6-s02-l01", "two days"],
		["g7-s03-l01", "supply list"],
		["g7-s04-l03", "7 days"],
	] as const) {
		const step = { ...plants, lessonId, key: lessonId + ":1", session: 1 }
		expect(preparation(step, [], monday)).toContain(phrase)
		expect(preparation({ ...step, session: 2 }, [], monday)).toBeNull()
	}
	expect(preparation({ ...plants, lessonId: "g7-m04-l06", session: 1 }, [], monday)).toBeNull()
})
