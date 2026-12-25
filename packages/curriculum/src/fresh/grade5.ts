import { by, choice, num, skill, story, type Dice, type FreshProblem, type Step } from "./kit"
import {
	add,
	cmp,
	commas,
	decimal,
	div,
	fraction,
	lcm,
	mixed,
	mul,
	q,
	raised,
	sub,
	type Q,
} from "./number"

const F = { write: "fraction" } as const
const M = { write: "mixed" } as const
const D = { write: "decimal" } as const

const PARTS = [2, 3, 4, 5, 6, 8, 10, 12]
export const proper = (r: Dice, parts: readonly number[] = PARTS): Q => {
	const d = r.pick(parts)
	return r.until(
		() => q(r.int(1, d - 1), d),
		(f) => f.d === d,
	)
}
/** Two fractions in lowest terms with unlike denominators: one a multiple of the other, or neither. */
export const unlike = (r: Dice, step: Step): readonly [Q, Q] =>
	r.until(
		() => [proper(r), proper(r)] as const,
		([a, b]) => {
			const nested = a.d % b.d === 0 || b.d % a.d === 0
			return (
				a.d !== b.d &&
				by(step, nested && lcm(a.d, b.d) <= 12, lcm(a.d, b.d) <= 24, !nested && lcm(a.d, b.d) <= 60)
			)
		},
	)
/** So many hundredths, tenths or thousandths, never ending in 0. */
export const dec = (r: Dice, places: number, min: number, max: number): Q =>
	q(
		r.until(
			() => r.int(min, max),
			(n) => places === 0 || n % 10 !== 0,
		),
		10 ** places,
	)

const op = (
	a: Q,
	sign: "+" | "−" | "×" | "÷",
	b: Q,
	write = decimal,
	answer: "decimal" | "mixed" = "decimal",
): FreshProblem =>
	num(
		`${write(a)} ${sign} ${write(b)} = ___`,
		{ "+": add, "−": sub, "×": mul, "÷": div }[sign](a, b),
		{ write: answer },
	)

const unlikeStory = (r: Dice, step: Step, turn: number): FreshProblem => {
	const [a, b] = r.until(
		() => unlike(r, step),
		([a, b]) => cmp(a, b) > 0 && (step > 1 || cmp(add(a, b), q(1)) <= 0),
	)
	const [w, x] = step === 3 ? [q(r.int(2, 5)), q(r.int(1, 2))] : [q(0), q(0)]
	const [m, n] = [add(w, a), add(x, b)]
	const of = step === 3 ? "" : " of a"
	const s = step === 3 ? "s" : ""
	return story(r, turn, [
		(r) =>
			num(
				`${r.name()} walks ${mixed(m)}${of} mile${s} and then ${mixed(n)}${of} mile${s} more. How many miles is that?`,
				add(m, n),
				M,
			),
		(r) =>
			num(
				`A jug holds ${mixed(m)}${of} quart${s} of juice. ${r.name()} pours out ${mixed(n)}${of} quart${s}. How many quarts are left?`,
				sub(m, n),
				M,
			),
		() =>
			num(
				`A red ribbon is ${mixed(m)}${of} yard${s} long. A blue ribbon is ${mixed(n)}${of} yard${s} long. How many yards longer is the red ribbon?`,
				sub(m, n),
				M,
			),
		() =>
			num(
				`A smoothie uses ${mixed(m)}${of} cup${s} of mango and ${mixed(n)}${of} cup${s} of milk. How many cups is that?`,
				add(m, n),
				M,
			),
	])
}

const conversions: readonly (readonly [string, string, number])[] = [
	["m", "cm", 100],
	["km", "m", 1000],
	["kg", "g", 1000],
	["L", "mL", 1000],
	["cm", "mm", 10],
]

