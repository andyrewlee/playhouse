/** The weekly math mix and the year's whole books: whole, in the order taught, and with answers that add up. */
import { describe, expect, test } from "bun:test"
import {
	MixSchema,
	nextSchoolDay,
	planDay,
	type LogEntry,
	ReadingSchema,
	tracksOf,
	type Course,
	type LevelId,
} from "@playhouse/curriculum"
import * as Schema from "effect/Schema"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import course from "../generated/course.json"

const content = join(import.meta.dir, "../../../content")
const LEVELS: readonly LevelId[] = ["g2", "g3", "g4", "g5", "g6", "g7", "g8"]
const read = <A>(schema: Schema.Codec<A, unknown>, kind: string, level: string): A | undefined => {
	const file = join(content, kind, `${level}.json`)
	return existsSync(file)
		? Schema.decodeUnknownSync(schema)(JSON.parse(readFileSync(file, "utf8")))
		: undefined
}
/** The value of a sum in numbers, + - * / ( ) and ** only. */
const work = (sum: string): number => {
	if (!/^[\d\s.+\-*/()]+$/.test(sum)) throw new Error(`Not a sum: ${sum}`)
	return Number(new Function(`return (${sum})`)())
}

describe.each(LEVELS)("%s", (level) => {
	const math = tracksOf((course as unknown as Course).levels.find((l) => l.id === level)!).find(
		(t) => t.id === "math",
	)!
	/** The week a lesson is finished in, at the plan's own pace. */
	const taught = new Map<string, number>()
	math.steps.forEach((s, i) => {
		if (s.lessonId) taught.set(s.lessonId, Math.floor(i / math.perWeek) + 1)
	})
	/** The math lessons of the year before, all of them taught. */
	const levels = (course as unknown as Course).levels
	const lastYear = new Set(
		levels[levels.findIndex((l) => l.id === level) - 1]!.units.flatMap((u) =>
			u.lessons.flatMap((l) => (l.strand === "math" ? l.id : [])),
		),
	)

	test("on four or five school days a week, the mix follows every lesson it asks about", () => {
		const mix = read(MixSchema, "mix", level)!
		// Starting on Friday leaves Thursday as the last teaching day.
		for (const [days, start] of [
			[4, "2026-09-07"],
			[5, "2026-09-07"],
			[5, "2027-06-25"],
		] as const) {
			const log: LogEntry[] = []
			const finished = new Set(lastYear)
			let today: string = start
			let week = 0
			for (let i = 0; i < 180 && week < mix.weeks.length; i++, today = nextSchoolDay(today)) {
				if (days === 4 && i % 5 === 2) continue
				const plan = planDay({ level, tracks: [math], today, log })
				for (const b of plan.blocks) {
					if (b.kind === "step") {
						if (b.step.lessonId && b.step.session === b.step.sessions) finished.add(b.step.lessonId)
					} else if (b.key === "mix:" + level) {
						const early = mix.weeks[week++]!.problems.filter((p) => !finished.has(p.from))
						expect(early).toEqual([])
					}
					log.push({ day: today, key: b.key, minutes: 10 })
				}
			}
			if (days === 5) {
				expect(week, start).toBe(36)
				const next = planDay({ level, tracks: [math], today, log })
				expect(next.blocks.some((b) => b.key === "mix:" + level)).toBe(false)
			} else expect(week).toBeGreaterThanOrEqual(28)
		}
	}, 15000)

	test("36 weeks of mixed math, each from lessons already taught, two from the year before, and every sum is right", () => {
		const mix = read(MixSchema, "mix", level)
		expect(mix).toBeDefined()
		expect(mix!.weeks).toHaveLength(36)
		const bad: string[] = []
		const asked = new Set<string>()
		mix!.weeks.forEach((w, i) => {
			const week = i + 1
			if ((week % 9 === 0) !== (w.timed !== undefined)) bad.push(`week ${week}: timed?`)
			const least = (level === "g2" ? 12 : 18) + (w.timed ? 6 : 0)
			if (w.problems.length < least) bad.push(`week ${week}: ${w.problems.length} problems`)
			if (week > 3 && new Set(w.problems.map((p) => p.from.slice(0, 6))).size < 2)
				bad.push(`week ${week}: one unit only`)
			let old = 0
			for (const p of w.problems) {
				const at = `week ${week}, ${p.ask}`
				if (lastYear.has(p.from)) old++
				else if (!taught.has(p.from)) bad.push(`${at}: no lesson ${p.from}`)
				else if (taught.get(p.from)! > week) bad.push(`${at}: ${p.from} is not taught yet`)
				if (asked.has(p.ask)) bad.push(`${at}: asked twice`)
				asked.add(p.ask)
				if (/[\u2013\u2014]/.test(p.ask + p.answer + (p.how ?? ""))) bad.push(`${at}: long dash`)
				if (p.check) {
					const [sum, value] = p.check.split("=").map((s) => s.trim())
					if (Math.abs(work(sum!) - work(value!)) > 1e-6) bad.push(`${at}: ${p.check}`)
				}
			}
			if (old !== 2) bad.push(`week ${week}: ${old} from the year before`)
			const checked = w.problems.filter((p) => p.check).length
			if (checked * 2 < w.problems.length) bad.push(`week ${week}: only ${checked} sums to check`)
		})
		expect(bad).toEqual([])
	})
})

describe.each<LevelId>(["g1", ...LEVELS])("%s", (level) => {
	test("whole books for 36 weeks, each with questions, words and a piece of writing", () => {
		const reading = read(ReadingSchema, "reading", level)
		expect(reading).toBeDefined()
		expect(reading!.books.reduce((n, b) => n + b.weeks.length, 0)).toBe(36)
		expect(reading!.books.length).toBeGreaterThanOrEqual(5)
		// Nobody should have to buy a year of books.
		expect(reading!.books.filter((b) => b.free).length).toBeGreaterThanOrEqual(3)
		for (const b of reading!.books) {
			expect(b.piece.good.length).toBeGreaterThanOrEqual(3)
			for (const w of b.weeks) {
				expect(w.talk.length).toBeGreaterThanOrEqual(3)
				expect(w.words.length).toBeGreaterThanOrEqual(3)
			}
		}
		expect(JSON.stringify(reading)).not.toMatch(/[\u2013\u2014]/)
	})
})
