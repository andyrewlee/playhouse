/**
 * The answer audit: every scored screen in K1, K2 and K3 is checked so that no right answer is marked
 * wrong and no prompt teaches something false. What can be worked out from the screen (counts, sums,
 * paths, rhymes, first sounds, spellings) is an error; what needs a person is a "review" finding, and
 * each one must be listed below with the reason it is fine.
 */
import { describe, expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import {
	auditCourse,
	auditScreen,
	firstSound,
	numbersIn,
	patternPeriod,
	rhymes,
	soundCount,
	spellable,
	syllables,
} from "../src/audit"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"

const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
const issues = auditCourse(course)

/** Review findings a person has read and kept, keyed by lesson#screen and rule. */
const REVIEWED: Record<string, string> = {
	"g4-m01-l03#7 choose-target":
		"How many more pounds is 42 - 7 = 35, which is marked right; the audit added the two weights, the mistake 49 is there to catch.",
	"g6-s02-l02#4 choose-target":
		"2 H2 and 1 O2 make 2 H2O, and 2 is marked right; the audit read the 1 of 1 O2 as a target.",
	"k2-u07-l04#7 build-target":
		"One fish for each word in a four-word sentence: the target is the word count, which the child counts.",
	"k3-f01-l01#9 sort-item":
		"Letters go with the big or the small one, as the line says; the audit read the letter on the box as a first letter.",
	"k3-f01-l01#10 sort-item":
		"Letters go with the big or the small one, as the line says; the audit read the letter on the box as a first letter.",
	"k3-f01-l01#11 sort-item":
		"Letters go with the big or the small one, as the line says; the audit read the letter on the box as a first letter.",
	"k3-f09-l03#8 sort-item":
		"Kite, hive: i. Bone, cone: o. Cube, mule: u. The box is the vowel that says its name, not the first letter.",
	"k3-c01-l04#3 say-gives-answer":
		"The loop lesson reads the loop aloud (clap 4 times); counting the claps it makes is the point.",
}

const where = (i: { lesson: string; screen: number; rule: string; message: string; say: string }) =>
	`${i.lesson}#${i.screen} ${i.rule}: ${i.message} || ${i.say.slice(0, 120)}`

describe("answer audit over the built course", () => {
	test("covers every K1, K2 and K3 lesson", () => {
		const lessons = course.levels.flatMap((l) => l.units.flatMap((u) => u.lessons))
		expect(lessons.length).toBeGreaterThanOrEqual(322)
		const scored = lessons
			.flatMap((l) => l.interactive?.screens ?? [])
			.filter((s) => s.type !== "story")
		expect(scored.length).toBeGreaterThan(3000)
	})

	test("no errors", () => {
		expect(issues.filter((i) => i.severity === "error").map(where)).toEqual([])
	})

	test("every review finding has been read and kept with a reason", () => {
		const open = issues.filter(
			(i) => i.severity === "review" && !REVIEWED[`${i.lesson}#${i.screen} ${i.rule}`],
		)
		expect(open.map(where)).toEqual([])
	})

	test("the reviewed list has no stale entries", () => {
		const seen = new Set(issues.map((i) => `${i.lesson}#${i.screen} ${i.rule}`))
		expect(Object.keys(REVIEWED).filter((k) => !seen.has(k))).toEqual([])
	})
})

/** Run `mutate` on every real screen of a type that is clean now; count how many the audit catches. */
function mutations(type: Screen["type"], mutate: (s: any) => any) {
	let tried = 0
	let caught = 0
	const missed: string[] = []
	for (const level of course.levels)
		for (const unit of level.units)
			for (const lesson of unit.lessons) {
				const screens = lesson.interactive?.screens ?? []
				screens.forEach((s, i) => {
					if (s.type !== type) return
					const before = screens.slice(0, i)
					const base = auditScreen(s, before)
					if (base.some((f) => f.severity === "error")) return
					const m = mutate(structuredClone(s))
					if (!m) return
					tried++
					if (auditScreen(m, before).length > base.length) caught++
					else missed.push(`${lesson.id}#${i}`)
				})
			}
	return { tried, caught, missed }
}

const otherNumber = (s: { options: number[]; answer: number }) => {
	const n = s.options.find((o) => o !== s.answer)
	return n === undefined ? undefined : { ...s, answer: n }
}
const nextIndex = (s: { options: unknown[]; answer: number }) =>
	s.options.length < 2 ? undefined : { ...s, answer: (s.answer + 1) % s.options.length }

describe("a wrong answer key is caught on every real screen", () => {
	for (const [type, mutate] of [
		["count", otherNumber],
		["flash", otherNumber],
		["equation", otherNumber],
		["pattern", nextIndex],
		["blend", nextIndex],
	] as const) {
		test(type, () => {
			const r = mutations(type, mutate)
			expect(r.tried).toBeGreaterThan(10)
			expect(r.missed).toEqual([])
		})
	}

	test("read-word", () => {
		const r = mutations("read-word", (s) => (s.options?.length > 1 ? nextIndex(s) : undefined))
		expect(r.caught / r.tried).toBeGreaterThan(0.95)
	})

	test("choose (the ones a rule can read)", () => {
		const r = mutations("choose", nextIndex)
		expect(r.caught).toBeGreaterThan(450)
	})

	test("sort (items moved to another bin)", () => {
		const r = mutations("sort", (s) =>
			s.bins.length < 2
				? undefined
				: {
						...s,
						items: s.items.map((it: any, k: number) =>
							k === 0 ? { ...it, bin: (it.bin + 1) % s.bins.length } : it,
						),
					},
		)
		expect(r.caught).toBeGreaterThan(40)
	})
})

describe("hand-made screens", () => {
	const screen = (s: object) => s as Screen
	const rules = (s: object) => auditScreen(screen(s)).map((f) => f.rule)
	test("spelling prompts use the controls and pictures on the screen", () => {
		const tiles = { type: "build-word", word: "cat", letters: ["c", "a", "t"] }
		const say = "Spell the name of this picture."
		expect(rules({ ...tiles, say })).toContain("build-word-picture")
		expect(rules({ ...tiles, say, look: { picture: "cat" } })).toEqual([])
		expect(rules({ ...tiles, say: "Drag a letter for each sound." })).toContain("build-word-drag")
		expect(rules({ ...tiles, say: "Tap the letters in order." })).toEqual([])
	})

	test("count: the answer must match the picture count", () => {
		expect(
			rules({
				type: "count",
				say: "How many ducks?",
				picture: "duck",
				count: 4,
				options: [3, 4, 5],
				answer: 4,
			}),
		).toEqual([])
		expect(
			rules({
				type: "count",
				say: "How many ducks?",
				picture: "duck",
				count: 4,
				options: [3, 4, 5],
				answer: 5,
			}),
		).toContain("count-answer")
	})

	test("equation: the answer must make the fact true", () => {
		expect(
			rules({
				type: "equation",
				say: "3 and 2 more?",
				a: 3,
				b: 2,
				op: "+",
				options: [4, 5, 6],
				answer: 5,
			}),
		).toEqual([])
		expect(
			rules({
				type: "equation",
				say: "3 and 2 more?",
				a: 3,
				b: 2,
				op: "+",
				options: [4, 5, 6],
				answer: 6,
			}),
		).toContain("equation-answer")
	})

	test("equation: times and divided by, with exact division only", () => {
		const eq = { type: "equation" as const, a: 3, b: 4, options: [7, 12, 15] }
		expect(rules({ ...eq, say: "3 rows of 4. How many in all?", op: "×", answer: 12 })).toEqual([])
		expect(rules({ ...eq, say: "3 rows of 4?", op: "×", answer: 7 })).toContain("equation-answer")
		expect(
			rules({
				type: "equation",
				say: "Share 12 into 3 equal groups.",
				a: 12,
				b: 3,
				op: "÷",
				options: [3, 4, 5],
				answer: 4,
			}),
		).toEqual([])
		expect(
			rules({
				type: "equation",
				say: "Share 13 into 3 groups.",
				a: 13,
				b: 3,
				op: "÷",
				options: [4, 5],
				answer: 4,
			}),
		).toContain("equation-remainder")
		expect(
			rules({
				type: "equation",
				say: "Share 12 into 0 groups.",
				a: 12,
				b: 0,
				op: "÷",
				options: [0, 12],
				answer: 0,
			}),
		).toContain("equation-divide-by-zero")
		expect(rules({ ...eq, say: "3 plus 4?", op: "×", answer: 12 })).toContain("equation-op")
	})

	test("choose: rhyme and first sound", () => {
		const opts = [{ picture: "cat" }, { picture: "sun" }, { picture: "bee" }]
		expect(
			rules({ type: "choose", say: "Which one rhymes with hat?", options: opts, answer: 0 }),
		).toEqual([])
		expect(
			rules({ type: "choose", say: "Which one rhymes with hat?", options: opts, answer: 1 }),
		).toContain("choose-target")
		expect(
			rules({ type: "choose", say: "Which one starts like sock?", options: opts, answer: 2 }),
		).toContain("choose-target")
	})

	test("choose needs at least two options", () => {
		expect(
			rules({ type: "choose", say: "Tap the book.", options: [{ picture: "book" }], answer: 0 }),
		).toContain("choose-options")
	})

	test("an early hint must not give the answer", () => {
		const s = {
			type: "count",
			say: "How many ducks?",
			picture: "duck",
			count: 4,
			options: [3, 4, 5],
			answer: 4,
		}
		expect(
			rules({ ...s, hints: ["Touch each duck as you count.", "There are four ducks."] }),
		).toContain("hint-gives-answer")
		expect(
			rules({
				...s,
				hints: [
					"Touch each duck as you count.",
					"What was the last number you said?",
					"Four ducks!",
				],
			}),
		).toEqual([])
	})

	test("a listen screen needs something to hear", () => {
		expect(rules({ type: "listen", say: "Listen." })).toContain("listen-word")
		expect(rules({ type: "listen", say: "Listen.", word: "sun" })).toEqual([])
	})

	test("program: the goal must be reachable", () => {
		const grid = {
			size: 3,
			start: { row: 0, col: 0 },
			goal: { row: 2, col: 2 },
			rocks: [
				{ row: 1, col: 2 },
				{ row: 2, col: 1 },
			],
			character: "rabbit",
		}
		expect(rules({ type: "program", say: "Help the bunny.", grid })).toContain("program-path")
		expect(
			rules({ type: "program", say: "Help the bunny.", grid: { ...grid, rocks: [] } }),
		).toEqual([])
	})
})

describe("helpers", () => {
	test("numbersIn reads quantities, not names", () => {
		expect(numbersIn("Put four ducks on the boat.", { quantitiesOnly: true })).toEqual([4])
		expect(numbersIn("Fill the ten frame. Which one has more?", { quantitiesOnly: true })).toEqual(
			[],
		)
		expect(numbersIn("Show one more than 6.", { quantitiesOnly: true })).toEqual([6])
	})

	test("sounds and rhymes", () => {
		expect(rhymes("cat", "hat")).toBe(true)
		expect(rhymes("snail", "whale")).toBe(true)
		expect(rhymes("cat", "cup")).toBe(false)
		expect(firstSound("ship")).toBe(firstSound("shoe"))
		expect(firstSound("cat")).not.toBe(firstSound("sun"))
		expect(soundCount("ship")).toBe(3)
	})

	test("syllables and spelling tiles", () => {
		expect(syllables("zebra")).toBe(2)
		expect(syllables("cat")).toBe(1)
		expect(spellable("ship", ["sh", "i", "p"])).toBe(true)
		expect(spellable("ship", ["s", "i", "p"])).toBe(false)
	})

	test("pattern period", () => {
		expect(patternPeriod(["red", "blue", "red", "blue"])).toBe(2)
		expect(patternPeriod(["a", "b", "b", "a", "b", "b"])).toBe(3)
	})
})
