/**
 * The logic behind the computing screens (program, debug, teach-robot), shared by the lessons app,
 * its practice generator and the content importers' checks. Pure functions only.
 *
 * - A program is a list of blocks: an arrow, done once or (K3) 2 or 3 times. Running it moves the
 *   character one square per arrow and stops at the first rock or edge, so the child can see which
 *   step went wrong.
 * - The robot learns from examples by the nearest-example rule: it guesses the group of the example
 *   that shares the most looks with the new item. It sees only looks and pictures, never the group,
 *   so with too few examples it can make a silly mistake, and one more example fixes it.
 */
import type { Direction, GridCell, ProgramGrid, RobotItem, Visual } from "./course"

export const DIRECTIONS: readonly Direction[] = ["up", "down", "left", "right"]

const DELTA: Record<Direction, [number, number]> = {
	up: [-1, 0],
	down: [1, 0],
	left: [0, -1],
	right: [0, 1],
}

/** One block of a program: an arrow, done `times` times (1 unless a repeat block). */
export interface ProgramBlock {
	dir: Direction
	times: number
}

/** The arrows a program makes, one per square moved. */
export function expandProgram(blocks: readonly ProgramBlock[]): Direction[] {
	return blocks.flatMap((b) =>
		Array.from({ length: Math.max(1, Math.floor(b.times)) }, () => b.dir),
	)
}

export const sameCell = (a: GridCell, b: GridCell): boolean => a.row === b.row && a.col === b.col

export function stepCell(c: GridCell, dir: Direction): GridCell {
	const [dr, dc] = DELTA[dir]
	return { row: c.row + dr, col: c.col + dc }
}

const inGrid = (g: ProgramGrid, c: GridCell): boolean =>
	c.row >= 0 && c.col >= 0 && c.row < g.size && c.col < g.size

export const isRock = (g: ProgramGrid, c: GridCell): boolean =>
	(g.rocks ?? []).some((r) => sameCell(r, c))

/**
 * How a run ended: "goal" (the last arrow lands on the goal), "rock" or "edge" (an arrow would move
 * onto a rock or off the grid, so the character stops before it), "past" (it went over the goal and
 * kept going) or "short" (the arrows ran out somewhere else).
 */
export type RunEnd = "goal" | "rock" | "edge" | "past" | "short"

export interface RunResult {
	/** Where the character is: the start, then after each move it made. */
	path: GridCell[]
	end: RunEnd
	/** The arrow (index into the expanded arrows) that could not be done, for "rock" and "edge". */
	failedMove: number | null
	/** The block that arrow belongs to. */
	failedBlock: number | null
}

/** Run a program on a grid, stopping at the first arrow that hits a rock or the edge. */
export function runProgram(grid: ProgramGrid, blocks: readonly ProgramBlock[]): RunResult {
	const owner = blocks.flatMap((b, i) =>
		Array.from({ length: Math.max(1, Math.floor(b.times)) }, () => i),
	)
	const moves = expandProgram(blocks)
	const path: GridCell[] = [grid.start]
	let at = grid.start
	let passed = false
	for (let m = 0; m < moves.length; m++) {
		const next = stepCell(at, moves[m]!)
		if (!inGrid(grid, next) || isRock(grid, next)) {
			return {
				path,
				end: inGrid(grid, next) ? "rock" : "edge",
				failedMove: m,
				failedBlock: owner[m] ?? null,
			}
		}
		at = next
		path.push(at)
		if (sameCell(at, grid.goal) && m < moves.length - 1) passed = true
	}
	const end: RunEnd = sameCell(at, grid.goal) ? "goal" : passed ? "past" : "short"
	return { path, end, failedMove: null, failedBlock: null }
}

/** The shortest arrows from start to goal around the rocks (first found in up, down, left, right order), or null. */
export function shortestPath(grid: ProgramGrid): Direction[] | null {
	const key = (c: GridCell) => `${c.row},${c.col}`
	const prev = new Map<string, { from: string; dir: Direction } | null>([[key(grid.start), null]])
	const queue: GridCell[] = [grid.start]
	while (queue.length) {
		const at = queue.shift()!
		if (sameCell(at, grid.goal)) {
			const out: Direction[] = []
			for (let k = key(at), p = prev.get(k); p; k = p.from, p = prev.get(k)) out.unshift(p.dir)
			return out
		}
		for (const dir of DIRECTIONS) {
			const next = stepCell(at, dir)
			if (!inGrid(grid, next) || isRock(grid, next) || prev.has(key(next))) continue
			prev.set(key(next), { from: key(at), dir })
			queue.push(next)
		}
	}
	return null
}

