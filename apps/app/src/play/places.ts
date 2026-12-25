/**
 * New questions that are answered by going somewhere or making something: points on a grid, a clock or an
 * angle to turn, rectangles to build, equations to solve, and moves to do. Pure and seeded, like the rest.
 */
import type {
	BuildRule,
	Move,
	PlayScale,
	PlaySpec,
	PointRule,
	TurnRule,
} from "@playhouse/curriculum"
import { cycle, pick, randInt, shuffle, type Rng } from "../engine/rng"
import { amount } from "./adding"
import type { Question } from "./questions"
import { equationText, stepsLeft } from "./solving"

type From<K> = Extract<PlaySpec["ask"], { from: K }>
type Point = readonly [number, number]
type Place = Extract<Question, { aim: "place" }>

const at = ([x, y]: readonly number[]) => `(${amount(x!)}, ${amount(y!)})`
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]

/** Rolls until it fits; what nothing fits gives nothing. */
function until<T>(roll: () => T, fits: (t: T) => boolean): T | undefined {
	for (let i = 0; i < 400; i++) {
		const t = roll()
		if (fits(t)) return t
	}
	return undefined
}

/** As a child reads y = mx + b, with m a fraction n/d. */
function lineText(n: number, d: number, b: number): string {
	const size = d === 1 ? (Math.abs(n) === 1 ? "" : String(Math.abs(n))) : `(${Math.abs(n)}/${d})`
	const slope = n === 0 ? "" : `${n < 0 ? "−" : ""}${size}x`
	if (slope === "") return `y = ${amount(b)}`
	return b === 0 ? `y = ${slope}` : `y = ${slope} ${b < 0 ? "−" : "+"} ${Math.abs(b)}`
}

