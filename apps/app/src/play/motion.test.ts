/**
 * What people in front of the camera do, and what the games make of it: drawn-up bodies moving
 * through the reader (bodies.ts) and the engine together. Somebody who isn't answering answers
 * nothing in any game, and everybody can reach every answer, small and far off or big and close.
 */
import { describe, expect, test } from "bun:test"
import { PLAY_STYLES, type Move, type You } from "@playhouse/curriculum"
import { Bodies, type BodiesOptions, type Fit, type Joint, type Pose } from "./bodies"
import { HEIGHT, Play, type PlayEvent } from "./engine"
import { fromRound } from "./questions"

type Spot = readonly [number, number]

/** Somebody at one moment. Places are in body sizes from the shoulders; l is the screen's left. */
interface Stance {
	/** Sideways and up from where they stand. */
	x?: number
	up?: number
	/** How far the feet are off the floor: as far as the body is up, unless given. */
	feet?: readonly [number, number]
	/** How much shorter the body looks, bending. */
	bend?: number
	head?: Spot
	/** How far each knee is up, when they can be seen. */
	knees?: readonly [number, number]
	l?: Spot | null
	r?: Spot | null
}
interface Frame {
	/** Shoulders to hips, in picture heights, and where the shoulders are in the picture. */
	size: number
	at: Spot
	aspect: number
	/** What the camera can't see. */
	hidden?: readonly ("feet" | "hips")[]
}
const MIDDLE: Frame = { size: 0.2, at: [0.5, 0.35], aspect: 4 / 3 }
const CHILD_FAR: Frame = { size: 0.08, at: [0.5, 0.5], aspect: 4 / 3 }
const CLOSE: Frame = { size: 0.32, at: [0.5, 0.42], aspect: 4 / 3 }
const FRAMES: Readonly<Record<string, Frame>> = {
	middle: MIDDLE,
	"a small child far off": CHILD_FAR,
	close: CLOSE,
	"a wide camera": { ...MIDDLE, aspect: 16 / 9 },
	"a tablet held upright": { ...MIDDLE, size: 0.14, aspect: 3 / 4 },
	"off to one side": { ...MIDDLE, size: 0.14, at: [0.32, 0.4] },
	"hips behind a table": { ...MIDDLE, hidden: ["feet", "hips"] },
}

const DOWN: { l: Spot; r: Spot } = { l: [-0.42, 1.1], r: [0.42, 1.1] }

function person(stance: Stance, { size, at, aspect, hidden = [] }: Frame): Pose {
	const { x = 0, up = 0, bend = 0, head = [0, -0.5], l = DOWN.l, r = DOWN.r } = stance
	const feet = stance.feet ?? [Math.max(0, up), Math.max(0, up)]
	const joints: Joint[] = Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0 }))
	// the picture isn't mirrored, so the screen's left is its right
	const put = (index: number, [dx, dy]: Spot) => {
		joints[index] = {
			x: at[0] - ((x + dx) * size) / aspect,
			y: at[1] + (dy - up) * size,
			score: 0.9,
		}
	}
	put(0, head)
	put(5, [-0.35, 0])
	put(6, [0.35, 0])
	if (l) put(9, l)
	if (r) put(10, r)
	if (!hidden.includes("hips")) {
		put(11, [-0.22, 1 - bend])
		put(12, [0.22, 1 - bend])
	}
	if (!hidden.includes("feet")) {
		put(15, [-0.22, 2.4 - feet[0] + up])
		put(16, [0.22, 2.4 - feet[1] + up])
	}
	if (stance.knees) {
		put(13, [-0.22, 1.7 - stance.knees[0] + up])
		put(14, [0.22, 1.7 - stance.knees[1] + up])
	}
	return joints
}

/** A movement: where somebody is, `t` seconds in. */
type Motion = (t: number) => Stance

const mix = (a: number, b: number, p: number) => a + (b - a) * p
const spot = (a: Spot, b: Spot, p: number): Spot => [mix(a[0], b[0], p), mix(a[1], b[1], p)]
const ease = (t: number, from: number, long: number) => {
	const p = Math.max(0, Math.min(1, (t - from) / long))
	return p * p * (3 - 2 * p)
}
/** There, for a while, and back. */
const visit = (t: number, from: number, going: number, stay: number) =>
	ease(t, from, going) - ease(t, from + going + stay, going)

