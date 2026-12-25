/**
 * A bot plays every mix of the building blocks to the end, using only what a player has: where things
 * are, and hands, a hero or moves. If a mix can't be won, or stops, this fails.
 */
import { describe, expect, test } from "bun:test"
import {
	AIMS,
	DOES_FOR,
	PATHS_FOR,
	YOU,
	type Aim,
	type Do,
	type Path,
	type PlayRound,
	type You,
} from "@playhouse/curriculum"
import { HEIGHT, Play, STILL, type Input, type March, type PlayEvent } from "./engine"
import { fromRound, wordSize } from "./questions"

const ROUNDS: Readonly<Record<Aim, PlayRound>> = {
	pick: {
		aim: "pick",
		say: "Which is 6?",
		choices: [{ numeral: 4 }, { numeral: 6 }, { numeral: 8 }, { numeral: 5 }],
		answer: 1,
	},
	every: {
		aim: "every",
		say: "Get every even number.",
		fits: [2, 4, 6, 8].map((numeral) => ({ numeral })),
		others: [1, 3, 5, 7, 9].map((numeral) => ({ numeral })),
	},
	order: {
		aim: "order",
		say: "Smallest first.",
		items: [1, 3, 5, 8, 12].map((numeral) => ({ numeral })),
	},
	sort: {
		aim: "sort",
		say: "Even or odd?",
		bins: [{ text: "even" }, { text: "odd" }],
		items: [1, 2, 3, 4, 5].map((numeral) => ({ numeral, bin: numeral % 2 })),
	},
	make: { aim: "make", say: "Make 11.", target: 11, values: [3, 5, 2] },
	do: { aim: "do", say: "Count by fives.", times: 8, from: 5, by: 5 },
	race: { aim: "race", say: "Race to 11.", start: 0, target: 11, values: [1, 2, 3] },
}

interface Mix {
	readonly you: You
	readonly does: Do
	readonly path: Path
	readonly aim: Aim
	readonly width: number
}

const play = ({ you, does, path, aim, width }: Mix, seed = 3) =>
	new Play({
		spec: { kind: "play", title: "t", you, do: does, things: { path } } as never,
		questions: [fromRound(ROUNDS[aim]), fromRound(ROUNDS[aim])],
		seed,
		width,
	})

/** What a careful player does now. */
function choose(game: Play, tick: number, by: "pointer" | "body"): Input {
	if (game.phase !== "play") return STILL
	if (game.you === "body") {
		const right = game.options.find((option) => option.right)
		return right && tick % 30 === 0 ? { ...STILL, moves: [right.move] } : STILL
	}
	const carried = game.things.find((thing) => thing.carried)
	const goal = carried
		? game.bins[game.binOf(carried.key)]
		: game.things
				.filter(
					(thing) =>
						game.isRight(thing.key) &&
						!thing.wrong &&
						thing.x > 20 &&
						thing.x < game.width - 20 &&
						thing.y > 20 &&
						thing.y < HEIGHT - 20 &&
						(game.path !== "come" || thing.r > 60),
				)
				.toSorted((a, b) => a.key.localeCompare(b.key))[0]
	if (goal === undefined) return STILL
	if (game.you === "hands")
		return {
			...STILL,
			hands: [
				{
					id: "h",
					x: goal.x,
					y: goal.y,
					by,
					speed: 1500,
					swipe: true,
					tap: by === "pointer" && tick % 20 === 0,
				},
			],
		}
	if (game.you === "hop") {
		const hero = game.heroes[0]!
		return { ...STILL, heroes: [{ player: 0, jump: goal.x > hero.x && goal.x - hero.x < 140 }] }
	}
	return { ...STILL, heroes: [{ player: 0, x: goal.x / game.width, y: goal.y / HEIGHT }] }
}

function run(game: Play, by: "pointer" | "body" = "body", most = 240) {
	const events: PlayEvent[] = []
	const dt = 1 / 30
	let tick = 0
	for (; tick * dt < most && game.phase !== "done"; tick++)
		events.push(...game.step(dt, choose(game, tick, by)))
	return { events, seconds: tick * dt, done: game.phase === "done" }
}

const mixes: Mix[] = YOU.flatMap((you) =>
	DOES_FOR[you].flatMap((does) =>
		PATHS_FOR[you].flatMap((path) =>
			AIMS.flatMap((aim) => [1600, 620].map((width) => ({ you, does, path, aim, width }))),
		),
	),
)

