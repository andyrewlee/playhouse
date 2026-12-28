import { expect, test } from "bun:test"
import type { LogEntry } from "../src/log"
import { bookKey, mixKey, planDay, wordKey, YEAR_DAYS, YEAR_WEEKS } from "../src/year"

test("weekly book discussions reach families on any three to five days, including weekends", () => {
	// Start on Monday. The first week can be short until the planner has seen three school days.
	const dates = Array.from({ length: 35 }, (_, i) =>
		new Date(Date.UTC(2026, 8, 7 + i)).toISOString().slice(0, 10),
	)
	for (let mask = 0; mask < 128; mask++) {
		const on = [0, 1, 2, 3, 4, 5, 6].filter((day) => mask & (1 << day))
		if (on.length < 3 || on.length > 5) continue
		const log: LogEntry[] = []
		const weeks = [0, 0, 0, 0, 0]
		for (const [i, today] of dates.entries()) {
			if (!on.includes(i % 7)) continue
			const { blocks } = planDay({ level: "g3", tracks: [], log, today })
			for (const { key } of blocks) {
				if (key === bookKey("g3")) weeks[Math.floor(i / 7)]!++
				log.push({ day: today, key, minutes: 10 })
			}
		}
		expect(weeks.slice(1), String(on)).toEqual([1, 1, 1, 1])
	}
})

test("a catch-up discussion stays marked today and isn't repeated on Thursday or Friday", () => {
	const log: LogEntry[] = ["2026-09-04", "2026-09-07", "2026-09-08"].map((day) => ({
		day,
		key: "read-aloud",
		minutes: 15,
	}))
	const talk = (today: string) =>
		planDay({ level: "g3", tracks: [], log, today }).blocks.find((b) => b.key === bookKey("g3"))
	expect(talk("2026-09-09")?.done).toBe(false)
	log.push({ day: "2026-09-09", key: bookKey("g3"), minutes: 10 })
	expect(talk("2026-09-09")?.done).toBe(true)
	expect(talk("2026-09-10")).toBeUndefined()
	expect(talk("2026-09-11")).toBeUndefined()
	expect(talk("2026-09-17")?.done).toBe(false)
})

test("last Friday's make-up still leaves this Thursday for the next book discussion", () => {
	const key = bookKey("g3")
	const log = [{ day: "2027-01-08", key, minutes: 20 }]
	const { blocks } = planDay({ level: "g3", tracks: [], log, today: "2027-01-14" })
	expect(blocks.find((b) => b.key === key)?.done).toBe(false)
})

test("a longer calendar keeps the final mark without assigning the last page again", () => {
	for (const [key, count, today, later] of [
		[bookKey("g2"), YEAR_WEEKS, "2027-01-07", "2027-01-14"],
		[mixKey("g4"), YEAR_WEEKS, "2027-01-08", "2027-01-15"],
		[wordKey("g2"), YEAR_DAYS, "2027-01-07", "2027-01-08"],
	] as const) {
		const log: LogEntry[] = Array.from({ length: count - 1 }, (_, i) => ({
			key,
			day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
			minutes: 10,
		}))
		// A duplicate, a future mark and another grade must not advance today's page.
		log.push(
			log[0]!,
			{ key, day: "2028-01-01", minutes: 10 },
			{ key: key.replace(/g[24]/, "g3"), day: "2026-12-01", minutes: 10 },
		)
		const blocks = (day: string, separate = true) =>
			planDay({
				today: day,
				log,
				level: "g3",
				english: separate ? "g2" : "g3",
				math: separate ? "g4" : "g3",
				tracks: [{ id: "math", name: "Math", steps: [], perWeek: 5 }],
			}).blocks
		expect(blocks(today).find((b) => b.key === key)?.done, key).toBe(false)
		log.push({ key, day: today, minutes: 10 })
		expect(blocks(today).find((b) => b.key === key)?.done, key).toBe(true)
		expect(
			blocks(later).some((b) => b.key === key),
			key,
		).toBe(false)
		expect(
			blocks(later, false).some((b) => b.key === key.replace(/g[24]/, "g3")),
			key,
		).toBe(true)
	}
})
