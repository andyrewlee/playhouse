/** The school-year planner (packages/curriculum year.ts) over the real course. */
import { describe, expect, test } from "bun:test"
import {
	childTracks,
	doneKeys,
	entryName,
	FACTS_BEGIN,
	habitsOf,
	subjectLevelsOf,
	hoursOf,
	isElementary,
	levelOrder,
	nextSchoolDay,
	nextSteps,
	planDay,
	type LevelId,
	schoolYearOf,
	stepName,
	minutesOf,
	tracksOf,
	unitWeeks,
	YEAR_DAYS,
	YEAR_WEEKS,
	type LogEntry,
	type Track,
} from "@playhouse/curriculum"
import { buildCourse, ImportReport } from "../src"

const course = buildCourse(undefined, new ImportReport())
const level = (id: string) => course.levels.find((l) => l.id === id)!
const MONDAY = "2026-09-07"
const upTo = (track: Track, n: number, day = "2026-09-01"): LogEntry[] =>
	track.steps.slice(0, n).map((s) => ({ day, key: s.key, minutes: s.minutes }))

describe("the year's tracks", () => {
	test("a year-end day the guide splits into sittings is longer than one that fits in one", () => {
		const minutes = (id: string, track: string) =>
			tracksOf(level(id))
				.find((t) => t.id === track)!
				.steps.filter((s) => s.ready)
				.map((s) => s.minutes)
		expect(minutes("g1", "english")).toEqual([40, 40, 40, 40])
		expect(minutes("g2", "math")).toEqual([40, 60, 60])
		expect(minutes("g2", "english")).toEqual([80, 40, 80, 80])
		expect(minutes("g3", "english")).toEqual([40, 50, 60, 100])
		expect(minutes("g6", "math")).toEqual([80, 80, 80])
		expect(minutes("g7", "math")).toEqual([50, 50, 80])
		expect(minutes("g7", "english")).toEqual([100, 120, 120, 150])
	})

	test("every lesson that isn't skipped is in exactly one track, on every day it takes", () => {
		for (const l of course.levels) {
			const steps = tracksOf(l).flatMap((t) => t.steps)
			expect(new Set(steps.map((s) => s.key)).size).toBe(steps.length)
			const planned = new Set(steps.map((s) => s.lessonId))
			const missing = l.units
				.flatMap((u) => u.lessons)
				.filter((x) => !planned.has(x.id) && !/-c\d/.test(x.id))
			expect(missing.map((x) => x.id)).toEqual([])
		}
	})

	test("every track ends within the year, at five days of new work a week or fewer from Kindergarten", () => {
		for (const l of course.levels)
			for (const t of tracksOf(l)) {
				expect(Math.ceil(t.steps.length / t.perWeek)).toBeLessThanOrEqual(YEAR_WEEKS)
				if (l.id === "k3" || isElementary(l.id)) expect(t.perWeek).toBeLessThanOrEqual(5)
			}
	})

	test("no English lesson comes before one it builds on", () => {
		for (const l of course.levels) {
			const english = tracksOf(l).find((t) => t.id === "english")
			if (!english) continue
			const order = [...new Set(english.steps.flatMap((s) => s.lessonId ?? []))]
			const early = l.units
				.flatMap((u) => u.lessons)
				.filter((x) => order.includes(x.id))
				.flatMap((x) =>
					x.prerequisites
						.filter((p) => order.includes(p) && order.indexOf(p) > order.indexOf(x.id))
						.map((p) => `${x.id} before ${p}`),
				)
			expect(early).toEqual([])
		}
	})

	test("Pre-K 4 has letters and numbers every week, and never one lesson twice in a day", () => {
		const k2 = level("k2")
		// the first day of a lesson is the lesson; the next two are a game or an activity
		for (const step of tracksOf(k2).flatMap((t) => t.steps))
			if (step.lessonId && step.session > 1) expect(step.minutes).toBe(10)
		const [track] = childTracks(k2, {})
		const strand = new Map(k2.units.flatMap((u) => u.lessons.map((l) => [l.id, l.strand])))
		for (const unit of k2.units) {
			const steps = track!.steps.filter((s) => s.unitId === unit.id && s.lessonId)
			if (steps.length === 0) continue
			// Side by side steps are what a two-lesson day takes.
			const together = steps.filter((s, i) => s.lessonId === steps[i + 1]?.lessonId)
			expect(together.map((s) => s.key)).toEqual([])
			const week = new Set(steps.slice(0, track!.perWeek).map((s) => strand.get(s.lessonId!)))
			expect([unit.id, [...week].sort((a, b) => String(a).localeCompare(String(b)))]).toEqual([
				unit.id,
				["literacy", "math"],
			])
		}
	})

	test("before Kindergarten the starting check is followed: what a child knows comes last, and letters and numbers keep taking turns", () => {
		for (const [id, math] of [
			["k1", "k1-u05-m1"],
			["k2", "k2-u04-l05"],
			["k2", "g1-m01-l01"],
		] as const) {
			const plain = childTracks(level(id), {})[0]!.steps
			const steps = childTracks(level(id), { strands: { math } })[0]!.steps
			expect(steps.map((s) => s.key).sort()).toEqual(plain.map((s) => s.key).sort())
			const strand = new Map(
				level(id)
					.units.flatMap((u) => u.lessons)
					.map((l) => [l.id, l.strand]),
			)
			const isMath = (s: (typeof steps)[number]) => strand.get(s.lessonId ?? "") === "math"
			const first = steps.find(isMath)!
			if (math.startsWith(id)) {
				expect(first.lessonId).toBe(math)
				// both in the first week, though the letters start in Unit 1
				expect(steps.indexOf(first)).toBeLessThan(5)
				expect(steps.findIndex((s) => !isMath(s))).toBeLessThan(5)
			} else
				// all of the grade's math is known: it waits until everything else has been taught
				expect(steps.slice(steps.indexOf(first)).every((s) => !s.lessonId || isMath(s))).toBe(true)
			// a unit's check still comes after the last of its lessons
			for (const [i, s] of steps.entries())
				if (!s.lessonId && !s.ready)
					expect(steps.slice(i).some((x) => x.lessonId && x.unitId === s.unitId)).toBe(false)
			expect(steps.at(-1)?.ready).toBe(id)
		}
	})

	test("before Kindergarten a unit's check is a short day of games", () => {
		for (const id of ["k1", "k2"]) {
			const steps = tracksOf(level(id))[0]!.steps
			const u02 = steps.filter((s) => s.unitId === `${id}-u02`)
			const checks = u02.filter((s) => !s.lessonId)
			// Pre-K 4's page spreads this one over two short game days.
			expect(checks.map((s) => s.minutes)).toEqual(id === "k2" ? [15, 15] : [15])
			expect(u02.slice(-checks.length)).toEqual(checks)
		}
	})

	test("a unit ends with its check, and its weeks run in order", () => {
		const math = tracksOf(level("g3")).find((t) => t.id === "math")!
		const m06 = math.steps.filter((s) => s.unitId === "g3-m06")
		expect(m06.at(-1)!.key).toBe("g3-m06:check")
		expect(m06[1]).toMatchObject({ key: "g3-m06-l01:2", session: 2, sessions: 2 })
		const weeks = unitWeeks(math, new Set())
		for (const [i, u] of weeks.entries())
			expect(u.from).toBeGreaterThanOrEqual(weeks[i - 1]?.from ?? 1)
	})
})