describe("every mix of the blocks", () => {
	test("is a game that can be won, on a wide screen and a phone", () => {
		const stuck: string[] = []
		for (const mix of mixes)
			for (const by of mix.you === "hands" ? (["pointer", "body"] as const) : (["body"] as const)) {
				const { done, events } = run(play(mix), by)
				const last = events.at(-1)
				const clean = last?.t === "done" && last.total === 2
				if (!done || !clean) stuck.push(`${Object.values(mix).join(" ")} ${by}`)
			}
		expect(stuck).toEqual([])
		expect(mixes.length).toBeGreaterThan(400)
	}, 60_000)

	test("things are never on top of each other, or too small to touch, when standing still would do", () => {
		const bad: string[] = []
		for (const mix of mixes) {
			if (mix.you !== "hands" || mix.path === "come") continue
			const game = play(mix)
			for (let i = 0; i < 300; i++) {
				game.step(1 / 30)
				for (const [n, a] of game.things.entries()) {
					if (a.r < 38) bad.push(`${mix.path} ${mix.aim} ${mix.width} is small: ${a.r.toFixed(0)}`)
					for (const b of game.things.slice(n + 1))
						if (Math.hypot(a.x - b.x, a.y - b.y) < Math.min(a.r, b.r) * 0.9)
							bad.push(`${mix.path} ${mix.aim} ${mix.width} overlap`)
				}
			}
		}
		expect([...new Set(bad)]).toEqual([])
	})
})

describe("words to read while moving", () => {
	const long = [
		"a snowy mountaintop",
		"the bottom of the sea",
		"a hot dry desert",
		"a city street",
	].map((text) => ({ text }))
	const words = (you: You, path: Path, choices: { text: string }[]) =>
		new Play({
			spec: { you, things: { path } },
			questions: [fromRound({ aim: "pick", say: "Where does it live?", choices, answer: 1 })],
			seed: 3,
			width: 620,
		})

	test("are big enough on a phone, with fewer to choose from if need be, the right one among them", () => {
		for (const [you, path] of [
			["slide", "fall"],
			["hands", "arc"],
			["hands", "rise"],
		] as const) {
			const made = words(you, path, long)
			made.step(0.05)
			for (const thing of made.things)
				expect(thing.r * wordSize(thing.item.label)).toBeGreaterThanOrEqual(25)
			expect(made.things.length).toBeGreaterThan(1)
			expect(made.things.some((thing) => made.isRight(thing.key))).toBe(true)
		}
	})

	test("are all said before the question is said again", () => {
		const say = `Which word means this? ${"A long meaning. ".repeat(8)}`
		const made = new Play({
			spec: { you: "body", do: "march" },
			questions: [fromRound({ aim: "pick", say, choices: long, answer: 1 })],
			seed: 3,
		})
		const nudged: number[] = []
		for (let i = 0; i < 600; i++)
			for (const event of made.step(0.1)) if (event.t === "nudge") nudged.push(made.time)
		expect(nudged[0]).toBeGreaterThan(20)
		expect(nudged[0]).toBeLessThan(35)
	})

	test("a question with numbers to work out isn't said again as soon as an easy one", () => {
		const firstNudge = (say: string) => {
			const made = new Play({
				spec: { you: "hands" },
				questions: [fromRound({ aim: "pick", say, choices: long, answer: 1 })],
				seed: 3,
			})
			while (made.time < 90)
				if (made.step(0.1).some((event) => event.t === "nudge")) return made.time
			return Infinity
		}
		const easy = firstNudge("What is 2 plus 3?")
		const hard = firstNudge("What is 492 x 17?")
		expect(hard - easy).toBeCloseTo(4, 0)
	})

	test("come more slowly than single words", () => {
		const fell = (choices: { text: string }[]) => {
			const made = words("slide", "fall", choices)
			made.step(0.05)
			const from = made.things[0]!.y
			for (let i = 0; i < 20; i++) made.step(0.05)
			return made.things[0]!.y - from
		}
		expect(fell(long)).toBeLessThan(
			fell(["sea", "sand", "ice", "town"].map((text) => ({ text }))) * 0.7,
		)
	})
})

