/**
 * From where people's joints are to what a game understands (engine.ts `Input`): hands, heroes and
 * whole moves. Pure, so it is tested with drawn-up bodies and no camera.
 *
 * Joints come as 0 to 1 across and down the camera's picture, not mirrored; the game is, like a
 * mirror. Everything here is measured in the person's own size (shoulders to hips), whatever the
 * picture's shape, so a small child far off and a tall one close by do the same moves and reach the
 * same places.
 *
 * Nothing counts unless it is meant. Arms that hang, rest on hips or a table, are folded or scratch a
 * nose are not reaching; swaying is not stepping; hands that pass each other are not a clap; standing
 * up is not a jump. `motion.test.ts` holds a case for each.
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
const LEFT_KNEE = 13
const RIGHT_KNEE = 14
const LEFT_ANKLE = 15
const RIGHT_ANKLE = 16

const SURE = 0.3
export const MOST_PLAYERS = 4
/** A person may go unseen this long and still be the same player. */
const FORGET_SECONDS = 1.5

// Distances from here on are in body sizes, speeds in body sizes a second.

/** How far a hand goes from the shoulders to reach each side, the top and the bottom of the game. */
const REACH = { side: 1.15, up: 0.85, down: 0.65 }
/** A hand this near its own hip is resting. It has to come a little further out to count again. */
const AT_REST = { in: 0.55, out: 0.66 }
/**
 * In front of the body a hand may be pointing or may be fidgeting, so it has to stay longer, in
 * seconds; and longer still at the face, where noses get scratched.
 */
const IN_FRONT = { side: 0.4, up: 0.75, down: 0.8, stay: 0.75 }
const AT_FACE = { below: 0.12, near: 0.3, stay: 1.6 }
const SWIPE_SPEED = 2.4
/** A step to the side that takes the hero to the edge, and how much swaying is no step at all. */
const STEP = { edge: 1.3, sway: 0.2 }
const LEAN = { edge: 0.55, sway: 0.12 }
/** Somebody who has stayed out of place this long stands there now. */
const NEW_PLACE_SECONDS = 6
/**
 * Marching: one foot (or knee) lifted this much more than the other, then the other, soon enough. In a
 * chair, or when no legs can be seen, the arms pump up and down in turn.
 */
const MARCH = { legs: 0.2, arms: 0.45, turn: 1.3, stopped: 1.1 }
/** Freezing: quite still for a while, soon after this many steps. Somebody who never marched isn't freezing. */
const FREEZE = { steps: 4, seconds: 0.7, within: 2.5, arm: 1.3, leg: 0.7, body: 0.5 }
const CLAP = { apart: 0.9, together: 0.42, speed: 3 }

/** How well the camera sees the players, for the set-up check: what to do about it, or "good". */
export type Fit = "nobody" | "another" | "back" | "closer" | "middle" | "hands" | "good"

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

interface Point {
	readonly x: number
	readonly y: number
}

interface Arm {
	/** From the middle of the shoulders, in body sizes, and right is the screen's right. */
	x: number
	y: number
	speed: number
	resting: boolean
	/** How far it has swung out in the open since it was last slow. */
	swing: number
}

interface Body {
	readonly player: number
	/** Of two who take turns: on the screen's left, 0, or right, 1. */
	place: number
	seen: number
	/** The middle of the shoulders, smoothed, in picture heights, and how fast it goes. */
	x: number
	y: number
	vx: number
	/** Up is more, in body sizes a second. */
	rising: number
	/** When it last went up fast. */
	rose: number
	/** Where they stood when the game began. */
	home: number
	/** Where they stand when nothing is happening. */
	restX: number
	restY: number
	/** The lower ankle, when standing. */
	floor: number | null
	/** When the feet were last well apart, one up and one down, as in running. */
	strode: number
	landed: number
	size: number
	arms: Map<"l" | "r", Arm>
	/** Up and down for flying: kept while the hands are only passing. */
	height: number
	/** The moves they are in the middle of: each counts once, until they come back from it. */
	doing: Set<Move>
	/** The hands on their way together: which way apart they were, and how fast they have closed. */
	clap: { readonly from: Point; fastest: number; gap: number; middle: Point } | null
	lowSince: number | null
	busySince: number | null
	headUp: number
	raisedSince: number | null
	/** Steps in a row, when the last was, and which side was up in it. */
	steps: number
	stepped: number
	side: { legs: Side | null; arms: Side | null }
	/** What they march with: legs and arms going together are one march. */
	with: "legs" | "arms" | null
	/** How far the left leg was above the right at the last look. */
	leg: number
	/** When any part last moved. */
	stirred: number
}
type Side = "l" | "r"