describe("Kindergarten's order", () => {
	test("goes week by week, with science and history after, which have no weeks", () => {
		const order = levelOrder(level("k3"))
		const weeks = order.map((l) => l.week)
		const dated = weeks.filter((w) => w !== undefined)
		expect(dated.length).toBeGreaterThan(150)
		expect(weeks.slice(0, dated.length)).toEqual([...dated].sort((a, b) => a - b))
	})
})

describe("the year-end check", () => {
	test("closes every level's year, once, and says what comes next", () => {
		for (const l of course.levels) {
			const ready = tracksOf(l).flatMap((t) => t.steps.filter((s) => s.ready))
			const days = (subject: string, n: number) =>
				Array.from({ length: n }, (_, i) => `${l.id}-ready-${subject}:${i + 1}`)
			expect(ready.map((s) => s.key)).toEqual(
				l.id === "k1" || l.id === "k2"
					? [`${l.id}-ready:check`]
					: l.id === "k3"
						? [...days("math", 2), ...days("english", 2), ...days("world", 2)]
						: [...days("math", 3), ...days("english", 4), ...days("world", 2)],
			)
			expect(l.readiness.length).toBeGreaterThan(0)
			// Each part comes after the last lesson and check of its own subject.
			for (const id of new Set(ready.map((s) => s.track))) {
				const steps = tracksOf(l).find((t) => t.id === id)!.steps
				const first = steps.findIndex((s) => s.ready)
				expect(steps.slice(first).every((s) => s.ready)).toBe(true)
			}
		}
		const last = (id: string) =>
			tracksOf(level(id))
				.flatMap((t) => t.steps)
				.find((s) => s.ready)!
		expect(stepName(last("g3"), undefined, undefined)).toBe(
			"Ready for Grade 4? The year-end check: math · day 1 of 3",
		)
		expect(stepName(last("g8"), undefined, undefined)).toContain("high school")
		expect(
			entryName({ day: MONDAY, key: "k2-ready:check", minutes: 40 }, new Map(), new Map()),
		).toContain("Ready for Kindergarten?")
		expect(
			entryName({ day: MONDAY, key: "g3-ready-english:2", minutes: 40 }, new Map(), new Map()),
		).toBe("Ready for Grade 4? The year-end check: English · day 2 of 4")
	})

	test("a check longer than a day's lesson takes the sittings its page gives it", () => {
		const check = (id: string) =>
			tracksOf(level(id.slice(0, 2)))
				.flatMap((t) => t.steps)
				.filter((s) => s.unitId === id && !s.lessonId && !s.ready)
				.map((s) => s.minutes)
		expect(check("g2-m02")).toEqual([20])
		expect(check("g2-m07")).toEqual([30, 30])
		expect(check("g5-s04")).toEqual([20, 20])
		expect(check("g8-m12")).toEqual([25, 25])
	})

	test("Grade 6 to 8 unit checks take two days, unless they say otherwise, and others one", () => {
		for (const [id, days] of [
			["g6", 2],
			["g7", 2],
			["g8", 2],
		] as const) {
			const steps = tracksOf(level(id)).flatMap((t) => t.steps)
			const unit = `${id}-s01`
			const checks = steps.filter((s) => s.unitId === unit && !s.lessonId && !s.ready)
			expect(checks.map((s) => s.key)).toEqual([`${unit}:check`, `${unit}:check-2`].slice(0, days))
		}
		const talking = tracksOf(level("g4"))
			.flatMap((t) => t.steps)
			.filter((s) => s.unitId === "g4-w03" && !s.lessonId && !s.ready)
		expect(talking.map((s) => s.minutes)).toEqual([30, 30, 30, 60])
	})
})