export const GRADE5 = [
	skill("g5-parentheses", "Parentheses first", "5.OA.A.1", "g5-m01-l01", (r, step, turn) => {
		const [a, b, c] = [
			r.int(2, by(step, 5, 9, 12)),
			r.int(2, by(step, 6, 10, 15)),
			r.int(2, by(step, 6, 9, 12)),
		]
		const d = r.int(2, 9)
		const forms = [
			num(`${a} × (${b} + ${c}) = ___`, a * (b + c)),
			num(`${a + b + c} − (${a} + ${b}) = ___`, c),
			num(`(${a * c - b > 0 ? `${a * c - b} + ${b}` : `${a * c + b} − ${b}`}) ÷ ${a} = ___`, c),
			num(`${a} × ${b} + ${c} = ___`, a * b + c),
			num(`${a} × (${b + c} − ${b}) + ${d} = ___`, a * c + d),
			num(`(${a} + ${b}) × (${c + d} − ${d}) = ___`, (a + b) * c),
		]
		return forms[turn % by(step, 4, 5, 6)]!
	}),
	skill("g5-brackets", "Groups inside groups", "5.OA.A.1", "g5-m01-l02", (r, step, turn) => {
		const [a, b, c, d] = [
			r.int(2, by(step, 4, 6, 9)),
			r.int(2, by(step, 5, 9, 12)),
			r.int(2, by(step, 4, 6, 9)),
			r.int(2, by(step, 4, 6, 9)),
		]
		const forms = [
			num(`${a} × [${b} + (${c} × ${d})] = ___`, a * (b + c * d)),
			num(`[${b + c + d} − (${b} + ${c})] × ${a} = ___`, a * d),
			num(`${a * (c + d) + b} − [${a} × (${c} + ${d})] = ___`, b),
			num(`${a * c * d} ÷ [${a} × (${c + b} − ${b})] = ___`, d),
			num(`${a} × {${b} + [${c} × (${d + 2} − 2)]} = ___`, a * (b + c * d)),
		]
		return forms[turn % by(step, 3, 4, 5)]!
	}),
	skill("g5-powers-of-ten", "Powers of ten", "5.NBT.A.2", "g5-m02-l02", (r, step, turn) => {
		const p = r.int(2, by(step, 3, 5, 6))
		const n = r.int(2, by(step, 9, 60, 400))
		if (turn % 3 === 0 && step < 3) return num(`${n} × ${commas(10 ** p)} = ___`, n * 10 ** p)
		return num(`${n} × 10${raised(p)} = ___`, n * 10 ** p)
	}),
	skill(
		"g5-move-point",
		"Multiply and divide decimals by powers of ten",
		"5.NBT.A.2",
		"g5-m02-l03",
		(r, step, turn) => {
			const v = by(
				step,
				() => dec(r, 1, 11, 99),
				() => dec(r, r.int(1, 2), 11, 999),
				() => dec(r, r.int(1, 3), 11, 9999),
			)()
			const p = r.int(1, by(step, 2, 3, 3))
			const ten = step === 3 || turn % 4 >= 2 ? `10${raised(p)}` : commas(10 ** p)
			// a quotient stays within thousandths, as far as Grade 5 goes
			if (turn % 2 === 0) return num(`${decimal(v)} × ${ten} = ___`, mul(v, q(10 ** p)))
			const w = q(r.int(2, by(step, 99, 999, 9999)))
			return num(`${decimal(w)} ÷ ${ten} = ___`, div(w, q(10 ** p)))
		},
	),
	skill(
		"g5-thousandths",
		"Read and write decimals to thousandths",
		"5.NBT.A.3.a",
		"g5-m02-l04",
		(r, step, turn) => {
			const [w, t, h, k] = [
				r.int(1, by(step, 9, 99, 999)),
				r.int(1, 9),
				step > 1 && turn % 2 === 0 ? 0 : r.int(1, 9),
				step === 1 ? 0 : r.int(1, 9),
			]
			const v = q(w * 1000 + t * 100 + h * 10 + k, 1000)
			if (turn % 3 === 2)
				return num(
					`What is the ${k || h || t} at the end of ${decimal(v)} worth? Write a decimal.`,
					k ? q(k, 1000) : h ? q(h, 100) : q(t, 10),
					{ form: "decimal" },
				)
			const parts = [
				`${w}`,
				`${t} × (1/10)`,
				...(h ? [`${h} × (1/100)`] : []),
				...(k ? [`${k} × (1/1000)`] : []),
			]
			return num(`Write ${parts.join(" + ")} as a decimal.`, v, { form: "decimal" })
		},
	),
	skill(
		"g5-compare-decimals",
		"Compare decimals to thousandths",
		"5.NBT.A.3.b",
		"g5-m02-l05",
		(r, step, turn) => {
			const whole = step === 1 ? 0 : r.int(0, 12)
			const make = (places: number) => {
				const n = r.int(1, 10 ** places - 1)
				return {
					v: q(whole * 10 ** places + n, 10 ** places),
					text: `${whole}.${String(n).padStart(places, "0")}`,
				}
			}
			if (turn % 5 === 4) {
				const a = make(2)
				const [x, y] = r.coin() ? [a.text, `${a.text}0`] : [`${a.text}0`, a.text]
				return choice(`${x} ___ ${y}`, ["<", "=", ">"], "=")
			}
			const near = by(step, 1, 0.12, 0.05)
			const [a, b] = r.until(
				() =>
					[
						make(r.int(1, step === 1 ? 2 : 3)),
						make(r.int(step === 1 ? 1 : 2, step === 1 ? 2 : 3)),
					] as const,
				([a, b]) => cmp(a.v, b.v) !== 0 && Math.abs(a.v.n / a.v.d - b.v.n / b.v.d) <= near,
			)
			return choice(`${a.text} ___ ${b.text}`, ["<", "=", ">"], cmp(a.v, b.v) < 0 ? "<" : ">")
		},
	),
	skill("g5-round-decimals", "Round decimals", "5.NBT.A.4", "g5-m02-l06", (r, step, turn) => {
		const names = ["whole number", "tenth", "hundredth"]
		const place = by(step, turn % 2, r.int(0, 2), r.int(1, 2))
		const places = step === 1 ? 2 : 3
		const n = r.until(
			() => r.int(101, by(step, 999, 9999, 99999)),
			(n) =>
				n % 10 !== 0 &&
				(step < 3 ||
					Math.floor(n / 10 ** (places - place)) % 10 === 9 ||
					Math.floor(n / 10 ** (places - place - 1)) % 10 === 5),
		)
		const cut = 10 ** (places - place)
		return num(
			`Round ${decimal(q(n, 10 ** places))} to the nearest ${names[place]}.`,
			q(Math.floor((n + cut / 2) / cut), 10 ** place),
		)
	}),
	skill("g5-multiply-one-digit", "Multiply by one digit", "5.NBT.B.5", "g5-m03-l01", (r, step) => {
		const [a, b] = [
			r.int(...by<[number, number]>(step, [101, 499], [203, 4999], [2006, 9999])),
			r.int(by(step, 2, 3, 6), by(step, 5, 9, 9)),
		]
		return num(`${commas(a)} × ${b} = ___`, a * b)
	}),
	skill(
		"g5-multiply-two-digits",
		"Multiply by two digits",
		"5.NBT.B.5",
		"g5-m03-l02",
		(r, step) => {
			const [a, b] = [
				r.int(...by<[number, number]>(step, [12, 49], [23, 499], [304, 999])),
				r.int(...by<[number, number]>(step, [11, 29], [12, 79], [46, 99])),
			]
			return num(`${a} × ${b} = ___`, a * b)
		},
	),
	skill("g5-multiply-big", "Multiply big numbers", "5.NBT.B.5", "g5-m03-l03", (r, step) => {
		const [a, b] = [
			r.int(...by<[number, number]>(step, [101, 499], [102, 2999], [1002, 4999])),
			r.int(...by<[number, number]>(step, [11, 39], [21, 199], [102, 499])),
		]
		return num(`${commas(a)} × ${b} = ___`, a * b)
	}),
	skill("g5-divide-by-tens", "Divide by tens", "5.NBT.B.6", "g5-m03-l04", (r, step, turn) => {
		const [a, b] = [r.int(2, 9), r.int(2, 9)]
		const unit = r.pick(by(step, [1], [1, 10], [10]))
		if (step === 3 && turn % 3 === 2)
			return num(`${a * 10} × ___ = ${commas(a * b * 10 * unit)}`, b * unit)
		return num(`${commas(a * b * 10 * unit)} ÷ ${a * 10} = ___`, b * unit)
	}),
	skill(
		"g5-divide-two-digits",
		"Divide by two-digit numbers",
		"5.NBT.B.6",
		"g5-m03-l05",
		(r, step) => {
			const d = r.int(by(step, 11, 12, 34), by(step, 15, 59, 96))
			const whole = r.int(
				by(step, 11, 11, 35),
				Math.min(by(step, 25, 99, 280), Math.floor(9999 / d)),
			)
			return num(`${commas(d * whole)} ÷ ${d} = ___`, whole)
		},
	),
	skill(
		"g5-divide-remainder",
		"Divide by two-digit numbers, with remainders",
		"5.NBT.B.6",
		"g5-m03-l06",
		(r, step, turn) => {
			const d = r.int(by(step, 11, 12, 34), by(step, 15, 59, 96))
			const whole = r.int(
				by(step, 5, 11, 35),
				Math.min(by(step, 20, 79, 280), Math.floor(9900 / d)),
			)
			const left = turn % 4 === 3 ? 0 : r.int(1, d - 1)
			return {
				ask: `${commas(d * whole + left)} ÷ ${d} = ___`,
				answer: left === 0 ? commas(whole) : `${commas(whole)} R${left}`,
				takes: { as: "remainder", whole, left },
			}
		},
	),
	skill("g5-add-decimals", "Add decimals", "5.NBT.B.7", "g5-m04-l01", (r, step) => {
		if (step === 1) return op(dec(r, 1, 1, 60), "+", dec(r, 1, 1, 40))
		const [a, b] = [
			dec(r, step === 3 ? r.int(1, 2) : 2, 11, by(step, 0, 999, 3999)),
			dec(r, r.int(1, 2), 11, 899),
		]
		if (step === 3 && r.coin()) {
			const c = dec(r, 1, 11, 99)
			return num(`${decimal(a)} + ${decimal(b)} + ${decimal(c)} = ___`, add(add(a, b), c))
		}
		return op(a, "+", b)
	}),
	skill("g5-subtract-decimals", "Subtract decimals", "5.NBT.B.7", "g5-m04-l02", (r, step, turn) => {
		if (step === 1) {
			const b = dec(r, 1, 1, 40)
			return op(add(b, q(r.int(1, 50), 10)), "−", b)
		}
		const b = dec(r, 2, 11, by(step, 0, 599, 1899))
		const a =
			turn % 3 === 0
				? q(Math.ceil(b.n / b.d) + r.int(1, 9))
				: dec(r, turn % 3 === 1 ? 1 : 2, turn % 3 === 1 ? 62 : 602, turn % 3 === 1 ? 199 : 1999)
		return cmp(a, b) > 0 ? op(a, "−", b) : op(add(a, b), "−", a)
	}),
	skill(
		"g5-decimal-times-whole",
		"Multiply a decimal by a whole number",
		"5.NBT.B.7",
		"g5-m04-l03",
		(r, step) =>
			op(
				q(r.int(2, by(step, 5, 9, 24))),
				"×",
				by(
					step,
					() => dec(r, 1, 1, 9),
					() => dec(r, r.int(1, 2), 2, 499),
					() => dec(r, 2, 101, 1999),
				)(),
			),
	),
	skill(
		"g5-decimal-times-decimal",
		"Multiply decimals by decimals",
		"5.NBT.B.7",
		"g5-m04-l04",
		(r, step) =>
			op(
				dec(r, 1, by(step, 1, 2, 13), by(step, 9, 39, 99)),
				"×",
				dec(r, 1, by(step, 1, 2, 13), by(step, 9, 19, 99)),
			),
	),
	skill(
		"g5-decimal-by-whole",
		"Divide a decimal by a whole number",
		"5.NBT.B.7",
		"g5-m04-l05",
		(r, step) => {
			const by_ = r.int(2, by(step, 4, 9, 12))
			const each = by(
				step,
				() => dec(r, 1, 1, 24),
				() => dec(r, r.int(1, 2), 3, 299),
				() => dec(r, 2, 101, 899),
			)()
			return op(mul(each, q(by_)), "÷", q(by_))
		},
	),
	skill("g5-divide-by-decimal", "Divide by a decimal", "5.NBT.B.7", "g5-m04-l06", (r, step) => {
		const d = by(
			step,
			() => dec(r, 1, 1, 9),
			() => dec(r, r.int(1, 2), 2, 25),
			() => dec(r, 2, 4, 75),
		)()
		const whole = r.int(2, by(step, 9, 12, 40))
		return op(mul(d, q(whole)), "÷", d)
	}),
	skill(
		"g5-common-denominator",
		"Find a common denominator",
		"5.NF.A.1",
		"g5-m05-l01",
		(r, step) => {
			const [a, b] = unlike(r, step)
			const all = lcm(a.d, b.d)
			const [x, y] = [(a.n * all) / a.d, (b.n * all) / b.d]
			// the fraction that already has it is not asked about
			const [f, n] = a.d === all || (b.d !== all && r.coin()) ? [b, y] : [a, x]
			return num(
				`Write ${fraction(f)} with the common denominator of ${a.d} and ${b.d}. ${fraction(f)} = ___/${all}`,
				n,
			)
		},
	),
	skill(
		"g5-add-unlike",
		"Add and subtract fractions with unlike denominators",
		"5.NF.A.1",
		"g5-m05-l02",
		(r, step, turn) => {
			const [a, b] = unlike(r, step)
			if (turn % 2 === 0) return op(a, "+", b, fraction, "mixed")
			return cmp(a, b) > 0 ? op(a, "−", b, fraction, "mixed") : op(b, "−", a, fraction, "mixed")
		},
	),
	skill("g5-add-mixed", "Add mixed numbers", "5.NF.A.1", "g5-m05-l03", (r, step) => {
		const [a, b] = r.until(
			() => unlike(r, step),
			([a, b]) =>
				step === 1 ? cmp(add(a, b), q(1)) <= 0 : step === 3 ? cmp(add(a, b), q(1)) > 0 : true,
		)
		const max = by(step, 3, 5, 9)
		return op(add(a, q(r.int(1, max))), "+", add(b, q(r.int(1, max))), mixed, "mixed")
	}),
	skill(
		"g5-subtract-mixed",
		"Subtract mixed numbers",
		"5.NF.A.1",
		"g5-m05-l04",
		(r, step, turn) => {
			const [a, b] = r.until(
				() => unlike(r, step),
				([a, b]) => (step === 1 ? cmp(a, b) > 0 : step === 3 ? cmp(a, b) < 0 : true),
			)
			const x = r.int(1, by(step, 3, 4, 6))
			const w = x + r.int(1, by(step, 3, 3, 4))
			return op(step > 1 && turn % 5 === 4 ? q(w) : add(q(w), a), "−", add(q(x), b), mixed, "mixed")
		},
	),
	skill("g5-unlike-stories", "Fractions in stories", "5.NF.A.2", "g5-m05-l06", unlikeStory),
	skill(
		"g5-fractions-as-division",
		"Fractions as division",
		"5.NF.B.3",
		"g5-m06-l01",
		(r, step, turn) => {
			const [a, b] = r.until(
				() => [r.int(1, by(step, 7, 20, 60)), r.int(2, by(step, 8, 10, 12))] as const,
				([a, b]) => a % b !== 0 && a !== b && (step > 1 || a < b) && (step < 3 || a > b),
			)
			return story(r, turn, [
				() =>
					num(`Write ${a} ÷ ${b} as a fraction${a > b ? " or a mixed number" : ""}.`, q(a, b), M),
				() =>
					a > b * 2
						? num(
								`${b} friends share ${a} feet of ribbon equally. How many feet does each friend get?`,
								q(a, b),
								M,
							)
						: num(
								`${b} friends share ${a === 1 ? "1 pizza" : `${a} pizzas`} equally. How much pizza does each friend get?`,
								q(a, b),
								M,
							),
				() =>
					num(
						`A rope ${a === 1 ? "1 meter" : `${a} meters`} long is cut into ${b} equal pieces. How many meters long is each piece?`,
						q(a, b),
						M,
					),
				() =>
					num(
						`${a === 1 ? "1 pound" : `${a} pounds`} of rice ${a === 1 ? "is" : "are"} poured equally into ${b} jars. How many pounds are in each jar?`,
						q(a, b),
						M,
					),
			])
		},
	),
	skill(
		"g5-fraction-of-whole",
		"A fraction of a whole number",
		"5.NF.B.4.a",
		"g5-m06-l02",
		(r, step, turn) => {
			const f = proper(r)
			const n =
				step === 1 || (step === 2 && turn % 2 === 0)
					? f.d * r.int(2, by(step, 5, 8, 8))
					: r.int(3, by(step, 9, 12, 25))
			return num(`${fraction(f)} × ${n} = ___`, mul(f, q(n)), M)
		},
	),
	skill("g5-fraction-of-fraction", "Multiply fractions", "5.NF.B.4.a", "g5-m06-l03", (r, step) => {
		const [a, b] = [
			proper(r, by(step, [2, 3, 4], PARTS, PARTS)),
			proper(r, by(step, [2, 3, 4, 5], PARTS, PARTS)),
		]
		return op(step === 3 ? add(a, q(1)) : a, "×", b, fraction, "mixed")
	}),
	skill("g5-fraction-area", "Area with fraction sides", "5.NF.B.4.b", "g5-m06-l04", (r, step) => {
		const unit = r.pick(["foot", "meter", "yard"])
		const units = { foot: "feet", meter: "meters", yard: "yards" }[unit]!
		const [a, b] = by(
			step,
			() => [proper(r, [2, 3, 4]), proper(r, [2, 3, 4, 5])] as const,
			() => [add(q(r.int(0, 2)), proper(r, [2, 3, 4])), proper(r, [2, 3, 4, 5])] as const,
			() =>
				[
					add(q(r.int(1, 4)), proper(r, [2, 3, 4])),
					add(q(r.int(1, 3)), proper(r, [2, 3, 4])),
				] as const,
		)()
		const say = (v: Q) => `${mixed(v)} ${cmp(v, q(1)) > 0 ? units : unit}`
		return num(`A rectangle is ${say(a)} by ${say(b)}. What is its area?`, mul(a, b), {
			...M,
			unit: `square ${units}`,
		})
	}),
	skill(
		"g5-unit-fraction-by-whole",
		"Divide a unit fraction by a whole number",
		"5.NF.B.7.a",
		["g5-m07-l01", "g5-m07-l02"],
		(r, step, turn) => {
			const [d, n] = [r.int(2, by(step, 4, 8, 12)), r.int(2, by(step, 5, 8, 12))]
			return turn % 3 === 2 && step > 1
				? num(`${n} × ___ = 1/${d}`, q(1, d * n), F)
				: num(`1/${d} ÷ ${n} = ___`, q(1, d * n), F)
		},
	),
	skill(
		"g5-whole-by-unit-fraction",
		"Divide a whole number by a unit fraction",
		"5.NF.B.7.b",
		["g5-m07-l03", "g5-m07-l04"],
		(r, step, turn) => {
			const [n, d] = [r.int(by(step, 1, 2, 5), by(step, 5, 9, 20)), r.int(2, by(step, 4, 8, 12))]
			return turn % 3 === 2 && step > 1
				? num(`___ × 1/${d} = ${n}`, n * d)
				: num(`${n} ÷ 1/${d} = ___`, n * d)
		},
	),
	skill(
		"g5-sharing-stories",
		"Share a unit fraction in stories",
		"5.NF.B.7.c",
		"g5-m07-l05",
		(r, step, turn) => {
			const [d, n] = [r.int(2, by(step, 4, 6, 8)), r.int(2, by(step, 4, 8, 10))]
			return story(r, turn, [
				() =>
					num(
						`1/${d} of a pie is left. ${n} people share it equally. What fraction of the whole pie does each person get?`,
						q(1, d * n),
						F,
					),
				(r) =>
					num(
						`${r.name()} pours 1/${d} of a liter of juice equally into ${n} cups. How many liters are in each cup?`,
						q(1, d * n),
						F,
					),
				() =>
					num(
						`1/${d} of a garden is split equally into ${n} flower beds. What fraction of the garden is each bed?`,
						q(1, d * n),
						F,
					),
				(r) =>
					num(
						`${r.name()} cuts 1/${d} of a yard of ribbon into ${n} equal pieces. How many yards long is each piece?`,
						q(1, d * n),
						F,
					),
			])
		},
	),
	skill(
		"g5-serving-stories",
		"How many unit fractions fit, in stories",
		"5.NF.B.7.c",
		"g5-m07-l06",
		(r, step, turn) => {
			const [n, d] = [r.int(2, by(step, 4, 8, 15)), r.int(2, by(step, 4, 6, 8))]
			return story(r, turn, [
				() => {
					const part = d > 4 ? 8 : d
					return num(
						`A pot holds ${n} cups of soup. How many servings of 1/${part} of a cup is that?`,
						n * part,
					)
				},
				(r) =>
					num(
						`${r.name()} cuts a board ${n} meters long into pieces 1/${d} of a meter long. How many pieces is that?`,
						n * d,
					),
				() =>
					num(
						`A plant gets 1/${d} of a liter of water each day. How many days do ${n} liters last?`,
						n * d,
					),
				() => num(`A loop in a park is 1/${d} of a mile. How many loops make ${n} miles?`, n * d),
			])
		},
	),
	skill("g5-metric", "Change metric units", "5.MD.A.1", "g5-m08-l01", (r, step, turn) => {
		const [big, small, each] = conversions[turn % conversions.length]!
		const v = by(
			step,
			() => q(r.int(2, 20)),
			() => dec(r, 1, 11, 99),
			() => dec(r, r.int(1, 2), 2, 99),
		)()
		// within thousandths of the bigger unit, so both ways are exact
		const s = mul(v, q(each))
		if (turn % 2 === 0 || s.d !== 1) return num(`${decimal(v)} ${big} = ___ ${small}`, s, D)
		return num(`${decimal(s)} ${small} = ___ ${big}`, v, D)
	}),
	skill("g5-customary", "Change customary units", "5.MD.A.1", "g5-m08-l02", (r, step, turn) => {
		const units = [
			["ft", "in", 12],
			["lb", "oz", 16],
			["yd", "ft", 3],
			["gal", "qt", 4],
			["hr", "min", 60],
		] as const
		const [big, small, each] = units[turn % units.length]!
		const v = add(
			q(r.int(by(step, 2, 1, 2), by(step, 9, 6, 12))),
			step === 1
				? q(0)
				: r.pick([2, 3, 4].filter((d) => each % d === 0).map((d) => q(r.int(1, d - 1), d))),
		)
		if (turn % 2 === 0) return num(`${mixed(v)} ${big} = ___ ${small}`, mul(v, q(each)))
		return num(`${commas(mul(v, q(each)).n)} ${small} = ___ ${big}`, v, M)
	}),
	skill(
		"g5-volume",
		"Volume of boxes",
		["5.MD.C.5.b", "5.MD.C.5.a"],
		["g5-m09-l04", "g5-m09-l05"],
		(r, step, turn) => {
			const max = by(step, 5, 10, 24)
			const [a, b, c] = [r.int(2, max), r.int(2, max), r.int(2, by(step, 5, 9, 12))]
			const unit = r.pick(["centimeters", "inches", "feet"])
			if (turn % 3 === 2)
				return num(
					`A box has a base area of ${a * b} square ${unit} and a height of ${c} ${unit}. What is its volume?`,
					a * b * c,
					{ unit: `cubic ${unit}` },
				)
			if (turn % 3 === 1 && step === 3)
				return num(
					`A box has a volume of ${commas(a * b * c)} cubic ${unit}. Its base area is ${a * b} square ${unit}. How tall is it?`,
					c,
					{ unit },
				)
			return num(
				`A box is ${a} ${unit} long, ${b} ${unit} wide and ${c} ${unit} high. What is its volume?`,
				a * b * c,
				{ unit: `cubic ${unit}` },
			)
		},
	),
	skill("g5-volumes-add", "Volumes that add", "5.MD.C.5.c", "g5-m09-l06", (r, step) => {
		const size = () => r.int(2, by(step, 4, 6, 12))
		const [a, b, c, d, e, f] = [size(), size(), size(), size(), size(), size()]
		const unit = r.pick(["units", "feet", "inches"])
		return num(
			`Two boxes are joined and don't overlap. One is ${a} by ${b} by ${c} ${unit}. The other is ${d} by ${e} by ${f} ${unit}. What is the volume of both together?`,
			a * b * c + d * e * f,
			{ unit: `cubic ${unit}` },
		)
	}),
]
