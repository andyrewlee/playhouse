/** Two players who take turns: whose question it is, who may answer it, and the score they share. */
import { describe, expect, test } from "bun:test"
import { AIMS, YOU, type Aim, type PlayRound, type PlaySpec } from "@playhouse/curriculum"
import { courseLesson } from "../course/data"
import { lessonFor, pairOf, settingsOf } from "../islands/play/partner"
import { Bodies, type Pose } from "./bodies"
import { Play, type PlayEvent } from "./engine"
import { fromRound } from "./questions"

const pick = (say: string): PlayRound => ({
	aim: "pick",
	say,
	choices: [{ text: "no" }, { text: "yes" }, { text: "never" }],
	answer: 1,
})
const game = (first: readonly string[], second: readonly string[]) =>
	new Play({
		spec: { you: "hands" },
		questions: first.map((say) => fromRound(pick(say))),
		second: second.map((say) => fromRound(pick(say))),
		seed: 5,
	})

/** Presses what is right, after one wrong answer to each question in `miss`. */
function press(play: Play, miss: readonly string[] = []) {
	const events: PlayEvent[] = []
	const asked: string[] = []
	const stars: number[] = []
	let wrong = false
	for (let i = 0; i < 6000 && play.phase !== "done"; i++) {
		for (const event of play.step(1 / 10)) {
			events.push(event)
			if (event.t === "asked" && event.say !== "") {
				asked.push(`${event.player} ${event.say}`)
				stars.push(play.stars)
				wrong = miss.includes(event.say)
			}
		}
		if (play.phase !== "play" || i % 5 > 0) continue
		if (play.placing) {
			play.act(play.nextNudge)
			continue
		}
		const all = play.you === "body" ? play.options : play.things
		if (play.bins.length > 0) {
			const thing = play.things[0]!
			play.act(thing.key)
			play.act(`bin:${play.binOf(thing.key)}`)
			continue
		}
		const get = all.find(
			(each) => ("right" in each ? each.right : play.isRight(each.key)) !== wrong,
		)
		wrong = false
		if (get) play.act(get.key)
	}
	return { asked, stars, done: events.at(-1), events }
}

describe("taking turns", () => {
	test("each is asked their own questions, one after the other, for one score", () => {
		const { asked, stars, done } = press(game(["a1?", "a2?"], ["b1?", "b2?"]))
		expect(asked).toEqual(["0 a1?", "1 b1?", "0 a2?", "1 b2?"])
		expect(stars).toEqual([0, 1, 2, 3])
		expect(done).toEqual({ t: "done", firsts: 4, total: 4 })
	})

	test("a missed question comes back to the one who missed it, and still earns its star", () => {
		const play = game(["a1?", "a2?", "a3?"], ["b1?", "b2?", "b3?"])
		const { asked, done, events } = press(play, ["b1?"])
		expect(asked).toEqual([
			"0 a1?",
			"1 b1?",
			"0 a2?",
			"1 b2?",
			"0 a3?",
			"1 Here's this one again. b1?",
			"1 b3?",
		])
		expect(play.stars).toBe(6)
		expect(done).toEqual({ t: "done", firsts: 5, total: 6 })
		const missed = events.flatMap((e) =>
			e.t === "round" && e.missed ? [[e.player, e.missed.asked]] : [],
		)
		expect(missed).toEqual([[1, "b1?"]])
	})

	test("whoever has more questions plays on, and the game still ends", () => {
		expect(press(game(["a1?"], ["b1?", "b2?", "b3?"])).asked).toEqual([
			"0 a1?",
			"1 b1?",
			"1 b2?",
			"1 b3?",
		])
		expect(press(game([], ["b1?"])).asked).toEqual(["1 b1?"])
		expect(game([], []).phase).toBe("done")
	})

	test("works with every way to move and everything that can be asked", () => {
		const ROUNDS: Readonly<Record<Aim, PlayRound>> = {
			pick: pick("?"),
			every: { aim: "every", say: "?", fits: [{ numeral: 2 }], others: [{ numeral: 3 }] },
			order: { aim: "order", say: "?", items: [1, 2, 3].map((numeral) => ({ numeral })) },
			sort: {
				aim: "sort",
				say: "?",
				bins: [{ text: "a" }, { text: "b" }],
				items: [{ text: "x", bin: 0 }],
			},
			make: { aim: "make", say: "?", target: 5, values: [2, 3] },
			do: { aim: "do", say: "?", times: 3 },
			race: { aim: "race", say: "?", target: 7, values: [1, 2] },
			place: { aim: "place", say: "?", on: "line", x: { min: 0, max: 5 }, at: [[3]] },
			weigh: { aim: "weigh", say: "?", target: 7, values: [1, 5] },
			solve: { aim: "solve", say: "?", a: 2, b: 1, d: 7 },
			pattern: { aim: "pattern", say: "?", unit: ["clap", "squat"], times: 4 },
		}
		for (const you of YOU)
			for (const aim of AIMS) {
				const questions = [fromRound(ROUNDS[aim]), fromRound(ROUNDS[aim])]
				const play = new Play({ spec: { you }, questions, second: questions, seed: 2 })
				expect([you, aim, press(play).done?.t, play.stars]).toEqual([you, aim, "done", 4])
			}
	})
})

