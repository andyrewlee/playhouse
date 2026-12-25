import {
	by,
	num,
	skill,
	some,
	story,
	written,
	type Dice,
	type FreshProblem,
	type Step,
} from "./kit"
import { dec, proper, unlike } from "./grade5"
import { percentOf } from "./grade6"
import {
	add,
	cmp,
	commas,
	decimal,
	div,
	fraction,
	linear,
	mixed,
	money,
	mul,
	neg,
	places,
	q,
	same,
	signed,
	sub,
	type Q,
} from "./number"

const F = { write: "fraction" } as const
const M = { write: "mixed" } as const
const $ = { write: "money" } as const

const sign = (r: Dice, v: Q): Q => (r.coin() ? neg(v) : v)
/** A whole number that is not 0, above or below it. */
const int = (r: Dice, max: number, min = 1): Q => sign(r, q(r.int(min, max)))

export const line = (
	ask: string,
	a: Q,
	b: Q,
	letter: string,
	write?: (a: Q) => string,
): FreshProblem => ({
	ask,
	answer: linear(a, b, letter, write),
	takes: { as: "linear", a, b, letter },
})
export const LETTERS = ["x", "n", "y", "k", "m"]

/** Two numbers of the kind the step works with, at least one below zero. */
const signedPair = (
	r: Dice,
	kind: "whole" | "decimal" | "fraction",
	max: number,
): readonly [Q, Q, (v: Q) => string] => {
	if (kind === "fraction") {
		const [a, b] = unlike(r, 2)
		const [x, y] = r.until(
			() => [sign(r, a), sign(r, b)] as const,
			([x, y]) => x.n < 0 || y.n < 0,
		)
		return [x, y, fraction]
	}
	const roll = () => (kind === "whole" ? int(r, max) : sign(r, dec(r, 1, 2, max * 10)))
	const [x, y] = r.until(
		() => [roll(), roll()] as const,
		([x, y]) => x.n < 0 || y.n < 0,
	)
	return [x, y, decimal]
}

/** A percent of a price that comes to whole cents. */
const priced = (r: Dice, step: Step, rates: readonly number[]): readonly [number, Q, Q] => {
	const p = r.pick(rates)
	const price = r.until(
		() =>
			step === 3 ? q(r.int(40, 400), 4) : q(r.int(2, by(step, 9, 20, 0)) * by(step, 10, 5, 1)),
		(c) => (places(mul(c, q(p, 100))) ?? 9) <= 2,
	)
	return [p, price, mul(price, q(p, 100))]
}

/** px + q = r with a whole answer in the first steps. */
const twoStep = (r: Dice, step: Step, turn: number): FreshProblem => {
	const v = r.pick(LETTERS)
	const x = step === 1 ? q(r.int(1, 12)) : step === 2 || turn % 2 === 0 ? int(r, 12) : int(r, 15)
	if (step === 3 && turn % 2 === 0) {
		const a = turn % 4 === 0 ? sign(r, proper(r, [2, 3, 4, 5])) : sign(r, dec(r, 1, 2, 25))
		const u = a.d <= 5 && turn % 4 === 0 ? mul(x, q(a.d)) : x
		const b = turn % 4 === 0 ? int(r, 12) : sign(r, dec(r, 1, 2, 99))
		const write = turn % 4 === 0 ? fraction : decimal
		return num(`Solve ${linear(a, b, v, write)} = ${write(add(mul(a, u), b))}. What is ${v}?`, u)
	}
	const a = step === 1 ? q(r.int(2, 9)) : int(r, by(step, 0, 9, 12), 2)
	const b = step === 1 ? q(r.int(1, 20)) : int(r, by(step, 0, 20, 40))
	return num(`Solve ${linear(a, b, v)} = ${decimal(add(mul(a, x), b))}. What is ${v}?`, x)
}

