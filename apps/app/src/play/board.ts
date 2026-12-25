/**
 * The place of a "place" question: a number line, a clock, an angle, a grid of points or a rectangle to
 * build. All of them are the same thing, one or two scales with a spot on them, so the engine asks only
 * where a spot is and which spot is nearest. The world is 1000 high, as in the engine.
 */
import type { PlayScale, PlayOn } from "@playhouse/curriculum"
import { amount } from "./adding"

/** How many steps along each scale. A line has only the first. */
export type Spot = readonly [number, number]

export interface Board {
	readonly on: PlayOn
	readonly x: PlayScale
	readonly y?: PlayScale | undefined
	/** What is right: each a value along, and for a grid or a rectangle one up. */
	readonly at: readonly (readonly number[])[]
	/** Points already there, on a grid; on a rectangle, the one it is made from. */
	readonly marks?: readonly (readonly number[])[] | undefined
	/** Whether the marker says where it is. It doesn't when finding that is the question. */
	readonly tells: boolean
	/** For a clock whose long hand is turned: the hour it is after. */
	readonly hour?: number | undefined
}

const tidy = (value: number) => Number(value.toFixed(4))
const stepOf = (scale: PlayScale) => scale.step ?? 1
/** How many steps a scale has, from its first mark to its last. */
export const stepsIn = (scale: PlayScale): number =>
	Math.round((scale.max - scale.min) / stepOf(scale))
export const valueAt = (scale: PlayScale, i: number): number => tidy(scale.min + i * stepOf(scale))
export const indexOf = (scale: PlayScale, value: number): number =>
	Math.round((value - scale.min) / stepOf(scale))

/** A value as it is written on its scale. Four digits and up get a comma, as the course writes them. */
export const written = (scale: PlayScale, value: number): string => {
	const plain = amount(value, scale.parts)
	const size =
		scale.parts === undefined ? plain.replace(/\B(?<!\.\d*)(?=(\d{3})+(?!\d))/g, ",") : plain
	const minus = size.startsWith("−") ? "−" : ""
	return `${minus}${scale.before ?? ""}${size.slice(minus.length)}${scale.after ?? ""}`
}

/** One that goes all the way round has its end where its beginning is. */
export const isRound = (board: Board): boolean =>
	board.on === "clock" || (board.on === "angle" && board.x.max - board.x.min === 360)
export const isFlat = (board: Board): boolean => board.on === "grid" || board.on === "area"

const two = (value: number) => String(value).padStart(2, "0")
/** The time a clock shows: one hand is turned, and the other follows. */
export function timeOf(
	board: Board,
	value: number,
): { readonly hour: number; readonly minute: number } {
	if (board.hour !== undefined) return { hour: board.hour, minute: value % 60 }
	const hour = Math.floor(value) % 12
	return { hour: hour === 0 ? 12 : hour, minute: Math.round((value % 1) * 60) }
}