/** Small shakes, the same each time: a tracker is never quite still. */
const shake = (t: number, n: number) =>
	0.012 * Math.sin(t * 23 + n * 7) + 0.01 * Math.sin(t * 61 + n)

function watch(
	options: BodiesOptions,
	motion: Motion,
	{ seconds = 3, fps = 30, frame = MIDDLE, width = 1600 } = {},
) {
	const bodies = new Bodies(options)
	const moves: Move[] = []
	const inputs = Array.from({ length: seconds * fps }, (_, i) => {
		const input = bodies.read([person(motion(i / fps), frame)], i / fps, width, frame.aspect)
		moves.push(...input.moves)
		return input
	})
	return { bodies, moves, inputs, last: inputs.at(-1)! }
}

const still: Motion = () => ({})
const jump =
	(high = 0.4): Motion =>
	(t) => {
		const p = (((t - 1) % 1.5) + 1.5) % 1.5
		return t < 1 || p > 0.5 ? {} : { up: 4 * high * (p / 0.5) * (1 - p / 0.5) }
	}
const squat =
	(seconds: number): Motion =>
	(t) => {
		const p = visit(t, 1, seconds, 0.5)
		return { up: -0.6 * p, feet: [0, 0], bend: 0.35 * p }
	}
const clap: Motion = (t) => {
	const p = ease(t, 1, 0.18) - ease(t, 1.35, 0.3)
	return { l: spot([-0.7, 0.2], [-0.06, 0.2], p), r: spot([0.7, 0.2], [0.06, 0.2], p) }
}

describe("whole moves", () => {
	const seen = (motion: Motion, more?: Parameters<typeof watch>[2]) =>
		watch({ you: "body" }, motion, more).moves

	for (const [name, frame] of Object.entries(FRAMES))
		for (const fps of [30, 15])
			test(`${name}, ${fps} pictures a second: each is seen once`, () => {
				const at = { frame, fps }
				expect(seen(still, at)).toEqual([])
				expect(seen(jump(), { ...at, seconds: 2.4 })).toEqual(["jump"])
				expect(seen(squat(0.5), at)).toEqual(["squat"])
				const across =
					(to: number): Motion =>
					(t) => ({ x: to * visit(t, 1, 0.4, 0.4) })
				expect(seen(across(-1), at)).toEqual(["left"])
				expect(seen(across(1), at)).toEqual(["right"])
				expect(seen(clap, at)).toEqual(["clap"])
				const raise: Motion = (t) => {
					const p = visit(t, 1, 0.4, 0.4)
					return { l: spot(DOWN.l, [-0.4, -0.95], p), r: spot(DOWN.r, [0.4, -0.95], p) }
				}
				expect(seen(raise, at)).toEqual(["hands-up"])
			})

	test("a slow squat is a squat, and standing up from it is no jump", () => {
		for (const seconds of [0.3, 0.6, 1.2])
			expect(seen(squat(seconds), { seconds: 5 })).toEqual(["squat"])
	})

	test("two jumps are two", () => {
		expect(seen(jump(), { seconds: 4 })).toEqual(["jump", "jump"])
	})

	test("tiptoes, running on the spot and arm circles are no moves at all", () => {
		expect(seen((t) => ({ up: 0.22 * visit(t, 1, 0.8, 0.5), feet: [0, 0] }))).toEqual([])
		expect(
			seen((t) => {
				const step = Math.sin(t * 9)
				return {
					up: 0.2 * Math.abs(step),
					feet: [Math.max(0, step) * 0.6 + 0.05, Math.max(0, -step) * 0.6 + 0.05],
				}
			}),
		).toEqual([])
		const circles: Motion = (t) => {
			const a = t * 5
			return {
				l: [-0.35 - Math.sin(a), 0.1 + Math.cos(a)],
				r: [0.35 + Math.sin(a), 0.1 + Math.cos(a)],
			}
		}
		expect(seen(circles).filter((move) => move !== "hands-up")).toEqual([])
	})

	test("arms that cross or drift together are not a clap", () => {
		const cross: Motion = (t) => {
			const p = ease(t, 1, 0.3)
			return { l: spot([-0.8, 0.2], [0.8, 0.2], p), r: spot([0.8, 0.2], [-0.8, 0.2], p) }
		}
		expect(seen(cross)).toEqual([])
		const drift: Motion = (t) => {
			const p = ease(t, 0.5, 1.6)
			return { l: spot([-0.7, 0.3], [-0.05, 0.3], p), r: spot([0.7, 0.3], [0.05, 0.3], p) }
		}
		expect(seen(drift)).toEqual([])
	})

	test("in a chair, leaning, raising both hands and ducking do for stepping, jumping and squatting", () => {
		const frame: Frame = { ...MIDDLE, hidden: ["feet", "hips"] }
		const seat = (motion: Motion) => watch({ you: "body", seated: true }, motion, { frame }).moves
		expect(seat(still)).toEqual([])
		expect(seat((t) => ({ x: 0.5 * visit(t, 1, 0.4, 0.4) }))).toEqual(["right"])
		expect(seat((t) => ({ x: -0.5 * visit(t, 1, 0.4, 0.4) }))).toEqual(["left"])
		expect(seat((t) => ({ head: [0, -0.5 + 0.3 * visit(t, 1, 0.3, 0.5)] }))).toEqual(["squat"])
		const { inputs } = watch(
			{ you: "hop", seated: true },
			(t) => {
				const p = visit(t, 1, 0.3, 0.4)
				return { l: spot(DOWN.l, [-0.4, -0.95], p), r: spot(DOWN.r, [0.4, -0.95], p) }
			},
			{ frame },
		)
		expect(inputs.filter((input) => input.heroes[0]?.jump)).toHaveLength(1)
	})
})