function point(rule: PointRule, rng: Rng, size: number, below: boolean): Place | undefined {
	const low = below ? -size : 0
	const scale: PlayScale = { min: low, max: size, label: size > 6 ? 5 : 1 }
	const grid = { aim: "place", on: "grid", x: scale, y: scale } as const
	const one = (from = low, to = size) => randInt(rng, from, to)
	const inside = ([x, y]: Point) => x >= low && x <= size && y >= low && y <= size
	const some = (): Point => [one(), one()]
	const all: Point[] = []
	for (let x = low; x <= size; x++) for (let y = low; y <= size; y++) all.push([x, y])
	const off = ([x, y]: Point) => x !== 0 && y !== 0
	switch (rule) {
		case "plot": {
			// one with its numbers the other way round is another point, or mixing them up wouldn't show
			const to = until(some, ([x, y]) => x !== y && (x !== 0 || y !== 0))
			return to && { ...grid, say: `Go to ${at(to)}.`, at: [to], tells: false }
		}
		case "corner": {
			const [a, b] = [some(), some()]
			if (Math.abs(a[0] - b[0]) < 2 || Math.abs(a[1] - b[1]) < 2) return undefined
			const marks: Point[] = [a, [a[0], b[1]], [b[0], a[1]]]
			return {
				...grid,
				say: "Three corners of a rectangle are marked. Go to the fourth.",
				at: [b],
				marks,
				tells: true,
			}
		}
		case "flip": {
			const from = until(some, off)
			if (from === undefined) return undefined
			const over = pick(rng, ["x", "y"] as const)
			const to: Point = over === "x" ? [from[0], -from[1]] : [-from[0], from[1]]
			return {
				...grid,
				say: `Flip ${at(from)} over the ${over}-axis. Where does it land?`,
				at: [to],
				marks: [from],
				tells: true,
			}
		}
		case "slide": {
			const from = some()
			const by: Point = [one(-5, 5), one(-5, 5)]
			const to: Point = [from[0] + by[0], from[1] + by[1]]
			if (by[0] === 0 || by[1] === 0 || !inside(to)) return undefined
			const across = `${Math.abs(by[0])} ${by[0] < 0 ? "left" : "right"}`
			const up = `${Math.abs(by[1])} ${by[1] < 0 ? "down" : "up"}`
			return {
				...grid,
				say: `Slide ${at(from)} ${across} and ${up}. Where does it land?`,
				at: [to],
				marks: [from],
				tells: true,
			}
		}
		case "turn": {
			const from = until(some, off)
			if (from === undefined) return undefined
			const [x, y] = from
			const [how, to] = pick(rng, [
				["90° counterclockwise", [-y || 0, x]],
				["90° clockwise", [y, -x || 0]],
				["180°", [-x || 0, -y || 0]],
			] as const)
			return {
				...grid,
				say: `Turn ${at(from)} ${how} around (0, 0). Where does it land?`,
				at: [to],
				marks: [from],
				tells: true,
			}
		}
		case "scale": {
			const [n, d, text] = pick(rng, [
				[2, 1, "2"],
				[3, 1, "3"],
				[1, 2, "1/2"],
				[3, 2, "3/2"],
			] as const)
			const from = until(some, ([x, y]) => {
				const to: Point = [(x * n) / d, (y * n) / d]
				return (x !== 0 || y !== 0) && to.every(Number.isInteger) && inside(to)
			})
			return (
				from && {
					...grid,
					say: `Make a dilation from (0, 0) with scale factor ${text}. Where does ${at(from)} land?`,
					at: [[(from[0] * n) / d, (from[1] * n) / d]],
					marks: [from],
					tells: true,
				}
			)
		}
		case "slope": {
			const from: Point = [one(low + 1, size - 1), one(low + 1, size - 1)]
			const run = one(1, 3)
			const rise = one(below ? -4 : 1, 4)
			if (rise === 0 || (run > 1 && rise % run === 0) || (run === 2 && rise % 2 === 0))
				return undefined
			const on = all.filter(
				(p) => !same(p, from) && (p[1] - from[1]) * run === (p[0] - from[0]) * rise,
			)
			const slope = run === 1 ? amount(rise) : `${rise < 0 ? "−" : ""}${Math.abs(rise)}/${run}`
			return on.length === 0
				? undefined
				: {
						...grid,
						say: `A line goes through ${at(from)} with slope ${slope}. Go to another point on it.`,
						at: on,
						marks: [from],
						tells: true,
					}
		}
		case "line": {
			const [d, n, b] = [one(1, 2), one(-3, 3), one(-4, 4)]
			if (n === 0 || (d === 2 && n % 2 === 0) || (!below && (n < 0 || b < 0))) return undefined
			const on = all.filter(([x, y]) => y * d === n * x + b * d)
			return on.length < 3
				? undefined
				: { ...grid, say: `Go to a point on ${lineText(n, d, b)}.`, at: on, tells: true }
		}
		case "meet": {
			const to: Point = [one(low + 1, size - 1), one(low + 1, size - 1)]
			const [m, k] = [one(-3, 3), one(-3, 3)]
			const [b, c] = [to[1] - m * to[0], to[1] - k * to[0]]
			if (m === k || Math.abs(b) > 9 || Math.abs(c) > 9) return undefined
			return {
				...grid,
				say: `Go to where ${lineText(m, 1, b)} and ${lineText(k, 1, c)} meet.`,
				at: [to],
				tells: true,
			}
		}
	}
}

/** Makes `n` different ones, the rules in turn. */
function inTurn<R>(
	rng: Rng,
	rules: readonly R[],
	n: number,
	make: (rule: R) => Question | undefined,
): Question[] {
	const out: Question[] = []
	const seen = new Set<string>()
	for (let tries = 0; out.length < n && tries < n * 60; tries++) {
		const made = make(rules[out.length % rules.length]!)
		if (made === undefined) continue
		// a line can be asked for again from another place, and an area in another shape
		const key = made.say + ("marks" in made ? JSON.stringify(made.marks) : "")
		if (seen.has(key)) continue
		seen.add(key)
		out.push(made)
	}
	return shuffle(rng, out)
}

