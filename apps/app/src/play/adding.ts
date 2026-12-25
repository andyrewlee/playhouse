/**
 * Games of adding up to a number: how an amount is written, the fewest that make it, and the race, where
 * two take turns to add and whoever lands on the number gets there first.
 */

/** Whole numbers of thousandths, so 0.1 and 0.2 are 0.3. */
const SCALE = 1000
const whole = (value: number) => Math.round(value * SCALE)

const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b))

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹"
/** 10 and −3 as 10⁻³ */
const power = (base: number, value: number) =>
	`${base}${value < 0 ? "⁻" : ""}${String(Math.abs(value)).replace(/\d/g, (c) => RAISED[Number(c)]!)}`
/** Small raised numbers in words a voice can say: "10⁻³" is "10 to the power minus 3". */
export const powersAloud = (text: string): string =>
	text.replace(
		/(?<=\d)(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g,
		(_, minus: string, digits: string) =>
			` to the power ${minus && "minus "}${digits.replace(/./g, (c) => String(RAISED.indexOf(c)))}`,
	)

/**
 * An amount as a child reads it. With `parts` 8 it is a count of eighths: 4 is 1/2, and 12 is 1 1/2. With
 * `base` 10 it is a power of ten: 4 is 10⁴.
 */
export function amount(value: number, parts?: number, base?: number): string {
	if (base !== undefined) return power(base, value)
	const minus = value < 0 ? "−" : ""
	const size = Math.abs(value)
	if (parts === undefined) return minus + String(Number(size.toFixed(3)))
	const wholes = Math.floor(size / parts)
	const over = Math.round(size - wholes * parts)
	if (over === 0) return minus + String(wholes)
	const by = divisor(over, parts)
	return `${minus}${wholes > 0 ? `${wholes} ` : ""}${over / by}/${parts / by}`
}

/** "1, 2 or 3" */
export const either = (names: readonly string[]): string =>
	names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)!}`

/** How few of the values make a total, each as often as needed; Infinity when they can't. */
export function fewest(target: number, values: readonly number[]): number {
	const goal = whole(target)
	if (goal === 0) return 0
	const steps = [...new Set(values.map(whole))].filter((step) => step !== 0)
	// adding up never has to go past the total; with numbers below zero it may, by a little
	const signed = steps.some((step) => step < 0)
	const far = Math.abs(goal) + 2 * Math.max(...steps.map(Math.abs))
	const inside = (at: number) => (signed ? Math.abs(at) <= far : at < goal)
	let reached = new Set([0])
	const seen = new Set(reached)
	for (let used = 1; reached.size > 0; used++) {
		const next = new Set<number>()
		for (const at of reached)
			for (const step of steps) {
				if (at + step === goal) return used
				if (inside(at + step) && !seen.has(at + step)) next.add(at + step)
			}
		for (const at of next) seen.add(at)
		reached = next
	}
	return Infinity
}

/**
 * The value to add with this much left to go, so that whatever comes next can be answered: the one that
 * leaves a number nobody wants to be left with. Null when the player before has done just that.
 */
export function goodMove(left: number, values: readonly number[]): number | null {
	const steps = values.map(whole)
	const goal = whole(left)
	const unit = steps.reduce(divisor, goal)
	/** Whether there is a good move with so many units left, and which. */
	const good: (number | null)[] = []
	for (let units = 0; units <= goal / unit; units++) {
		const i = steps.findIndex((step) => {
			const after = units - step / unit
			return after >= 0 && good[after] === null
		})
		good.push(i < 0 ? null : values[i]!)
	}
	return good.at(-1) ?? null
}