/** Where the marker is, in words. */
export function nameOf(board: Board, [i, j]: Spot): string {
	const x = valueAt(board.x, i)
	const y = board.y ? valueAt(board.y, j) : 0
	switch (board.on) {
		case "line":
			return written(board.x, x)
		case "angle":
			return `${x}°`
		case "clock": {
			const { hour, minute } = timeOf(board, x)
			return `${hour}:${two(minute)}`
		}
		case "grid":
			return `(${amount(x)}, ${amount(y)})`
		case "area":
			return `${y} ${y === 1 ? "row" : "rows"} of ${x}`
	}
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6
export const isAt = (board: Board, [i, j]: Spot): boolean =>
	board.at.some(
		([x, y]) => near(x!, valueAt(board.x, i)) && (!board.y || near(y ?? 0, valueAt(board.y, j))),
	)

/**
 * Where the foot of the stage begins, kept for what moves the marker by keys and buttons. Buttons stay big
 * enough for a thumb, so on a stage that is very low for its width, a phone on its side, they take more of it.
 */
export const footOf = (width: number): number => Math.min(830, Math.max(660, 960 - 0.066 * width))
const TOP = 60

export interface Layout {
	/** A line: from where to where, and how high. Else the middle and how far out. */
	readonly left: number
	readonly right: number
	readonly top: number
	readonly bottom: number
	readonly cx: number
	readonly cy: number
	readonly r: number
}
export function layoutOf(board: Board, width: number): Layout {
	const cx = width / 2
	const foot = footOf(width)
	const cy = (TOP + foot) / 2
	if (board.on === "line") {
		const edge = Math.min(110, width * 0.09)
		return { left: edge, right: width - edge, top: 520, bottom: 520, cx, cy: 520, r: 0 }
	}
	if (!isFlat(board)) {
		// half a turn needs only the top half, and has more room for it
		const half = !isRound(board)
		const r = Math.min(half ? Math.min(560, foot - 190) : cy - TOP - 45, width / 2 - 70)
		const y = half ? foot - 90 : cy
		return { left: cx - r, right: cx + r, top: y - r, bottom: y + r, cx, cy: y, r }
	}
	const [nx, ny] = [stepsIn(board.x), stepsIn(board.y!)]
	// what the marker stands on is told beside a wide board, and under one that has no room beside it
	const high = foot - TOP - (width < 1300 ? 175 : 60)
	const cell = Math.min((width - 130) / nx, high / ny)
	const [w, h] = [cell * nx, cell * ny]
	const top = TOP + (high - h) / 2
	return { left: cx - w / 2, right: cx + w / 2, top, bottom: top + h, cx, cy: top + h / 2, r: 0 }
}

/** The angle a round board has at a value: 0 to the right and counterclockwise, or as a clock goes. */
export function turnAt(board: Board, value: number): number {
	if (board.on === "clock") {
		const share = (value - board.x.min) / (board.x.max - board.x.min)
		return Math.PI / 2 - 2 * Math.PI * share
	}
	return (value * Math.PI) / 180
}

export function placeOf(
	board: Board,
	[i, j]: Spot,
	width: number,
): { readonly x: number; readonly y: number } {
	const { left, right, top, bottom, cx, cy, r } = layoutOf(board, width)
	const along = i / stepsIn(board.x)
	if (board.on === "line") return { x: left + (right - left) * along, y: cy }
	if (isFlat(board))
		return {
			x: left + (right - left) * along,
			y: bottom - ((bottom - top) * j) / stepsIn(board.y!),
		}
	const turn = turnAt(board, valueAt(board.x, i))
	return { x: cx + r * Math.cos(turn), y: cy - r * Math.sin(turn) }
}

/** How much nearer another mark has to be before the marker leaves this one: nobody stands quite still. */
const STAYS = 0.66

const step = (exact: number, now: number, most: number, round: boolean): number => {
	const n = most + (round ? 0 : 1)
	const away = round ? ((((exact - now) % n) + 1.5 * n) % n) - n / 2 : exact - now
	const next = Math.abs(away) < STAYS ? now : Math.round(exact)
	return round ? ((next % n) + n) % n : Math.max(0, Math.min(most, next))
}

/** The spot somebody at a place means, or null when they are nowhere near the board. */
export function spotNear(board: Board, at: Spot, x: number, y: number, width: number): Spot | null {
	const { left, right, top, bottom, cx, cy, r } = layoutOf(board, width)
	const nx = stepsIn(board.x)
	if (y > footOf(width)) return null
	if (board.on === "line") {
		if (Math.abs(y - cy) > 330) return null
		return [step(((x - left) / (right - left)) * nx, at[0], nx, false), 0]
	}
	if (isFlat(board)) {
		if (x < left - 90 || x > right + 90 || y < top - 90 || y > bottom + 90) return null
		const ny = stepsIn(board.y!)
		return [
			step(((x - left) / (right - left)) * nx, at[0], nx, false),
			step(((bottom - y) / (bottom - top)) * ny, at[1], ny, false),
		]
	}
	const away = Math.hypot(x - cx, y - cy)
	// at the very middle every way is the same way
	if (away < r * 0.2 || away > r * 1.5) return null
	const turn = Math.atan2(cy - y, x - cx)
	const share =
		board.on === "clock"
			? (Math.PI / 2 - turn) / (2 * Math.PI)
			: turn / ((board.x.max * Math.PI) / 180)
	// just under the start of a half turn is still the start of it
	const kept = isRound(board) ? (share + 1) % 1 : turn < -Math.PI / 2 ? 1 : Math.max(0, share)
	return [step(kept * nx, at[0], nx, isRound(board)), 0]
}

/** One step from a spot: round again on what is round, and no further than its ends on what isn't. */
export function stepped(board: Board, [i, j]: Spot, dx: number, dy: number): Spot {
	const nx = stepsIn(board.x)
	const ny = board.y ? stepsIn(board.y) : 0
	const x = isRound(board) ? (i + dx + nx) % nx : Math.max(0, Math.min(nx, i + dx))
	return [x, Math.max(0, Math.min(ny, j + dy))]
}
/** The same, and back to the beginning after the end: for a march, which only goes on. */
export function marched(board: Board, spot: Spot): Spot {
	const next = stepped(board, spot, 1, 0)
	return next[0] === spot[0] ? [0, 0] : next
}

/** Where the marker begins: never on what is right, nor always on the same side of it. */
export function startOf(board: Board, chance: number, close: boolean): Spot {
	const all = isRound(board) ? stepsIn(board.x) : stepsIn(board.x) + 1
	const free = Array.from({ length: all }, (_, i): Spot => [i, 0]).filter((s) => !isAt(board, s))
	if (isFlat(board)) {
		const from: Spot = board.on === "area" ? [0, 0] : [indexOf(board.x, 0), indexOf(board.y!, 0)]
		const taken = (spot: Spot) => isAt(board, spot)
		return [from, [from[0] + 1, from[1]] as Spot, [from[0], from[1] + 1] as Spot].find(
			(spot) => !taken(spot),
		)!
	}
	const right = indexOf(board.x, board.at[0]![0]!)
	// going there a step at a time, nobody should need more than a few
	const pool = close
		? free.filter(([i]) => Math.abs(i - right) <= 6 && Math.abs(i - right) > 1)
		: []
	if (pool.length > 0) return pool[Math.floor(chance * pool.length)]!
	return free[0] ?? [0, 0]
}

/** What to say after a second miss: which way to go. */
export function hintFor(board: Board, [i, j]: Spot): string {
	const at = board.at[0]!
	const x = valueAt(board.x, i)
	if (isFlat(board)) {
		if (board.at.length > 1) return "Check it again, one number at a time."
		const y = valueAt(board.y!, j)
		if (near(x, at[0]!)) return at[1]! > y ? "Go further up." : "Go further down."
		if (near(y, at[1]!)) return at[0]! > x ? "Go further right." : "Go further left."
		return "Go across first. Then go up or down."
	}
	if (board.on === "clock") return "Count around from the top."
	if (board.on === "angle") return at[0]! > x ? "Open it wider." : "Close it a little."
	return `It's ${at[0]! > x ? "more" : "less"} than ${nameOf(board, [i, j])}.`
}
