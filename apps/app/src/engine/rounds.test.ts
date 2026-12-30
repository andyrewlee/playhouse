import { describe, expect, test } from "bun:test"
import { RHYME_PAIRS, WORDS } from "@playhouse/art"
import type { LessonKind, LessonSpec } from "@playhouse/curriculum"
import { practiceLevels } from "../data"
import { buildSpec, DEFAULT_FORM } from "./freeplay"
import type { GameSpec } from "./gradegames"
import { ALL_KINDS, lessonTitle } from "./meta"
import {
	choiceCount,
	FRESH_TAP,
	generateRounds,
	roundCount,
	roundResult,
	SHOW_AFTER,
	tapChoice,
	visibleChoices,
} from "./rounds"
import type { Pace, Round } from "./types"

/** Every level's practice games (the test preload adds every level's part first). */
const levels = practiceLevels()

const PACES: Pace[] = ["gentle", "steady", "stretch"]

/** One game of every kind, with the settings a level would give it. */
const SAMPLES: LessonSpec[] = [
	{ kind: "letter-intro", letter: "A", case: "upper" },
	{ kind: "find-letter", letters: ["A", "B"], case: "upper" },
	{ kind: "count", max: 3, picture: "apple" },
	{ kind: "find-color", colors: ["red", "blue", "yellow"] },
	{ kind: "feelings", moods: ["happy", "sad"] },
	{ kind: "find-shape", shapes: ["circle", "square"] },
	{ kind: "big-small" },
	{ kind: "subitize", max: 3 },
	{ kind: "pattern", pattern: "AB" },
	{ kind: "letter-intro", letter: "s", case: "both" },
	{ kind: "letter-sound", letters: ["s", "a", "t"] },
	{ kind: "beginning-sound", letters: ["s", "a", "t", "p"] },
	{
		kind: "rhyme",
		pairs: [
			["cat", "hat"],
			["dog", "frog"],
			["bee", "tree"],
		],
	},
	{ kind: "syllables", pictures: ["cat", "apple", "banana", "butterfly"] },
	{ kind: "number-order", max: 10 },
	{ kind: "count", max: 10 },
	{ kind: "compare", max: 5 },
	{ kind: "add", within: 5 },
	{ kind: "cvc-blend", words: ["cat", "hat", "van", "bat"] },
	{ kind: "sight-word", words: ["the", "and", "see", "I"] },
	{ kind: "subtract", within: 5 },
	{ kind: "teen-numbers", numbers: [11, 12, 13, 14, 15] },
	{ kind: "count-by-tens" },
]
const fixtureSpecs = () => SAMPLES

/** The practice games made from the real course. */
function curriculumSpecs(): GameSpec[] {
	return levels.flatMap((l) =>
		l.units.flatMap((u) => u.weeks.flatMap((w) => w.games.map((g) => g.spec))),
	)
}

function check(round: Round, spec: GameSpec) {
	const ids = round.choices.map((c) => c.id)
	// exactly one correct answer
	expect(ids.filter((id) => id === round.answer).length).toBe(1)
	// all choices distinct
	expect(new Set(ids).size).toBe(ids.length)
	// something to say
	expect(round.prompt.length).toBeGreaterThan(3)
	// at least two choices, except the letter introduction
	if (!(spec.kind === "letter-intro" && round.answer === "intro"))
		expect(round.choices.length).toBeGreaterThanOrEqual(2)
}