export interface BodiesOptions {
	readonly you: You
	readonly most?: number
	/** Playing in a chair: leaning is stepping, both hands up is jumping, ducking is squatting. */
	readonly seated?: boolean
	/** Two players who take turns, side by side: 0 stands on the screen's left, 1 on its right. */
	readonly two?: boolean
}

export class Bodies {
	/** How well the players can be seen. */
	fit: Fit = "nobody"
	/** Seconds that somebody has held a hand up high. */
	raised = 0
	/** Whose turn it is, when two take turns: only that one answers. */
	turn = 0
	private bodies: Body[] = []
	private last: number | null = null
	private readonly you: You
	private readonly most: number
	private readonly seated: boolean
	private readonly two: boolean

	constructor({ you, two = false, most = two ? 2 : MOST_PLAYERS, seated = false }: BodiesOptions) {
		this.two = two
		this.you = you
		this.most = most
		this.seated = seated
	}

	get players(): number {
		return this.bodies.length
	}

	/** Where everybody is now is where they start from. */
	settle(): void {
		for (const body of this.bodies) {
			body.home = body.restX = body.x
			body.restY = body.y
			body.steps = 0
		}
	}

	/**
	 * What everybody in the picture is doing at `time` (seconds). `width` is the game's, and `aspect`
	 * the picture's width over its height.
	 */
	read(poses: readonly Pose[], time: number, width: number, aspect = 4 / 3): Input {
		const dt = clamp(this.last === null ? 1 / 30 : time - this.last, 1 / 120, 0.25)
		this.last = time
		const hands: Hand[] = []
		const heroes: Input["heroes"][number][] = []
		const moves: Move[] = []
		const fits: Fit[] = []
		this.raised = 0
		let steps = 0
		let froze = false
		const people = poses.flatMap((pose) => {
			const person = measure(pose, aspect)
			return person === undefined ? [] : [person]
		})
		const matched = this.match(people, time)
		this.takeSides()
		for (const [person, body] of matched) {
			this.follow(body, person, dt, time)
			const room = {
				left: (aspect - body.x) / body.size,
				right: body.x / body.size,
				up: (body.y - 0.02) / body.size,
				down: (0.98 - body.y) / body.size,
			}
			for (const side of ["l", "r"] as const) {
				const was = body.arms.get(side)
				const arm = this.arm(body, person, side, dt)
				if (arm === undefined || this.you !== "hands" || !this.answers(body)) continue
				const front = inFront(arm)
				// both in front of the body: folded, clasped, or behind the head
				const other = body.arms.get(side === "l" ? "r" : "l")
				if (arm.resting || (front && other !== undefined && !other.resting && inFront(other)))
					continue
				const at = (p: Point) => onScreen(p, room, width)
				const here = at(arm)
				hands.push({
					id: `${body.player}${side}`,
					...here,
					from: was === undefined ? here : at(was),
					speed: arm.speed * (width / (2 * REACH.side)),
					by: "body",
					tap: false,
					swipe: arm.speed > SWIPE_SPEED && (!front || arm.swing > 0.5),
					stay: atFace(arm, person) ? AT_FACE.stay : front ? IN_FRONT.stay : undefined,
				})
			}
			const fresh = this.moves(body, person, time, dt)
			const stepped = this.you === "body" && this.step(body, person, time, dt)
			fits.push(this.fitOf(body, person, room))
			if (body.raisedSince !== null) this.raised = Math.max(this.raised, time - body.raisedSince)
			if (!this.answers(body)) {
				// marching while the other has their turn is only fun
				body.steps = 0
				continue
			}
			moves.push(...fresh)
			if (this.you === "body") {
				if (stepped) steps++
				if (freezing(body, time)) {
					body.steps = 0
					froze = true
				}
			}
			// two who take turns have one hero between them
			const player = this.two ? 0 : body.player
			if (this.you === "slide") heroes.push({ player, x: this.across(body, room) })
			else if (this.you === "steer")
				heroes.push({ player, x: this.across(body, room), y: flying(body) })
			else if (this.you === "hop")
				heroes.push({
					player,
					jump: fresh.includes(this.seated ? "hands-up" : "jump"),
				})
		}
		this.bodies = this.bodies.filter((body) => time - body.seen < FORGET_SECONDS)
		// one person in a good place is enough to play, unless two take turns
		if (this.two && fits.length > 0)
			this.fit = fits.length < 2 ? "another" : (fits.find((fit) => fit !== "good") ?? "good")
		else this.fit = fits.includes("good") ? "good" : (fits[0] ?? "nobody")
		if (this.you !== "body") return { hands, heroes, moves: [] }
		const on = this.bodies.some((body) => body.steps >= 2 && time - body.stepped < MARCH.stopped)
		return { hands, heroes, moves, march: { steps, on, froze: froze && !on } }
	}