const parenEquation = (r: Dice, step: Step, turn: number): FreshProblem => {
	const v = r.pick(LETTERS)
	const b =
		step === 3 && turn % 3 === 0
			? sign(r, dec(r, 1, 2, 95))
			: step === 1
				? q(r.int(1, 9))
				: int(r, 12)
	const x = step === 1 ? q(r.int(1, 12)) : int(r, 12)
	const a =
		step === 1
			? q(r.int(2, 6))
			: step === 3 && turn % 3 === 1
				? proper(r, [2, 3, 4, 5])
				: int(r, 9, 2)
	const left = a.d === 1 ? commas(a.n) : `(${fraction(a)})`
	const inside = linear(q(1), b, v)
	return num(`Solve ${left}(${inside}) = ${fractionOr(mul(a, add(x, b)))}. What is ${v}?`, x)
}
const fractionOr = (v: Q): string => (places(v) === undefined ? fraction(v) : decimal(v))

const SIGNS = [">", "<", "≥", "≤"] as const
const flip = { ">": "<", "<": ">", "≥": "≤", "≤": "≥" } as const
const inequality = (r: Dice, step: Step): FreshProblem => {
	const v = r.pick(LETTERS)
	const s = r.pick(SIGNS)
	const a = step === 3 ? q(-r.int(2, 9)) : q(r.int(2, by(step, 6, 9, 0)))
	const b = step === 1 ? q(r.int(1, 12)) : int(r, 15)
	const x = step === 1 ? q(r.int(1, 10)) : int(r, 12)
	const out = a.n < 0 ? flip[s] : s
	return written(
		`Solve ${linear(a, b, v)} ${s} ${decimal(add(mul(a, x), b))}.`,
		`${v} ${out} ${decimal(x)}`,
		`${decimal(x)} ${flip[out]} ${v}`,
	)
}

const change = (r: Dice, step: Step, turn: number): FreshProblem => {
	const [p, from, part] = r.until(
		() => percentOf(r, step === 1 ? 1 : 2, by(step, 120, 400, 900)),
		([p]) => p < 100,
	)
	const up = turn % 2 === 0
	const to = up ? from + part : from - part
	if (step === 3 && turn % 4 >= 2)
		return num(
			`After ${up ? `an increase` : `a decrease`} of ${p}%, a number is ${commas(to)}. What was it before?`,
			from,
		)
	if (turn % 3 === 2)
		return num(
			`${commas(from)} ${up ? "goes up" : "goes down"} by ${p}%. What is the new number?`,
			to,
		)
	return num(
		`What is the percent ${up ? "increase" : "decrease"} from ${commas(from)} to ${commas(to)}?`,
		p,
		{ unit: "%" },
	)
}

/** π as 3.14, as the lessons use it. */
const PI = q(314, 100)