export const points = (ask: From<"points">, rng: Rng, n: number): Question[] =>
	inTurn(rng, ask.rules, n, (rule) => point(rule, rng, ask.size, ask.below ?? false))

const two = (value: number) => String(value).padStart(2, "0")
const MINUTES = 60

function turn(rule: TurnRule, rng: Rng, step: number): Place | undefined {
	const dial = (max: number): PlayScale => ({
		min: 0,
		max,
		step,
		label: Math.max(1, Math.round(30 / step)),
	})
	const half = dial(180)
	const angle = { aim: "place", on: "angle", tells: true } as const
	const some = (from: number, to: number) =>
		randInt(rng, Math.ceil(from / step), Math.floor(to / step)) * step
	switch (rule) {
		case "hours":
		case "half-hours": {
			const hour = randInt(rng, 1, 12)
			const late = rule === "half-hours" && rng() < 0.7
			return {
				aim: "place",
				on: "clock",
				say: late ? `Make the clock say half past ${hour}.` : `Make the clock say ${hour} o'clock.`,
				x: { min: 0, max: 12, step: rule === "hours" ? 1 : 0.5 },
				at: [[(hour % 12) + (late ? 0.5 : 0)]],
				tells: false,
			}
		}
		case "minutes": {
			const hour = randInt(rng, 1, 12)
			const minute = some(1, MINUTES - 1)
			return {
				aim: "place",
				on: "clock",
				say: `Turn the long hand to make it ${hour}:${two(minute)}.`,
				x: { min: 0, max: MINUTES, step },
				at: [[minute]],
				hour,
				tells: false,
			}
		}
		case "angle": {
			const to = some(15, 175)
			return { ...angle, say: `Make an angle of ${to}°.`, x: half, at: [[to]], tells: false }
		}
		case "corner": {
			const has = some(10, 80)
			return {
				...angle,
				say: `Two angles make a square corner. One is ${has}°. Make the other.`,
				x: half,
				at: [[90 - has]],
			}
		}
		case "straight": {
			const has = some(15, 165)
			return {
				...angle,
				say: `Two angles make a straight line. One is ${has}°. Make the other.`,
				x: half,
				at: [[180 - has]],
			}
		}
		case "triangle": {
			const [a, b] = [some(20, 110), some(20, 110)]
			if (a + b > 165) return undefined
			return {
				...angle,
				say: `Two angles of a triangle are ${a}° and ${b}°. Make the third.`,
				x: half,
				at: [[180 - a - b]],
			}
		}
	}
}
/** Every rule's numbers have to fall on a mark. */
const USUAL_STEP = 5
export const turns = (ask: From<"turns">, rng: Rng, n: number): Question[] =>
	inTurn(rng, ask.rules, n, (rule) => turn(rule, rng, ask.step ?? USUAL_STEP))

function build(rule: BuildRule, rng: Rng, upTo: number): Place | undefined {
	const x: PlayScale = { min: 0, max: upTo }
	const area = { aim: "place", on: "area", x, y: x, tells: true } as const
	const [a, b] = [randInt(rng, 2, upTo), randInt(rng, 2, upTo)]
	const pairs = (fits: (across: number, up: number) => boolean): Point[] => {
		const all: Point[] = []
		for (let across = 1; across <= upTo; across++)
			for (let up = 1; up <= upTo; up++) if (fits(across, up)) all.push([across, up])
		return all
	}
	switch (rule) {
		case "rows":
			return { ...area, say: `Build ${b} rows of ${a}.`, at: [[a, b]], tells: false }
		case "area": {
			const squares = a * b
			return {
				...area,
				say: `Build a rectangle with an area of ${squares} squares.`,
				at: pairs((across, up) => across * up === squares),
			}
		}
		case "perimeter": {
			const around = 2 * (a + b)
			return {
				...area,
				say: `Build a rectangle with a perimeter of ${around}.`,
				at: pairs((across, up) => 2 * (across + up) === around),
			}
		}
		case "scale": {
			const by = pick(rng, [2, 3, 0.5, 1.5] as const)
			const to: Point = [a * by, b * by]
			if (a === b || !to.every((side) => Number.isInteger(side) && side <= upTo)) return undefined
			const text = { 2: "2", 3: "3", 0.5: "1/2", 1.5: "1 1/2" }[by]
			return {
				...area,
				say: `This rectangle is ${a} across and ${b} up. Build a scale copy: every side times ${text}.`,
				at: [to],
				marks: [[a, b]],
			}
		}
	}
}
export const builds = (ask: From<"builds">, rng: Rng, n: number): Question[] =>
	inTurn(rng, ask.rules, n, (rule) => build(rule, rng, ask.upTo))

