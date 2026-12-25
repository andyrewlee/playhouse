/**
 * Solving an equation by doing the same to both sides: what an equation is, what can be done to it, and
 * the fewest steps to the end. Whole numbers all the way, so nothing has to be worked out on paper.
 */

/** ax + b = cx + d */
export interface Equation {
	readonly a: number
	readonly b: number
	readonly c: number
	readonly d: number
}
/** One thing to do to both sides, and what the equation is then. */
export interface Step {
	readonly name: string
	/** As the voice says it. */
	readonly aloud: string
	readonly to: Equation
}

const MINUS = "−"
const side = (x: number, one: number): string => {
	if (x === 0) return one < 0 ? MINUS + -one : String(one)
	const size = Math.abs(x) === 1 ? "x" : `${Math.abs(x)}x`
	const first = x < 0 ? MINUS + size : size
	return one === 0 ? first : `${first} ${one < 0 ? MINUS : "+"} ${Math.abs(one)}`
}
/** The end is written x = 3, whichever side x came out on. */
export const equationText = ({ a, b, c, d }: Equation): string =>
	a === 0 && c === 1 && d === 0 ? `x = ${side(0, b)}` : `${side(a, b)} = ${side(c, d)}`

/** x alone on one side, and only a number on the other. */
export const isSolved = ({ a, b, c, d }: Equation): boolean =>
	(a === 1 && b === 0 && c === 0) || (c === 1 && d === 0 && a === 0)

const plus = ({ a, b, c, d }: Equation, x: number, one: number): Equation => ({
	a: a + x,
	b: b + one,
	c: c + x,
	d: d + one,
})
const add = (from: Equation, x: number, one: number): Step => {
	const size = side(Math.abs(x), x === 0 ? Math.abs(one) : 0)
	const less = x + one < 0
	return {
		name: `${less ? MINUS : "+"} ${size}`,
		aloud: `${less ? "take away" : "add"} ${size}`,
		to: plus(from, x, one),
	}
}
/** Zero has no sign here. */
const over = (n: number, by: number) => n / by || 0

/** Past this there is nothing to learn from going further the wrong way. */
const BIGGEST = 200
/** So many to choose from: with one kind of step only, nobody has to think. */
const CHOICES = 4
const times = ({ a, b, c, d }: Equation, by: number): Step => ({
	name: `× ${by}`,
	aloud: `multiply by ${by}`,
	to: { a: a * by, b: b * by, c: c * by, d: d * by },
})

/** What can be done to both sides. All of it is allowed; only some of it helps. */
export function stepsFrom(from: Equation, all = true): Step[] {
	const { a, b, c, d } = from
	const out: Step[] = []
	if (b !== 0) out.push(add(from, 0, -b))
	if (d !== 0 && c !== 0) out.push(add(from, 0, -d))
	if (c !== 0) out.push(add(from, -c, 0))
	if (a !== 0 && c !== 0) out.push(add(from, -a, 0))
	for (const by of new Set([a, c]))
		if (by !== 0 && by !== 1 && [a, b, c, d].every((n) => n % by === 0))
			out.push({
				name: `÷ ${by < 0 ? MINUS + -by : by}`,
				aloud: `divide by ${by < 0 ? MINUS + -by : by}`,
				to: { a: over(a, by), b: over(b, by), c: over(c, by), d: over(d, by) },
			})
	const seen = new Set<string>()
	const once = ({ name }: Step) => !seen.has(name) && Boolean(seen.add(name))
	const helps = out.filter(once)
	if (!all) return helps
	// the steps somebody takes who forgets what undoes what: all of them allowed, none of them a help
	const x = a !== 0 && a !== 1 ? a : c
	const size = Math.abs(x)
	const others = [
		...(b !== 0 ? [add(from, 0, b)] : []),
		...(size > 1 ? [times(from, size), add(from, 0, -size), add(from, 0, size)] : []),
		...(c === 0 && d !== 0 ? [add(from, 0, -d)] : []),
		...(b !== 0 && Math.abs(b) > 1 ? [times(from, Math.abs(b))] : []),
		add(from, 0, 1),
		add(from, 0, -1),
	].filter(({ to }) => Math.max(...[to.a, to.b, to.c, to.d].map(Math.abs)) <= BIGGEST)
	return [...helps, ...others.filter(once)].slice(0, Math.max(CHOICES, helps.length))
}

const key = ({ a, b, c, d }: Equation) => `${a},${b},${c},${d}`
/** The fewest steps to the end; Infinity when no steps here get there. */
export function stepsLeft(from: Equation): number {
	const seen = new Set([key(from)])
	let at = [from]
	for (let used = 0; at.length > 0 && used < 9; used++) {
		if (at.some(isSolved)) return used
		at = at
			.flatMap((each) => stepsFrom(each, false).map(({ to }) => to))
			.filter((to) => !seen.has(key(to)) && seen.add(key(to)))
	}
	return Infinity
}
