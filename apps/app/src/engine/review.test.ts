import { describe, expect, test } from "bun:test"
import type { Course, Screen } from "@playhouse/curriculum"
import raw from "@playhouse/content/course.json"
import { warmupGame } from "./warmup"
import { practiceAttempt, type Attempt, type Seed } from "./mastery"
import { REVIEW_GAME_SIZE, reviewGame, reviewScreen, type ReviewLesson } from "./review"
import { letterSeeds } from "./seeds"

let n = 0
function row(
	skill: string,
	day: string,
	opts: { correct?: boolean; hint?: 0 | 1 | 2 | 3 } = {},
): Attempt {
	n++
	return {
		attempt_id: `a${n}`,
		child_id: "c1",
		skill_id: skill,
		standard: null,
		timestamp: `${day}T10:00:00`,
		session_id: `s-${skill}-${day}`,
		source: "app",
		prompt_type: "recognize_choice",
		num_choices: 2,
		result: opts.correct === false ? "incorrect" : "correct",
		hint_level: opts.hint ?? 0,
		scored_by: "app_auto",
		box_before: null,
		box_after: null,
		context: { before_nap_or_bed: false, child_state: null },
		note: "",
		evidence_ref: null,
	}
}

const choose = (say: string): Screen => ({
	type: "choose",
	say,
	options: [{ picture: "cat" }, { picture: "dog" }],
	answer: 0,
})

function lesson(
	id: string,
	screens: Screen[] = [
		{ type: "show", say: `meet ${id}`, show: { picture: "sun" } },
		choose(`${id} a`),
		choose(`${id} b`),
		choose(`${id} c`),
	],
): ReviewLesson {
	return { id, title: `Lesson ${id}`, standards: [], interactive: { screens } }
}

const LESSONS: ReviewLesson[] = ["l1", "l2", "l3", "l4", "l5", "l6", "l7", "l8", "l9", "l10"].map(
	(id) => lesson(id),
)
const TODAY = "2026-12-07"

describe("review screens", () => {
	test("only scored screens, and none about the child's own name", () => {
		expect(reviewScreen(choose("Tap the cat"))).toBe(true)
		expect(reviewScreen({ type: "show", say: "", show: { picture: "cat" } })).toBe(false)
		expect(reviewScreen({ type: "trace", say: "", glyph: "a" })).toBe(false)
		expect(reviewScreen({ type: "read-word", say: "", word: "cat" })).toBe(false)
		expect(reviewScreen(choose("Tap the letter that starts your name."))).toBe(false)
		expect(
			reviewScreen({
				type: "choose",
				say: "Find it",
				options: [{ picture: "letter-first-initial" }, { picture: "decoy-letter" }],
				answer: 0,
			}),
		).toBe(false)
	})
})

