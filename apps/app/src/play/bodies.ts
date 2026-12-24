/**
 * From where people's joints are to what a game understands (engine.ts `Input`): hands, heroes and
 * whole moves. Pure, so it is tested with drawn-up bodies and no camera.
 *
 * Points are 0 to 1 across and down the camera's picture, not mirrored; the game is, like a mirror.
 * Each person is measured by their own size (shoulder to hip), so a small child near and a tall one
 * further off do the same moves.
 */
import type { Move, You } from "@playhouse/curriculum"
import { HEIGHT, type Hand, type Input } from "./engine"

export interface Joint {
	readonly x: number
	readonly y: number
	/** 0 to 1: how sure the tracker is. */
	readonly score: number
}
/** One person's 17 joints, in MoveNet's order. */
export type Pose = readonly Joint[]

const NOSE = 0
const LEFT_SHOULDER = 5
const RIGHT_SHOULDER = 6
const LEFT_WRIST = 9
const RIGHT_WRIST = 10
const LEFT_HIP = 11
const RIGHT_HIP = 12

const SURE = 0.3
export const MOST_PLAYERS = 4
/** A person may go unseen this long and still be the same player. */
const FORGET_SECONDS = 1.5

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
/** The middle of the picture fills the screen: nobody can reach its very edges. */
const spread = (v: number, from: number, to: number) => clamp((v - from) / (to - from), 0, 1)

interface Body {
	readonly player: number
	seen: number
	/** The middle of the shoulders, smoothed. */
	x: number
	y: number
	/** Where they stand when nothing is happening. */
	restX: number
	restY: number
	/** Shoulders to hips. */
	size: number
	hands: Map<string, { x: number; y: number; speed: number }>
	/** The moves they are in the middle of: each counts once, until they come back from it. */
	doing: Set<Move>
	/** Hands have been apart since the last clap. */
	apart: boolean
	lowSince: number | null
}

export class Bodies {
	private bodies: Body[] = []
	private last: number | null = null

	constructor(
		private readonly you: You,
		private readonly most = MOST_PLAYERS,
	) {}

	get players(): number {
		return this.bodies.length
	}

	/** What everybody in the picture is doing at `time` (seconds). `width` is the game's. */
	read(poses: readonly Pose[], time: number, width: number): Input {
		const dt = clamp(this.last === null ? 1 / 30 : time - this.last, 1 / 120, 0.25)
		this.last = time
		const hands: Hand[] = []
		const heroes: Input["heroes"][number][] = []
		const moves: Move[] = []
		const free = new Set(this.bodies)
		for (const pose of poses) {
			const torso = measure(pose)
			if (torso === undefined) continue
			const body = this.match(torso, free, time)
			if (body === undefined) continue
			free.delete(body)
			body.seen = time
			const near = 1 - Math.exp(-dt * 14)
			body.x += (torso.x - body.x) * near
			body.y += (torso.y - body.y) * near
			body.size += (torso.size - body.size) * (1 - Math.exp(-dt * 3))
			const found = this.moves(body, pose, time)
			// where they rest follows them slowly, and not at all in the middle of a move
			const settle = found.busy ? 0 : 1 - Math.exp(-dt * 0.7)
			body.restX += (body.x - body.restX) * settle
			body.restY += (body.y - body.restY) * (body.y > body.restY ? settle : settle * 0.5)
			moves.push(...found.fresh)
			for (const [name, index] of [
				["l", LEFT_WRIST],
				["r", RIGHT_WRIST],
			] as const) {
				const wrist = pose[index]
				const id = `${body.player}${name}`
				if (wrist === undefined || wrist.score < SURE) {
					body.hands.delete(id)
					continue
				}
				const to = {
					x: spread(1 - wrist.x, 0.08, 0.92) * width,
					y: spread(wrist.y, 0.06, 0.8) * HEIGHT,
				}
				const had = body.hands.get(id)
				const hand = had ?? { ...to, speed: 0 }
				const follow = 1 - Math.exp(-dt * 20)
				const next = {
					x: hand.x + (to.x - hand.x) * follow,
					y: hand.y + (to.y - hand.y) * follow,
				}
				const speed = Math.hypot(next.x - hand.x, next.y - hand.y) / dt
				body.hands.set(id, { ...next, speed })
				if (this.you === "hands") hands.push({ id, ...next, speed, by: "body", tap: false })
			}
			if (this.you === "slide")
				heroes.push({ player: body.player, x: spread(1 - body.x, 0.18, 0.82) })
			else if (this.you === "steer") heroes.push({ player: body.player, ...steering(body, pose) })
			else if (this.you === "hop")
				heroes.push({ player: body.player, jump: found.fresh.includes("jump") })
		}
		this.bodies = this.bodies.filter((body) => time - body.seen < FORGET_SECONDS)
		return { hands, heroes, moves: this.you === "body" ? moves : [] }
	}

