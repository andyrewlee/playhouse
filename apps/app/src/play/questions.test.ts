/** The questions behind the moving games: from every lesson of the course, and from the number makers. */
import { describe, expect, test } from "bun:test"
import {
	followsRule,
	GAME_KINDS,
	LEVEL_IDS,
	PLAY_BLOCKS,
	PLAY_STYLES,
	PlaySpecSchema,
	problemsWith,
	type Ask,
	type PlayRound,
	type PlaySpec,
} from "@playhouse/curriculum"
import { Schema } from "effect"
import { COURSE } from "../course/data"
import { askFrom, movingGames } from "../course/movinggames"
import { LONGEST, questionsFor, type Question } from "./questions"

const spec = (ask: Ask, more: Partial<PlaySpec> = {}): PlaySpec => ({
	kind: "play",
	title: "Test",
	you: "hands",
	ask,
	...more,
})
const asked = (ask: Ask, seed = 5) => questionsFor(spec(ask), askFrom(seed, "steady"))

const labels = (question: Question): readonly string[] =>
	question.aim === "pick"
		? question.choices.map((choice) => choice.label)
		: question.aim === "every"
			? [...question.fits, ...question.others].map((item) => item.label)
			: question.aim === "order" || question.aim === "sort"
				? question.items.map((item) => item.label)
				: []

describe("a lesson's own questions", () => {
	test("most lessons at every level have some, and each can be answered and read", () => {
		const lessons = [...COURSE.lessons.values()]
		const share = new Map<string, { with: number; all: number }>()
		for (const lesson of lessons) {
			const questions = asked({ from: "lesson", lesson: lesson.id })
			const at = share.get(lesson.level) ?? { with: 0, all: 0 }
			share.set(lesson.level, { with: at.with + (questions.length > 0 ? 1 : 0), all: at.all + 1 })
			for (const question of questions) {
				expect(question.say.length).toBeGreaterThan(0)
				for (const label of labels(question)) expect(label.length).toBeLessThanOrEqual(LONGEST)
				if (question.aim === "pick") {
					expect(question.choices[question.answer]).toBeDefined()
					expect(new Set(labels(question)).size).toBe(question.choices.length)
				}
			}
		}
		console.log([...share].map(([level, n]) => `${level} ${n.with}/${n.all}`).join(", "))
		for (const level of LEVEL_IDS) {
			const at = share.get(level)!
			expect(at.with / at.all).toBeGreaterThan(0.5)
		}
	})
})

describe("made questions", () => {
	test("facts are right, and stay in their table", () => {
		for (const op of ["+", "-", "×", "÷"] as const)
			for (const table of [undefined, 6])
				for (const question of asked({
					from: "facts",
					op,
					upTo: 12,
					...(table ? { table } : {}),
				})) {
					if (question.aim !== "pick" || question.show?.t !== "text") throw new Error("no fact")
					const [a, , b] = question.show.text.split(" ")
					const [x, y] = [Number(a), Number(b)]
					const right = { "+": x + y, "-": x - y, "×": x * y, "÷": x / y }[op]
					expect(question.choices[question.answer]!.label).toBe(String(right))
					if (table !== undefined) expect([x, y]).toContain(6)
				}
	})

	test("number rules sort every number the right way", () => {
		const [question] = asked({ from: "numbers", rule: "multiples-of", of: 6, min: 1, max: 60 })
		if (question?.aim !== "every") throw new Error("not every")
		expect(question.fits.every((item) => Number(item.label) % 6 === 0)).toBe(true)
		expect(question.others.some((item) => Number(item.label) % 6 === 0)).toBe(false)
		expect([2, 3, 5, 7, 11, 1, 9].map((n) => followsRule("prime", n))).toEqual([
			true,
			true,
			true,
			true,
			true,
			false,
			false,
		])
	})

	test("every practice game kind can be played moving", () => {
		for (const { example } of Object.values(GAME_KINDS)) {
			if (example.kind === "letter-intro") continue
			expect([example.kind, asked({ from: "skill", skill: example }).length]).toEqual([
				example.kind,
				5,
			])
		}
	})
})

describe("what an agent is told", () => {
	const decode = Schema.decodeUnknownSync(PlaySpecSchema)
	test("every style and every example in the blocks is a game that works", () => {
		for (const style of PLAY_STYLES)
			expect(problemsWith(decode({ ...style.spec, ask: { from: "lesson" } }) as PlaySpec)).toEqual(
				[],
			)
		const rounds = Object.entries(PLAY_BLOCKS.aims).map(([aim, round]) => ({ aim, ...round }))
		const made = decode({ kind: "play", title: "All", you: "body", ask: { from: "mine", rounds } })
		expect(problemsWith(made as PlaySpec)).toEqual([])
		for (const words of Object.values(PLAY_BLOCKS.ask)) {
			const example = /\{"from".*\}/.exec(words)?.[0]
			if (example)
				decode({ kind: "play", title: "x", you: "hands", ask: JSON.parse(example.split(". ")[0]!) })
		}
	})

	test("a mix that can't work says why", () => {
		const mine = (round: PlayRound, more: Partial<PlaySpec> = {}) =>
			problemsWith(spec({ from: "mine", rounds: [round] }, more)).join()
		expect(mine({ aim: "make", say: "Make 7.", target: 7, values: [2, 4] })).toContain(
			"adds up to 7",
		)
		expect(
			mine({ aim: "pick", say: "?", choices: [{ text: "a" }, { text: "b" }], answer: 2 }),
		).toContain("the first is 0")
		expect(problemsWith(spec({ from: "lesson" }, { you: "slide", do: "slice" })).join()).toContain(
			"do can be touch",
		)
		expect(
			problemsWith(spec({ from: "numbers", rule: "multiples-of", min: 1, max: 9 })).join(),
		).toContain('needs "of"')
	})

	test("a lesson's own games come before the ready ones", () => {
		const lesson = {
			...[...COURSE.lessons.values()][0]!,
			games: [spec({ from: "facts", op: "+", upTo: 9 }, { title: "Mine" })],
		}
		const games = movingGames(lesson)
		expect(games[0]).toMatchObject({ id: "own-0", own: true, spec: { title: "Mine" } })
		expect(games).toHaveLength(PLAY_STYLES.length + 1)
		// with nothing of the lesson's to ask, only the family's own are offered
		const { interactive: _screens, ...rest } = lesson
		const bare = { ...rest, id: "none", standards: [], title: "", objective: "", vocabulary: [] }
		expect(movingGames(bare).map((game) => game.id)).toEqual(["own-0"])
	})
})
