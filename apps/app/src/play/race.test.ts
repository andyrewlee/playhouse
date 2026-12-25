/** Adding up to a number: races by turns, going for the fewest, and a child's own run. */
import { describe, expect, test } from "bun:test"
import { problemsWith, type PlaySpec } from "@playhouse/curriculum"
import { askFrom } from "../course/movinggames"
import { goalPast, ranOn, runOf } from "../engine/run"
import { amount, fewest, goodMove } from "./adding"
import { Play, type PlayEvent, type PlayOptions } from "./engine"
import { fromRound, questionsFor } from "./questions"

type Race = { start?: number; target: number; values: number[]; parts?: number }
const race = (more: Race, options: Partial<PlayOptions> = {}) =>
	new Play({
		spec: { you: "hands" },
		questions: [fromRound({ aim: "race", say: "Race!", ...more })],
		seed: 4,
		...options,
	})

/** Plays to the end, adding what `choose` says on each player's turn. */
function played(game: Play, choose: (game: Play) => string) {
	const events: PlayEvent[] = []
	const turns: number[] = []
	for (let i = 0; i < 4000 && game.phase !== "done"; i++) {
		events.push(...game.step(0.1))
		if (game.phase !== "play" || game.theirTurn || i % 5 > 0) continue
		const key = game.things.find((thing) => thing.item.label === choose(game))?.key
		if (key === undefined) continue
		turns.push(game.player)
		game.act(key)
	}
	return { events, turns, done: events.at(-1) }
}
const best = (values: readonly number[]) => (game: Play) => {
	const { got, need } = game.progress
	return String(goodMove(need - got, values) ?? values[0]!)
}

describe("a race to a number", () => {
	test("can always be won by a child who plans, whatever the game does", () => {
		for (const seed of [1, 2, 3, 4, 5, 6]) {
			const spec: PlaySpec = {
				kind: "play",
				title: "t",
				you: "hands",
				ask: { from: "race", values: [1, 2, 3], to: 21 },
				rounds: 3,
			}
			const questions = questionsFor(spec, askFrom(seed, "steady"))
			const { done } = played(new Play({ spec, questions, seed }), best([1, 2, 3]))
			expect(done).toEqual({ t: "done", firsts: 3, total: 3, races: [3, 0] })
		}
	})

	test("is lost by nobody who only waits, and nothing in it is ever a miss", () => {
		const game = race({ target: 21, values: [1, 2, 3] })
		const events = Array.from({ length: 900 }, () => game.step(0.1)).flat()
		expect(events.some(({ t }) => t === "right" || t === "theirs" || t === "wrong")).toBe(false)
		const { events: all } = played(race({ target: 21, values: [1, 2, 3] }), () => "1")
		expect(all.some(({ t }) => t === "wrong" || t === "over")).toBe(false)
		expect(all.flatMap((e) => (e.t === "round" ? [e.missed, e.counts] : []))).toEqual([null, false])
	})

	test("offers only what still fits, and lands on the number exactly", () => {
		const game = race({ target: 7, values: [1, 5] })
		const { events } = played(game, ({ things }) => things.at(-1)!.item.label)
		const raced = events.find((event) => event.t === "raced")
		expect(raced?.t === "raced" && raced.at).toBe("7")
	})

	test("goes turn by turn with a grown-up, who begins the second one", () => {
		const questions = [1, 2].map(() =>
			fromRound({ aim: "race", say: "Race!", target: 6, values: [1, 2] }),
		)
		const game = race({ target: 6, values: [1, 2] }, { questions, second: [], versus: true })
		const { turns, done } = played(game, () => "1")
		expect(turns).toEqual([0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0])
		expect(done).toEqual({ t: "done", firsts: 2, total: 2, races: [1, 1] })
	})

	test("has two kids on one side, against the game", () => {
		const game = race({ target: 12, values: [1, 2] }, { second: [] })
		const { turns, events } = played(game, () => "1")
		expect(turns.slice(0, 4)).toEqual([0, 1, 0, 1])
		expect(events.some(({ t }) => t === "theirs")).toBe(true)
	})

	test("can cross zero, and be in fractions or decimals", () => {
		const shown = (more: Race) => {
			const show = race(more).show
			return show?.t === "text" ? show.text : ""
		}
		expect(shown({ start: -12, target: 6, values: [1, 2, 3] })).toBe("−12 → 6")
		expect(shown({ start: 2, target: 18, values: [1, 2, 3], parts: 6 })).toBe("1/3 → 3")
		expect(played(race({ target: 1.5, values: [0.25, 0.5] }), () => "0.25").done?.t).toBe("done")
	})

	test("has to have a number that fits from everywhere", () => {
		const problems = (values: number[], to: number) =>
			problemsWith({ kind: "play", title: "t", you: "hands", ask: { from: "race", values, to } })
		expect(problems([1, 2, 3], 21)).toEqual([])
		expect(problems([0.1, 0.2, 0.3], 2)).toEqual([])
		expect(problems([2, 3], 20)).toHaveLength(1)
		expect(problems([5, 10], 12)).toHaveLength(1)
		expect(problems([1, 2], 500)).toHaveLength(1)
	})
})

describe("the fewest", () => {
	test("is found even where taking the biggest first is no help", () => {
		expect(fewest(14, [1, 7, 10])).toBe(2)
		expect(fewest(0.3, [0.1, 0.25, 0.05])).toBe(2)
		expect(fewest(7, [2, 4])).toBe(Infinity)
	})

	test("is said when the number is made, and taking more is no miss", () => {
		const make = (one: string) => {
			const round = {
				aim: "make",
				say: "Make 14.",
				target: 14,
				values: [1, 7],
				fewest: true,
			} as const
			const game = race(
				{ target: 2, values: [1, 2] },
				{ questions: [fromRound({ ...round, values: [1, 7] })] },
			)
			const { events, done } = played(game, ({ progress: { got, need } }) =>
				need - got >= 7 ? one : "1",
			)
			return [events.findLast(({ t }) => t === "right"), done] as const
		}
		const [smart, end] = make("7")
		expect(smart).toMatchObject({ say: "14. You used 2. Nobody can do it with fewer!" })
		expect(end).toMatchObject({ firsts: 1, total: 1 })
		const [long, slow] = make("1")
		expect(long).toMatchObject({ say: "14. You used 14. It can be done with 2." })
		expect(slow).toMatchObject({ firsts: 1, total: 1 })
	})

	test("amounts are written as a child reads them", () => {
		expect([4, 12, 16, 3].map((n) => amount(n, 8))).toEqual(["1/2", "1 1/2", "2", "3/8"])
		expect([0.1 + 0.2, -3, 0].map((n) => amount(n))).toEqual(["0.3", "−3", "0"])
	})
})

describe("a child's own run", () => {
	test("grows with each right answer, begins again after a miss, and keeps the longest", () => {
		let done: Record<string, number> = { "k1/1/2/0": 3 }
		const after = (...rights: boolean[]) => {
			for (const right of rights) done = ranOn(done, right)
			return runOf(done)
		}
		expect(after(true, true, true, true)).toEqual({ now: 4, best: 4 })
		expect(after(false)).toEqual({ now: 0, best: 4 })
		expect(after(true, true)).toEqual({ now: 2, best: 4 })
		expect(done["k1/1/2/0"]).toBe(3)
		expect([0, 5, 12, 100, 130].map(goalPast)).toEqual([5, 10, 15, 150, 150])
	})
})