describe("the day", () => {
	const g3 = level("g3")
	const tracks = tracksOf(g3)
	const plan = (log: LogEntry[], today = MONDAY, touched?: Set<string>) =>
		planDay({ level: "g3", tracks, log, today, touched })

	test("math and English are on every school day, as a lesson or as practice", () => {
		for (let i = 0; i < 5; i++) {
			const day = plan([], `2026-09-${String(7 + i).padStart(2, "0")}`)
			for (const id of ["math", "english"])
				expect(
					day.blocks.some(
						(b) =>
							(b.kind === "step" && b.track.id === id) ||
							(b.kind === "practice" && b.practice.track === id),
					),
				).toBe(true)
		}
	})

	test("when a year's math is finished early, the practice day says so and says what next", () => {
		const math = tracks.find((t) => t.id === "math")!
		const textOf = (log: LogEntry[]) =>
			plan(log).blocks.flatMap((b) =>
				b.kind === "practice" && b.practice.track === "math" ? b.practice.text : [],
			)
		const finished = textOf(upTo(math, math.steps.length))
		expect(finished).toHaveLength(1)
		expect(finished[0]).toContain("This year's math lessons are done")
		expect(finished[0]).toContain("Each subject's grade")
		expect(textOf(upTo(math, math.steps.length - 1)).join()).not.toContain("are done")
	})

	test("ticking a thing ticks it and doesn't change the list", () => {
		const before = plan([])
		const key = before.blocks[1]!.key
		const after = plan([{ day: MONDAY, key, minutes: 30 }])
		expect(after.blocks.map((b) => b.key)).toEqual(before.blocks.map((b) => b.key))
		expect(after.blocks.filter((b) => b.done).map((b) => b.key)).toEqual([key])
	})

	test("a day off changes nothing: the next step waits", () => {
		const math = tracks.find((t) => t.id === "math")!
		const log = upTo(math, 3)
		const on = (day: string) =>
			plan(log, day).blocks.flatMap((b) =>
				b.kind === "step" && b.track.id === "math" ? b.key : [],
			)
		expect(on(MONDAY)).toEqual([math.steps[3]!.key])
		expect(on("2026-10-12")).toEqual([math.steps[3]!.key])
	})

	test("a lesson played before anything was ever ticked counts as done", () => {
		const math = tracks.find((t) => t.id === "math")!
		const first = math.steps[0]!.lessonId!
		const next = plan([], MONDAY, new Set([first])).blocks.find(
			(b) => b.kind === "step" && b.track.id === "math",
		)!
		expect(next.key.startsWith(first)).toBe(false)
	})

	test("a track starts on whatever day a family does, then keeps its own days", () => {
		const friday = "2026-09-11"
		// Four days a week, without the optional computing lessons.
		const k1 = childTracks(level("k1"), {})
		const has = (log: LogEntry[], today: string) =>
			planDay({ level: "k1", tracks: k1, log, today }).blocks.some((b) => b.kind === "step")
		expect(has([], friday)).toBe(true)
		expect(has(upTo(k1[0]!, 1), friday)).toBe(false)
		expect(has(upTo(k1[0]!, 1), "2026-09-14")).toBe(true)
	})

	test("a weekend shows Monday's list", () => {
		expect(plan([], "2026-09-12")).toMatchObject({ weekend: true, weekday: 0 })
		expect(nextSchoolDay("2026-09-11")).toBe("2026-09-14")
	})

	test("the first day of a unit says so, for the parent guide the night before", () => {
		expect(plan([]).starting).toContain("g3-m01")
	})

	test("a recurring day off and a break still leave room for every sitting, in order", () => {
		const taught = new Set<string>()
		for (const l of course.levels) {
			const tracks = childTracks(l, {})
			const lessons = new Map(l.units.flatMap((u) => u.lessons.map((m) => [m.id, m] as const)))
			const log: LogEntry[] = []
			const missing = new Set(tracks.flatMap((t) => t.steps.map((s) => s.key)))
			const off = l.id === "k3" || l.id === "k2" ? 2 : 3
			let day = "2026-09-09"
			for (let n = 0; n < YEAR_DAYS; n++) {
				if (n === 87) for (let i = 0; i < 7; i++) day = nextSchoolDay(day)
				if (new Date(day).getUTCDay() === off) day = nextSchoolDay(day)
				for (const b of planDay({ level: l.id, tracks, log, today: day }).blocks) {
					log.push({ day, key: b.key, minutes: minutesOf(b) })
					if (b.kind !== "step") continue
					expect(missing.delete(b.key)).toBe(true)
					const { lessonId, session, sessions } = b.step
					if (!lessonId) continue
					expect(lessons.get(lessonId)!.prerequisites.filter((id) => !taught.has(id))).toEqual([])
					if (session === sessions) taught.add(lessonId)
				}
				day = nextSchoolDay(day)
			}
			expect([...missing]).toEqual([])
		}
	}, 30000)

	test("the daily lists teach prerequisites first and finish every required sitting in 180 days", () => {
		const taught = new Set<string>()
		for (const l of course.levels) {
			const tracks = childTracks(l, {})
			const lessons = new Map(l.units.flatMap((u) => u.lessons.map((m) => [m.id, m] as const)))
			const log: LogEntry[] = []
			const early: string[] = []
			let day = MONDAY
			for (let i = 0; i < YEAR_DAYS; i++) {
				const { blocks } = planDay({ level: l.id, tracks, log, today: day })
				expect(blocks.filter((b) => b.kind === "step" && b.step.ready).length).toBeLessThanOrEqual(
					1,
				)
				const today = new Set<string>()
				for (const b of blocks) {
					if (b.kind !== "step") continue
					log.push({ day, key: b.key, minutes: minutesOf(b) })
					const { lessonId, unitId, session, sessions } = b.step
					const id = lessonId ?? unitId
					expect(today.has(id)).toBe(false)
					today.add(id)
					if (!lessonId) continue
					if (session === 1)
						for (const pre of lessons.get(lessonId)!.prerequisites)
							if (!taught.has(pre)) early.push(lessonId + " before " + pre)
					if (session === sessions) taught.add(lessonId)
				}
				day = nextSchoolDay(day)
			}
			expect(early).toEqual([])
			const done = doneKeys(tracks, log)
			expect(
				tracks.flatMap((t) => t.steps.filter((s) => !done.has(s.key)).map((s) => s.key)),
			).toEqual([])
		}
	}, 30000)
})

