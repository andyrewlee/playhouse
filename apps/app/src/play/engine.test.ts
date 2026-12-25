/**
 * A bot plays every mix of the building blocks to the end, using only what a player has: where things
 * are, and hands, a hero or moves. If a mix can't be won, or stops, this fails.
 */
import { describe, expect, test } from "bun:test"
import {
	AIMS,
	DOES_FOR,
	PATHS_FOR,
	placesFor,
	YOU,
	type Aim,
	type Do,
	type Path,
	type PlayOn,
	type PlayRound,
	type You,
} from "@playhouse/curriculum"
import { layoutOf, placeOf } from "./board"
import { stepsFrom } from "./solving"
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
	place: { aim: "place", say: "What is 5 + 2?", on: "line", x: { min: 0, max: 10 }, at: [[7]] },
	weigh: { aim: "weigh", say: "What is 6 times 4?", target: 24, values: [1, 5, 10] },
	solve: { aim: "solve", say: "Solve 3x + 4 = x + 10.", a: 3, b: 4, c: 1, d: 10 },
	pattern: {
		aim: "pattern",
		say: "Clap, squat, squat.",
		unit: ["clap", "squat", "squat"],
		times: 6,
	},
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

/** Goes to the place and says "here", by staying or, for a finger, with the button. */
function goThere(game: Play, by: "pointer" | "body"): Input {
	const { question, goal } = game
	if (question?.aim !== "place" || goal === null) return STILL
	const there = game.nextNudge === "here"
	if (game.you === "hop") return { ...STILL, heroes: [{ player: 0, jump: there }] }
	if (by === "pointer" && there) {
		game.act("here")
		return STILL
	}
	const { x, y } = placeOf(question, goal, game.width)
	return game.you === "hands"
		? { ...STILL, hands: [{ id: "h", x, y, by, speed: 0, tap: false }] }
		: { ...STILL, heroes: [{ player: 0, x: slideTo(game, x), y: y / HEIGHT }] }
}
/** A slider under a dial goes as far across as the marker goes around. */
function slideTo(game: Play, x: number): number {
	const q = game.question
	if (q?.aim !== "place" || game.you !== "slide" || q.on === "line") return x / game.width
	const round = q.on === "clock" ? 1 : 0
	return game.goal![0] / ((q.x.max - q.x.min) / (q.x.step ?? 1) - round)
}