describe("the review game", () => {
	// Five skills met on different days; with K2 boxes most are due today.
	const history = [
		row("l1", "2026-12-01"),
		row("l1", "2026-12-02"),
		row("l1", "2026-12-03"),
		row("l2", "2026-12-03"),
		row("l3", "2026-12-04", { correct: false }),
		row("l4", "2026-12-05"),
		row("l5", "2026-12-06"),
	]

	test("mixes due review with one or two new items, 5 to 8 in all, by level", () => {
		for (const level of ["k1", "k2", "k3"] as const) {
			const g = reviewGame(history, LESSONS, { level, day: TODAY })
			expect(g.items.length).toBe(REVIEW_GAME_SIZE[level])
			expect(g.items.length).toBeGreaterThanOrEqual(5)
			expect(g.items.length).toBeLessThanOrEqual(8)
			const fresh = g.items.filter((i) => i.why === "new")
			expect(fresh.length).toBeGreaterThanOrEqual(1)
			expect(fresh.length).toBeLessThanOrEqual(2)
			// New items are the first lessons in teaching order she has not met.
			expect(g.fresh).toEqual(["l6", "l7"].slice(0, fresh.length))
			for (const it of g.items) expect(reviewScreen(it.screen)).toBe(true)
			// `due` lists the due skills that made it into the game, all of them review items.
			expect(g.due.length).toBeGreaterThan(0)
			for (const id of g.due) expect(g.review).toContain(id)
		}
	})

	test("due skills come first; the most overdue and lowest box get the places", () => {
		const g = reviewGame(history, LESSONS, { level: "k1", day: TODAY, fresh: 1 })
		// K1: 5 items, 1 new, 4 review places for 5 due skills. Overdue: l2 3 days, l3 2, l4 and l1
		// 1 (l4 in a lower box), l5 due today.
		expect(new Set(g.review)).toEqual(new Set(["l2", "l3", "l4", "l1"]))
		expect(g.postponed).toEqual(["l5"])
		const tight = reviewGame(history, LESSONS, { level: "k1", day: TODAY, size: 5, fresh: 2 })
		expect(new Set(tight.review)).toEqual(new Set(["l2", "l3", "l4"]))
		expect(tight.postponed).toEqual(["l1", "l5"])
	})

	test("starts with the best-known item, new items after it, ends on a well-known one", () => {
		const g = reviewGame(history, LESSONS, { level: "k3", day: TODAY })
		const reviewBoxes = g.items.filter((i) => i.why === "review").map((i) => i.box)
		const top = Math.max(...reviewBoxes)
		expect(g.items[0]!.why).toBe("review")
		expect(g.items[0]!.box).toBe(top)
		expect(g.items[1]!.why).toBe("new")
		expect(g.items.at(-1)!.why).toBe("review")
		// A new item comes with the lesson's own introduction screen.
		const fresh = g.items.find((i) => i.why === "new")!
		expect(fresh.box).toBe(0)
		expect(fresh.intro?.type).toBe("show")
		// No skill twice in a row.
		for (let i = 1; i < g.items.length; i++)
			expect(
				g.items[i]!.skill_id === g.items[i - 1]!.skill_id &&
					g.items[i]!.screenIndex === g.items[i - 1]!.screenIndex,
			).toBe(false)
	})

	test("the same day gives the same game; nothing played today is reviewed again", () => {
		const a = reviewGame(history, LESSONS, { level: "k2", day: TODAY })
		const b = reviewGame(history, LESSONS, { level: "k2", day: TODAY })
		expect(a).toEqual(b)
		const playedToday = [...history, row("l2", TODAY)]
		const g = reviewGame(playedToday, LESSONS, { level: "k2", day: TODAY })
		expect(g.review).not.toContain("l2")
	})

	test("with few due skills, review fills from soon-due skills, then a second screen", () => {
		const g = reviewGame([row("l1", "2026-12-06")], LESSONS, { level: "k2", day: TODAY })
		// One met skill (due today) with three screens: it can give two items at most.
		expect(g.items.filter((i) => i.skill_id === "l1")).toHaveLength(2)
		expect(new Set(g.items.filter((i) => i.skill_id === "l1").map((i) => i.screenIndex)).size).toBe(
			2,
		)
		expect(g.items.filter((i) => i.why === "new")).toHaveLength(2)
		// A brand-new child gets just the new items: the game is never padded.
		expect(reviewGame([], LESSONS, { level: "k2", day: TODAY }).items).toHaveLength(2)
	})

	test("seeded skills are review, not new; tracing alone does not make a skill due", () => {
		const seeds: Record<string, Seed> = {
			l1: { state: "developing", day: "2026-12-07", why: "met before" },
		}
		const g = reviewGame([], LESSONS, { level: "k2", day: TODAY, seeds })
		expect(g.review).toContain("l1")
		expect(g.fresh).not.toContain("l1")
		const traced = practiceAttempt({
			skill: "l2",
			standard: null,
			session: "t",
			note: "trace",
			now: new Date("2026-12-01T10:00:00"),
		})
		const h = reviewGame([traced], LESSONS, { level: "k2", day: TODAY })
		expect(h.review).not.toContain("l2")
		expect(h.fresh).not.toContain("l2")
	})

	test("due skills with nothing to play are left for the parent to check off screen", () => {
		const story = lesson("story", [{ type: "story", say: "", pages: [{ say: "Once" }] }])
		const g = reviewGame([row("story", "2026-12-05")], [story, ...LESSONS], {
			level: "k2",
			day: TODAY,
		})
		expect(g.offscreen).toEqual(["story"])
		expect(g.items.some((i) => i.skill_id === "story")).toBe(false)
	})

	test("works on the real course with seeds from an earlier level", () => {
		const course = raw as unknown as Course
		const levels = course.levels.map((l) => ({
			level: l.id,
			lessons: l.units.flatMap((u) => u.lessons),
		}))
		const k1 = levels.find((l) => l.level === "k1")!.lessons
		const k2 = levels.find((l) => l.level === "k2")!.lessons
		const attempts = k1.map((l) => row(l.id, "2026-09-01"))
		const seeds = letterSeeds(levels, "k2", attempts, { day: TODAY })
		const g = reviewGame(attempts, k2, { level: "k2", day: TODAY, seeds })
		expect(g.items.length).toBeGreaterThanOrEqual(3)
		for (const id of g.review) expect(seeds[id]).toBeDefined()
		expect(g.fresh.length).toBe(2)
	})
})