/** Equations whose x is a whole number, and that take just so many steps. */
export const equations = ({ steps }: From<"equations">, rng: Rng, n: number): Question[] =>
	inTurn(rng, [steps], n, () => {
		const x = randInt(rng, steps === 1 ? 1 : -6, 9)
		const a = steps === 1 && rng() < 0.5 ? 1 : randInt(rng, 2, steps === 3 ? 9 : 6)
		const c = steps === 3 ? randInt(rng, -3, 6) : 0
		const b = steps === 1 && a !== 1 ? 0 : randInt(rng, steps === 1 ? -9 : -12, 12)
		const equation = { a, b, c, d: (a - c) * x + b }
		if (a === c || Math.abs(equation.d) > 60 || stepsLeft(equation) !== steps) return undefined
		return {
			aim: "solve",
			say: `Solve ${equationText(equation)}. Do the same to both sides, in as few steps as you can.`,
			...equation,
			fewest: steps,
		}
	})

/** The moves of a pattern: ones that look and feel different, and need no room. */
const FEEL: readonly Move[] = ["clap", "hands-up", "squat"]
/** Which move comes where in the part that repeats: AB, then AAB and ABB, then ABC. */
const SHAPES = [
	{ long: 2, shape: [0, 1] },
	{ long: 3, shape: [0, 0, 1] },
	{ long: 3, shape: [0, 1, 1] },
	{ long: 3, shape: [0, 1, 2] },
	{ long: 4, shape: [0, 0, 1, 1] },
] as const
const MOVE_NAMES: Partial<Record<Move, string>> = {
	clap: "clap",
	"hands-up": "hands up",
	squat: "squat",
}

export const patterns = ({ long }: From<"patterns">, rng: Rng, n: number): Question[] =>
	inTurn(
		rng,
		SHAPES.filter((each) => each.long <= long),
		n,
		({ shape }) => {
			const all = shuffle(rng, FEEL)
			const unit = shape.map((i) => all[i]!)
			const told = unit.map((move) => MOVE_NAMES[move]).join(", ")
			return {
				aim: "pattern",
				say: `${told[0]!.toUpperCase()}${told.slice(1)}. What comes next? Keep it going!`,
				unit,
				times: unit.length * (unit.length === 2 ? 3 : 2),
			}
		},
	)

const TO_COUNT = [
	["clap", "Clap"],
	["jump", "Jump"],
	["hands-up", "Put your hands up"],
	["squat", "Squat down"],
	["march", "March"],
] as const satisfies readonly (readonly [Move, string])[]
/** "Clap 4 times." */
export const moves = ({ upTo }: From<"moves">, rng: Rng, n: number): Question[] => {
	const ways = cycle(rng, TO_COUNT, n)
	const counts = cycle(
		rng,
		Array.from({ length: upTo - 1 }, (_, i) => i + 2),
		n,
	)
	return ways.map(([move, name], i) => ({
		aim: "do",
		say: name === "March" ? `March ${counts[i]} steps.` : `${name} ${counts[i]} times.`,
		times: counts[i]!,
		from: 1,
		by: 1,
		move,
	}))
}