export const GRADE7 = [
	skill(
		"g7-fraction-rates",
		"Unit rates with fractions",
		"7.RP.A.1",
		"g7-m01-l01",
		(r, step, turn) => {
			const time = proper(r, by(step, [2, 4], [2, 3, 4, 5], [3, 4, 5, 6, 8]))
			const rate = by(
				step,
				() => q(r.int(2, 6)),
				() => q(r.int(1, 9), r.pick([1, 2, 3])),
				() => q(r.int(3, 25), r.pick([2, 3, 4, 5])),
			)()
			const all = mul(rate, time)
			return story(r, turn, [
				(r) =>
					num(
						`${r.name()} walks ${some(all, "mile")} in ${fraction(time)} of an hour. What is the speed in miles per hour?`,
						rate,
						M,
					),
				() =>
					num(
						`A recipe uses ${some(all, "cup")} of oats for every ${fraction(time)} of a cup of milk. How many cups of oats go with 1 cup of milk?`,
						rate,
						M,
					),
				() =>
					num(
						`A hose fills ${some(all, "bucket")} in ${fraction(time)} of a minute. How many buckets does it fill per minute?`,
						rate,
						M,
					),
			])
		},
	),
	skill(
		"g7-constant",
		"The constant of proportionality",
		"7.RP.A.2.b",
		"g7-m01-l03",
		(r, step, turn) => {
			const k = by(
				step,
				() => q(r.int(2, 9)),
				() => q(r.int(3, 30), r.pick([1, 2, 4])),
				() => q(r.int(1, 24), r.pick([2, 3, 4, 5, 8])),
			)()
			const x = k.d * r.int(1, by(step, 9, 6, 5)) + (k.d === 1 ? 1 : 0)
			const y = mul(k, q(x))
			if (turn % 3 === 0)
				return num(
					`y is proportional to x. When x is ${x}, y is ${decimal(y)}. What is the constant of proportionality?`,
					k,
					M,
				)
			if (turn % 3 === 1)
				return num(
					`A proportional graph goes through (0, 0) and (${x}, ${decimal(y)}). What is the constant of proportionality?`,
					k,
					M,
				)
			const m = x + k.d * r.int(1, 4)
			return num(
				`y is proportional to x. When x is ${x}, y is ${decimal(y)}. What is y when x is ${m}?`,
				mul(k, q(m)),
			)
		},
	),
	skill("g7-percent-equations", "Percent equations", "7.RP.A.3", "g7-m02-l01", (r, step, turn) => {
		const [p, whole, part] = percentOf(r, step === 1 ? 2 : 3, by(step, 200, 600, 1500))
		if (turn % 3 === 0) {
			const rate = step === 3 ? q(p * 2 + 1, 2) : q(p)
			return num(`What is ${decimal(rate)}% of ${commas(whole)}?`, div(mul(rate, q(whole)), q(100)))
		}
		if (turn % 3 === 1)
			return num(`${commas(part)} is what percent of ${commas(whole)}?`, p, { unit: "%" })
		return num(`${commas(part)} is ${p}% of what number?`, whole)
	}),
	skill("g7-tax-tips", "Tax, tips and commissions", "7.RP.A.3", "g7-m02-l02", (r, step, turn) =>
		story(r, turn, [
			(r) => {
				const [p, c, part] = priced(r, step, by(step, [10, 20], [15, 18, 20], [15, 18, 20]))
				return num(`A meal costs ${money(c)}. The tip is ${p}%. How much is the tip?`, part, $)
			},
			(r) => {
				const [p, c, part] = priced(r, step, by(step, [5, 10], [4, 5, 6, 8], [4, 5, 6, 8]))
				return num(
					`A game costs ${money(c)} plus ${p}% sales tax. How much is that in all?`,
					add(c, part),
					$,
				)
			},
			(r) => {
				const p = r.pick(by(step, [2, 5, 10], [3, 4, 5, 6], [3, 4, 6, 7]))
				const sales = r.int(2, by(step, 9, 40, 90)) * 100
				return num(
					`A salesperson earns a ${p}% commission. How much is that on sales of ${money(q(sales))}?`,
					(sales * p) / 100,
					$,
				)
			},
			(r) => {
				const [p, c, part] = priced(r, step, by(step, [10, 20], [15, 18, 20], [15, 18, 20]))
				return num(
					`A family's bill is ${money(c)}. They leave ${p === 18 ? "an" : "a"} ${p}% tip. How much do they pay in all?`,
					add(c, part),
					$,
				)
			},
		]),
	),
	skill("g7-markups", "Markups and markdowns", "7.RP.A.3", "g7-m02-l03", (r, step, turn) => {
		const rates = by(step, [10, 20, 25, 50], [15, 20, 25, 30, 40], [15, 25, 30, 35, 40])
		const [p, c, part] = priced(r, step, rates)
		const [off, up] = [sub(c, part), add(c, part)]
		const forms = [
			num(`A shirt costs ${money(c)}. It is ${p}% off. What is the sale price?`, off, $),
			num(
				`A store pays ${money(c)} for a lamp and marks it up ${p}%. What is the store's price?`,
				up,
				$,
			),
			num(`Shoes cost ${money(off)} after ${p}% off. What was the price before?`, c, $),
			num(`After a ${p}% markup, a bag costs ${money(up)}. What did the store pay for it?`, c, $),
		]
		return forms[turn % by(step, 2, 4, 4)]!
	}),
	skill("g7-percent-change", "Percent increase and decrease", "7.RP.A.3", "g7-m02-l04", change),
	skill("g7-interest", "Simple interest", "7.RP.A.3", "g7-m02-l05", (r, step, turn) => {
		const rate = by(
			step,
			() => q(r.int(1, 5)),
			() => q(r.int(2, 8)),
			() => q(r.int(3, 15), 2),
		)()
		const years = r.int(by(step, 1, 2, 2), by(step, 3, 5, 6))
		const start = r.int(1, by(step, 10, 20, 40)) * 100
		const interest = div(mul(mul(q(start), rate), q(years)), q(100))
		const y = years === 1 ? "1 year" : `${years} years`
		return [
			num(
				`${money(q(start))} is saved at ${decimal(rate)}% simple interest a year. How much interest does it earn in ${y}?`,
				interest,
				$,
			),
			num(
				`${money(q(start))} is saved at ${decimal(rate)}% simple interest a year for ${y}. How much money is there at the end?`,
				add(q(start), interest),
				$,
			),
			num(
				`${money(q(start))} earns ${money(interest)} of simple interest in ${y}. What is the yearly rate?`,
				rate,
				{ unit: "%" },
			),
		][turn % by(step, 2, 3, 3)]!
	}),
	skill(
		"g7-add-integers",
		"Add numbers above and below zero",
		"7.NS.A.1.b",
		"g7-m03-l02",
		(r, step) => {
			const [a, b] = signedPair(r, "whole", by(step, 9, 25, 80))
			return num(`${decimal(a)} + ${signed(b)} = ___`, add(a, b))
		},
	),
	skill(
		"g7-add-rationals",
		"Add signed fractions and decimals",
		"7.NS.A.1.b",
		"g7-m03-l03",
		(r, step, turn) => {
			const [a, b, write] = signedPair(
				r,
				step === 1 || turn % 2 === 0 ? "decimal" : "fraction",
				by(step, 5, 9, 60),
			)
			const [x, y] =
				write === fraction && step === 3
					? [
							add(a, q(a.n < 0 ? -r.int(1, 4) : r.int(1, 4))),
							add(b, q(b.n < 0 ? -r.int(1, 4) : r.int(1, 4))),
						]
					: [a, b]
			const w = write === fraction ? mixed : write
			return num(`${w(x)} + ${signed(y, w)} = ___`, add(x, y), write === fraction ? M : {})
		},
	),
	skill(
		"g7-subtract-signed",
		"Subtract numbers above and below zero",
		"7.NS.A.1.c",
		"g7-m03-l04",
		(r, step, turn) => {
			if (step < 3 || turn % 2 === 0) {
				const [a, b] =
					turn % 3 === 0
						? ([
								q(r.int(1, by(step, 9, 20, 60))),
								q(r.int(by(step, 10, 21, 61), by(step, 20, 50, 99))),
							] as const)
						: signedPair(r, "whole", by(step, 9, 25, 80))
				return num(`${decimal(a)} − ${signed(b)} = ___`, sub(a, b))
			}
			const [a, b, write] = signedPair(r, turn % 4 === 1 ? "decimal" : "fraction", 20)
			return num(`${write(a)} − ${signed(b, write)} = ___`, sub(a, b), write === fraction ? M : {})
		},
	),
	skill(
		"g7-distance",
		"Distance between two numbers",
		"7.NS.A.1.c",
		"g7-m03-l05",
		(r, step, turn) => {
			const [a, b, write] = r.until(
				() =>
					signedPair(
						r,
						step === 1 || turn % 2 === 0
							? "whole"
							: step === 2
								? "decimal"
								: turn % 4 === 1
									? "decimal"
									: "fraction",
						by(step, 9, 30, 90),
					),
				([a, b]) => cmp(a, b) !== 0,
			)
			const far = sub(a, b)
			return num(
				`What is the distance between ${write(a)} and ${write(b)} on a number line?`,
				far.n < 0 ? neg(far) : far,
				write === fraction ? M : {},
			)
		},
	),
	skill(
		"g7-add-three",
		"Add and subtract in an easy order",
		"7.NS.A.1.d",
		"g7-m03-l06",
		(r, step, turn) => {
			const a = step === 3 && turn % 2 === 0 ? dec(r, 1, 11, 99) : q(r.int(3, by(step, 15, 60, 99)))
			const b = int(r, by(step, 15, 40, 80))
			const forms = [
				num(`${decimal(neg(a))} + ${signed(b)} + ${decimal(a)} = ___`, b),
				(() => {
					const round = q(r.int(1, by(step, 2, 10, 10)) * 10)
					const c = sub(round, a)
					return num(`${decimal(a)} + ${signed(b)} + ${signed(c)} = ___`, add(round, b))
				})(),
				(() => {
					const c = q(r.int(2, by(step, 15, 40, 80)))
					const d = q(r.int(2, by(step, 15, 40, 80)))
					return num(`${decimal(c)} − ${decimal(a)} + ${decimal(d)} = ___`, add(sub(c, a), d))
				})(),
			]
			return forms[turn % 3]!
		},
	),
	skill(
		"g7-multiply-signed",
		"Multiply a positive and a negative number",
		"7.NS.A.2.a",
		"g7-m04-l01",
		(r, step, turn) => {
			const a = q(r.int(2, by(step, 9, 12, 25)))
			const b =
				step === 1 || turn % 2 === 0
					? q(r.int(2, by(step, 9, 12, 15)))
					: turn % 4 === 1 || step === 2
						? dec(r, 1, 2, by(step, 0, 60, 99))
						: proper(r, [2, 3, 4, 5])
			const write = b.d > 1 && turn % 4 === 3 && step === 3 ? fraction : decimal
			const o = write === fraction ? M : {}
			return r.coin()
				? num(`${write(a)} × (${write(neg(b))}) = ___`, neg(mul(a, b)), o)
				: num(`${write(neg(b))} × ${write(a)} = ___`, neg(mul(a, b)), o)
		},
	),
	skill(
		"g7-multiply-negatives",
		"Multiply signed numbers",
		"7.NS.A.2.a",
		"g7-m04-l02",
		(r, step, turn) => {
			if (step === 3 && turn % 3 === 2) {
				const [a, b, c] = [int(r, 9, 2), int(r, 6, 2), int(r, 5, 2)]
				return num(`(${decimal(a)})(${decimal(b)})(${decimal(c)}) = ___`, mul(mul(a, b), c))
			}
			if (step === 3 && turn % 3 === 1) {
				const [a, b] = [neg(proper(r, [2, 3, 4, 5, 6])), sign(r, proper(r, [2, 3, 4, 5, 6]))]
				return num(`(${fraction(a)})(${fraction(b)}) = ___`, mul(a, b), F)
			}
			const a = neg(
				step > 1 && turn % 3 === 1 ? dec(r, 1, 2, 15) : q(r.int(2, by(step, 9, 12, 20))),
			)
			const b = turn % 3 === 0 ? int(r, by(step, 9, 12, 15), 2) : q(-r.int(2, by(step, 9, 12, 15)))
			return num(`(${decimal(a)})(${decimal(b)}) = ___`, mul(a, b))
		},
	),
	skill(
		"g7-divide-signed",
		"Divide signed numbers",
		"7.NS.A.2.b",
		"g7-m04-l03",
		(r, step, turn) => {
			const [x, d] = r.until(
				() =>
					[
						step === 3 && turn % 2 === 0
							? sign(r, dec(r, 1, 11, 99))
							: int(r, by(step, 9, 12, 25), 2),
						int(r, by(step, 9, 12, 12), 2),
					] as const,
				([x, d]) => d.n < 0 || x.n < 0,
			)
			return num(`${decimal(mul(x, d))} ÷ ${signed(d)} = ___`, x)
		},
	),
	skill(
		"g7-fractions-as-decimals",
		"Write fractions as decimals",
		"7.NS.A.2.d",
		"g7-m04-l05",
		(r, step, turn) => {
			if (step === 1 || turn % 2 === 0) {
				const d = r.pick(by(step, [2, 4, 5, 8, 10], [8, 16, 20, 25], [16, 32, 40]))
				const f = r.until(
					() => q(r.int(1, step === 1 ? d * 2 : d - 1), d),
					(f) => f.d === d,
				)
				const v = step === 3 ? neg(f) : f
				return num(`Write ${fraction(v)} as a decimal.`, v, { form: "decimal" })
			}
			const d = r.pick(by(step, [], [3, 6, 9, 11, 12], [6, 11, 12, 15, 18, 22]))
			const f = r.until(
				() => q(r.int(1, d - 1), d),
				(f) => f.d === d,
			)
			return endless(f)
		},
	),
	skill("g7-like-terms", "Combine like terms", "7.EE.A.1", "g7-m05-l01", (r, step, turn) => {
		const v = r.pick(LETTERS)
		const roll = () =>
			step === 1
				? q(r.int(1, 9))
				: step === 3 && turn % 2 === 0
					? sign(r, dec(r, 1, 2, 60))
					: int(r, 12)
		const [a, b, c, d] = [roll(), roll(), roll(), roll()]
		if (step === 1 && turn % 2 === 0)
			return line(`Combine like terms: ${linear(add(a, c), b, v)} − ${linear(c, q(0), v)}`, a, b, v)
		const more = (x: Q, letter: boolean) =>
			` ${x.n < 0 ? "−" : "+"} ${letter ? linear(x.n < 0 ? neg(x) : x, q(0), v) : decimal(x.n < 0 ? neg(x) : x)}`
		return line(
			`Combine like terms: ${linear(a, b, v)}${more(c, true)}${more(d, false)}`,
			add(a, c),
			add(b, d),
			v,
		)
	}),
	skill(
		"g7-expand",
		"Expand with the distributive property",
		"7.EE.A.1",
		"g7-m05-l02",
		(r, step, turn) => {
			const v = r.pick(LETTERS)
			const a =
				step === 1
					? q(r.int(2, 6))
					: step === 3 && turn % 2 === 0
						? sign(r, proper(r, [2, 3, 4, 5]))
						: int(r, 9, 2)
			const scale = a.d
			const [b, c] = [
				mul(step === 1 ? q(r.int(1, 5)) : q(r.int(1, 9)), q(scale)),
				mul(step === 1 ? int(r, 9) : int(r, 12), q(scale)),
			]
			const out =
				a.d === 1 ? commas(a.n) : `${a.n < 0 ? "−" : ""}(${fraction(a.n < 0 ? neg(a) : a)})`
			return line(`Expand ${out}(${linear(b, c, v)}).`, mul(a, b), mul(a, c), v)
		},
	),
	skill(
		"g7-add-expressions",
		"Add and subtract expressions",
		"7.EE.A.1",
		"g7-m05-l03",
		(r, step, turn) => {
			const v = r.pick(LETTERS)
			const roll = () => (step === 1 ? q(r.int(1, 9)) : int(r, 12))
			const [a, b, c, d] = r.until(
				() => [roll(), roll(), roll(), roll()] as const,
				([a, b, c, d]) => !same(a, c) && !same(b, d) && !same(a, neg(c)),
			)
			if (step === 3 && turn % 2 === 0) {
				const [m, n] = [q(r.int(2, 6)), q(r.int(2, 6))]
				return line(
					`Simplify ${m.n}(${linear(a, b, v)}) − ${n.n}(${linear(c, d, v)}).`,
					sub(mul(m, a), mul(n, c)),
					sub(mul(m, b), mul(n, d)),
					v,
				)
			}
			return turn % 2 === 0
				? line(`Simplify (${linear(a, b, v)}) + (${linear(c, d, v)}).`, add(a, c), add(b, d), v)
				: line(`Simplify (${linear(a, b, v)}) − (${linear(c, d, v)}).`, sub(a, c), sub(b, d), v)
		},
	),
	skill("g7-factor", "Factor linear expressions", "7.EE.A.1", "g7-m05-l04", (r, step) => {
		const v = r.pick(LETTERS)
		const g = r.int(2, by(step, 6, 9, 12))
		const [a, b] = r.until(
			() => [q(r.int(1, by(step, 3, 7, 9))), step === 1 ? q(r.int(1, 9)) : int(r, 12)] as const,
			([a, b]) => q(a.n, b.n).d === Math.abs(b.n) || a.n === 1 || Math.abs(b.n) === 1,
		)
		const out = step === 3 ? -g : g
		const whole = linear(mul(q(out), a), mul(q(out), b), v)
		const text = `${commas(out)}(${linear(a, b, v)})`
		const turned = `${commas(out)}(${decimal(b)} + ${linear(a, q(0), v)})`
		return written(
			step === 3
				? `Factor ${whole}, pulling out ${commas(out)}.`
				: `Factor ${whole} using the greatest common factor.`,
			text,
			turned,
			`(${linear(a, b, v)}) × ${commas(out)}`,
			`${commas(out)} × (${linear(a, b, v)})`,
		)
	}),
	skill("g7-two-step", "Solve two-step equations", "7.EE.B.4.a", "g7-m06-l02", twoStep),
	skill(
		"g7-paren-equations",
		"Solve equations with parentheses",
		"7.EE.B.4.a",
		"g7-m06-l03",
		parenEquation,
	),
	skill("g7-inequalities", "Solve inequalities", "7.EE.B.4.b", "g7-m06-l05", inequality),
	skill(
		"g7-circumference",
		"Circumference of a circle",
		"7.G.B.4",
		"g7-m08-l01",
		(r, step, turn) => {
			const unit = r.pick(["cm", "in", "ft", "m"])
			const n = step === 3 ? q(r.int(5, 60), 2) : q(r.int(2, by(step, 12, 40, 0)))
			const pi = { unit }
			if (step > 1 && turn % 3 === 2)
				return num(
					`A circle has a circumference of ${decimal(mul(PI, n))} ${unit}. What is its diameter? Use 3.14 for π.`,
					n,
					pi,
				)
			const radius = turn % 2 === 1
			return num(
				`A circle has a ${radius ? "radius" : "diameter"} of ${decimal(n)} ${unit}. What is its circumference? Use 3.14 for π.`,
				mul(PI, mul(n, q(radius ? 2 : 1))),
				pi,
			)
		},
	),
	skill("g7-circle-area", "Area of a circle", "7.G.B.4", "g7-m08-l02", (r, step, turn) => {
		const unit = r.pick(["cm", "in", "ft", "m"])
		const n = step === 3 ? q(r.int(3, 40), 2) : q(r.int(1, by(step, 10, 20, 0)))
		const o = { unit: `square ${unit}` }
		const area = mul(PI, mul(n, n))
		if (step === 3 && turn % 3 === 2)
			return num(
				`A circle has an area of ${decimal(area)} square ${unit}. What is its radius? Use 3.14 for π.`,
				n,
				{ unit },
			)
		if (step > 1 && turn % 2 === 1)
			return num(
				`A circle has a diameter of ${decimal(mul(n, q(2)))} ${unit}. What is its area? Use 3.14 for π.`,
				area,
				o,
			)
		return num(
			`A circle has a radius of ${decimal(n)} ${unit}. What is its area? Use 3.14 for π.`,
			area,
			o,
		)
	}),
	skill("g7-angle-pairs", "Angles that go together", "7.G.B.5", "g7-m08-l04", (r, step, turn) => {
		const d = { unit: "°" }
		const a = by(
			step,
			() => r.int(2, 16) * 5,
			() => r.int(6, 84),
			() => r.int(6, 84),
		)()
		const b = by(
			step,
			() => r.int(4, 32) * 5,
			() => r.int(12, 168),
			() => r.int(12, 168),
		)()
		const c = r.int(12, 168 - Math.min(b, 156))
		return [
			num(`What is the complement of ${a}°?`, 90 - a, d),
			num(`What is the supplement of ${b}°?`, 180 - b, d),
			num(
				`Two straight lines cross. One angle is ${b}°. How big is the angle across from it?`,
				b,
				d,
			),
			num(
				`Two straight lines cross. One angle is ${b}°. How big is the angle next to it?`,
				180 - b,
				d,
			),
			num(
				`Three angles sit side by side along a straight line: ${Math.min(b, 156)}°, ${c}° and x. How many degrees is x?`,
				180 - Math.min(b, 156) - c,
				d,
			),
			num(
				`Four angles go all the way around a point: ${b}°, ${a}°, ${a + 20}° and x. How many degrees is x?`,
				360 - b - 2 * a - 20,
				d,
			),
		][turn % by(step, 4, 5, 6)]!
	}),
	skill(
		"g7-angle-equations",
		"Equations for unknown angles",
		"7.G.B.5",
		"g7-m08-l05",
		(r, step, turn) => {
			const [name, whole] =
				turn % 2 === 0 ? (["complementary", 90] as const) : (["supplementary", 180] as const)
			if (step === 1) {
				const x = r.int(10, whole - 10)
				return num(`Angles of x° and ${whole - x}° are ${name}. What is x?`, x)
			}
			const [a, b] = [r.int(2, by(step, 0, 4, 7)), step === 3 ? r.int(-15, 20) || 5 : 0]
			if (turn % 4 === 3) {
				const x = r.int(12, Math.floor(150 / a))
				return num(
					`Two straight lines cross. One angle is ${b === 0 ? `${a}x°` : `(${linear(q(a), q(b), "x")})°`}. The angle across from it is ${a * x + b}°. What is x?`,
					x,
				)
			}
			const x = r.int(Math.ceil(16 / a) + 1, Math.floor((whole - 25) / a))
			const left = b === 0 ? `${a}x°` : `(${linear(q(a), q(b), "x")})°`
			return num(`Angles of ${left} and ${whole - a * x - b}° are ${name}. What is x?`, x)
		},
	),
	skill("g7-prism-volume", "Volume of prisms", "7.G.B.6", "g7-m08-l07", (r, step, turn) => {
		const unit = r.pick(["cm", "in", "ft", "m"])
		const o = { unit: `cubic ${unit}` }
		const max = by(step, 8, 12, 20)
		const [a, b, c] = r.until(
			() => [r.int(2, max), r.int(2, max), r.int(3, max)] as const,
			([a, b]) => (a * b) % 2 === 0,
		)
		if (turn % 3 === 0) {
			const l = step === 3 ? q(a * 2 + 1, 2) : q(a)
			return num(
				`A box is ${decimal(l)} ${unit} long, ${b} ${unit} wide and ${c} ${unit} tall. What is its volume?`,
				mul(l, q(b * c)),
				o,
			)
		}
		if (turn % 3 === 1 || step === 1)
			return num(
				`A triangular prism has triangle ends with a base of ${a} ${unit} and a height of ${b} ${unit}. The prism is ${c} ${unit} long. What is its volume?`,
				(a * b * c) / 2,
				o,
			)
		const top = a + 2 * r.int(1, 5)
		return num(
			`A prism's ends are trapezoids with parallel sides of ${a} ${unit} and ${top} ${unit} and a height of ${b} ${unit}. The prism is ${c} ${unit} long. What is its volume?`,
			((a + top) * b * c) / 2,
			o,
		)
	}),
	skill(
		"g7-probability",
		"Equally likely outcomes",
		"7.SP.C.7.a",
		"g7-m10-l02",
		(r, step, turn) => {
			const sides = r.pick(by(step, [4, 5, 6, 8], [8, 10, 12], [12, 15, 20, 24]))
			const k = r.int(2, sides - 1)
			const [red, blue, green] = [
				r.int(1, by(step, 5, 8, 12)),
				r.int(1, by(step, 5, 8, 12)),
				r.int(1, by(step, 0, 6, 12) || 1),
			]
			const all = red + blue + (step > 1 ? green : 0)
			const spin = `A spinner has ${sides} equal parts numbered 1 to ${sides}.`
			const bag = `A bag has ${red} red${step > 1 ? `, ${blue} blue and ${green} green` : ` and ${blue} blue`} marbles.`
			return [
				num(
					`${spin} What is the probability of a number greater than ${k}?`,
					q(sides - k, sides),
					F,
				),
				num(
					`${bag} You pick one without looking. What is the probability that it is red?`,
					q(red, all),
					F,
				),
				num(
					`${spin} What is the probability of an even number?`,
					q(Math.floor(sides / 2), sides),
					F,
				),
				num(
					`${bag} You pick one without looking. What is the probability that it is not blue?`,
					q(all - blue, all),
					F,
				),
			][turn % 4]!
		},
	),
]

/** The digits after the point, and where they begin to repeat. */
export function repeating(f: Q): { digits: string; start: number } {
	const seen = new Map<number, number>()
	let left = ((f.n % f.d) + f.d) % f.d
	let digits = ""
	while (left > 0 && !seen.has(left)) {
		seen.set(left, digits.length)
		digits += Math.floor((left * 10) / f.d)
		left = (left * 10) % f.d
	}
	return { digits, start: left > 0 ? seen.get(left)! : digits.length }
}

/** "Write 5/22 as a decimal. Which digits repeat?" The fraction must be one that repeats. */
export function endless(f: Q): FreshProblem {
	const { digits, start } = repeating(f)
	const block = digits.slice(start)
	const text = `0.${digits.slice(0, start)}${block.length === 1 ? block.repeat(3) : block.repeat(2)}...`
	const loose = Array.from(
		{ length: 9 },
		(_, i) => `0.${(digits.slice(0, start) + block.repeat(10)).slice(0, start + block.length + i)}`,
	)
	return {
		...written(
			`Write ${fraction(f)} as a decimal. Which digits repeat?`,
			text,
			...loose,
			...loose.map((t) => `${t}...`),
		),
		answer: `${text} (the ${block} repeats)`,
	}
}