/** Marching at `rate` steps a second from 1 until `until`, then as still as anybody is. */
const march =
	(rate: number, until = Infinity, lift = 0.4): Motion =>
	(t) => {
		const on = t < 1 || t > until ? 0 : 1
		const turn = Math.sin((t - 1) * Math.PI * rate) * on
		const quiver = on === 1 ? 0 : 1
		return {
			x: shake(t, 1) * quiver,
			up: 0.04 * Math.abs(turn) + shake(t, 2) * quiver,
			feet: [Math.max(0, turn) * lift, Math.max(0, -turn) * lift],
			l: [-0.42, 1.05 - 0.25 * Math.max(0, -turn)],
			r: [0.42, 1.05 - 0.25 * Math.max(0, turn)],
		}
	}
/** The arms pumped up and down in turn, sitting down. */
const pump =
	(rate: number, until = Infinity): Motion =>
	(t) => {
		const turn = t < 1 || t > until ? 0 : Math.sin((t - 1) * Math.PI * rate)
		return { l: [-0.5, 0.5 - 0.5 * turn], r: [0.5, 0.5 + 0.5 * turn] }
	}

describe("marching and freezing", () => {
	const marched = (
		motion: Motion,
		more?: Parameters<typeof watch>[2],
		options: Partial<BodiesOptions> = {},
	) => {
		const { inputs, moves } = watch({ you: "body", ...options }, motion, more)
		return {
			moves,
			steps: inputs.reduce((n, input) => n + input.march!.steps, 0),
			on: inputs.some((input) => input.march!.on),
			froze: inputs.flatMap((input, i) => (input.march!.froze ? [i / (more?.fps ?? 30)] : [])),
		}
	}

	for (const [name, frame] of Object.entries(FRAMES)) {
		if (frame.hidden) continue
		for (const fps of [30, 15])
			for (const rate of [1.2, 2, 3])
				test(`${name}, ${fps} pictures, ${rate} steps a second: every step, and one freeze at the end`, () => {
					const seconds = 6 / rate + 3
					const got = marched(march(rate, 1 + 6 / rate), {
						frame,
						fps,
						seconds: Math.ceil(seconds),
					})
					// the first foot up only begins it
					expect(got.steps).toBe(5)
					expect(got.on).toBe(true)
					expect(got.froze).toHaveLength(1)
					expect(got.froze[0]! - (1 + 6 / rate)).toBeLessThan(1.2)
					expect(got.moves).toEqual([])
				})
	}

	test("nobody freezes in the middle of a march", () => {
		for (const rate of [1.2, 2, 3]) expect(marched(march(rate), { seconds: 12 }).froze).toEqual([])
	})

	test("knees do when the feet can't be seen, and arms in a chair", () => {
		const knees: Motion = (t) => {
			const { feet, ...rest } = march(2, 4)(t)
			return { ...rest, knees: feet! }
		}
		const frame: Frame = { ...MIDDLE, hidden: ["feet"] }
		expect(marched(knees, { frame, seconds: 7 })).toMatchObject({
			steps: 5,
			froze: [expect.any(Number)],
		})
		const chair: Frame = { ...MIDDLE, hidden: ["feet", "hips"] }
		const sat = marched(pump(2, 4), { frame: chair, seconds: 7 }, { seated: true })
		expect(sat).toMatchObject({ steps: 5, froze: [expect.any(Number)] })
	})

	test("arms and legs going together in a chair are one march, not two", () => {
		const both: Motion = (t) => ({ ...march(2, 4)(t), ...pump(2, 4)(t + 0.15) })
		expect(marched(both, { seconds: 7 }, { seated: true }).steps).toBeLessThanOrEqual(6)
	})

	test("one foot tapping, one leg up, a jump, or a step or two is no march, and stopping is no freeze", () => {
		const others: Record<string, Motion> = {
			tapping: (t) => ({ feet: [Math.max(0, Math.sin(t * 9)) * 0.4, 0] }),
			"on one leg": (t) => ({ feet: [0.6 * visit(t, 1, 0.3, 2), 0] }),
			jumping: jump(),
			"two steps": march(2, 2),
		}
		for (const [name, motion] of Object.entries(others)) {
			const { on, froze } = marched(motion, { seconds: 6 })
			expect([name, on, froze]).toEqual([name, false, []])
		}
	})

	/** Marches until the right one is there, takes a moment to see it, and stops. */
	const parade = (react: number, seated = false) => {
		const spec = PLAY_STYLES.find((style) => style.id === "march")!.spec
		const game = new Play({ spec, questions: [PICK, PICK, PICK], seed: 3, seated })
		const bodies = new Bodies({ you: "body", seated })
		const events: PlayEvent[] = []
		const frame: Frame = seated ? { ...MIDDLE, hidden: ["feet", "hips"] } : MIDDLE
		let along = 1
		let rightFor = 0
		// a freeze is only one after some marching
		let marched = 0
		let question = 0
		for (let i = 0; i < 90 * 30 && game.phase !== "done"; i++) {
			const right = game.options.some((option) => option.move === "freeze" && option.right)
			rightFor = right ? rightFor + 1 / 30 : 0
			if (game.index !== question) marched = 0
			question = game.index
			const going = game.phase === "play" && (rightFor < react || marched < 2.5)
			if (going) marched += 1 / 30
			if (going) along += 1 / 30
			else if (Math.abs(Math.sin((along - 1) * Math.PI * 2)) > 0.15) along += 1 / 30
			const pose = person((seated ? pump(2) : march(2))(along), frame)
			events.push(...game.step(1 / 30, bodies.read([pose], i / 30, 1600)))
		}
		return events
	}
	test("the right one is got by freezing on it, quickly or slowly, on foot and in a chair", () => {
		for (const seated of [false, true])
			for (const react of [0.4, 1, 1.8]) {
				const events = parade(react, seated)
				expect(events.at(-1)).toEqual({ t: "done", firsts: 3, total: 3 })
			}
	})
})