describe("another kid's own lesson", () => {
	const kid = { name: "Ada", level: "k2" } as const
	const DAY = "2026-09-07"
	const EDITS = { version: 1, lessons: {}, units: {} }
	const next = (state = {}, edits: unknown = EDITS) =>
		lessonFor(settingsOf(kid, state), state, edits, DAY)

	test("is one of their level a game can ask from, further on for a kid who is further on", () => {
		const first = next()!
		expect(first.level).toBe("k2")
		expect(first.id).toStartWith("k2-u01-")
		const moved = next({ settings: { setup: { done: true, starts: { k2: "k2-u05" } } } })!
		expect(moved.id).toStartWith("k2-u05-")
	})

	test("has their family's changes, and leaves the course as it was", () => {
		const { id, title } = next()!
		const lessons = { [id]: { title: "Ada and the bees" } }
		expect(next({}, { ...EDITS, lessons })).toMatchObject({ id, title: "Ada and the bees" })
		expect(courseLesson(id)?.title).toBe(title)
	})

	test("is still found when what the server has is odd", () => {
		const odd = { settings: 3, attempts: "no", played: [], log: null }
		for (const edits of [null, "x", { version: 99 }]) expect(next(odd, edits)?.level).toBe("k2")
	})

	test("asks each player from their own, and two who share get as many each", () => {
		const theirs = next()!
		const spec = {
			kind: "play",
			title: "",
			you: "hands",
			ask: { from: "facts", op: "+", upTo: 5 },
			rounds: 6,
		} as const satisfies PlaySpec
		const own = pairOf(
			spec,
			{ kid: "kid2", name: "Ada", lesson: theirs, pace: "steady" },
			3,
			"steady",
		)
		expect([own.first.length, own.second.length]).toEqual([3, 3])
		const says = (all: readonly { say: string }[]) => all.map((each) => each.say)
		const alone = pairOf(
			{ ...spec, ask: { from: "lesson", lesson: theirs.id } },
			{ kid: null, name: "", lesson: null, pace: "steady" },
			4,
			"steady",
		)
		// from the other kid's lesson, not from the first player's game
		expect(says(own.second)).not.toEqual(says(own.first))
		expect([alone.first.length, alone.second.length]).toEqual([3, 3])
	})
})