	/**
	 * Which of two is on the left. They are told apart by where they stand and nothing else, so when
	 * they change places they change turns too; while they pass each other they stay who they were.
	 */
	private takeSides(): void {
		const [a, b] = this.bodies
		if (!this.two || a === undefined || b === undefined) return
		if (a.place !== b.place && Math.abs(a.x - b.x) < Math.max(a.size, b.size)) return
		// the picture isn't mirrored: further along in it is further left on the screen
		a.place = a.x > b.x ? 0 : 1
		b.place = 1 - a.place
	}

	/** Whether what somebody does counts now. Somebody alone in the picture has every turn. */
	private answers(body: Body): boolean {
		return !this.two || this.bodies.length < 2 || body.place === this.turn
	}

	/** Whether another step of a march has just been made: the other side went up, soon after the last. */
	private step(body: Body, person: Person, time: number, dt: number): boolean {
		const legs = person.legs
		if (legs !== null) {
			if (Math.abs(legs - body.leg) / dt > FREEZE.leg) body.stirred = time
			body.leg = legs
		}
		const { l, r } = person.wrists
		const arms = l !== null && r !== null ? (r.y - l.y) / body.size : null
		for (const arm of body.arms.values()) if (arm.speed > FREEZE.arm) body.stirred = time
		if (Math.hypot(body.vx / body.size, body.rising) > FREEZE.body) body.stirred = time
		if (time - body.stepped > FREEZE.within) body.steps = 0
		let stepped = false
		for (const [part, lift, enough] of [
			["legs", legs, MARCH.legs],
			["arms", this.seated || legs === null ? arms : null, MARCH.arms],
		] as const) {
			if (lift === null || Math.abs(lift) < enough) continue
			const side = lift > 0 ? "l" : "r"
			const was = body.side[part]
			if (side === was) continue
			body.side[part] = side
			const live = time - body.stepped < MARCH.turn
			if (live && body.steps > 0 && body.with !== part) continue
			body.with = part
			if (!live) body.steps = 0
			else stepped ||= was !== null
			body.stepped = time
		}
		if (stepped) body.steps++
		return stepped
	}

	/** Who is who: each person is the player nearest to where that player was going, or a new one. */
	private match(people: readonly Person[], time: number): [Person, Body][] {
		const pairs = people
			.flatMap((person) =>
				this.bodies.map((body) => {
					const gone = Math.min(time - body.seen, 0.4)
					const far = away(person, { x: body.x + body.vx * gone, y: body.y })
					return { person, body, far }
				}),
			)
			.filter(({ body, far }) => far < Math.max(0.15, body.size * 2))
			.toSorted((a, b) => a.far - b.far)
		const out = new Map<Person, Body>()
		const taken = new Set<Body>()
		for (const { person, body } of pairs) {
			if (out.has(person) || taken.has(body)) continue
			out.set(person, body)
			taken.add(body)
		}
		for (const person of people) {
			if (out.has(person) || this.bodies.length >= this.most) continue
			const numbers = new Set(this.bodies.map((body) => body.player))
			const player = Array.from({ length: this.most }, (_, i) => i).find((i) => !numbers.has(i))!
			const { x, y, size } = person
			const body: Body = {
				player,
				place: 0,
				seen: time,
				x,
				y,
				size,
				vx: 0,
				rising: 0,
				rose: -Infinity,
				home: x,
				restX: x,
				restY: y,
				floor: person.ankles === null ? null : Math.max(...person.ankles),
				strode: -Infinity,
				landed: -Infinity,
				arms: new Map(),
				height: 1,
				doing: new Set(),
				clap: null,
				lowSince: null,
				busySince: null,
				headUp: person.head,
				raisedSince: null,
				steps: 0,
				stepped: -Infinity,
				side: { legs: null, arms: null },
				with: null,
				leg: person.legs ?? 0,
				stirred: time,
			}
			this.bodies.push(body)
			out.set(person, body)
		}
		return [...out]
	}

