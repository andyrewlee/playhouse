import { describe, expect, test } from "bun:test"
import type { CourseLesson, PlaySpec } from "@playhouse/curriculum"
import { makeRng } from "../engine/rng"
import { Play, type PlayEvent } from "./engine"
import { fewAtOnce, longestIn, placeByPlace, spelled } from "./puts"
import { biggestGroup, fromRound, inSentence, kept, type Item, type Question } from "./questions"

const thing = (label: string): Item => ({ visual: { t: "text", text: label }, label })
const sort = (counts: readonly number[]): Question => ({
	aim: "sort",
	say: "Where?",
	bins: counts.map((_, bin) => thing(`place ${bin}`)),
	items: counts.flatMap((many, bin) =>
		Array.from({ length: many }, (_, i) => ({ ...thing(`${bin}-${i}`), bin })),
	),
})

describe("what is sorted and put in order", () => {
	test("a long sort keeps something for every place", () => {
		for (let seed = 1; seed < 20; seed++) {
			const q = fewAtOnce(sort([7, 1, 1]), makeRng(seed))
			if (q.aim !== "sort") throw new Error(q.aim)
			expect(q.items).toHaveLength(6)
			expect(new Set(q.items.map(({ bin }) => bin)).size).toBe(3)
		}
	})

	test("a sort is asked again from each place with two or more, and something to leave", () => {
		expect(placeByPlace(sort([3, 2])).map(({ say }) => say)).toEqual([
			"Get every one that goes here: place 0.",
			"Get every one that goes here: place 1.",
		])
		expect(placeByPlace(sort([3, 1]))).toHaveLength(1)
	})

	test("a word is spelled in the pieces its lesson has, and not when a letter comes twice", () => {
		const lesson = (word: string, letters: string[]) =>
			({
				interactive: { screens: [{ type: "build-word", say: "", word, letters }] },
			}) as unknown as CourseLesson
		const pieces = (word: string, letters: string[]) =>
			spelled(lesson(word, letters)).map((q) =>
				q.aim === "order" ? q.items.map(({ label }) => label) : [],
			)
		expect(pieces("ship", ["sh", "i", "p", "t"])).toEqual([["sh", "i", "p"]])
		expect(pieces("egg", ["e", "g", "g"])).toEqual([])
	})

	test("there is less to read on what goes by than on what holds still", () => {
		const spec = (you: PlaySpec["you"], still = false): PlaySpec => ({
			kind: "play",
			title: "",
			you,
			ask: { from: "lesson" },
			...(still && { things: { path: "still" } }),
		})
		expect(longestIn("order", spec("hop"))).toBeLessThan(longestIn("order", spec("hands", true)))
	})

	test("long names on four boxes stand in two rows on a phone, and a finger puts a card down where it lifts", () => {
		const names = ["Interrogative", "Declarative", "Imperative", "Exclamatory"]
		const sort = fromRound({
			aim: "sort",
			say: "",
			bins: names.map((text) => ({ text })),
			items: [{ text: "Who?", bin: 2 }],
		})
		const on = (width: number, tall: number) =>
			new Play({
				spec: { you: "hands", things: { path: "still" } },
				questions: [sort],
				seed: 1,
				width,
				tall,
			})
		const rows = (game: Play) => new Set(game.bins.map((bin) => bin.y)).size
		const phone = on(585, 640)
		expect(rows(phone)).toBe(2)
		expect((phone.binWords * 640) / 1000).toBeGreaterThanOrEqual(15)
		expect(rows(on(1600, 640))).toBe(1)

		for (let i = 0; i < 40; i++) phone.step(0.05)
		const events: PlayEvent[] = []
		const hand = (x: number, y: number, tap: boolean) => ({
			hands: [{ id: "p", x, y, by: "pointer" as const, tap, speed: 0 }],
			heroes: [],
			moves: [],
		})
		const card = phone.things[0]!
		const [above, goal] = [phone.bins[0]!, phone.bins[2]!]
		events.push(...phone.step(0.05, hand(card.x, card.y, true)))
		events.push(...phone.step(0.05, hand(above.x, above.y, false)))
		events.push(...phone.step(0.05, hand(goal.x, goal.y, false)))
		expect(events).toEqual([])
		events.push(...phone.step(0.05))
		expect(events.map((event) => event.t)).toContain("right")
	})

	test("a short sum stays on one line, and a longer one breaks before its sign", () => {
		expect(kept("8 + 8")).toBe("8\u00a0+\u00a08")
		expect(kept("663 − 447")).toBe("663 −\u00a0447")
		expect(kept("Trees give shade")).toBe("Trees give shade")
	})

	test("a shape is named as it is said", () => {
		const round = fromRound({
			aim: "order",
			say: "",
			items: [{ token: "circle-red" }, { picture: "apple", dots: 3 }, { shape: "oval" }],
		})
		const [circle, , oval] = round.aim === "order" ? round.items : []
		expect(inSentence(circle!.label)).toBe("a red circle")
		expect(inSentence(oval!.label)).toBe("an oval")
		expect(inSentence("blue")).toBe("blue")
		expect(inSentence("3 apples")).toBe("3 apples")
		expect(biggestGroup(round)).toBe(3)
	})
})