describe("where to go next in a track", () => {
	const math = tracksOf(level("g3")).find((t) => t.id === "math")!

	test("goes back for the second day of a lesson that was begun", () => {
		const done = new Set([math.steps[0]!.key, math.steps[2]!.key])
		expect(nextSteps(math, done, 1)[0]!.key).toBe(math.steps[1]!.key)
	})

	test("starts where the family chose, and keeps what came before for last", () => {
		const start = math.steps.find((s) => s.unitId === "g3-m03")!
		const order = nextSteps(math, new Set(), math.steps.length, start.lessonId)
		expect(order[0]!.key).toBe(start.key)
		expect(order).toHaveLength(math.steps.length)
		expect(order.at(-1)!.unitId).toBe("g3-m02")
	})
})

describe("the record", () => {
	test("report years cover all twelve starts, including calendar years and leap days", () => {
		expect(schoolYearOf("2028-12-31", 1)).toEqual({
			from: "2028-01-01",
			to: "2028-12-31",
			name: "2028",
		})
		expect(schoolYearOf("2028-02-29", 3)).toEqual({
			from: "2027-03-01",
			to: "2028-02-29",
			name: "2027 to 2028",
		})
		for (let month = 1; month <= 12; month++) {
			const first = "2028-" + String(month).padStart(2, "0") + "-01"
			const before = new Date(Date.UTC(2028, month - 1, 0)).toISOString().slice(0, 10)
			expect(schoolYearOf(first, month).from).toBe(first)
			expect(schoolYearOf(before, month).to).toBe(before)
		}
	})
	test("counts days and minutes by subject", () => {
		const strand = (id: string) =>
			level("g3")
				.units.flatMap((u) => u.lessons)
				.find((l) => l.id === id || l.unitId === id)?.strand
		const log: LogEntry[] = [
			{ day: "2026-09-07", key: "g3-m01-l01:1", minutes: 30 },
			{ day: "2026-09-07", key: "g3-m01:check", minutes: 30 },
			{ day: "2026-09-07", key: "read-aloud", minutes: 20 },
			{ day: "2026-09-08", key: "g3-r01-l01:1", minutes: 30 },
			{ day: "2026-09-08", key: "other:zoo", minutes: 90, title: "Zoo", subject: "science" },
			{ day: "2026-01-08", key: "move", minutes: 60 },
		]
		const year = schoolYearOf("2026-12-23")
		expect(year).toEqual({ from: "2026-07-01", to: "2027-06-30", name: "2026 to 2027" })
		const h = hoursOf(log, year.from, year.to, strand)
		expect(h.days).toBe(2)
		expect(h.minutes).toBe(200)
		expect(h.bySubject).toMatchObject({ math: 60, english: 50, science: 90, movement: 0 })
	})

	test("every level has reading aloud and moving in its week", () => {
		for (const l of course.levels) {
			const week = [0, 1, 2, 3, 4].flatMap((d) => habitsOf(l.id, d).map((x) => x.id))
			expect(week).toContain("read-aloud")
			expect(week).toContain("move")
			expect(week).toContain("make")
		}
	})
})