/** What a careful player does now. */
function choose(game: Play, tick: number, by: "pointer" | "body"): Input {
	if (game.phase !== "play") return STILL
	if (game.placing && game.you !== "body") return goThere(game, by)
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

function run(game: Play, by: "pointer" | "body" = "body", most = 420) {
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

describe("going to a place", () => {
	const PLACES: Readonly<Record<PlayOn, PlayRound>> = {
		line: ROUNDS.place,
		clock: {
			aim: "place",
			say: "Make it 8:45.",
			on: "clock",
			x: { min: 0, max: 60, step: 5 },
			at: [[45]],
			hour: 8,
			tells: false,
		},
		angle: {
			aim: "place",
			say: "Make an angle of 130°.",
			on: "angle",
			x: { min: 0, max: 180, step: 10 },
			at: [[130]],
		},
		grid: {
			aim: "place",
			say: "Go to (3, −4).",
			on: "grid",
			x: { min: -5, max: 5 },
			y: { min: -5, max: 5 },
			at: [[3, -4]],
		},
		area: {
			aim: "place",
			say: "Build an area of 12.",
			on: "area",
			x: { min: 0, max: 8 },
			y: { min: 0, max: 8 },
			at: [
				[3, 4],
				[4, 3],
				[2, 6],
				[6, 2],
			],
		},
	}
	const game = (on: PlayOn, you: You, does: Do = DOES_FOR[you][0]!, width = 1600) =>
		new Play({
			spec: { you, do: does },
			questions: [fromRound(PLACES[on]), fromRound(PLACES[on])],
			seed: 5,
			width,
		})

	test("can be done everywhere, by everybody who can go there", () => {
		const stuck: string[] = []
		for (const you of YOU)
			for (const does of DOES_FOR[you])
				for (const on of placesFor({ you, do: does }))
					for (const width of [1600, 520])
						for (const by of ["pointer", "body"] as const) {
							const { done, events } = run(game(on, you, does, width), by)
							if (!done || events.some(({ t }) => t === "wrong"))
								stuck.push(`${on} ${you} ${does} ${width} ${by}`)
						}
		expect(stuck).toEqual([])
	}, 60_000)

	test("standing still is never an answer, wherever somebody stands", () => {
		for (const at of [0.1, 0.35, 0.5, 0.9]) {
			const made = game("line", "slide")
			const events = Array.from({ length: 900 }, () =>
				made.step(1 / 30, { ...STILL, heroes: [{ player: 0, x: at }] }),
			).flat()
			expect(events.filter(({ t }) => t === "wrong")).toEqual([])
		}
	})

	test("a body that sways is standing still, and after a wrong answer it has to go somewhere again", () => {
		const made = new Play({
			spec: { you: "slide" },
			questions: [
				fromRound({ aim: "place", say: "?", on: "line", x: { min: 0, max: 20 }, at: [[3]] }),
			],
			seed: 5,
		})
		const stand = (at: number, seconds: number, sway = 0.03) =>
			Array.from({ length: seconds * 30 }, (_, i) =>
				made.step(1 / 30, { ...STILL, heroes: [{ player: 0, x: at + sway * Math.sin(i / 25) }] }),
			)
				.flat()
				.filter(({ t }) => t === "wrong" || t === "right")
		expect(stand(0.5, 30)).toEqual([])
		expect(made.sure).toBe(0)
		// it goes to the far side and stays: that is an answer, and only one
		expect(stand(0.8, 30).map(({ t }) => t)).toEqual(["wrong"])
		expect(stand(placeOf(made.question as never, [3, 0], 1).x, 6, 0.01).map(({ t }) => t)).toEqual([
			"right",
		])
	})

	test("a finger may rest anywhere: only the button says here", () => {
		const made = game("line", "hands")
		for (let i = 0; i < 300; i++)
			made.step(1 / 30, {
				...STILL,
				hands: [{ id: "p", x: 300, y: 500, by: "pointer", speed: 0, tap: i === 0 }],
			})
		expect(made.stars).toBe(0)
		made.act("here")
		expect(made.step(0).map(({ t }) => t)).toEqual(["wrong"])
	})

	test("a place that is wrong says where it is, then which way to go, then the place lights up", () => {
		const made = game("line", "hands")
		for (let i = 0; i < 40; i++) made.step(1 / 30)
		const says: string[] = []
		for (let i = 0; i < 3; i++) {
			made.act("more")
			made.act("here")
			says.push(...made.step(0).flatMap((e) => (e.t === "wrong" ? [`${e.label}: ${e.say}`] : [])))
		}
		expect(says).toEqual(["1: ", "2: It's more than 2.", "3: It's more than 3."])
		expect(made.lit).toBe(true)
	})

	test("a march goes along the line, and stopping says here", () => {
		const made = game("line", "body", "march")
		for (let i = 0; i < 40; i++) made.step(1 / 30)
		const march = (steps: number, froze = false) =>
			made.step(1 / 30, { ...STILL, march: { steps, on: !froze, froze } })
		expect(march(0, true)).toEqual([])
		while (made.nextNudge !== "here") march(1)
		expect(march(0, true).map(({ t }) => t)).toEqual(["right", "round"])
	})
})

describe("room on a phone", () => {
	test("on its side, boards end above buttons that are 44 pixels high", () => {
		const x = { min: 0, max: 10 }
		// a stage as wide as the phone, and what is left of its height
		for (const [wide, high] of [
			[824, 200],
			[824, 260],
			[650, 185],
			[912, 230],
		] as const) {
			const width = (1000 * wide) / high
			const buttons = 980 - (1000 * 44) / high
			const on = (board: object) =>
				layoutOf({ at: [[1, 1]], tells: true, x, ...board } as never, width).bottom
			// with the numbers under a grid, and the rim of a clock
			expect(on({ on: "area", y: x }) + 60).toBeLessThanOrEqual(buttons)
			expect(on({ on: "grid", y: { min: 0, max: 6 } }) + 60).toBeLessThanOrEqual(buttons)
			expect(on({ on: "clock", x: { min: 0, max: 12 } }) + 39).toBeLessThanOrEqual(buttons)
		}
	})

	test("held upright, a hero starts on nothing, and nothing wanders onto it", () => {
		for (const width of [650, 760, 900]) {
			const game = new Play({
				spec: {
					kind: "play",
					title: "",
					you: "steer",
					ask: { from: "sums", values: [1, 10, 100] },
				},
				questions: [
					fromRound({ aim: "make", say: "Make 311.", target: 311, values: [1, 10, 100] }),
				],
				seed: 1,
				width,
			})
			for (let i = 0; i < 300; i++) {
				game.step(1 / 30, STILL)
				const hero = game.heroes[0]!
				for (const { x, y, r } of game.things)
					expect(Math.hypot(x - hero.x, y - hero.y) - r).toBeGreaterThan(85)
			}
		}
	})
})

describe("weighing", () => {
	test("a hint lights up the biggest weight that still fits", () => {
		const made = ready()
		for (let i = 0; i < 3; i++) take(made, "Weigh it!")
		for (let i = 0; i < 3; i++) {
			for (const label of ["10", "10", "10", "Weigh it!"]) take(made, label)
		}
		expect(made.things.filter(({ glow }) => glow).map(({ item }) => item.label)).toEqual(["10"])
	})

	const ready = () => {
		const made = play({ you: "hands", does: "touch", path: "still", aim: "weigh", width: 1600 })
		for (let i = 0; i < 40; i++) made.step(1 / 30)
		return made
	}
	const take = (made: Play, label: string) => {
		made.act(made.things.find((thing) => thing.item.label === label)!.key)
		return made.step(0)
	}

	test("says nothing about the answer until it is weighed", () => {
		const made = ready()
		expect(take(made, "Weigh it!").map(({ t }) => t)).toEqual(["nudge"])
		for (const label of ["10", "10", "10"]) expect(take(made, label)[0]?.t).toBe("right")
		expect(made.weighed).toBe(null)
		expect(made.onScale).toBe("30")
		expect(take(made, "Weigh it!")[0]).toMatchObject({ t: "wrong", say: "Too heavy. Start again." })
		// what was too heavy is still there to be seen, until the next weight
		expect(made.onScale).toBe("30")
		for (const label of ["10", "10"]) take(made, label)
		expect(take(made, "Weigh it!")[0]).toMatchObject({ say: "Too light. Add some more." })
		for (let i = 0; i < 4; i++) take(made, "1")
		expect(take(made, "Weigh it!").map(({ t }) => t)).toEqual(["right", "round"])
	})
})

describe("solving", () => {
	test("always gives different steps to choose from, some of them no help", () => {
		for (const [a, b, c, d] of [
			[4, 0, 0, 36],
			[1, 2, 0, 11],
			[6, 0, 0, 54],
			[3, 4, 1, 10],
		] as const) {
			const names = stepsFrom({ a, b, c, d }).map(({ name }) => name)
			expect(names.length).toBeGreaterThanOrEqual(4)
			expect(new Set(names).size).toBe(names.length)
		}
		const made = play({ you: "hands", does: "touch", path: "still", aim: "solve", width: 620 })
		for (let i = 0; i < 40; i++) made.step(1 / 30)
		const labels = made.things.map(({ item }) => item.label)
		expect(labels).toHaveLength(4)
		expect(new Set(labels).size).toBe(4)
	})

	test("does the same to both sides, never misses, and says how few steps would do", () => {
		const made = play({ you: "hands", does: "touch", path: "still", aim: "solve", width: 1600 })
		const { events } = run(made, "pointer")
		const said = events.flatMap((event) => (event.t === "right" ? [event.say] : []))
		expect(said.slice(0, 3).at(-1)).toBe("x = 3. You used 3. Nobody can do it with fewer!")
		expect(events.some(({ t }) => t === "wrong")).toBe(false)
	})
})

describe("the order for a keyboard", () => {
	test("is where things are, so the right one is first no more often than another", () => {
		const choices = ["a", "b", "c", "d"].map((text) => ({ text }))
		let first = 0
		for (let seed = 1; seed <= 200; seed++) {
			const made = new Play({
				spec: { you: "hands" },
				questions: [fromRound({ aim: "pick", say: "Which?", choices, answer: 1 })],
				seed,
			})
			made.step(0.05)
			if (made.isRight(made.things[0]!.key)) first++
		}
		expect(first).toBeGreaterThan(25)
		expect(first).toBeLessThan(75)
	})
})

describe("words to read while moving", () => {
	test("fit in whatever they ride in", () => {
		// measured in the app's own letters, as shares of their height, with the room there is in each
		const wide = { "100": 1.82, "500": 1.82, "10³": 1.63, Weigh: 3.07 }
		for (const [words, em] of Object.entries(wide)) {
			expect(em * wordSize(words, "star")).toBeLessThanOrEqual(1.12)
			expect(em * wordSize(words, "ball")).toBeLessThanOrEqual(1.25)
		}
		expect(wordSize("clock hands at 3:00", "star") * 3).toBeLessThanOrEqual(1)
	})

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
