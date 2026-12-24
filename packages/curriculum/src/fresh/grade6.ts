import {
	by,
	choice,
	list,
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
import {
	add,
	cmp,
	commas,
	decimal,
	div,
	fraction,
	gcd,
	isWhole,
	lcm,
	linear,
	mixed,
	money,
	mul,
	neg,
	places,
	q,
	raised,
	sub,
	type Q,
} from "./number"

const F = { write: "fraction" } as const
const M = { write: "mixed" } as const
const D = { write: "decimal" } as const
const $ = { write: "money" } as const

const factorize = (n: number): number[] => {
	const out: number[] = []
	for (let p = 2; n > 1; p++)
		while (n % p === 0) {
			out.push(p)
			n /= p
		}
	return out
}
/** A division with an answer of so many places at most, made by multiplying back. */
const divided = (each: Q, by_: Q): FreshProblem =>
	num(`${decimal(mul(each, by_))} ÷ ${decimal(by_)} = ___`, each)

/** The percents a step works with. */
const percents = (step: Step): readonly number[] =>
	by(
		step,
		[10, 25, 50, 75, 20],
		[5, 10, 15, 20, 25, 30, 35, 40, 45, 60, 65, 70, 75, 80, 90],
		[4, 8, 12, 15, 16, 24, 35, 45, 55, 65, 85, 110, 120, 125, 150],
	)
/** A percent and a whole whose part is a whole number. */
export const percentOf = (
	r: Dice,
	step: Step,
	max = by(step, 100, 400, 900),
): readonly [number, number, number] => {
	const p = r.pick(percents(step))
	const unit = 100 / gcd(p, 100)
	const whole = unit * r.int(Math.max(1, Math.ceil(12 / unit)), Math.floor(max / unit))
	return [p, whole, (p * whole) / 100]
}

const orderOfOps = (r: Dice, step: Step, turn: number): FreshProblem => {
	const [a, b, c] = [
		r.int(2, by(step, 5, 7, 9)),
		r.int(2, by(step, 4, 6, 9)),
		r.int(2, by(step, 5, 9, 9)),
	]
	const forms = [
		num(`${c} + ${b}² = ___`, c + b * b),
		num(`${a} × ${b}² = ___`, a * b * b),
		num(`${a * b * b + c} − ${a} × ${b}² = ___`, c),
		num(`(${a} + ${b})² = ___`, (a + b) ** 2),
		num(`${c * b * b} ÷ ${b}² × ${a} = ___`, c * a),
		num(`${a} × (${b} + ${c})² = ___`, a * (b + c) ** 2),
		num(`2³ × ${a} + ${b}² = ___`, 8 * a + b * b),
	]
	return forms[turn % by(step, 3, 5, 7)]!
}

const evaluate = (r: Dice, step: Step, turn: number): FreshProblem => {
	const x = r.int(2, by(step, 9, 12, 12))
	const [a, b] = [r.int(2, by(step, 5, 9, 9)), r.int(1, by(step, 9, 12, 20))]
	const v = r.pick(["x", "n", "m", "k"])
	const y = r.int(2, 9)
	const forms = [
		num(`What is ${a}${v} + ${b} when ${v} = ${x}?`, a * x + b),
		num(`What is ${a * x + b} − ${a}${v} when ${v} = ${x}?`, b),
		num(`What is ${a}(${v} + ${b}) when ${v} = ${x}?`, a * (x + b)),
		num(`What is ${v}² + ${b} when ${v} = ${x}?`, x * x + b),
		num(`What is ${b} + ${v}/${a} when ${v} = ${a * y}?`, b + y),
		num(`What is ${a}${v}² when ${v} = ${x}?`, a * x * x),
		num(`What is ${v}² + ${a}y when ${v} = ${x} and y = ${y}?`, x * x + a * y),
	]
	return forms[turn % by(step, 3, 5, 7)]!
}

export const GRADE6 = [
	skill(
		"g6-unit-rates",
		"Unit rates",
		["6.RP.A.2", "6.RP.A.3.b"],
		["g6-m01-l02", "g6-m01-l05"],
		(r, step, turn) => {
			const n = r.int(2, by(step, 6, 9, 12))
			const each = by(
				step,
				() => q(r.int(2, 9)),
				() => q(r.int(2, 25)),
				() => dec(r, 1, 12, 125),
			)()
			const all = mul(each, q(n))
			return story(r, turn, [
				() => num(`${n} tickets cost ${money(all)}. What is the price of one ticket?`, each, $),
				() => {
					const pages = step === 3 ? r.int(12, 45) : each.n
					return num(
						`A printer prints ${pages * n} pages in ${n} minutes. How many pages is that per minute?`,
						pages,
					)
				},
				() => {
					const price = step === 3 ? dec(r, 1, 12, 59) : q(r.int(2, 6))
					return num(
						`${n} pounds of apples cost ${money(mul(price, q(n)))}. What is the price per pound?`,
						price,
						$,
					)
				},
				(r) => {
					const m = r.int(2, 9)
					const speed = by(step, r.int(3, 9), r.int(8, 45), r.int(35, 65))
					return num(
						`${speed < 8 ? "A boat" : speed < 25 ? "A bike" : "A car"} goes a steady ${speed} miles per hour. How many miles does it go in ${m} hours?`,
						speed * m,
					)
				},
				(r) => {
					const m = r.int(2, 9)
					const speed = by(step, r.int(3, 9), r.int(8, 24), r.int(30, 65))
					return num(
						`A trip of ${speed * m} miles takes ${m} hours at a steady speed. How many miles per hour is that?`,
						speed,
					)
				},
			])
		},
	),
	skill(
		"g6-equivalent-ratios",
		"Equivalent ratios",
		"6.RP.A.3.a",
		"g6-m01-l03",
		(r, step, turn) => {
			const [a, b] = r.until(
				() => [r.int(1, by(step, 5, 9, 12)), r.int(2, by(step, 5, 9, 12))] as const,
				([a, b]) => gcd(a, b) === 1,
			)
			const [m, n] = r.until(
				() => [r.int(2, by(step, 5, 9, 12)), r.int(2, by(step, 5, 9, 9))] as const,
				([m, n]) => m !== n,
			)
			if (step === 3 && turn % 2 === 0) return num(`${a * m}:${b * m} = ${a * n}:___`, b * n)
			return turn % 2 === 0
				? num(`${a}:${b} = ${a * m}:___`, b * m)
				: num(`${a * m}:${b * m} = ___:${b}`, a)
		},
	),
	skill(
		"g6-percents",
		"Percents, fractions and decimals",
		"6.RP.A.3.c",
		"g6-m02-l01",
		(r, step, turn) => {
			const d = r.pick(by(step, [2, 4, 5, 10], [5, 10, 20, 25, 50], [8, 20, 25, 40, 50]))
			const n = r.until(
				() => r.int(1, step === 3 ? d * 2 : d - 1),
				(n) => n % d !== 0,
			)
			const v = q(n * 100, d)
			if (turn % 3 === 0) return num(`Write ${n}/${d} as a percent.`, v, { unit: "%" })
			if (turn % 3 === 1) {
				const p =
					step === 1
						? r.int(1, 9) * 10
						: r.until(
								() => r.int(1, step === 3 ? 180 : 99),
								(p) => p !== 100,
							)
				return num(`Write ${decimal(q(p, 100))} as a percent.`, p, { unit: "%" })
			}
			return num(
				`${n > d ? `A club hoped for ${d} members and has ${n}` : `${n} of ${d} children in a club play chess`}. What percent is that${n > d ? ` of ${d}` : ""}?`,
				v,
				{ unit: "%" },
			)
		},
	),
	skill(
		"g6-percent-of",
		"Find a percent of a number",
		"6.RP.A.3.c",
		"g6-m02-l02",
		(r, step, turn) => {
			const [p, whole, part] = percentOf(r, step)
			if (turn % 3 === 2 && p < 100)
				return num(
					`A school has ${whole} students. ${p}% of them walk to school. How many students walk?`,
					part,
				)
			return num(`What is ${p}% of ${whole}?`, part)
		},
	),
	skill(
		"g6-find-whole",
		"Find the whole from a part and a percent",
		"6.RP.A.3.c",
		"g6-m02-l03",
		(r, step, turn) => {
			const [p, whole, part] = percentOf(r, step)
			// nobody says they have read 1 page of a 20 page book as a percent
			if (turn % 3 === 2 && p < 100 && part >= 5)
				return num(
					`${r.name()} has read ${part} pages. That is ${p}% of the book. How many pages are in the book?`,
					whole,
				)
			return num(`${part} is ${p}% of what number?`, whole)
		},
	),
	skill("g6-units", "Change units", "6.RP.A.3.d", "g6-m02-l04", (r, step, turn) => {
		const units = [
			["feet", "inches", 12],
			["yards", "feet", 3],
			["hours", "minutes", 60],
			["pounds", "ounces", 16],
			["gallons", "quarts", 4],
			["kilometers", "meters", 1000],
			["liters", "milliliters", 1000],
		] as const
		const [big, small, each] = units[turn % units.length]!
		const v = by(
			step,
			() => q(r.int(2, 9)),
			() => q(r.int(3, 18), 2),
			() => q(r.int(5, 48), each % 4 === 0 ? 4 : 2),
		)()
		const s = mul(v, q(each))
		if (v.n === v.d || !isWhole(s)) return num(`${decimal(v)} ${big} = ___ ${small}`, s)
		return Math.floor(turn / 2) % 2 === 0
			? num(`${decimal(v)} ${big} = ___ ${small}`, s)
			: num(`${decimal(s)} ${small} = ___ ${big}`, v)
	}),
	skill(
		"g6-divide-fractions",
		"Divide fractions",
		"6.NS.A.1",
		["g6-m03-l01", "g6-m03-l02", "g6-m03-l04"],
		(r, step, turn) => {
			if (step === 1) {
				const b = proper(r, [2, 3, 4, 5, 6])
				const n = r.int(2, 6)
				return num(`${mixed(mul(b, q(n)))} ÷ ${fraction(b)} = ___`, n)
			}
			const [a, b] = unlike(r, 2)
			const top = step === 3 ? add(a, q(r.int(1, 4))) : turn % 4 === 3 ? q(r.int(2, 9)) : a
			return num(`${mixed(top)} ÷ ${fraction(b)} = ___`, div(top, b), M)
		},
	),
	skill(
		"g6-divide-fractions-stories",
		"Divide fractions in stories",
		"6.NS.A.1",
		["g6-m03-l05", "g6-m03-l03"],
		(r, step, turn) => {
			const each = proper(r, by(step, [2, 3, 4], [3, 4, 5, 6, 8], [3, 4, 5, 6, 8]))
			const count = r.int(by(step, 3, 4, 5), by(step, 8, 12, 15))
			const all = mul(each, q(count))
			const speed = q(r.int(2, 9), r.pick(by(step, [1], [1, 2], [2, 4])))
			const time = proper(r, by(step, [2, 4], [2, 3, 4], [3, 4, 5]))
			return story(r, turn, [
				(r) =>
					num(
						`${r.name()} has ${some(all, "cup")} of oats. Each batch uses ${fraction(each)} of a cup. How many batches is that enough for?`,
						count,
					),
				() =>
					num(
						`A board is ${some(all, "foot", "feet")} long. How many pieces ${fraction(each)} of a foot long can be cut from it?`,
						count,
					),
				(r) =>
					num(
						`${r.name()} walks ${some(mul(speed, time), "mile")} in ${fraction(time)} of an hour. How many miles per hour is that?`,
						speed,
						M,
					),
				() =>
					num(
						`${some(mul(speed, time), "gallon")} of water ${cmp(mul(speed, time), q(1)) > 0 ? "fill" : "fills"} ${fraction(time)} of a tank. How many gallons does the full tank hold?`,
						speed,
						M,
					),
				() => {
					const w = q(r.int(2, by(step, 4, 6, 9)), r.pick([1, 2]))
					return num(
						`A rectangle has an area of ${some(mul(w, each), "square yard")} and is ${fraction(each)} of a yard wide. How many yards long is it?`,
						w,
						M,
					)
				},
			])
		},
	),
	skill("g6-long-division", "Long division", "6.NS.B.2", "g6-m04-l01", (r, step) => {
		const d = r.int(by(step, 2, 3, 6), by(step, 5, 9, 9))
		const whole = r.int(...by<[number, number]>(step, [102, 399], [203, 1999], [2006, 9999]))
		return num(`${commas(d * whole)} ÷ ${d} = ___`, whole)
	}),
	skill(
		"g6-divide-two-digits",
		"Divide by two-digit numbers",
		"6.NS.B.2",
		"g6-m04-l02",
		(r, step, turn) => {
			const d = r.int(by(step, 11, 12, 34), by(step, 19, 69, 96))
			const whole = r.int(...by<[number, number]>(step, [12, 49], [32, 299], [304, 1999]))
			const left = turn % 3 === 2 && step > 1 ? r.int(1, d - 1) : 0
			return {
				ask: `${commas(d * whole + left)} ÷ ${d} = ___`,
				answer: left === 0 ? commas(whole) : `${commas(whole)} R${left}`,
				takes: { as: "remainder", whole, left },
			}
		},
	),
	skill(
		"g6-add-decimals",
		"Add and subtract decimals",
		"6.NS.B.3",
		"g6-m04-l03",
		(r, step, turn) => {
			const [a, b] = [
				dec(r, r.int(1, by(step, 1, 2, 3)), 101, by(step, 599, 5999, 29999)),
				dec(r, r.int(1, by(step, 2, 3, 3)), 101, by(step, 599, 4999, 9999)),
			]
			if (turn % 2 === 0) return num(`${decimal(a)} + ${decimal(b)} = ___`, add(a, b))
			const [big, small] =
				turn % 4 === 3 && step > 1
					? [q(Math.ceil(b.n / b.d) + r.int(1, 60)), b]
					: cmp(a, b) > 0
						? [a, b]
						: [add(a, b), a]
			return num(`${decimal(big)} − ${decimal(small)} = ___`, sub(big, small))
		},
	),
	skill("g6-multiply-decimals", "Multiply decimals", "6.NS.B.3", "g6-m04-l04", (r, step) => {
		const a = dec(r, r.int(1, by(step, 1, 2, 2)), by(step, 2, 11, 101), by(step, 60, 699, 1999))
		const b = dec(r, r.int(1, by(step, 1, 1, 2)), by(step, 2, 2, 11), by(step, 9, 65, 99))
		return num(`${decimal(a)} × ${decimal(b)} = ___`, mul(a, b))
	}),
	skill("g6-divide-decimals", "Divide decimals", "6.NS.B.3", "g6-m04-l05", (r, step, turn) => {
		if (step === 1 || turn % 3 === 0)
			return divided(
				dec(r, r.int(1, 2), 11, by(step, 99, 899, 2999)),
				q(r.int(2, by(step, 6, 9, 24))),
			)
		return divided(
			turn % 3 === 1 ? q(r.int(3, by(step, 0, 40, 160))) : dec(r, 1, 11, by(step, 0, 99, 299)),
			dec(r, r.int(1, 2), 2, by(step, 0, 40, 96)),
		)
	}),
	skill("g6-prime-factors", "Prime factorization", "6.NS.B.4", "g6-m05-l01", (r, step) => {
		const n = r.until(
			() => r.int(by(step, 12, 24, 60), by(step, 50, 100, 200)),
			(n) => {
				const f = factorize(n)
				return f.length >= by(step, 2, 3, 4) && f.at(-1)! <= by(step, 7, 11, 13)
			},
		)
		const f = factorize(n)
		const powers = [...new Set(f)]
			.map((p) => {
				const k = f.filter((x) => x === p).length
				return k > 1 ? `${p}${raised(k)}` : `${p}`
			})
			.join(" × ")
		// any order is right, so every order of a short list is one of the answers taken
		const orders = new Set<string>()
		const walk = (left: number[], done: number[]) => {
			if (left.length === 0) orders.add(done.join(" × "))
			else
				new Set(left).forEach((p) => {
					const i = left.indexOf(p)
					walk([...left.slice(0, i), ...left.slice(i + 1)], [...done, p])
				})
		}
		walk(f, [])
		const all = f.join(" × ")
		return {
			...written(
				`Write the prime factorization of ${n}.`,
				all,
				powers,
				...[...orders].filter((o) => o !== all),
			),
			answer: all === powers ? all : `${all} (or ${powers})`,
		}
	}),
	skill("g6-gcf", "Greatest common factor", "6.NS.B.4", "g6-m05-l02", (r, step) => {
		const [a, b] = r.until(
			() => [r.int(2, by(step, 40, 60, 100)), r.int(2, by(step, 40, 60, 100))] as const,
			([a, b]) => a !== b && gcd(a, b) >= by(step, 2, 3, 6) && a % b !== 0 && b % a !== 0,
		)
		return num(`What is the greatest common factor of ${a} and ${b}?`, gcd(a, b))
	}),
	skill("g6-lcm", "Least common multiple", "6.NS.B.4", "g6-m05-l03", (r, step) => {
		const [a, b] = r.until(
			() => [r.int(2, by(step, 6, 12, 12)), r.int(2, by(step, 10, 12, 12))] as const,
			([a, b]) => a !== b && (step === 1 ? lcm(a, b) <= 30 : step === 2 ? true : lcm(a, b) >= 24),
		)
		return num(`What is the least common multiple of ${a} and ${b}?`, lcm(a, b))
	}),
	skill(
		"g6-distribute",
		"Break a multiplication into two parts",
		"6.NS.B.4",
		"g6-m05-l04",
		(r, step, turn) => {
			const [a, tens, ones] = [
				r.pick(by(step, [3, 4, 5, 6], [3, 4, 5, 6, 7, 8, 9], [6, 7, 8, 9, 11, 12])),
				r.int(1, by(step, 3, 9, 9)) * 10,
				r.int(2, 9),
			]
			if (turn % 2 === 0) return num(`${a} × ${tens + ones} = ${a} × ${tens} + ${a} × ___`, ones)
			return num(`${a} × (${tens} + ${ones}) = ___`, a * (tens + ones))
		},
	),
	skill(
		"g6-factor-sum",
		"Factor a sum with the greatest common factor",
		"6.NS.B.4",
		"g6-m05-l05",
		(r, step) => {
			const [x, y] = r.until(
				() => [r.int(1, by(step, 5, 9, 11)), r.int(2, by(step, 7, 9, 12))] as const,
				([x, y]) => gcd(x, y) === 1 && x !== y,
			)
			const g = r.int(
				2,
				by(
					step,
					6,
					Math.min(12, Math.floor(100 / Math.max(x, y))),
					Math.floor(100 / Math.max(x, y)),
				),
			)
			const all = [
				`${g} × (${x} + ${y})`,
				`${g}(${x} + ${y})`,
				`(${x} + ${y}) × ${g}`,
				`${g} × (${y} + ${x})`,
				`${g}(${y} + ${x})`,
			]
			return written(`Write ${g * x} + ${g * y} as the greatest common factor times a sum.`, ...all)
		},
	),
	skill("g6-opposites", "Opposites", "6.NS.C.6.a", "g6-m06-l02", (r, step, turn) => {
		const v = by(
			step,
			() => q(r.int(1, 30)),
			() => (turn % 3 === 0 ? dec(r, 1, 2, 99) : q(r.int(1, 60))),
			() => (turn % 2 === 0 ? proper(r) : dec(r, 2, 5, 999)),
		)()
		const write = turn % 2 === 0 && step === 3 ? fraction : decimal
		const o = write === fraction ? F : D
		const below = r.coin()
		if (turn % 3 === 2)
			return step === 3
				? num(`−(−(−${write(v)})) = ___`, neg(v), o)
				: num(`−(−${write(v)}) = ___`, v, o)
		return num(`What is the opposite of ${write(below ? neg(v) : v)}?`, below ? v : neg(v), o)
	}),
	skill(
		"g6-compare-signed",
		"Compare numbers below zero",
		"6.NS.C.7.a",
		"g6-m06-l04",
		(r, step, turn) => {
			const roll = () =>
				by(
					step,
					() => q(r.int(-12, 6)),
					() => (turn % 2 === 0 ? q(r.int(-60, 20)) : q(r.int(-60, 20), 10)),
					() => (turn % 2 === 0 ? neg(proper(r)) : q(r.int(-300, 50), 100)),
				)()
			const [a, b] = r.until(
				() => [roll(), roll()] as const,
				([a, b]) => cmp(a, b) !== 0 && (a.n < 0 || b.n < 0),
			)
			const write = step === 3 && turn % 2 === 0 ? fraction : decimal
			return choice(`${write(a)} ___ ${write(b)}`, ["<", "=", ">"], cmp(a, b) < 0 ? "<" : ">")
		},
	),
	skill("g6-absolute-value", "Absolute value", "6.NS.C.7.c", "g6-m06-l05", (r, step, turn) => {
		const v = by(
			step,
			() => q(r.int(1, 40)),
			() => (turn % 2 === 0 ? q(r.int(1, 99)) : dec(r, 1, 2, 199)),
			() => (turn % 2 === 0 ? dec(r, 2, 5, 999) : q(r.int(5, 400))),
		)()
		if (turn % 4 === 3 && step > 1)
			return list(`Which two numbers have an absolute value of ${decimal(v)}?`, [neg(v), v], {
				ordered: false,
				text: `${decimal(neg(v))} and ${decimal(v)}`,
			})
		if (turn % 5 === 4 && step === 3)
			return num(`|−${decimal(v)}| + |${decimal(v)}| = ___`, add(v, v))
		return num(`|${decimal(turn % 3 === 0 ? v : neg(v))}| = ___`, v)
	}),
	skill(
		"g6-point-distance",
		"Distance between points on a grid",
		"6.NS.C.8",
		"g6-m07-l04",
		(r, step, turn) => {
			const max = by(step, 6, 9, 20)
			const low = step === 1 ? 0 : -max
			const same = r.int(low, max)
			const [a, b] = r.until(
				() => [r.int(low, max), r.int(low, max)] as const,
				([a, b]) => a !== b && (step < 3 || a * b < 0),
			)
			const at = (n: number) =>
				turn % 2 === 0 ? `(${commas(n)}, ${commas(same)})` : `(${commas(same)}, ${commas(n)})`
			return num(`How far apart are ${at(a)} and ${at(b)}?`, Math.abs(a - b), { unit: "units" })
		},
	),
	skill("g6-exponents", "Exponents", "6.EE.A.1", "g6-m08-l01", (r, step, turn) => {
		const [b, k] = r.until(
			() => [r.int(1, by(step, 6, 10, 12)), r.int(2, by(step, 3, 5, 6))] as const,
			([b, k]) => b ** k <= by(step, 220, 10000, 100000) && (b > 1 || turn === 0),
		)
		if (step === 3 && turn % 3 === 2) {
			const f = proper(r, [2, 3, 4, 5])
			const e = r.int(2, 3)
			return num(`(${fraction(f)})${raised(e)} = ___`, q(f.n ** e, f.d ** e), F)
		}
		if (step === 3 && turn % 3 === 1) {
			const n = r.int(1, 12)
			return num(`${decimal(q(n, 10))}${raised(2)} = ___`, q(n * n, 100))
		}
		return turn % 3 === 1
			? num(`${Array(k).fill(b).join(" × ")} = ${b} to what power?`, k)
			: num(`${b}${raised(k)} = ___`, b ** k)
	}),
	skill("g6-order", "Order of operations with exponents", "6.EE.A.1", "g6-m08-l02", orderOfOps),
	skill("g6-evaluate", "Find the value of an expression", "6.EE.A.2.c", "g6-m08-l05", evaluate),
	skill(
		"g6-equivalent-expressions",
		"Equivalent expressions",
		"6.EE.A.3",
		"g6-m08-l06",
		(r, step, turn) => {
			const v = r.pick(["x", "n", "y", "a"])
			const [a, b, c] = [
				r.int(2, by(step, 5, 9, 12)),
				r.int(1, by(step, 6, 9, 12)),
				r.int(2, by(step, 4, 6, 9)),
			]
			const linearAnswer = (ask: string, x: number, y: number): FreshProblem => ({
				ask,
				answer: linear(q(x), q(y), v),
				takes: { as: "linear", a: q(x), b: q(y), letter: v },
			})
			return [
				linearAnswer(`Write ${a}(${v} + ${b}) without parentheses.`, a, a * b),
				linearAnswer(`Put the like terms together: ${a}${v} + ${b} + ${c}${v}`, a + c, b),
				linearAnswer(`Write ${a}(${c}${v} + ${b}) without parentheses.`, a * c, a * b),
				linearAnswer(`Write ${a}(${v} + ${b}) + ${c}${v} as simply as you can.`, a + c, a * b),
			][turn % by(step, 2, 3, 4)]!
		},
	),
	skill(
		"g6-addition-equations",
		"Solve addition equations",
		"6.EE.B.7",
		"g6-m09-l03",
		(r, step, turn) => {
			const v = r.pick(["x", "n", "y", "k"])
			if (step === 3 && turn % 2 === 0) {
				const [a, b] = unlike(r, 2)
				return num(`${v} + ${fraction(b)} = ${mixed(add(a, b))}. What is ${v}?`, a, M)
			}
			const roll = () =>
				step === 1 || (step === 2 && turn % 2 === 0)
					? q(r.int(2, by(step, 20, 80, 80)))
					: dec(r, by(step, 1, 1, 2), 11, by(step, 99, 299, 999))
			const [x, b] = [roll(), roll()]
			return num(
				turn % 3 === 2
					? `${decimal(add(x, b))} = ${v} + ${decimal(b)}. What is ${v}?`
					: `${v} + ${decimal(b)} = ${decimal(add(x, b))}. What is ${v}?`,
				x,
			)
		},
	),
	skill(
		"g6-multiplication-equations",
		"Solve multiplication equations",
		"6.EE.B.7",
		"g6-m09-l04",
		(r, step, turn) => {
			const v = r.pick(["x", "n", "y", "k"])
			if (step > 1 && turn % 3 === 2) {
				const f = proper(r, [2, 3, 4, 5, 6, 8])
				const x = step === 2 ? q(f.d * r.int(1, 6)) : proper(r, [2, 3, 4, 5])
				return num(`(${fraction(f)})${v} = ${fraction(mul(f, x))}. What is ${v}?`, x, M)
			}
			const x =
				step === 1 || turn % 3 === 0
					? q(r.int(2, by(step, 12, 25, 40)))
					: dec(r, 1, 11, by(step, 0, 99, 199))
			const a = step === 3 && turn % 3 === 0 ? dec(r, 1, 11, 45) : q(r.int(2, by(step, 9, 12, 12)))
			return num(`${decimal(a)}${v} = ${decimal(mul(a, x))}. What is ${v}?`, x)
		},
	),
	skill("g6-parallelogram", "Area of parallelograms", "6.G.A.1", "g6-m11-l01", (r, step, turn) => {
		const [b, h] = [
			by(
				step,
				() => q(r.int(3, 12)),
				() => q(r.int(6, 40), 2),
				() => dec(r, 1, 21, 149),
			)(),
			q(r.int(2, by(step, 9, 12, 15))),
		]
		const unit = r.pick(["cm", "in", "ft", "m"])
		if (turn % 3 === 2 && step > 1)
			return num(
				`A parallelogram has an area of ${decimal(mul(b, h))} square ${unit} and a base of ${decimal(h)} ${unit}. What is its height?`,
				b,
				{ unit },
			)
		return num(
			`A parallelogram has a base of ${decimal(b)} ${unit} and a height of ${decimal(h)} ${unit}. What is its area?`,
			mul(b, h),
			{ unit: `square ${unit}` },
		)
	}),
	skill("g6-triangle", "Area of triangles", "6.G.A.1", "g6-m11-l02", (r, step, turn) => {
		const unit = r.pick(["cm", "in", "ft", "m"])
		const [b, h] = r.until(
			() =>
				[
					step === 3 ? dec(r, 1, 21, 149) : q(r.int(3, by(step, 12, 25, 0))),
					q(r.int(2, by(step, 10, 18, 20))),
				] as const,
			([b, h]) => step > 1 || (b.n * h.n) % 2 === 0,
		)
		if (turn % 3 === 2 && step > 1)
			return num(
				`A triangle has an area of ${decimal(div(mul(b, h), q(2)))} square ${unit} and a base of ${decimal(h)} ${unit}. What is its height?`,
				b,
				{ unit },
			)
		return num(
			`A triangle has a base of ${decimal(b)} ${unit} and a height of ${decimal(h)} ${unit}. What is its area?`,
			div(mul(b, h), q(2)),
			{ unit: `square ${unit}` },
		)
	}),
	skill("g6-trapezoid", "Area of trapezoids", "6.G.A.1", "g6-m11-l03", (r, step) => {
		const unit = r.pick(["cm", "in", "ft", "m"])
		const [a, b, h] = r.until(
			() =>
				[
					r.int(2, by(step, 8, 15, 30)),
					r.int(4, by(step, 12, 24, 45)),
					r.int(2, by(step, 8, 12, 25)),
				] as const,
			([a, b, h]) => a < b && (step > 1 || ((a + b) * h) % 2 === 0),
		)
		return num(
			`A trapezoid has parallel sides of ${a} ${unit} and ${b} ${unit} and a height of ${h} ${unit}. What is its area?`,
			q((a + b) * h, 2),
			{ unit: `square ${unit}` },
		)
	}),
	skill("g6-fraction-volume", "Volume with fraction edges", "6.G.A.2", "g6-m11-l06", (r, step) => {
		const unit = r.pick(["cm", "in", "ft", "m"])
		const edge = (whole: boolean) =>
			whole
				? q(r.int(2, by(step, 5, 6, 8)))
				: add(q(r.int(step === 1 ? 0 : 1, by(step, 1, 3, 5))), proper(r, [2, 3, 4]))
		const [a, b, c] = [edge(false), edge(step < 3), edge(step === 1)]
		return num(
			`A box is ${mixed(a)} ${unit} long, ${mixed(b)} ${unit} wide and ${mixed(c)} ${unit} high. What is its volume?`,
			mul(mul(a, b), c),
			{ ...M, unit: `cubic ${unit}` },
		)
	}),
	skill("g6-mean-median", "Mean and median", "6.SP.A.3", "g6-m12-l04", (r, step, turn) => {
		const count = by(step, turn % 4 < 2 ? 3 : 5, turn % 4 < 2 ? 5 : 6, turn % 4 < 2 ? 7 : 8)
		const mean = turn % 2 === 0
		const all = r.until(
			() => Array.from({ length: count }, () => r.int(1, by(step, 12, 20, 60))),
			(all) =>
				!mean ||
				((all.reduce((a, b) => a + b) * 2) % count === 0 &&
					(step > 1 || all.reduce((a, b) => a + b) % count === 0)),
		)
		const s = [...all].sort((a, b) => a - b)
		const middle = q(s[Math.floor((count - 1) / 2)]! + s[Math.floor(count / 2)]!, 2)
		return num(
			`What is the ${mean ? "mean" : "median"} of ${all.slice(0, -1).join(", ")} and ${all.at(-1)}?`,
			mean
				? q(
						all.reduce((a, b) => a + b),
						count,
					)
				: middle,
		)
	}),
	skill("g6-mad", "Mean absolute deviation", "6.SP.B.5.c", "g6-m13-l04", (r, step) => {
		const count = by(step, 4, 5, 6)
		const sum = (all: readonly number[]) => all.reduce((a, b) => a + b)
		const all = r.until(
			() => Array.from({ length: count }, () => r.int(1, by(step, 12, 20, 40))),
			(all) => {
				if (sum(all) % count !== 0) return false
				const off = sum(all.map((n) => Math.abs(n - sum(all) / count)))
				return off > 0 && (places(q(off, count)) ?? 9) <= by(step, 0, 1, 1)
			},
		)
		return num(
			`Find the mean absolute deviation of ${all.slice(0, -1).join(", ")} and ${all.at(-1)}.`,
			q(sum(all.map((n) => Math.abs(n - sum(all) / count))), count),
		)
	}),
]