describe("the once-a-week parts", () => {
	const on = (level: LevelId, today: string) => {
		const found = course.levels.find((l) => l.id === level)!
		const tracks = tracksOf(found)
		const math = tracks.find((t) => t.id === "math")!
		const log = upTo(math, 4)
		return planDay({ level, tracks, log, today }).blocks.map((b) => b.key)
	}
	const THURSDAY = "2026-09-10"
	const FRIDAY = "2026-09-11"
	test("a book talk on Thursday, and the math mix first thing on Friday in place of practice", () => {
		expect(on("g3", THURSDAY)).toContain("book:g3")
		const friday = on("g3", FRIDAY)
		expect(friday[0]).toBe("mix:g3")
		expect(friday).not.toContain("practice")
		expect(friday).not.toContain("practice:math")
		expect(on("g3", "2026-09-09").join()).not.toMatch(/mix|book/)
	})
	test("Grade 1 has the book and no mix, and each comes from the grade its subject does", () => {
		expect(on("g1", THURSDAY)).toContain("book:g1")
		expect(on("g1", FRIDAY).join()).not.toMatch(/mix:|book:/)
		expect(habitsOf("g4", 4, "g4", "g5").map((h) => h.id)).toContain("mix:g5")
		expect(habitsOf("g4", 3, "g3", "g5").map((h) => h.id)).toContain("book:g3")
		expect(habitsOf("g2", 4, "g1", "g1").map((h) => h.id)).toContain("practice")
	})
	test("in Grade 1 the book talk takes the place of reading aloud, so Thursday is no longer", () => {
		const minutes = (d: number) => habitsOf("g1", d).reduce((n, h) => n + h.minutes, 0)
		expect(minutes(3)).toBe(minutes(1))
		expect(habitsOf("g1", 3).map((h) => h.id)).not.toContain("read-aloud")
		expect(habitsOf("g1", 2).map((h) => h.id)).toContain("read-aloud")
		expect(habitsOf("g2", 3).map((h) => h.id)).toContain("read-aloud")
	})
})

