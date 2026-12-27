/** What becomes of a question that was missed: it is asked again in the game, and its lesson comes back in Review. */
import { describe, expect, test } from "bun:test"
import type { PlayRound, Screen, You } from "@playhouse/curriculum"
import { practiceAttempt, reviewState, type Attempt } from "../engine/mastery"
import { reviewGame, type ReviewLesson } from "../engine/review"
import { reviewedOn } from "../parent/review"
import { touchedSet } from "../parent/plan"
import { Play, type PlayEvent } from "./engine"
import { fromRound, questionsFor } from "./questions"
import { askFrom } from "../course/movinggames"
import { missedRow } from "../islands/play/PlayPage"

const pick = (say: string): PlayRound => ({
	aim: "pick",
	say,
	choices: [{ text: "no" }, { text: "yes" }, { text: "never" }],
	answer: 1,
})
const start = (you: You, rounds: readonly PlayRound[]) =>
	new Play({ spec: { you }, questions: rounds.map(fromRound), seed: 5 })

/** Plays by pressing: `wrongs` says how many wrong answers to give first, each time something is asked. */
function press(game: Play, wrongs: (say: string, again: boolean) => number) {
	const events: PlayEvent[] = []
	const asked: string[] = []
	let left = 0
	for (let i = 0; i < 3000 && game.phase !== "done"; i++) {
		for (const event of game.step(1 / 10)) {
			events.push(event)
			if (event.t === "asked" && event.say !== "") {
				asked.push(event.say)
				left = wrongs(game.question!.say, game.again)
			}
		}
		if (game.phase !== "play" || game.time % 0.5 > 0.1) continue
		if (game.bins.length > 0) {
			const thing = game.things[0]!
			game.act(thing.key)
			const right = game.binOf(thing.key)
			game.act(`bin:${left > 0 ? (right + 1) % game.bins.length : right}`)
			left--
			continue
		}
		const all = game.you === "body" ? game.options : game.things
		const get = all.find((each) => game.isRight(each.key) === left <= 0)
		if (get === undefined) continue
		left--
		game.act(get.key)
	}
	const rounds = events.flatMap((event) => (event.t === "round" ? [event] : []))
	return { asked, rounds, done: events.at(-1) }
}

describe("a missed question", () => {
	test("a borrowed prompt and its retry both send practice to the earlier lesson", () => {
		const context = askFrom(5, "steady")
		const host = context.lesson("g2-r01-l03")!
		const source = context.lesson("g2-r01-l01")!
		const spec = {
			kind: "play",
			title: "Reading",
			you: "hands",
			ask: { from: "lesson", lesson: host.id },
		} as const
		const question = questionsFor(spec, context).find(
			(q) => q.say === "Which question asks for a reason?",
		)!
		const game = new Play({ spec, questions: [question], seed: 5 })
		const { rounds } = press(game, () => 1)
		expect(rounds).toHaveLength(2)
		for (const round of rounds) {
			const row = missedRow(host, { game: spec.title, seed: 5, missed: round.missed! })
			expect(row.skill_id).toBe(source.id)
			expect(row.standard).toBe(source.standards[0] ?? null)
			expect(row.asked).toBe(question.say)
		}
	})

	test("comes back once, after two others, and doesn't change the count", () => {
		const game = start("hands", ["A?", "B?", "C?", "D?"].map(pick))
		const { asked, rounds, done } = press(game, (say, again) => (say === "A?" && !again ? 1 : 0))
		expect(asked).toEqual(["A?", "B?", "C?", "Here's this one again. A?", "D?"])
		expect(done).toEqual({ t: "done", firsts: 3, total: 4 })
		expect(rounds.map((round) => round.missed?.again)).toEqual([
			false,
			undefined,
			undefined,
			undefined,
			undefined,
		])
	})

	test("comes back at the end when it was one of the last, and never a third time", () => {
		const game = start("hands", ["A?", "B?"].map(pick))
		const { asked, rounds } = press(game, (say) => (say === "B?" ? 3 : 0))
		expect(asked).toEqual(["A?", "B?", "Here's this one again. B?"])
		expect(rounds.at(-1)).toMatchObject({
			first: false,
			missed: { asked: "B?", again: true, shown: true },
		})
	})

	test("has its choices in other places, so the same move isn't the answer", () => {
		const moves = new Map<boolean, string>()
		const game = start("body", ["A?", "B?"].map(pick))
		for (let i = 0; i < 400 && game.phase !== "done"; i++) {
			game.step(1 / 10)
			const right = game.options.find((option) => option.right)
			if (game.phase !== "play" || right === undefined || game.question!.say !== "A?") {
				if (game.phase === "play" && right) game.act(right.key)
				continue
			}
			if (!moves.has(game.again)) {
				moves.set(game.again, right.move)
				if (!game.again) game.act(game.options.find((option) => !option.right)!.key)
			} else game.act(right.key)
		}
		expect(moves.size).toBe(2)
		expect(moves.get(true)).not.toBe(moves.get(false)!)
	})

	test("asks again only for the things that went wrong, when there were several", () => {
		const sort: PlayRound = {
			aim: "sort",
			say: "Land or sea?",
			bins: [{ text: "land" }, { text: "sea" }],
			items: ["dog", "cat", "fish", "crab"].map((text, i) => ({ text, bin: i < 2 ? 0 : 1 })),
		}
		for (const you of ["hands", "body"] as const) {
			const game = start(you, [sort])
			let need = 0
			const { rounds } = press(game, (_, again) => {
				if (again) need = game.progress.need
				return again ? 0 : 1
			})
			expect([you, need]).toEqual([you, 1])
			expect(rounds[0]!.missed!.chose).toHaveLength(1)
			expect(rounds[0]!.missed!.chose[0]).toMatch(/^(dog|cat): sea$|^(fish|crab): land$/)
		}
	})
})