describe("two in front of the camera", () => {
	const SIZE = 0.13
	/** Somebody at a place across the screen, 0 to 1, with their right hand somewhere. */
	const person = (across: number, hand: readonly [number, number] = [0.42, 1.1], up = 0): Pose => {
		const places: Record<number, readonly [number, number]> = {
			0: [0, -0.5],
			5: [-0.35, 0],
			6: [0.35, 0],
			9: [-0.42, 1.1],
			10: hand,
			11: [-0.22, 1],
			12: [0.22, 1],
			15: [-0.22, 2.4],
			16: [0.22, 2.4],
		}
		return Array.from({ length: 17 }, (_, i) => {
			const [x, y] = places[i] ?? [0, 0]
			// the picture isn't mirrored
			return {
				x: 1 - across - (x * SIZE) / (4 / 3),
				y: 0.45 + (y - up) * SIZE,
				score: places[i] ? 0.9 : 0,
			}
		})
	}
	const REACHING = [1, -0.3] as const
	const look = (bodies: Bodies, people: (t: number) => readonly Pose[], seconds = 1, from = 0) => {
		let last = bodies.read([], from, 1600)
		for (let i = 1; i <= seconds * 30; i++) last = bodies.read(people(i / 30), from + i / 30, 1600)
		return last
	}

	test("only the one whose turn it is answers, wherever the camera lists them", () => {
		for (const flip of [false, true])
			for (const turn of [0, 1]) {
				const bodies = new Bodies({ you: "hands", two: true })
				bodies.turn = turn
				const people = (left: Pose, right: Pose) => (flip ? [right, left] : [left, right])
				const left = look(bodies, () => people(person(0.28, REACHING), person(0.72)))
				expect(left.hands.length > 0).toBe(turn === 0)
				const right = look(bodies, () => people(person(0.28), person(0.72, REACHING)), 1, 1)
				expect(right.hands.length > 0).toBe(turn === 1)
			}
	})

	test("a jump by the one who is waiting is only a jump", () => {
		const hop = (t: number) => (t < 0.5 || t > 1 ? 0 : 6.4 * (t - 0.5) * (1 - t))
		for (const turn of [0, 1]) {
			const bodies = new Bodies({ you: "body", two: true })
			bodies.turn = turn
			let moves = 0
			for (let i = 0; i < 60; i++) {
				const people = [person(0.28, undefined, hop(i / 30)), person(0.72)]
				moves += bodies.read(people, i / 30, 1600).moves.length
			}
			expect(moves).toBe(turn === 0 ? 1 : 0)
		}
	})

	test("one who is alone in the picture has every turn, so nobody is ever stuck", () => {
		const bodies = new Bodies({ you: "hands", two: true })
		bodies.turn = 1
		expect(look(bodies, () => [person(0.3, REACHING)]).hands).toHaveLength(1)
	})

	test("they have one hero between them, which goes with whoever's turn it is", () => {
		const bodies = new Bodies({ you: "slide", two: true })
		const { heroes } = look(bodies, () => [person(0.28), person(0.72)])
		expect(heroes.map((hero) => hero.player)).toEqual([0])
	})

	test("the check waits for both of them", () => {
		const bodies = new Bodies({ you: "hands", two: true })
		expect(bodies.fit).toBe("nobody")
		look(bodies, () => [person(0.3)])
		expect(bodies.fit).toBe("another")
		look(bodies, () => [person(0.28), person(0.72)], 1, 1)
		expect(bodies.fit).toBe("good")
	})

	test("a whole game: the one who waits can hold the right answer and nothing comes of it", () => {
		for (const active of [false, true]) {
			const questions = [fromRound(pick("a?")), fromRound(pick("b?"))]
			const play = new Play({ spec: { you: "hands" }, questions, second: questions, seed: 4 })
			const bodies = new Bodies({ you: "hands", two: true })
			const answers: number[] = []
			for (let i = 0; i < 30 * 90 && play.phase !== "done"; i++) {
				const now = play.player
				bodies.turn = now
				// whose hand goes to the right one: whose turn it is, or the other's
				const reaching = active ? now : 1 - now
				const right = play.things.find((thing) => play.isRight(thing.key))
				const hand =
					right === undefined || play.phase !== "play"
						? undefined
						: ([(right.x / play.width - 0.5) * 2.3, (right.y / 1000) * 1.5 - 0.85] as const)
				const people = [0, 1].map((side) =>
					person(side === 0 ? 0.28 : 0.72, side === reaching ? hand : undefined),
				)
				for (const event of play.step(1 / 30, bodies.read(people, i / 30, play.width)))
					if (event.t === "right" || event.t === "wrong") answers.push(now)
			}
			expect([play.phase, answers]).toEqual(active ? ["done", [0, 1, 0, 1]] : ["play", []])
		}
	})
})