	private follow(body: Body, person: Person, dt: number, time: number): void {
		body.seen = time
		const near = 1 - Math.exp(-dt * 18)
		const [x, y] = [body.x, body.y]
		body.x += (person.x - x) * near
		body.y += (person.y - y) * near
		body.vx = (body.x - x) / dt
		body.rising = (y - body.y) / body.size / dt
		if (body.rising > 1) body.rose = time
		// bending over makes somebody look shorter for a while; they are as big as when they stand
		const low = body.lowSince !== null || (body.restY - body.y) / body.size < -0.12
		const rate = person.size > body.size ? 3 : low ? 0 : 0.6
		body.size += (person.size - body.size) * (1 - Math.exp(-dt * rate))
	}

	private arm(body: Body, person: Person, side: "l" | "r", dt: number): Arm | undefined {
		const wrist = person.wrists[side]
		if (wrist === null) {
			body.arms.delete(side)
			return undefined
		}
		const to = { x: (body.x - wrist.x) / body.size, y: (wrist.y - body.y) / body.size }
		const hip = { x: side === "l" ? -0.22 : 0.22, y: 1 }
		const had = body.arms.get(side)
		// steady when slow, quick when quick
		const fast = had === undefined ? 0 : away(to, had) / dt
		const near = 1 - Math.exp(-dt * clamp(10 + fast * 4, 10, 45))
		const x = had === undefined ? to.x : had.x + (to.x - had.x) * near
		const y = had === undefined ? to.y : had.y + (to.y - had.y) * near
		const speed = had === undefined ? 0 : away({ x, y }, had) / dt
		const resting =
			away({ x, y }, hip) < (had?.resting === false ? AT_REST.in : AT_REST.out) || y > 0.85
		const open = !resting && !inFront({ x, y })
		const swing = speed < 1 ? 0 : (had?.swing ?? 0) + (open ? speed * dt : 0)
		const arm = { x, y, speed, resting, swing }
		body.arms.set(side, arm)
		return arm
	}

	/** Where stepping (or leaning) has taken the hero, 0 to 1. The edges are never out of the picture. */
	private across(body: Body, room: Room): number {
		const { edge, sway } = this.seated ? LEAN : STEP
		const right = (body.home - body.x) / body.size
		const far = right > 0 ? room.right + right : room.left - right
		const reach = clamp(far - 0.5, sway + 0.25, edge)
		const gone = clamp((Math.abs(right) - sway) / (reach - sway), 0, 1)
		return 0.5 + (Math.sign(right) * gone) / 2
	}

	private fitOf(body: Body, person: Person, room: Room): Fit {
		const standing = !this.seated && (this.you === "hop" || this.you === "body")
		if (body.size > 0.38 || room.up < 0.95 || (standing && !person.hips)) return "back"
		if (body.size < 0.06) return "closer"
		if (Math.min(room.left, room.right) < 0.9) return "middle"
		if (person.wrists.l === null && person.wrists.r === null) return "hands"
		return "good"
	}