describe("round generators", () => {
	test("the samples cover every lesson kind", () => {
		const kinds = new Set(fixtureSpecs().map((s) => s.kind))
		for (const k of ALL_KINDS) expect(kinds.has(k)).toBe(true)
	})

	for (const spec of fixtureSpecs()) {
		test(`${spec.kind}: one right answer, distinct choices`, () => {
			for (const pace of PACES) {
				for (let seed = 1; seed <= 40; seed++) {
					const rounds = generateRounds(spec, { pace, seed })
					expect(rounds.length).toBe(roundCount(pace))
					for (const r of rounds) check(r, spec)
				}
			}
		})
	}

	test("same seed gives the same rounds", () => {
		for (const spec of fixtureSpecs()) {
			const a = generateRounds(spec, { pace: "steady", seed: 7 })
			const b = generateRounds(spec, { pace: "steady", seed: 7 })
			expect(JSON.stringify(a)).toBe(JSON.stringify(b))
		}
	})

	test("stretch offers more choices than gentle where choices are open-ended", () => {
		const r = generateRounds(
			{ kind: "find-letter", letters: ["a", "b"], case: "upper" },
			{ pace: "stretch", seed: 3 },
		)
		expect(r[0]?.choices.length).toBe(choiceCount("stretch"))
	})

	test("counting answers match the number of pictures", () => {
		for (let seed = 1; seed < 30; seed++) {
			for (const r of generateRounds({ kind: "count", max: 10 }, { pace: "steady", seed })) {
				expect(r.stimulus?.t).toBe("group")
				if (r.stimulus?.t === "group") expect(r.answer).toBe(`n${r.stimulus.n}`)
			}
		}
	})

	test("add and subtract stay inside the range", () => {
		for (let seed = 1; seed < 50; seed++) {
			for (const r of generateRounds({ kind: "add", within: 5 }, { pace: "stretch", seed })) {
				expect(Number(r.answer.slice(1))).toBeLessThanOrEqual(5)
			}
			for (const r of generateRounds({ kind: "subtract", within: 10 }, { pace: "gentle", seed })) {
				expect(Number(r.answer.slice(1))).toBeGreaterThanOrEqual(1)
			}
		}
	})

	test("free play builds a playable spec for every kind", () => {
		for (const k of ALL_KINDS as LessonKind[]) {
			const spec = buildSpec(k, DEFAULT_FORM)
			expect(spec.kind).toBe(k)
			for (const r of generateRounds(spec, { pace: "steady", seed: 5 })) check(r, spec)
		}
	})

	test("odd custom input still gives sensible rounds", () => {
		const odd: LessonSpec[] = [
			{ kind: "find-letter", letters: [], case: "lower" },
			{ kind: "find-letter", letters: ["Q"], case: "upper" },
			{ kind: "letter-sound", letters: ["c", "k"] },
			{ kind: "beginning-sound", letters: ["x"] },
			{ kind: "cvc-blend", words: ["zap"] },
			{ kind: "sight-word", words: ["the"] },
			{ kind: "rhyme", pairs: [] },
			{ kind: "syllables", pictures: [] },
			{ kind: "count", max: 1 },
			{ kind: "count", max: 20 },
			{ kind: "compare", max: 2 },
			{ kind: "number-order", max: 3 },
			{ kind: "teen-numbers", numbers: [19] },
			{ kind: "feelings", moods: ["calm"] },
			{ kind: "find-color", colors: ["white"] },
			{ kind: "find-shape", shapes: ["cone"] },
			{ kind: "pattern", pattern: "ABC" },
		]
		for (const spec of odd) {
			for (const pace of PACES)
				for (const r of generateRounds(spec, { pace, seed: 11 })) check(r, spec)
		}
	})

	test("every practice game from the real course generates valid rounds", () => {
		expect(curriculumSpecs().length).toBeGreaterThan(50)
		for (const spec of curriculumSpecs()) {
			for (const pace of PACES)
				for (const r of generateRounds(spec, { pace, seed: 21 })) check(r, spec)
		}
	})
})