const PICK = fromRound({
	aim: "pick",
	say: "Which is 6?",
	choices: [{ numeral: 4 }, { numeral: 6 }, { numeral: 8 }, { numeral: 5 }],
	answer: 1,
})

/** People who aren't answering. */
const IDLE: Readonly<Record<string, Motion>> = {
	"standing still": (t) => ({ x: shake(t, 1), up: shake(t, 2), feet: [0, 0] }),
	swaying: (t) => ({ x: 0.18 * Math.sin(t * 2), up: 0.03 * Math.sin(t * 4), feet: [0, 0] }),
	"swinging arms at the sides": (t) => ({
		l: [-0.45 + 0.15 * Math.sin(t * 6), 1.05],
		r: [0.45 + 0.15 * Math.sin(t * 6), 1.05],
	}),
	"hands on hips": () => ({ l: [-0.35, 0.85], r: [0.35, 0.85] }),
	"arms folded": (t) => {
		const p = ease(t, 0.5, 0.5)
		return { l: spot(DOWN.l, [0.15, 0.35], p), r: spot(DOWN.r, [-0.15, 0.4], p) }
	},
	"hands clasped": () => ({ l: [-0.05, 0.6], r: [0.05, 0.6] }),
	"hands behind the head": () => ({ l: [-0.2, -0.45], r: [0.2, -0.45] }),
	"scratching a nose": (t) => ({ r: spot(DOWN.r, [0.08, -0.3], visit(t % 4, 0.5, 0.35, 1)) }),
	"one hand hidden": () => ({ l: null }),
}