	/** The whole moves that have just been made. */
	private moves(body: Body, person: Person, time: number, dt: number): Move[] {
		const { l, r } = person.wrists
		const above = (wrist: Point | null) =>
			wrist !== null && (person.nose.y - wrist.y) / body.size > 0.12
		if (above(l) || above(r)) body.raisedSince ??= time
		else body.raisedSince = null

		const up = (body.restY - body.y) / body.size
		// mirrored: the child's own right is the screen's right
		const right = (body.restX - body.x) / body.size
		const [far, home] = this.seated ? [0.35, 0.18] : [0.6, 0.35]
		// landing bends the knees a little, which is no squat
		if (body.doing.has("jump")) body.landed = time
		const deep = time - body.landed < 0.5 ? 0.55 : 0.36
		const duck = body.headUp - person.head
		if (this.seated ? duck > 0.16 || up < -0.25 : up < -deep) body.lowSince ??= time
		else if (this.seated ? duck < 0.08 && up > -0.12 : up > -0.2) body.lowSince = null
		const high = above(l) && above(r)
		const now: Partial<Record<Move, boolean>> = {
			jump: !this.seated && this.jumping(body, person, up, time),
			squat: body.lowSince !== null && time - body.lowSince > 0.2,
			left: right < -far,
			right: right > far,
			"hands-up": high,
			clap: this.clapping(body, person, dt),
		}
		// come back most of the way before the same move counts again
		const over: Partial<Record<Move, boolean>> = {
			jump: up < 0.08,
			squat: body.lowSince === null,
			left: right > -home,
			right: right < home,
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

		// where they rest follows them slowly, and not at all in the middle of a move
		const busy = up > 0.08 || up < -0.15 || Math.abs(right) > home || body.lowSince !== null
		if (busy) body.busySince ??= time
		else body.busySince = null
		const moved = body.busySince !== null && time - body.busySince > NEW_PLACE_SECONDS
		const settle = moved ? 1 - Math.exp(-dt * 4) : busy ? 0 : 1 - Math.exp(-dt * 0.7)
		body.restX += (body.x - body.restX) * settle
		// down slowly, or a slow squat would take the resting place with it
		body.restY += (body.y - body.restY) * (body.y > body.restY && !moved ? settle * 0.3 : settle)
		if (!busy || moved) body.headUp += (person.head - body.headUp) * settle
		if (person.ankles !== null) {
			const floor = Math.max(...person.ankles)
			body.floor =
				body.floor === null ? floor : body.floor + (floor - body.floor) * (up > 0.08 ? 0 : 0.15)
		}
		return fresh
	}

	/** Up fast, and both feet with it. Standing up, tiptoes, waving and running are none of them. */
	private jumping(body: Body, person: Person, up: number, time: number): boolean {
		if (person.ankles !== null) {
			const [a, b] = person.ankles
			if (Math.abs(a - b) / body.size > 0.25) body.strode = time
		}
		if (time - body.rose > 0.25 || time - body.strode < 0.35) return false
		if (person.ankles === null || body.floor === null) return up > 0.3
		const [a, b] = person.ankles
		const lifted = (body.floor - Math.max(a, b)) / body.size
		return up > 0.17 && lifted > 0.07
	}

	/** Hands that were apart come together fast and stop there, the same way round as they were. */
	private clapping(body: Body, person: Person, dt: number): boolean {
		const { l, r } = person.wrists
		if (l === null || r === null) {
			body.clap = null
			return false
		}
		const gap = away(l, r) / body.size
		const way = { x: (r.x - l.x) / body.size, y: (r.y - l.y) / body.size }
		const middle = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 }
		if (gap > CLAP.apart) {
			body.clap = { from: { x: way.x / gap, y: way.y / gap }, fastest: 0, gap, middle }
			return false
		}
		const { clap } = body
		if (clap === null) return false
		const closing = (clap.gap - gap) / dt
		const going = away(middle, clap.middle) / body.size / dt
		clap.gap = gap
		clap.middle = middle
		clap.fastest = Math.max(clap.fastest, closing)
		if (gap > CLAP.together) return false
		const same = way.x * clap.from.x + way.y * clap.from.y > gap * 0.5
		// on their way past each other, not together
		if (!same && gap > 0.12) {
			body.clap = null
			return false
		}
		if (closing > Math.max(0.8, clap.fastest * 0.3) || going > 2) return false
		body.clap = null
		// beside the body or over the head, hands only pass
		const at = (middle.y - body.y) / body.size
		return clap.fastest > CLAP.speed && at > -0.5 && at < 0.75
	}
}

