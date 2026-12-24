import { describe, expect, test } from "bun:test"
import type { Course, CourseLesson, Screen } from "@playhouse/curriculum"
import raw from "@playhouse/content/course.json"
import { dueToday, practiceAttempt, reviewState, type Attempt } from "./mastery"
import {
	lessonLetters,
	letterSeeds,
	lettersMetBefore,
	screenLetters,
	type LevelLessons,
} from "./seeds"

type L = LevelLessons["lessons"][number]

const meet = (
	id: string,
	a: string,
	b: string,
	skills: string[] = ["abc-letter-names-upper"],
): L => ({
	id,
	skills,
	interactive: {
		screens: [
			{ type: "show", say: "", show: { letter: `${a.toUpperCase()} ${a}` } },
			{ type: "choose", say: "", options: [{ letter: a }, { letter: "z" }], answer: 0 },
			{ type: "choose", say: "", options: [{ letter: "z" }, { letter: b }], answer: 1 },
			{ type: "trace", say: "", glyph: b },
		],
	},
})

const blendLesson: L = {
	id: "k2-blend",
	skills: ["ph-cvc-decode", "ph-letter-sound-concept"],
	interactive: {
		screens: [{ type: "choose", say: "", options: [{ letter: "m" }, { letter: "s" }], answer: 0 }],
	},
}

const LEVELS: LevelLessons[] = [
	{ level: "k1", lessons: [meet("k1-ms", "m", "s"), meet("k1-at", "a", "t")] },
	{
		level: "k2",
		lessons: [
			meet("k2-ms", "m", "s"),
			meet("k2-at", "a", "t"),
			meet("k2-gh", "g", "h"),
			blendLesson,
		],
	},
	{ level: "k3", lessons: [meet("k3-ms", "m", "s", [])] },
]

function tried(skill: string, day = "2026-09-01"): Attempt {
	return practiceAttempt({
		skill,
		standard: null,
		session: `s-${skill}`,
		note: "",
		now: new Date(`${day}T10:00:00`),
	})
}

describe("letters in a lesson", () => {
	test("answers, sorts, shows and traces count; distractors and modelled sounds do not", () => {
		const choose: Screen = {
			type: "choose",
			say: "",
			phoneme: "k",
			options: [{ letter: "b" }, { picture: "kite" }],
			answer: 1,
		}
		expect(screenLetters(choose)).toEqual([])
		expect(
			screenLetters({
				type: "choose",
				say: "",
				options: [{ letter: "b" }, { letter: "D" }],
				answer: 1,
			}),
		).toEqual(["d"])
		expect(screenLetters({ type: "show", say: "", show: { letter: "C K" } })).toEqual([])
		expect(screenLetters({ type: "show", say: "", show: { letter: "K k" } })).toEqual(["k"])
		expect(lessonLetters(meet("x", "m", "s"))).toEqual(["m", "s"])
	})

	test("tagged lessons need a letter skill; untagged ones need mostly letter screens", () => {
		expect(lessonLetters(blendLesson)).toEqual([])
		expect(lessonLetters(meet("k3", "m", "s", []))).toEqual(["m", "s"])
		const counting: Pick<CourseLesson, "interactive" | "skills"> = {
			interactive: {
				screens: [
					{ type: "count", say: "", picture: "apple", count: 3, options: [2, 3], answer: 3 },
					{ type: "count", say: "", picture: "apple", count: 2, options: [2, 3], answer: 2 },
					{ type: "choose", say: "", options: [{ letter: "a" }, { letter: "b" }], answer: 0 },
				],
			},
		}
		expect(lessonLetters(counting)).toEqual([])
	})
})

describe("seeding letters met in an earlier level", () => {
	test("only letters from earlier levels the child tried, plus the ones the parent lists", () => {
		expect([...lettersMetBefore(LEVELS, "k2", [tried("k1-ms")])].sort()).toEqual(["m", "s"])
		expect([...lettersMetBefore(LEVELS, "k2", [tried("k2-gh")])]).toEqual([])
		expect([...lettersMetBefore(LEVELS, "k1", [tried("k1-ms")], ["G", "h", "sh"])].sort()).toEqual([
			"g",
			"h",
		])
	})

	test("a K2 letter lesson whose letters were all met in K1 starts at developing, never secure", () => {
		const attempts = [tried("k1-ms")]
		const seeds = letterSeeds(LEVELS, "k2", attempts, { day: "2026-12-01" })
		expect(Object.keys(seeds)).toEqual(["k2-ms"])
		expect(seeds["k2-ms"]).toMatchObject({ state: "developing", day: "2026-12-01" })
		expect(seeds["k2-ms"]!.why).toBe("Your child met M and S before this level.")
		const st = reviewState(attempts, "k2-ms", "k2", seeds["k2-ms"])
		expect(st.mastery).toBe("developing")
		expect(reviewState(attempts, "k2-gh", "k2", seeds["k2-gh"]).mastery).toBe("not-started")
		const { due } = dueToday(attempts, ["k2-ms", "k2-at", "k2-gh"], "k2", "2026-12-01", 3, seeds)
		expect(due.map((d) => d.skill_id)).toEqual(["k2-ms"])
	})

	test("the seed day is the first day in the level, so the seed does not drift", () => {
		const attempts = [tried("k1-ms"), tried("k1-at"), tried("k2-gh", "2026-11-20")]
		const seeds = letterSeeds(LEVELS, "k2", attempts, { day: "2026-12-01" })
		expect(Object.keys(seeds).sort()).toEqual(["k2-at", "k2-ms"])
		expect(seeds["k2-at"]!.day).toBe("2026-11-20")
		expect(letterSeeds(LEVELS, "k3", attempts, { day: "2026-12-01" })["k3-ms"]?.state).toBe(
			"developing",
		)
		expect(letterSeeds(LEVELS, "k1", attempts, { day: "2026-12-01" })).toEqual({})
	})

	test("on the real course, K1's letters seed K2's first letter lessons", () => {
		const course = raw as unknown as Course
		const levels: LevelLessons[] = course.levels.map((l) => ({
			level: l.id,
			lessons: l.units.flatMap((u) => u.lessons),
		}))
		const k1 = levels.find((l) => l.level === "k1")!.lessons
		const seeds = letterSeeds(
			levels,
			"k2",
			k1.map((l) => tried(l.id)),
			{ day: "2026-12-01" },
		)
		for (const id of Object.keys(seeds)) expect(id.startsWith("k2-")).toBe(true)
		// Letters K1 never taught (G and H, for one) are not seeded.
		const gh = levels
			.find((l) => l.level === "k2")!
			.lessons.find((l) => lessonLetters(l).join("") === "gh")
		if (gh) expect(seeds[gh.id]).toBeUndefined()
	})
})