describe("somebody who isn't answering", () => {
	for (const [name, motion] of Object.entries(IDLE))
		test(`${name}: nothing is answered in any game`, () => {
			const answered: string[] = []
			for (const { id, spec } of PLAY_STYLES)
				for (const [where, frame] of Object.entries(FRAMES))
					for (const seed of [1, 2]) {
						const { you } = spec
						const width = frame.aspect < 1 ? 620 : 1600
						const game = new Play({ spec, questions: [PICK, PICK], seed, width })
						const bodies = new Bodies({ you })
						const events: PlayEvent[] = []
						for (let i = 0; i < 10 * 15; i++) {
							const pose = person(motion(i / 15), frame)
							events.push(...game.step(1 / 15, bodies.read([pose], i / 15, width, frame.aspect)))
						}
						if (events.some((event) => event.t === "right" || event.t === "wrong"))
							answered.push(`${id}, ${where}, ${seed}`)
					}
			expect(answered).toEqual([])
		}, 60_000)

	test("standing still after moving once doesn't win the game in the end", () => {
		const spec = PLAY_STYLES.find((style) => style.id === "catch")!.spec
		const game = new Play({ spec, questions: Array.from({ length: 5 }, () => PICK), seed: 4 })
		const bodies = new Bodies({ you: "slide" })
		const events: PlayEvent[] = []
		for (let i = 0; i < 120 * 30; i++) {
			const pose = person({ x: ease(i / 30, 1, 0.4) }, MIDDLE)
			events.push(...game.step(1 / 30, bodies.read([pose], i / 30, 1600, MIDDLE.aspect)))
		}
		expect(events.filter((event) => event.t === "right").length).toBeLessThan(2)
	})
})