	/** The player this is, by where they were; or a new one, while there is room. */
	private match(torso: Torso, free: ReadonlySet<Body>, time: number): Body | undefined {
		let best: Body | undefined
		let near = 0.3
		for (const body of free) {
			const away = Math.hypot(body.x - torso.x, body.y - torso.y)
			if (away < near) {
				best = body
				near = away
			}
		}
		if (best) return best
		if (this.bodies.length >= this.most) return undefined
		const taken = new Set(this.bodies.map((body) => body.player))
		const player = Array.from({ length: this.most }, (_, i) => i).find((i) => !taken.has(i))!
		const body: Body = {
			player,
			seen: time,
			...torso,
			restX: torso.x,
			restY: torso.y,
			hands: new Map(),
			doing: new Set(),
			apart: false,
			lowSince: null,
		}
		this.bodies.push(body)
		return body
	}

	private moves(body: Body, pose: Pose, time: number): { fresh: Move[]; busy: boolean } {
		const up = (body.restY - body.y) / body.size
		// mirrored: the child's own right is the screen's right
		const right = (body.restX - body.x) / body.size
		const left = pose[LEFT_WRIST]
		const other = pose[RIGHT_WRIST]
		const nose = pose[NOSE]
		const wrists = sure(left) && sure(other)
		const high = wrists && sure(nose) && left.y < nose.y && other.y < nose.y
		const gap = wrists ? Math.hypot(left.x - other.x, left.y - other.y) / body.size : Infinity
		if (wrists && gap > 0.9) body.apart = true
		const clapped = body.apart && gap < 0.4 && !high
		if (clapped) body.apart = false
		if (up < -0.38) body.lowSince ??= time
		else if (up > -0.2) body.lowSince = null
		const now: Partial<Record<Move, boolean>> = {
			jump: up > 0.2,
			squat: body.lowSince !== null && time - body.lowSince > 0.2,
			left: right < -0.6,
			right: right > 0.6,
			"hands-up": high,
			clap: clapped,
		}
		// come back most of the way before the same move counts again
		const over: Partial<Record<Move, boolean>> = {
			jump: up < 0.08,
			squat: up > -0.2,
			left: right > -0.35,
			right: right < 0.35,
			"hands-up": !high,
			clap: true,
		}
		const fresh: Move[] = []
		for (const move of Object.keys(now) as Move[]) {
			if (body.doing.has(move)) {
				if (over[move]) body.doing.delete(move)
			} else if (now[move]) {
				body.doing.add(move)
				fresh.push(move)
			}
		}
		const busy = up > 0.08 || up < -0.2 || Math.abs(right) > 0.35
		return { fresh, busy }
	}
}

interface Torso {
	readonly x: number
	readonly y: number
	readonly size: number
}

const sure = (joint: Joint | undefined): joint is Joint =>
	joint !== undefined && joint.score >= SURE

function measure(pose: Pose): Torso | undefined {
	const [ls, rs, lh, rh] = [LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_HIP, RIGHT_HIP].map((i) => pose[i])
	if (!sure(ls) || !sure(rs)) return undefined
	const x = (ls.x + rs.x) / 2
	const y = (ls.y + rs.y) / 2
	// hips can be under a table: shoulders alone give a size good enough
	const size =
		sure(lh) && sure(rh)
			? Math.hypot((lh.x + rh.x) / 2 - x, (lh.y + rh.y) / 2 - y)
			: Math.hypot(ls.x - rs.x, ls.y - rs.y) * 1.3
	return size < 0.04 ? undefined : { x, y, size }
}

/** Flying: step to the side to go across, raise your arms to go up. */
function steering(body: Body, pose: Pose): { x: number; y?: number } {
	const wrists = [pose[LEFT_WRIST], pose[RIGHT_WRIST]].filter(sure)
	const x = spread(1 - body.x, 0.18, 0.82)
	if (wrists.length === 0) return { x }
	const y = wrists.reduce((sum, wrist) => sum + wrist.y, 0) / wrists.length
	return { x, y: spread((y - body.y) / body.size, -1, 0.9) }
}