/** Quite still, having marched. It is told once: the steps begin again after it. */
const freezing = (body: Body, time: number): boolean =>
	body.steps >= FREEZE.steps && time - Math.max(body.stirred, body.stepped) > FREEZE.seconds

interface Room {
	readonly left: number
	readonly right: number
	readonly up: number
	readonly down: number
}

/** Where a hand is in the game. Somebody too near the edge of the picture need not reach out of it. */
function onScreen(arm: Point, room: Room, width: number): Point {
	const far = (want: number, have: number) => clamp(have - 0.05, want / 2, want)
	const side = far(REACH.side, arm.x < 0 ? room.left : room.right)
	const up = far(REACH.up, room.up)
	const down = far(REACH.down, room.down)
	return {
		x: clamp(0.5 + arm.x / (2 * side), 0, 1) * width,
		y: clamp((arm.y + up) / (up + down), 0, 1) * HEIGHT,
	}
}

const inFront = (arm: Point) =>
	Math.abs(arm.x) < IN_FRONT.side && arm.y > -IN_FRONT.up && arm.y < IN_FRONT.down

/** The wrist is a little below the fingers that scratch the nose. */
const atFace = (arm: Point, { face }: Person) =>
	away(arm, { x: face.x, y: face.y + AT_FACE.below }) < AT_FACE.near

/** Flying up and down: as high as the hands that are held out, and down when none is. */
function flying(body: Body): number {
	const arms = [...body.arms.values()]
	const out = arms.filter((arm) => !arm.resting && !inFront(arm))
	if (out.length > 0)
		body.height = clamp((sum(out.map((arm) => arm.y)) / out.length + 0.95) / 1.6, 0, 1)
	else if (arms.every((arm) => arm.resting)) body.height = 1
	return body.height
}
const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0)

/** One person's joints, in picture heights. */
interface Person extends Point {
	/** Shoulders to hips. */
	readonly size: number
	readonly wrists: { readonly l: Point | null; readonly r: Point | null }
	readonly nose: Point
	/** The nose from the shoulders, in body sizes, mirrored as arms are. */
	readonly face: Point
	/** How far the nose is above the shoulders, in body sizes. */
	readonly head: number
	readonly hips: boolean
	readonly ankles: readonly [number, number] | null
	/** How far the left foot or knee is above the right, in body sizes, whichever shows more. */
	readonly legs: number | null
}

function measure(pose: Pose, aspect: number): Person | undefined {
	const joint = (index: number): Point | null => {
		const found = pose[index]
		return found !== undefined && found.score >= SURE ? { x: found.x * aspect, y: found.y } : null
	}
	const [ls, rs] = [joint(LEFT_SHOULDER), joint(RIGHT_SHOULDER)]
	if (ls === null || rs === null) return undefined
	const [lh, rh] = [joint(LEFT_HIP), joint(RIGHT_HIP)]
	const x = (ls.x + rs.x) / 2
	const y = (ls.y + rs.y) / 2
	// hips can be under a table: shoulders alone give a size good enough
	const hips = lh !== null && rh !== null
	const size = hips
		? away({ x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 }, { x, y })
		: away(ls, rs) * 1.4
	if (size < 0.03) return undefined
	const nose = joint(NOSE) ?? { x, y: y - size * 0.5 }
	const [la, ra] = [joint(LEFT_ANKLE), joint(RIGHT_ANKLE)]
	const [lk, rk] = [joint(LEFT_KNEE), joint(RIGHT_KNEE)]
	const lifts = [
		[la, ra],
		[lk, rk],
	].flatMap(([l, r]) => (l && r ? [(r.y - l.y) / size] : []))
	return {
		x,
		y,
		size,
		wrists: { l: joint(LEFT_WRIST), r: joint(RIGHT_WRIST) },
		nose,
		face: { x: (x - nose.x) / size, y: (nose.y - y) / size },
		head: (y - nose.y) / size,
		hips,
		ankles: la !== null && ra !== null ? [la.y, ra.y] : null,
		legs: lifts.length === 0 ? null : lifts.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)),
	}
}