describe("Kindergarten's quick practice", () => {
	const k3 = level("k3")
	const tracks = childTracks(k3, {})
	const math = tracks.find((t) => t.id === "math")!
	const last = math.steps.findLastIndex((s) => s.lessonId === FACTS_BEGIN)
	const plan = (n: number, more: Partial<Parameters<typeof planDay>[0]> = {}, today = MONDAY) =>
		planDay({ level: "k3", tracks, log: upTo(math, n), today, ...more })
	const practice = (p: ReturnType<typeof plan>) =>
		p.blocks.flatMap((b) => (b.kind === "habit" && b.key === "practice" ? b.habit.minutes : []))

	test("waits for the lesson on facts within 5, then warms up every day in 3 minutes", () => {
		expect(last).toBeGreaterThan(0)
		expect(practice(plan(last))).toEqual([])
		for (let i = 0; i < 5; i++) {
			const day = plan(last + 1, {}, `2026-09-${String(7 + i).padStart(2, "0")}`)
			expect(practice(day)).toEqual([3])
			expect(day.blocks[0]!.key).toBe("practice")
		}
	})

	test("fits inside the day: the habits take as long with it as without", () => {
		const minutes = (facts: boolean) =>
			habitsOf("k3", 0, "k3", "k3", facts).reduce((n, h) => n + h.minutes, 0)
		expect(minutes(true)).toBe(minutes(false))
		expect(habitsOf("k2", 0, "k2", "k2", true).map((h) => h.id)).not.toContain("practice")
	})

	test("is there for a child who starts later in the year, or does Grade 1 math", () => {
		const start = math.steps[last + 1]!.lessonId!
		expect(practice(plan(0, { starts: { math: start } }))).toEqual([3])
		const apart = childTracks(k3, { apart: { math: level("g1") } })
		expect(practice(plan(0, { tracks: apart, math: "g1" }))).toEqual([3])
	})
})