describe("everybody can reach every answer", () => {
	/** Arms no longer than a small child's: a body and a bit from each shoulder. */
	const ARM = 1.05
	/** Holds a hand wherever it helps, and says whether it was got. */
	const reach = (frame: Frame, spec: (typeof PLAY_STYLES)[number]["spec"], right: number) => {
		const width = frame.aspect < 1 ? 620 : 1600
		const question = fromRound({
			aim: "pick",
			say: "Which?",
			choices: [1, 2, 3, 4, 5, 6].map((numeral) => ({ numeral })),
			answer: right,
		})
		const game = new Play({ spec, questions: [question], seed: 5, width })
		const bodies = new Bodies({ you: spec.you })
		let arm: { side: "l" | "r"; at: Spot } = { side: "l", at: DOWN.l }
		let x = 0
		for (let i = 0; i < 40 * 30; i++) {
			const stance: Stance = { x, [arm.side]: arm.at }
			const input = bodies.read([person(stance, frame)], i / 30, width, frame.aspect)
			const events = game.step(1 / 30, input)
			if (events.some((event) => event.t === "wrong")) return "wrong"
			if (events.some((event) => event.t === "right")) return "right"
			const goal = game.things.find((thing) => game.isRight(thing.key))
			if (goal === undefined) continue
			if (spec.you === "slide") {
				const at = input.heroes[0]!.x! * width
				x = Math.max(
					-1.4,
					Math.min(1.4, x + Math.sign(goal.x - at) * (Math.abs(goal.x - at) > 20 ? 0.05 : 0)),
				)
				continue
			}
			// as a player does: watch the hand on the screen, and move it toward the thing
			const side = goal.x < width / 2 ? "l" : "r"
			const shoulder = side === "l" ? -0.35 : 0.35
			const want: Spot = [((goal.x / width) * 2 - 1) * 1.15, (goal.y / HEIGHT) * 1.5 - 0.85]
			const [dx, dy] = [want[0] - shoulder, want[1]]
			const long = Math.max(1, Math.hypot(dx, dy) / ARM)
			arm = {
				side,
				at: spot(side === arm.side ? arm.at : DOWN[side], [shoulder + dx / long, dy / long], 0.3),
			}
		}
		return "nothing"
	}

	for (const [name, frame] of Object.entries(FRAMES))
		test(name, () => {
			const missed: string[] = []
			for (const id of ["hold", "pop", "orbit", "catch"]) {
				const { spec } = PLAY_STYLES.find((style) => style.id === id)!
				for (let right = 0; right < 6; right++) {
					const got = reach(frame, spec, right)
					// touching things that wander, one may be brushed on the way; it must never be out of reach
					if (got === "nothing" || (got === "wrong" && id === "hold"))
						missed.push(`${id} ${right}: ${got}`)
				}
			}
			expect(missed).toEqual([])
		})

	test("things can be carried to every place, over the others, and past a moment out of sight", () => {
		for (const bin of [0, 1, 2, 3]) {
			const sort = fromRound({
				aim: "sort",
				say: "Where does it go?",
				bins: ["a", "b", "c", "d"].map((text) => ({ text })),
				items: [{ text: "x", bin }],
			})
			const game = new Play({
				spec: { you: "hands", things: { path: "still" } },
				questions: [sort],
				seed: 2,
			})
			const bodies = new Bodies({ you: "hands" })
			const events: PlayEvent[] = []
			let from: Spot = [-1, 1]
			let carriedFor = 0
			for (let i = 0; i < 12 * 30; i++) {
				const thing = game.things[0]
				const goal = thing?.carried ? game.bins[bin] : thing
				if (thing?.carried) carriedFor++
				if (goal) {
					const want: Spot = [((goal.x / 1600) * 2 - 1) * 1.15, (goal.y / HEIGHT) * 1.5 - 0.85]
					from = spot(from, want, 0.12)
				}
				const lost = carriedFor > 2 && carriedFor < 8
				const pose = person({ r: lost ? null : from }, MIDDLE)
				events.push(...game.step(1 / 30, bodies.read([pose], i / 30, 1600)))
			}
			expect([bin, events.some((event) => event.t === "done")]).toEqual([bin, true])
			expect(events.filter((event) => event.t === "wrong")).toEqual([])
		}
	})

	test("a swing of the arm slices what it goes through, and a slow hand doesn't", () => {
		const slice = (seconds: number) => {
			const { inputs } = watch(
				{ you: "hands" },
				(t) => ({ r: spot([1.2, -0.7], [0.5, 0.3], ease(t, 1, seconds)) }),
				{ fps: 15 },
			)
			return inputs.some((input) => input.hands.some((hand) => hand.swipe))
		}
		expect(slice(0.25)).toBe(true)
		expect(slice(1.5)).toBe(false)
	})

	test("flying goes up with the arms, one or both, and across with a step", () => {
		const fly = (motion: Motion) => watch({ you: "steer" }, motion).last.heroes[0]!
		expect(fly(still)).toMatchObject({ x: 0.5, y: 1 })
		expect(fly(() => ({ l: [-0.5, -0.95], r: [0.5, -0.95] })).y!).toBeLessThan(0.1)
		expect(fly(() => ({ r: [0.9, -0.8] })).y!).toBeLessThan(0.2)
		expect(fly((t) => ({ x: 1.3 * ease(t, 0.5, 0.5) })).x!).toBeGreaterThan(0.95)
		expect(fly((t) => ({ x: -1.3 * ease(t, 0.5, 0.5) })).x!).toBeLessThan(0.05)
	})
})