/** The cells a list of arrows passes through after the start (stopping at a rock or the edge). */
export function pathCells(grid: ProgramGrid, moves: readonly Direction[]): GridCell[] {
	return runProgram(
		grid,
		moves.map((dir) => ({ dir, times: 1 })),
	).path.slice(1)
}

/** Arrows grouped into blocks: runs of the same arrow become one block of 2 or 3 when `loops` is on. */
export function toBlocks(moves: readonly Direction[], loops = false): ProgramBlock[] {
	const out: ProgramBlock[] = []
	for (const dir of moves) {
		const last = out.at(-1)
		if (loops && last && last.dir === dir && last.times < 3) last.times++
		else out.push({ dir, times: 1 })
	}
	return out
}

/** Problems with a grid; an empty list means it can be played. */
export function gridProblems(grid: ProgramGrid): string[] {
	const p: string[] = []
	const whole = (n: unknown) => typeof n === "number" && Number.isInteger(n)
	if (!whole(grid.size) || grid.size < 3 || grid.size > 5) p.push("grid size must be 3, 4 or 5")
	const cells = [grid.start, grid.goal, ...(grid.rocks ?? [])]
	if (!cells.every((c) => c && whole(c.row) && whole(c.col) && inGrid(grid, c)))
		p.push("a grid square is off the grid")
	else {
		if (sameCell(grid.start, grid.goal)) p.push("start and goal are the same square")
		if (isRock(grid, grid.start) || isRock(grid, grid.goal))
			p.push("a rock is on the start or the goal")
		if (p.length === 0 && !shortestPath(grid)) p.push("no way from start to goal around the rocks")
	}
	return p
}

// ---------------------------------------------------------------- the robot

/** What the robot sees of an item: its looks, its picture and the shape and colour in its token. */
export function robotFeatures(v: Visual & { looks?: readonly string[] }): string[] {
	const out = new Set<string>()
	for (const l of v.looks ?? []) if (l.trim()) out.add(l.trim().toLowerCase())
	if (v.picture) out.add(`picture:${v.picture.trim().toLowerCase()}`)
	if (v.token) for (const part of v.token.toLowerCase().split(/[-_\s]+/)) if (part) out.add(part)
	if (v.shape) out.add(v.shape.trim().toLowerCase())
	if (v.letter) out.add(`letter:${v.letter.trim().toLowerCase()}`)
	if (v.numeral !== undefined) out.add(`numeral:${v.numeral}`)
	if (v.dots !== undefined) out.add(`dots:${v.dots}`)
	return [...out]
}

export interface RobotGuess {
	group: number
	/** The taught example it went by (the nearest one). */
	nearest: number
	/** How many looks the item shares with that example. */
	shared: number
}

/**
 * The robot's guess for `item` from the `examples` it was taught: the group of the example that
 * shares the most looks with it. On a tie, the group most of the tied examples are in; if that is
 * a tie too, the most recently taught example. No examples: group 0.
 */
export function robotGuess(
	examples: readonly RobotItem[],
	item: Visual & { looks?: readonly string[] },
): RobotGuess {
	const want = new Set(robotFeatures(item))
	const scores = examples.map((e) => robotFeatures(e).filter((f) => want.has(f)).length)
	const best = Math.max(0, ...scores)
	const tied = examples.map((_, i) => i).filter((i) => scores[i] === best)
	if (tied.length === 0) return { group: 0, nearest: -1, shared: 0 }
	const votes = new Map<number, number>()
	for (const i of tied) votes.set(examples[i]!.group, (votes.get(examples[i]!.group) ?? 0) + 1)
	const top = Math.max(...votes.values())
	const groups = new Set([...votes].filter(([, n]) => n === top).map(([g]) => g))
	const nearest = [...tied].reverse().find((i) => groups.has(examples[i]!.group))!
	return { group: examples[nearest]!.group, nearest, shared: best }
}

/** One robot guess as the screen plays it: what it guessed first, and after a correction if it needed one. */
export interface RobotTurn {
	test: number
	guess: number
	right: boolean
	/** After the child shows it the right group (one more example), its guess again. */
	after?: number
}

/**
 * Play a teach-robot screen through, as if the child sorts every example right and corrects every
 * wrong guess: each wrong guess adds that item as one more example before the next test.
 */
export function robotTurns(
	examples: readonly RobotItem[],
	tests: readonly RobotItem[],
): RobotTurn[] {
	const taught = [...examples]
	return tests.map((t, i) => {
		const g = robotGuess(taught, t).group
		if (g === t.group) return { test: i, guess: g, right: true }
		taught.push(t)
		return { test: i, guess: g, right: false, after: robotGuess(taught, t).group }
	})
}