describe("a subject from another grade", () => {
	const level = (id: string) => course.levels.find((l) => l.id === id)!
	const ids = (l: string, apart?: Parameters<typeof childTracks>[1]["apart"]) =>
		childTracks(level(l), { apart })

	test("math from Grade 5 in a Grade 4 year, with its own pace and year-end check", () => {
		const tracks = ids("g4", { math: level("g5") })
		expect(tracks.map((t) => t.name)).toEqual(["Math, Grade 5", "English", "Science and history"])
		const math = tracks[0]!
		const own = ids("g5").find((t) => t.id === "math")!
		expect(math.steps).toEqual(own.steps)
		expect(math.perWeek).toBe(own.perWeek)
		expect(tracks[1]).toEqual(ids("g4").find((t) => t.id === "english")!)
	})

	test("reading from Kindergarten in a Grade 1 year brings its phonics", () => {
		expect(ids("g1", { english: level("k3") }).map((t) => t.id)).toEqual([
			"math",
			"phonics",
			"english",
			"world",
		])
	})

	test("word work comes from the grade English does", () => {
		expect(habitsOf("k3", 0).some((x) => x.id.startsWith("words"))).toBe(false)
		expect(habitsOf("g6", 0).map((x) => x.id)).toContain("words:g6")
		expect(habitsOf("g6", 0, "g4").map((x) => x.id)).toContain("words:g4")
	})

	test("only grades that have subjects count, and the child's own is no change", () => {
		expect(subjectLevelsOf("g4", { math: "g5", english: "g4", world: "k1" })).toEqual({
			math: "g5",
		})
		// before Kindergarten a level is one plan: only math stands apart, and only from a later level
		expect(subjectLevelsOf("k2", { math: "g1", english: "g1" })).toEqual({ math: "g1" })
		expect(subjectLevelsOf("k2", { math: "k1", world: "k3" })).toEqual({})
		expect(subjectLevelsOf("g4", "nonsense")).toEqual({})
	})
})

describe("a lesson's days before Kindergarten", () => {
	const level = (id: string) => course.levels.find((l) => l.id === id)!
	test("come in order, wherever letters and math start and with math from another grade", () => {
		for (const id of ["k1", "k2"]) {
			const lessons = level(id).units.flatMap((u) => u.lessons)
			const starts = (strand: string) => [
				undefined,
				...lessons.filter((l) => l.strand === strand && l.order < 3).map((l) => l.id),
			]
			const families: Parameters<typeof childTracks>[1][] = [
				{},
				{ apart: { math: level("g1") } },
				...starts("math").map((math) => ({ strands: { math: math ?? "g1-m01-l01" } })),
				...starts("literacy").map((phonics) => (phonics ? { strands: { phonics } } : {})),
			]
			for (const family of families) {
				const [track] = childTracks(level(id), family)
				const last = new Map<string, number>()
				for (const s of track!.steps) {
					if (!s.lessonId) continue
					expect({ key: s.key, after: last.get(s.lessonId) ?? 0 }).toEqual({
						key: s.key,
						after: s.session - 1,
					})
					last.set(s.lessonId, s.session)
				}
			}
		}
	})
})