test("the next in order isn't always the same move", () => {
	const order: PlayRound = {
		aim: "order",
		say: "Smallest first.",
		items: [1, 2, 3, 4, 5, 6, 7, 8].map((numeral) => ({ numeral })),
	}
	const game = start("body", [order])
	const moves = new Set<string>()
	for (let i = 0; i < 400 && game.phase !== "done"; i++) {
		game.step(1 / 10)
		const right = game.options.find((option) => option.right)
		if (game.phase !== "play" || right === undefined) continue
		moves.add(right.move)
		game.act(right.key)
	}
	expect(moves.size).toBeGreaterThan(1)
})

describe("the lesson of a missed question", () => {
	const screen = (say: string): Screen => ({
		type: "choose",
		say,
		options: [{ picture: "cat" }, { picture: "dog" }],
		answer: 0,
	})
	const lesson = (id: string): ReviewLesson => ({
		id,
		title: id,
		standards: [],
		interactive: { screens: ["a", "b", "c", "d"].map((n) => screen(`${id} ${n}`)) },
	})
	const LESSONS = ["l1", "l2", "l3"].map(lesson)
	const at = (day: string) => new Date(`${day}T15:00:00`)
	/** Three good sittings: the box is 3, and the next review is days away. */
	const sat = ["2026-12-01", "2026-12-02", "2026-12-03"].map((day): Attempt => {
		const row = practiceAttempt({
			skill: "l1",
			standard: null,
			session: day,
			note: "",
			now: new Date(`${day}T10:00:00`),
		})
		delete row.practice
		return { ...row, result: "correct" }
	})
	const missed = (skill: string, day: string, asked = `${skill} c`): Attempt => ({
		...practiceAttempt({ skill, standard: null, session: "g", note: "review: x", now: at(day) }),
		result: "correct",
		asked,
		chose: ["dog"],
	})

	test("is due the next day, with that question first, and keeps its box and its mastery", () => {
		const before = reviewState(sat, "l1", "k3")
		expect(before.due > "2026-12-05").toBe(true)
		const all = [...sat, missed("l1", "2026-12-04")]
		expect(reviewState(all, "l1", "k3")).toEqual({
			...before,
			due: "2026-12-05",
			missed: "2026-12-04",
		})
		for (const seed of [1, 2, 3, 4]) {
			const game = reviewGame(all, LESSONS, { level: "k3", day: "2026-12-05", seed })
			expect(game.due).toEqual(["l1"])
			expect(game.items.some((item) => item.screen.say === "l1 c")).toBe(true)
		}
	})

	test("goes back to its own days once it has been reviewed", () => {
		const all = [...sat, missed("l1", "2026-12-04")]
		const reviewed: Attempt = { ...sat[0]!, session_id: "r", timestamp: "2026-12-05T10:00:00" }
		expect(reviewState([...all, reviewed], "l1", "k3")).toEqual(
			reviewState([...sat, reviewed], "l1", "k3"),
		)
	})

	test("isn't due, met or done when only its game was played", () => {
		const all = [missed("l1", "2026-12-04")]
		expect(reviewState(all, "l1", "k3").due).toBe("")
		const game = reviewGame(all, LESSONS, { level: "k3", day: "2026-12-05" })
		expect(game.due).toEqual([])
		expect(game.fresh).toContain("l1")
		expect(touchedSet(all, {}).size).toBe(0)
		expect(reviewedOn(all, {}, "2026-12-04")).toBe(false)
	})
})