describe("answering a practice round", () => {
	test("right first time is correct", () => {
		const r = tapChoice(FRESH_TAP, "a", "a")
		expect(r.outcome).toBe("right")
		expect(roundResult(r.state)).toBe("correct")
	})

	test("one wrong tap asks again; the round still counts if she then finds it", () => {
		const one = tapChoice(FRESH_TAP, "a", "b")
		expect(one.outcome).toBe("again")
		expect(one.state.shown).toBe(false)
		expect(tapChoice(one.state, "a", "b").outcome).toBe("ignored")
		expect(roundResult(tapChoice(one.state, "a", "a").state)).toBe("correct")
	})

	test("after the answer is shown she must tap it herself, and it counts as not yet", () => {
		const one = tapChoice(FRESH_TAP, "a", "b").state
		const two = tapChoice(one, "a", "c")
		expect(two.outcome).toBe("show")
		expect(two.state.shown).toBe(true)
		expect(roundResult(two.state)).toBe("open")
		const done = tapChoice(two.state, "a", "a")
		expect(done.outcome).toBe("right")
		expect(roundResult(done.state)).toBe("not-yet")
		expect(tapChoice(done.state, "a", "d").outcome).toBe("ignored")
	})

	test("without the list of choices, the second wrong tap shows the answer, once", () => {
		let s = FRESH_TAP
		const outcomes: string[] = []
		for (const id of ["b", "c", "d"]) {
			const r = tapChoice(s, "a", id)
			outcomes.push(r.outcome)
			s = r.state
		}
		expect(outcomes).toEqual(["again", "show", "again"])
	})

	test(`with four choices the ladder asks again, narrows to two, then shows the answer (${SHOW_AFTER} wrong taps)`, () => {
		const choices = ["a", "b", "c", "d"]
		const one = tapChoice(FRESH_TAP, "a", "b", choices)
		expect(one.outcome).toBe("again")
		const two = tapChoice(one.state, "a", "c", choices)
		expect(two.outcome).toBe("narrow")
		expect(two.state.shown).toBe(false)
		expect(two.state.keep).toEqual(["a", "d"])
		expect(
			visibleChoices(
				two.state,
				choices.map((id) => ({ id })),
			).map((c) => c.id),
		).toEqual(["a", "d"])
		// A choice that was put away can't be tapped.
		expect(tapChoice(two.state, "a", "b", choices).outcome).toBe("ignored")
		const three = tapChoice(two.state, "a", "d", choices)
		expect(three.outcome).toBe("show")
		expect(roundResult(tapChoice(three.state, "a", "a", choices).state)).toBe("not-yet")
	})

	test("a narrowed round found on the next try still counts as correct (a smaller question, not the answer)", () => {
		const choices = ["a", "b", "c", "d"]
		let s = tapChoice(FRESH_TAP, "a", "b", choices).state
		s = tapChoice(s, "a", "c", choices).state
		expect(roundResult(tapChoice(s, "a", "a", choices).state)).toBe("correct")
	})

	test("with three choices there is nothing left to narrow to, so the second wrong tap shows the answer", () => {
		const choices = ["a", "b", "c"]
		const two = tapChoice(tapChoice(FRESH_TAP, "a", "b", choices).state, "a", "c", choices)
		expect(two.outcome).toBe("show")
	})
})

test("each built-in rhyme has one matching sound in either direction", () => {
	const families = [
		"cat hat bat rat",
		"bee tree tea key",
		"dog frog log",
		"cake snake lake rake",
		"box fox ox",
		"star car jar",
		"moon balloon spoon",
	].map((line) => line.split(" "))
	for (const pair of RHYME_PAIRS) {
		const asked = new Set<string>()
		for (const seed of [484, 7, 19, 101]) {
			for (const round of generateRounds(
				{ kind: "rhyme", pairs: [pair] },
				{ pace: "stretch", seed },
			)) {
				const cue = round.prompt.slice("What rhymes with ".length, -1)
				asked.add(cue)
				const family = families.find((group) => group.includes(cue))!
				expect(round.choices.filter((c) => family.includes(c.label)).map((c) => c.id)).toEqual([
					round.answer,
				])
			}
		}
		expect(asked).toEqual(new Set(pair.map((p) => WORDS[p].word)))
	}
})

test("two different drawings with the same spoken name never appear as separate choices", () => {
	for (const spec of [
		{ kind: "rhyme", pairs: [] },
		{ kind: "cvc-blend", words: ["dog", "cat", "sun", "pig"] },
	] as GameSpec[]) {
		for (let seed = 1; seed <= 300; seed++)
			for (const round of generateRounds(spec, { seed, pace: "stretch" })) {
				expect(new Set(round.choices.map((c) => c.label)).size).toBe(round.choices.length)
			}
	}
})

test("game titles use the same singular and plural picture names as the questions", () => {
	expect(lessonTitle({ kind: "count", max: 5, picture: "bus" })).toBe("Count to 5 buses")
	expect(lessonTitle({ kind: "count", max: 5, picture: "box" })).toBe("Count to 5 boxes")
	expect(lessonTitle({ kind: "count", max: 1, picture: "apple" })).toBe("Count to 1 apple")
})
