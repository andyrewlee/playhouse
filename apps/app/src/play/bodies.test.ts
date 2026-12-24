/** Moves read from drawn-up bodies: no camera, no tracker. */
import { describe, expect, test } from "bun:test"
import type { Move, You } from "@playhouse/curriculum"
import { Bodies, type Joint, type Pose } from "./bodies"

interface Stance {
	/** Middle of the body and how big it is, in the camera's picture. */
	x?: number
	y?: number
	size?: number
	/** Wrists from the middle of the shoulders, in body sizes. */
	hands?: readonly [readonly [number, number], readonly [number, number]]
}

const DOWN = [
	[0.5, 1],
	[-0.5, 1],
] as const

function person({ x = 0.5, y = 0.4, size = 0.2, hands = DOWN }: Stance = {}): Pose {
	const at = (dx: number, dy: number): Joint => ({ x: x + dx * size, y: y + dy * size, score: 0.9 })
	const joints: Joint[] = Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0 }))
	joints[0] = at(0, -0.5)
	joints[5] = at(0.35, 0)
	joints[6] = at(-0.35, 0)
	joints[9] = at(...(hands[0] as [number, number]))
	joints[10] = at(...(hands[1] as [number, number]))
	joints[11] = at(0.25, 1)
	joints[12] = at(-0.25, 1)
	return joints
}

/** Plays stances, each held for some seconds at 30 looks a second. */
function act(you: You, script: readonly (readonly [Stance, number])[]) {
	const bodies = new Bodies(you)
	const moves: Move[] = []
	const inputs = []
	let time = 0
	for (const [stance, seconds] of script)
		for (let i = 0; i < seconds * 30; i++) {
			time += 1 / 30
			const input = bodies.read([person(stance)], time, 1600)
			moves.push(...input.moves)
			inputs.push(input)
		}
	return { moves, last: inputs.at(-1)!, inputs, bodies }
}

const stand: readonly [Stance, number] = [{}, 0.6]
const UP = [
	[0.4, -1],
	[-0.4, -1],
] as const
const WIDE = [
	[0.8, 0.2],
	[-0.8, 0.2],
] as const
const TOGETHER = [
	[0.05, 0.2],
	[-0.05, 0.2],
] as const

describe("whole moves", () => {
	const once = (stance: Stance, seconds = 0.4) =>
		act("body", [stand, [stance, seconds], stand]).moves

	test("each move is seen once, and standing is none", () => {
		expect(once({})).toEqual([])
		expect(once({ y: 0.33 }, 0.25)).toEqual(["jump"])
		expect(once({ y: 0.52 }, 0.6)).toEqual(["squat"])
		expect(once({ hands: UP })).toEqual(["hands-up"])
		// the picture isn't mirrored: a step to the child's own right goes to the picture's left
		expect(once({ x: 0.3 })).toEqual(["right"])
		expect(once({ x: 0.7 })).toEqual(["left"])
		expect(
			act("body", [stand, [{ hands: WIDE }, 0.3], [{ hands: TOGETHER }, 0.2], stand]).moves,
		).toEqual(["clap"])
	})

	test("a small child far off does the same moves as one close by", () => {
		const small = { size: 0.08, y: 0.5 }
		const { moves } = act("body", [
			[small, 0.6],
			[{ ...small, y: 0.47 }, 0.25],
			[small, 0.6],
		])
		expect(moves).toEqual(["jump"])
	})

	test("two jumps are two", () => {
		const jump: readonly [Stance, number] = [{ y: 0.33 }, 0.2]
		expect(act("body", [stand, jump, stand, jump, stand]).moves).toEqual(["jump", "jump"])
	})
})

describe("hands and heroes", () => {
	test("a hand is where the child sees it, like a mirror", () => {
		const { last } = act("hands", [
			[
				{
					hands: [
						[1, 0],
						[-0.5, 1],
					],
				},
				0.6,
			],
		])
		const reaching = last.hands.find((hand) => hand.id === "0l")!
		expect(reaching.x).toBeLessThan(800)
		expect(reaching.by).toBe("body")
	})

	test("stepping aside slides the hero; raising arms flies it up; a jump jumps", () => {
		expect(act("slide", [[{ x: 0.25 }, 0.8]]).last.heroes[0]!.x!).toBeGreaterThan(0.8)
		const low = act("steer", [stand]).last.heroes[0]!.y!
		const high = act("steer", [stand, [{ hands: UP }, 0.5]]).last.heroes[0]!.y!
		expect(high).toBeLessThan(low - 0.5)
		const { inputs } = act("hop", [stand, [{ y: 0.33 }, 0.25], stand])
		expect(inputs.filter((input) => input.heroes[0]?.jump)).toHaveLength(1)
	})

	test("two people are two players, and one who is lost for a moment is still themselves", () => {
		const bodies = new Bodies("slide")
		const pair = [person({ x: 0.25 }), person({ x: 0.75 })]
		for (let t = 0; t < 1; t += 1 / 30) bodies.read(pair, t, 1600)
		const alone = bodies.read([pair[1]!], 1.1, 1600)
		expect(alone.heroes.map((hero) => hero.player)).toEqual([1])
		const both = bodies.read([pair[1]!, pair[0]!], 1.3, 1600)
		expect(both.heroes.map((hero) => hero.player)).toEqual([1, 0])
		bodies.read([], 4, 1600)
		expect(bodies.players).toBe(0)
	})
})