describe("several people", () => {
	const at = (x: number): Frame => ({ ...MIDDLE, size: 0.12, at: [x, 0.4] })
	test("two who cross over stay who they are, though the camera loses them as they pass", () => {
		const bodies = new Bodies({ you: "slide" })
		const pair = (i: number) => [person({}, at(0.25 + i / 120)), person({}, at(0.75 - i / 120))]
		let players: readonly number[] = []
		for (let i = 0; i <= 60; i++) {
			if (i > 25 && i < 35) continue
			const now = bodies.read(i % 2 ? pair(i) : pair(i).toReversed(), i / 30, 1600)
			const heroes = i % 2 ? now.heroes : now.heroes.toReversed()
			if (i === 0) players = heroes.map((hero) => hero.player)
		}
		expect(players.toSorted((a, b) => a - b)).toEqual([0, 1])
		expect(bodies.read([pair(60)[0]!], 2.1, 1600).heroes[0]!.player).toBe(players[0]!)
		expect(bodies.read([pair(60)[1]!], 2.2, 1600).heroes[0]!.player).toBe(players[1]!)
	})

	test("one who is lost for a moment is still themselves, and is forgotten after a while", () => {
		const bodies = new Bodies({ you: "slide" })
		const pair = [person({}, at(0.25)), person({}, at(0.75))]
		for (let t = 0; t < 1; t += 1 / 30) bodies.read(pair, t, 1600)
		expect(bodies.read([pair[1]!], 1.1, 1600).heroes.map((hero) => hero.player)).toEqual([1])
		expect(
			bodies
				.read(pair.toReversed(), 1.3, 1600)
				.heroes.map((h) => h.player)
				.toSorted((a, b) => a - b),
		).toEqual([0, 1])
		bodies.read([], 4, 1600)
		expect(bodies.players).toBe(0)
	})
})

describe("the check before a camera game", () => {
	const fit = (you: You, frame: Frame, stance: Stance = {}, seated = false): Fit =>
		watch({ you, seated }, () => stance, { frame, seconds: 1 }).bodies.fit

	test("says what to do, and nothing more once everything can be seen", () => {
		expect(new Bodies({ you: "hands" }).fit).toBe("nobody")
		expect(fit("hands", MIDDLE)).toBe("good")
		expect(fit("hands", CHILD_FAR)).toBe("good")
		expect(fit("hands", CLOSE)).toBe("good")
		expect(fit("hands", { ...MIDDLE, size: 0.42 })).toBe("back")
		expect(fit("hands", { ...MIDDLE, at: [0.5, 0.1] })).toBe("back")
		expect(fit("hands", { ...MIDDLE, size: 0.05 })).toBe("closer")
		expect(fit("hands", { ...MIDDLE, at: [0.1, 0.4] })).toBe("middle")
		expect(fit("hands", MIDDLE, { l: null, r: null })).toBe("hands")
		const table: Frame = { ...MIDDLE, hidden: ["feet", "hips"] }
		expect(fit("hands", table)).toBe("good")
		expect(fit("body", table)).toBe("back")
		expect(fit("body", table, {}, true)).toBe("good")
	})

	test("one hand up high is ready; a hand at the face isn't", () => {
		const raised = (r: Spot) => watch({ you: "hands" }, () => ({ r })).bodies.raised
		expect(raised([0.4, -0.95])).toBeGreaterThan(1)
		expect(raised([0.1, -0.45])).toBe(0)
	})
})

test("shapes of the picture make no difference to where a hand is", () => {
	const where = (aspect: number) =>
		watch({ you: "hands" }, () => ({ r: [0.8, -0.3] }), {
			frame: { ...MIDDLE, size: 0.14, aspect },
		}).last.hands[0]!
	for (const aspect of [3 / 4, 16 / 9]) {
		expect(where(aspect).x).toBeCloseTo(where(4 / 3).x, 0)
		expect(where(aspect).y).toBeCloseTo(where(4 / 3).y, 0)
	}
})