describe("marching", () => {
	const PASS = 3.2
	const game = (aim: Aim) => {
		const made = play({ you: "body", does: "march", path: "still", aim, width: 1600 })
		for (let i = 0; i < 40; i++) made.step(1 / 30)
		return made
	}
	const go = (made: Play, seconds: number, march: Partial<March> = {}) => {
		const events: PlayEvent[] = []
		for (let i = 0; i < seconds * 30; i++)
			events.push(
				...made.step(1 / 30, { ...STILL, march: { steps: 0, on: true, froze: false, ...march } }),
			)
		return events
	}
	const freeze = (made: Play) =>
		made.step(1 / 30, { ...STILL, march: { steps: 0, on: false, froze: true } })
	const here = (made: Play) => made.options[0]!

	test("marching brings every one by in turn, and says none of them is wrong", () => {
		const made = game("pick")
		const seen = [here(made).key]
		for (let i = 0; i < 3; i++) {
			expect(go(made, PASS + 0.1)).toEqual([{ t: "passed" }])
			seen.push(here(made).key)
		}
		expect(new Set(seen).size).toBe(4)
	})

	test("nothing goes by, and nothing is got, while nobody marches", () => {
		const made = game("every")
		const { key } = here(made)
		expect(go(made, 18, { on: false })).toEqual([
			{ t: "nudge", say: "March along! Get every even number." },
		])
		expect(here(made).key).toBe(key)
	})

	test("freezing just as the next one comes gets the one before", () => {
		const made = game("pick")
		while (!here(made).right) go(made, 0.1)
		while (here(made).right) go(made, 1 / 30)
		go(made, 0.5)
		expect(freeze(made).map((event) => event.t)).toEqual(["right", "round"])
		const late = game("pick")
		while (!here(late).right) go(late, 0.1)
		while (here(late).right) go(late, 1 / 30)
		go(late, 1.5)
		expect(freeze(late).map((event) => event.t)).toEqual(["wrong"])
	})

	test("every step counts one when the question is to count", () => {
		const made = game("do")
		const said: string[] = []
		for (let i = 0; i < 4; i++) {
			for (const event of made.step(1 / 30, {
				...STILL,
				march: { steps: 1, on: true, froze: false },
			}))
				if (event.t === "right") said.push(event.say)
			go(made, 0.3)
		}
		expect(said).toEqual(["5", "10", "15", "20"])
	})
})

describe("what counts", () => {
	const hands = (aim: Aim): Mix => ({
		you: "hands",
		does: "touch",
		path: "still",
		aim,
		width: 1600,
	})
	const ready = (game: Play) => {
		for (let i = 0; i < 40; i++) game.step(1 / 30)
		return game
	}

	test("a wrong one is said, then fewer are left, then the right one lights up", () => {
		const game = ready(play(hands("pick")))
		const wrong = () => game.things.find((thing) => !game.isRight(thing.key) && !thing.wrong)!
		game.act(wrong().key)
		expect(game.step(0).map((event) => event.t)).toEqual(["wrong"])
		expect(game.things).toHaveLength(4)
		game.act(wrong().key)
		game.step(0)
		expect(game.things.length).toBeLessThan(4)
		game.act(game.things.find((thing) => !game.isRight(thing.key))!.key)
		game.step(0)
		expect(
			game.things.filter((thing) => thing.glow).every((thing) => game.isRight(thing.key)),
		).toBe(true)
		game.act(game.things.find((thing) => game.isRight(thing.key))!.key)
		expect(game.step(0).find((event) => event.t === "round")).toMatchObject({ first: false })
	})

	test("make adds up out loud, won't go past the target, and starts again when stuck", () => {
		const game = ready(
			new Play({
				spec: { you: "hands" },
				questions: [fromRound({ aim: "make", say: "Make 11.", target: 11, values: [5, 3] })],
				seed: 1,
			}),
		)
		const take = (label: string) => {
			game.act(game.things.find((thing) => thing.item.label === label)!.key)
			return game.step(0)
		}
		expect(take("5")[0]).toMatchObject({ t: "right", say: "5" })
		expect(take("5")[0]).toMatchObject({ t: "over" })
		expect(game.progress.got).toBe(0)
		take("5")
		take("3")
		expect(take("5")[0]).toMatchObject({ t: "wrong", say: "8 and 5 is more than 11." })
		expect(take("3").map((event) => event.t)).toEqual(["right", "round"])
	})

	test("do counts by the step it is given", () => {
		const { events } = run(play({ ...hands("do"), you: "body", path: "still" }))
		expect(events.flatMap((event) => (event.t === "right" ? [event.say] : [])).slice(0, 4)).toEqual(
			["5", "10", "15", "20"],
		)
	})

	test("standing still under a wrong one is not an answer", () => {
		const game = play({ you: "slide", does: "touch", path: "fall", aim: "pick", width: 1600 })
		const events: PlayEvent[] = []
		for (let i = 0; i < 1200; i++) events.push(...game.step(1 / 30, STILL))
		expect(events.filter((event) => event.t === "wrong")).toEqual([])
	})
})