test("a listening question keeps the sounds in both warm-up and spaced review", () => {
	const listening = lesson("listen", [
		{ type: "listen", say: "Quack! Quack!" },
		choose("Tap the picture you heard."),
	])
	const due = reviewGame([row("listen", "2026-12-01")], [listening], { level: "k1", day: TODAY })
	expect(due.items.length).toBeGreaterThan(0)
	for (const item of [...warmupGame([listening]), ...due.items]) {
		expect(item.screen.say).toBe("Quack! Quack! Tap the picture you heard.")
		expect(item.screenIndex).toBe(1)
	}
	expect(listening.interactive!.screens[1]!.say).toBe("Tap the picture you heard.")
})
test("isolated questions cannot require a missing cue, passage or graph", () => {
	const dependent = lesson("story", [
		choose("Tap the picture you heard."),
		choose(
			"Read the page from The Hound of the Baskervilles. Which of Holmes's claims has the strongest evidence?",
		),
		choose(
			"Theo wanted to say hi to Rosa, but his words felt stuck. How did he respond to that challenge?",
		),
		choose("Using the same graph, what is the temperature at 120 minutes?"),
	])
	expect(warmupGame([dependent])).toEqual([])
	expect(reviewGame([], [dependent], { level: "g8", day: TODAY }).items).toEqual([])
})

test("reading warm-ups and due reviews carry the evidence without changing the full lesson", () => {
	const course = raw as unknown as Course
	for (const [level, evidence] of [
		["g3", "We have special tape for this."],
		["g4", "a key to the lighthouse"],
		["g5", "It hasn't made a sound in twenty years."],
	] as const) {
		const unit = course.levels
			.find((l) => l.id === level)!
			.units.find((u) => u.id === level + "-r01")!
		const first = unit.lessons[0]!
		const warmup = warmupGame(unit.lessons).find((item) => item.lessonId === first.id)!
		expect(warmup.screen.say).toContain(evidence)
		const due = reviewGame([row(first.id, "2026-12-06")], [first], { level, day: TODAY })
		expect(due.items.length).toBeGreaterThan(0)
		for (const item of due.items) {
			expect(item.screen.say).toContain(evidence)
			expect(item.screenIndex).toBe(warmup.screenIndex)
			expect(first.interactive!.screens[item.screenIndex]!.say).not.toContain(evidence)
		}
	}
})

test("reading units keep a warm-up without falling back to passage-only sorting or ordering", () => {
	const course = raw as unknown as Course
	const types = new Set<string>()
	for (const unit of course.levels.flatMap((l) => l.units)) {
		if (!/^g[1-8]-r/.test(unit.id)) continue
		expect(warmupGame(unit.lessons).length).toBeGreaterThanOrEqual(3)
		for (const lesson of unit.lessons) {
			const screens = lesson.interactive?.screens ?? []
			const dependent = screens.filter((s) => s.standalone === false)
			for (const s of dependent) types.add(s.type)
			expect(warmupGame([{ ...lesson, interactive: { screens: dependent } }])).toEqual([])
			for (const s of screens)
				if (typeof s.standalone === "string") {
					expect(warmupGame([lesson]).length).toBeGreaterThan(0)
				}
		}
	}
	expect([...types].sort()).toEqual(["choose", "order", "sort"])
})

test("a teaching card cannot give away a warm-up or review answer", () => {
	const prompt = {
		...choose("Which animal has two claps?"),
		parentCard: "Ask how they knew tiger has two.",
	}
	const animal = lesson("claps", [prompt])
	const warm = warmupGame([animal])
	const due = reviewGame([row("claps", "2026-12-06")], [animal], { level: "k1", day: TODAY })
	expect(warm.length).toBeGreaterThan(0)
	expect(due.items.length).toBeGreaterThan(0)
	for (const item of [...warm, ...due.items]) expect(item.screen.parentCard).toBeUndefined()
	expect(prompt.parentCard).toContain("tiger")
})
