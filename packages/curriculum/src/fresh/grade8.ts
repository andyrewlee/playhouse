import {
	by,
	choice,
	list,
	num,
	point,
	skill,
	story,
	written,
	type Dice,
	type FreshProblem,
	type Step,
} from "./kit"
import { dec, proper } from "./grade5"
import { endless, LETTERS, line, repeating } from "./grade7"
import { add, commas, decimal, fraction, gcd, linear, mul, q, raised, sub, type Q } from "./number"

const F = { write: "fraction" } as const
const M = { write: "mixed" } as const
const LOW = { write: "fraction", form: "lowest" } as const

const int = (r: Dice, max: number, min = 1): number => (r.coin() ? -1 : 1) * r.int(min, max)
const L = (a: number | Q, b: number | Q, v = "x"): string =>
	linear(typeof a === "number" ? q(a) : a, typeof b === "number" ? q(b) : b, v)
const at = (x: number, y: number): string => `(${commas(x)}, ${commas(y)})`

/** a × 10^k, with a from 1 up to 10. */
const scientific = (n: Q, k: number): string => `${decimal(n)} × 10${raised(k)}`
const sci = (ask: string, n: Q, k: number): FreshProblem => {
	let [m, p] = [n, k]
	while (Math.abs(m.n) >= 10 * m.d) [m, p] = [mul(m, q(1, 10)), p + 1]
	while (Math.abs(m.n) < m.d) [m, p] = [mul(m, q(10)), p - 1]
	return written(ask, scientific(m, p))
}
const pow = (b: number, k: number): string => `${b}${raised(k)}`

/** Right triangles with whole sides. */
const TRIPLES = [
	[3, 4, 5],
	[5, 12, 13],
	[8, 15, 17],
	[7, 24, 25],
	[20, 21, 29],
	[9, 40, 41],
	[12, 35, 37],
] as const
const triple = (r: Dice, step: Step): readonly [number, number, number] => {
	const [a, b, c] = r.pick(TRIPLES.slice(0, by(step, 2, 4, 7)))!
	const k = r.int(1, c > 25 ? 1 : c > 13 ? 2 : c > 5 ? by(step, 3, 4, 5) : by(step, 5, 8, 12))
	return r.coin() ? [a * k, b * k, c * k] : [b * k, a * k, c * k]
}

/** √n in tenths, rounded. A whole number under the root is never exactly halfway between two tenths. */
const rootTenths = (n: number): number => Math.round(Math.sqrt(n) * 10)
const TENTH = "Round to the nearest tenth."
/** Two whole sides whose third side, √n, is not whole, even after rounding. */
const unevenSides = (roll: () => readonly [number, number, number], r: Dice) =>
	r.until(roll, ([, , n]) => rootTenths(n) % 10 !== 0)

const bothSides = (r: Dice, step: Step, turn: number): FreshProblem => {
	const v = r.pick(LETTERS)
	const x = step === 1 ? r.int(1, 10) : int(r, 12)
	const [a, c] =
		step === 1
			? (() => {
					const c = r.int(1, 6)
					return [c + r.int(1, 6), c] as const
				})()
			: r.until(
					() => [int(r, 9), int(r, 9)] as const,
					([a, c]) => a !== c,
				)
	const b = step === 1 ? r.int(1, 15) : int(r, 20)
	const d = (a - c) * x + b
	return turn % 2 === 0
		? num(`Solve ${L(a, b, v)} = ${L(c, d, v)}. What is ${v}?`, x)
		: num(`Solve ${L(c, d, v)} = ${L(a, b, v)}. What is ${v}?`, x)
}

const system = (r: Dice, step: Step): readonly [number, number] =>
	step === 1 ? [r.int(1, 8), r.int(1, 9)] : [int(r, 9), int(r, 9)]

const solid =
	(kind: "cylinder" | "cone") =>
	(r: Dice, step: Step, turn: number): FreshProblem => {
		const unit = r.pick(["cm", "in", "ft", "m"])
		const radius = r.int(1, by(step, 6, 10, 15))
		const h =
			kind === "cone" && step < 3 ? 3 * r.int(1, by(step, 4, 6, 0)) : r.int(2, by(step, 10, 15, 24))
		const wide = step > 1 && turn % 2 === 1
		const v = q(radius * radius * h, kind === "cone" ? 3 : 1)
		return num(
			`A ${kind} has a ${wide ? "diameter" : "radius"} of ${wide ? radius * 2 : radius} ${unit} and a height of ${h} ${unit}. What is its volume? Leave π in your answer.`,
			v,
			{ form: "pi", write: v.d === 1 ? "decimal" : "fraction", unit: `cubic ${unit}` },
		)
	}

export const GRADE8 = [
	skill(
		"g8-decimals-fractions",
		"Decimals as fractions, and fractions as decimals",
		"8.NS.A.1",
		"g8-m01-l01",
		(r, step, turn) => {
			if (turn % 4 === 0) {
				// one that can be simplified: 0.36 is 36/100, then 9/25
				const v = r.until(
					() => dec(r, by(step, r.int(1, 2), r.int(2, 3), 3), 2, by(step, 99, 999, 4999)),
					(f) => ![1, 10, 100, 1000].includes(f.d),
				)
				return num(`Write ${decimal(v)} as a fraction in lowest terms.`, v, LOW)
			}
			if (turn % 4 === 1) {
				const d = r.pick(by(step, [3, 6, 9], [6, 11, 12, 15, 18], [11, 12, 22, 24, 36, 44]))
				return endless(
					r.until(
						() => q(r.int(1, d - 1), d),
						(f) => f.d === d,
					),
				)
			}
			if (turn % 4 === 3) {
				// Some only show what they do once simplified: 9/24 is 3/8, so it ends.
				const [bottom, times] = [
					r.pick(by(step, [3, 4, 5, 6, 8, 9], [7, 8, 12, 15, 16, 20], [14, 16, 24, 35, 40, 75])),
					r.pick(by(step, [1, 1, 2], [1, 2, 3], [2, 3, 6])),
				]
				const top = r.until(
					() => r.int(1, bottom - 1),
					(n) => gcd(n, bottom) === 1,
				)
				const { digits, start } = repeating(q(top, bottom))
				return choice(
					`As a decimal, does ${top * times}/${bottom * times} end or repeat?`,
					["It ends", "It repeats"],
					start === digits.length ? "It ends" : "It repeats",
				)
			}
			const d = r.pick(by(step, [4, 5, 8, 20], [16, 25, 40, 50], [16, 32, 40, 80, 125]))
			const v = r.until(
				() => q(r.int(1, d - 1), d),
				(f) => f.d === d,
			)
			return num(`Write ${fraction(v)} as a decimal.`, v, { form: "decimal" })
		},
	),
	skill(
		"g8-repeating",
		"Write a repeating decimal as a fraction",
		"8.NS.A.1",
		"g8-m01-l02",
		(r, step, turn) => {
			const d =
				step === 1
					? r.pick([9, 9, 11])
					: step === 2
						? r.pick([9, 11, 33, 99])
						: r.pick([6, 15, 18, 22, 45, 55, 90])
			const f = r.until(
				() => q(r.int(1, d - 1), d),
				(f) => {
					const { digits, start } = repeating(f)
					return digits.length > start && (step === 3 ? start > 0 : start === 0)
				},
			)
			const whole = step > 1 && turn % 4 === 3 ? r.int(1, 3) : 0
			const { digits, start } = repeating(f)
			const block = digits.slice(start)
			const text = `${whole}.${digits.slice(0, start)}${block.repeat(3)}...`
			return num(
				`Write ${text} as a fraction in lowest terms. The ${block} repeats.`,
				add(q(whole), f),
				{ write: whole > 0 ? "mixed" : "fraction", form: "lowest" },
			)
		},
	),
	skill("g8-estimate-roots", "Estimate square roots", "8.NS.A.2", "g8-m01-l04", (r, step, turn) => {
		const n = r.until(
			() => r.int(2, by(step, 60, 200, 400)),
			(n) => !Number.isInteger(Math.sqrt(n)),
		)
		const low = Math.floor(Math.sqrt(n))
		if (step === 1 || turn % 2 === 0)
			return list(`Between which two whole numbers in a row is √${n}?`, [low, low + 1], {
				text: `${low} and ${low + 1}`,
			})
		// √n is never exactly halfway, so which one is nearer is always clear
		return num(
			`Which whole number is √${n} closest to?`,
			4 * n > (2 * low + 1) ** 2 ? low + 1 : low,
		)
	}),
	skill("g8-powers", "Multiply and divide powers", "8.EE.A.1", "g8-m02-l01", (r, step, turn) => {
		const b = r.int(2, 9)
		const [m, n] = [r.int(2, by(step, 5, 9, 12)), r.int(2, by(step, 5, 8, 12))]
		const s = step === 3 ? r.int(2, 4) : 2
		const forms = [
			written(`Write ${pow(b, m)} × ${pow(b, n)} as one power.`, pow(b, m + n)),
			written(`Write ${pow(b, m + n)} ÷ ${pow(b, n)} as one power.`, pow(b, m)),
			written(`Write (${pow(b, m)})${raised(n)} as one power.`, pow(b, m * n)),
			written(`Write (${pow(b, m)})${raised(s)} × ${pow(b, n)} as one power.`, pow(b, m * s + n)),
			written(`Write ${pow(b, m)} × ${pow(b, n + s)} ÷ ${pow(b, n)} as one power.`, pow(b, m + s)),
		]
		return forms[turn % by(step, 2, 3, 5)]!
	}),
	skill(
		"g8-negative-exponents",
		"Zero and negative exponents",
		"8.EE.A.1",
		"g8-m02-l02",
		(r, step, turn) => {
			const [b, k] = r.until(
				() => [r.int(2, 10), r.int(1, by(step, 2, 4, 5))] as const,
				([b, k]) => b ** k <= by(step, 100, 1000, 3200),
			)
			const m = r.int(1, 6)
			if (turn % 5 === 4) return num(`${b}${raised(0)} = ___`, 1)
			if (step === 3 && turn % 3 === 2) {
				const f = proper(r, [2, 3, 4, 5])
				return num(
					`Write (${fraction(f)})${raised(-2)} without a negative exponent.`,
					q(f.d ** 2, f.n ** 2),
					M,
				)
			}
			if (step > 1 && turn % 2 === 1)
				return num(
					`Find the value of ${pow(b, m)} × ${pow(b, -m - k)}. Write a fraction.`,
					q(1, b ** k),
					F,
				)
			return num(`Write ${pow(b, -k)} as a fraction.`, q(1, b ** k), F)
		},
	),
	skill("g8-roots", "Square roots and cube roots", "8.EE.A.2", "g8-m02-l03", (r, step, turn) => {
		const n = r.int(by(step, 1, 2, 4), by(step, 10, 15, 25))
		const c = r.int(1, by(step, 5, 10, 10))
		const f = proper(r, [2, 3, 4, 5, 6, 7, 8, 9, 10])
		const forms = [
			num(`√${n * n} = ___`, n),
			num(`∛${commas(c ** 3)} = ___`, c),
			list(`Solve x² = ${n * n}. Give both answers.`, [n, -n], {
				ordered: false,
				text: `${n} and ${commas(-n)}`,
			}),
			num(`Solve x³ = ${commas(c ** 3)}. What is x?`, c),
			num(`√(${f.n ** 2}/${f.d ** 2}) = ___`, f, F),
			num(`√${decimal(q(n * n, 100))} = ___`, q(n, 10)),
		]
		return forms[turn % by(step, 3, 4, 6)]!
	}),
	skill(
		"g8-scientific",
		"Multiply and divide in scientific notation",
		"8.EE.A.4",
		"g8-m02-l05",
		(r, step, turn) => {
			const e = () => (step === 1 ? r.int(2, 6) : r.int(-7, 9) || 3)
			const [a, b] = by(
				step,
				() => {
					const a = r.int(1, 4)
					return [q(a), q(r.int(1, Math.floor(9 / a)))] as const
				},
				() => [q(r.int(2, 9)), q(r.int(2, 9))] as const,
				() => [dec(r, 1, 11, 99), q(r.int(2, 9))] as const,
			)()
			const [m, n] = [e(), e()]
			if (turn % 2 === 0)
				return sci(
					`(${scientific(a, m)}) × (${scientific(b, n)}). Write the answer in scientific notation.`,
					mul(a, b),
					m + n,
				)
			// the top is the product put in scientific notation, so the division comes out exactly
			let [top, k] = [mul(a, b), m + n]
			if (top.n >= 10 * top.d) [top, k] = [mul(top, q(1, 10)), k + 1]
			return sci(
				`(${scientific(top, k)}) ÷ (${scientific(b, n)}). Write the answer in scientific notation.`,
				a,
				m,
			)
		},
	),
	skill(
		"g8-scientific-add",
		"Add and subtract in scientific notation",
		"8.EE.A.4",
		"g8-m02-l06",
		(r, step, turn) => {
			const k = step === 1 ? r.int(2, 8) : r.int(-8, 9) || 4
			const gap = step === 1 ? 0 : step === 2 ? r.int(0, 1) : r.int(1, 2)
			const [a, b] = r.until(
				() => [dec(r, 1, 21, 99), dec(r, 1, 11, 98)] as const,
				([a, b]) => a.n * b.d > b.n * a.d,
			)
			const small = mul(b, q(1, 10 ** gap))
			const plus = turn % 2 === 0
			return sci(
				`(${scientific(a, k)}) ${plus ? "+" : "−"} (${scientific(b, k - gap)}). Write the answer in scientific notation.`,
				plus ? add(a, small) : sub(a, small),
				k,
			)
		},
	),
	skill("g8-slope", "Slope through two points", "8.EE.B.6", "g8-m03-l03", (r, step) => {
		const roll = () => r.int(step === 1 ? 0 : -9, step === 3 ? 15 : 9)
		const [x1, y1, x2, y2] = r.until(
			() => [roll(), roll(), roll(), roll()] as const,
			([x1, y1, x2, y2]) =>
				x1 < x2 &&
				y1 !== y2 &&
				(step === 1
					? y2 > y1 && (y2 - y1) % (x2 - x1) === 0
					: step === 2
						? gcd(y2 - y1, x2 - x1) > 1 || x2 - x1 === 1
						: (y2 - y1) % (x2 - x1) !== 0),
		)
		return num(
			`What is the slope of the line through ${at(x1, y1)} and ${at(x2, y2)}?`,
			q(y2 - y1, x2 - x1),
			F,
		)
	}),
	skill(
		"g8-intercept",
		"Slope, y-intercept and the line's equation",
		"8.EE.B.6",
		"g8-m03-l05",
		(r, step, turn) => {
			const m = by(
				step,
				() => q(r.int(1, 9)),
				() => q(int(r, 9)),
				() => q(int(r, 9), r.pick([1, 2, 3, 4])),
			)()
			const b = step === 1 ? r.int(1, 12) : int(r, 12)
			const run = m.d * r.int(1, 3)
			return [
				num(`What is the slope of the line y = ${L(m, b)}?`, m, F),
				num(`Where does the line y = ${L(m, b)} cross the y-axis? Give the y value.`, b),
				line(
					`Write the equation of the line with a slope of ${fraction(m)} that crosses the y-axis at ${commas(b)}. y = ___`,
					m,
					q(b),
					"x",
					fraction,
				),
				line(
					`Write the equation of the line through ${at(0, b)} and ${at(run, add(mul(m, q(run)), q(b)).n)}. y = ___`,
					m,
					q(b),
					"x",
					fraction,
				),
			][turn % 4]!
		},
	),
	skill(
		"g8-both-sides",
		"Equations with the letter on both sides",
		"8.EE.C.7.b",
		"g8-m04-l01",
		bothSides,
	),
	skill(
		"g8-distribute-equations",
		"Equations with parentheses and like terms",
		"8.EE.C.7.b",
		"g8-m04-l02",
		(r, step, turn) => {
			const v = r.pick(LETTERS)
			const x = step === 1 ? r.int(1, 9) : int(r, 9)
			const [a, b] = [step === 1 ? r.int(2, 5) : int(r, 6, 2), int(r, 9)]
			const c = r.until(
				() => (step === 1 ? r.int(1, 6) : int(r, 9)),
				(c) => c !== a,
			)
			// whatever is left goes on the other side, so x is the answer
			const d = a * (x + b) - c * x
			if (step === 3 && turn % 2 === 0) {
				const e = r.until(
					() => int(r, 6, 2),
					(e) => a + c !== e,
				)
				return num(
					`Solve ${commas(a)}(${L(1, b, v)}) ${c < 0 ? "−" : "+"} ${L(Math.abs(c), 0, v)} = ${L(e, a * (x + b) + c * x - e * x, v)}. What is ${v}?`,
					x,
				)
			}
			return num(`Solve ${commas(a)}(${L(1, b, v)}) = ${L(c, d, v)}. What is ${v}?`, x)
		},
	),
	skill(
		"g8-fraction-equations",
		"Equations with fractions and decimals",
		"8.EE.C.7.b",
		"g8-m04-l03",
		(r, step, turn) => {
			const v = r.pick(LETTERS)
			if (turn % 2 === 0) {
				const d = r.pick(by(step, [2, 3, 4], [3, 4, 5, 6], [5, 6, 8, 10]))
				const [a, c] = r.until(
					() => [r.int(1, d - 1 + (step === 1 ? 1 : 0)), step === 1 ? 0 : r.int(1, d - 1)] as const,
					([a, c]) => a !== c && a % d !== 0 && (step < 3 || gcd(a, d) < d),
				)
				const x = d * (step === 1 ? r.int(1, 6) : int(r, 6))
				const b = step === 1 ? r.int(1, 9) : int(r, 9)
				const right = q((a - c) * x, d).n + b
				return num(`Solve ${L(q(a, d), b, v)} = ${L(q(c, d), right, v)}. What is ${v}?`, x)
			}
			const [a, c] = r.until(
				() =>
					[
						dec(r, 1, 2, by(step, 25, 45, 95)),
						step === 1 ? q(0) : dec(r, 1, 1, by(step, 0, 25, 95)),
					] as const,
				([a, c]) => a.n * c.d !== c.n * a.d,
			)
			const x = step === 1 ? r.int(2, 12) : int(r, 12)
			const b = dec(r, 1, 2, 95)
			return num(`Solve ${L(a, b, v)} = ${L(c, add(mul(sub(a, c), q(x)), b), v)}. What is ${v}?`, x)
		},
	),
	skill(
		"g8-how-many-solutions",
		"One solution, none or infinitely many",
		"8.EE.C.7.a",
		"g8-m04-l04",
		(r, step, turn) => {
			const v = r.pick(LETTERS)
			const all = ["one solution", "no solution", "infinitely many solutions"]
			const kind = (turn + r.int(0, 1)) % 3
			const [a, b] = [r.int(2, 9), int(r, 9)]
			const c =
				kind === 0
					? r.until(
							() => r.int(1, 9),
							(c) => c !== a,
						)
					: a
			const lhs = step === 1 ? L(a, b, v) : `${a}(${L(1, b, v)})`
			const same = step === 1 ? b : a * b
			const d =
				kind === 2
					? same
					: r.until(
							() => int(r, 20),
							(d) => d !== same,
						)
			const part = r.int(1, 8)
			const rhs =
				step === 3 && c > 1
					? (() => {
							const p = Math.min(part, c - 1)
							return `${L(p, d, v)} + ${L(c - p, 0, v)}`
						})()
					: L(c, d, v)
			return choice(`How many solutions does ${lhs} = ${rhs} have?`, all, all[kind]!)
		},
	),
	skill(
		"g8-substitution",
		"Solve systems by substitution",
		"8.EE.C.8.b",
		"g8-m05-l03",
		(r, step, turn) => {
			const [x, y] = system(r, step)
			const [a, c] = r.until(
				() => [step === 1 ? r.int(1, 5) : int(r, 6), step === 1 ? r.int(1, 5) : int(r, 6)] as const,
				([a, c]) => a !== c && a !== -c,
			)
			if (step === 1 || turn % 2 === 0)
				return point(
					`Solve y = ${L(a, y - a * x)} and y = ${L(c, y - c * x)}. Write the answer as (x, y).`,
					x,
					y,
				)
			const e = r.until(
				() => (step === 3 ? int(r, 5) : 1),
				(e) => c + e * a !== 0,
			)
			return point(
				`Solve y = ${L(a, y - a * x)} and ${L(c, 0)} ${e < 0 ? "−" : "+"} ${L(Math.abs(e), 0, "y")} = ${commas(c * x + e * y)}. Write the answer as (x, y).`,
				x,
				y,
			)
		},
	),
	skill("g8-elimination", "Solve systems by elimination", "8.EE.C.8.b", "g8-m05-l04", (r, step) => {
		const [x, y] = system(r, step)
		const [a, b, c, d] = r.until(
			() => {
				const b = r.int(1, 5)
				return step === 1
					? ([r.int(1, 6), b, r.int(1, 6), -b] as const)
					: ([
							r.int(1, 7),
							int(r, 5),
							int(r, 7),
							step === 2 ? (r.coin() ? 1 : -1) * b : int(r, 5),
						] as const)
			},
			([a, b, c, d]) =>
				a * d !== b * c &&
				(step === 1 ||
					(step === 2
						? Math.abs(b) === Math.abs(d) || Math.abs(a) === Math.abs(c) || d % b === 0
						: Math.abs(b) !== Math.abs(d) && Math.abs(a) !== Math.abs(c))),
		)
		const eq = (m: number, n: number) =>
			`${L(m, 0)} ${n < 0 ? "−" : "+"} ${L(Math.abs(n), 0, "y")} = ${commas(m * x + n * y)}`
		return point(`Solve ${eq(a, b)} and ${eq(c, d)}. Write the answer as (x, y).`, x, y)
	}),
	skill(
		"g8-rate-and-start",
		"Rate of change and starting value",
		"8.F.B.4",
		"g8-m07-l01",
		(r, step, turn) => {
			const rate = r.int(2, by(step, 9, 15, 40))
			const start = r.int(1, by(step, 10, 30, 80)) * 5
			const gap = by(step, 1, r.int(1, 2), r.int(2, 5))
			const first = step === 1 ? 0 : r.int(1, 3)
			const xs = [0, 1, 2, 3].map((i) => first + i * gap)
			const down = step > 1 && turn % 4 >= 2
			const s = down ? start + rate * xs[3]! : start
			const table = `x is ${xs.join(", ")} and y is ${xs.map((x) => s + (down ? -rate : rate) * x).join(", ")}`
			return [
				num(`In a table, ${table}. What is the rate of change?`, down ? -rate : rate),
				line(
					`A gym charges a fee of ${start} dollars plus ${rate} dollars for each hour. Write the cost y for x hours. y = ___`,
					q(rate),
					q(start),
					"x",
				),
				num(`In a table, ${table}. What is y when x is 0?`, s),
				line(
					`A tank holds ${commas(start + rate * 20)} liters and drains ${rate} liters each minute. Write the liters y left after x minutes. y = ___`,
					q(-rate),
					q(start + rate * 20),
					"x",
				),
			].filter((_, i) => step > 1 || i !== 2)[turn % (step > 1 ? 4 : 3)]!
		},
	),
	skill(
		"g8-line-from-points",
		"Find the function from two points",
		"8.F.B.4",
		"g8-m07-l02",
		(r, step) => {
			const m = by(
				step,
				() => q(r.int(1, 6)),
				() => q(int(r, 9)),
				() => q(int(r, 9), r.pick([1, 2, 3])),
			)()
			const b = step === 1 ? r.int(0, 12) : int(r, 20)
			const x1 = m.d * (step === 1 ? r.int(1, 4) : r.int(1, 3) * (r.coin() ? 1 : -1))
			const x2 = x1 + m.d * r.int(1, 4)
			const y = (x: number) => add(mul(m, q(x)), q(b)).n
			return line(
				`A line goes through ${at(x1, y(x1))} and ${at(x2, y(x2))}. Write its equation. y = ___`,
				m,
				q(b),
				"x",
				fraction,
			)
		},
	),
	skill("g8-triangle-angles", "Angles of triangles", "8.G.A.5", "g8-m09-l04", (r, step, turn) => {
		const d = { unit: "°" }
		const [a, b] = by(
			step,
			() => [r.int(4, 16) * 5, r.int(4, 16) * 5] as const,
			() => [r.int(18, 85), r.int(18, 85)] as const,
			() => [r.int(18, 85), r.int(18, 85)] as const,
		)()
		const tip = 2 * r.int(10, 65)
		return [
			num(
				`Two angles of a triangle are ${a}° and ${b}°. How big is the third angle?`,
				180 - a - b,
				d,
			),
			num(
				`A right triangle has an angle of ${Math.min(a, 80)}°. How big is the other acute angle?`,
				90 - Math.min(a, 80),
				d,
			),
			num(
				`In triangle ABC, angle A is ${a}° and angle B is ${b}°. How big is the exterior angle at C?`,
				a + b,
				d,
			),
			num(
				`A triangle has two equal angles. The third angle is ${tip}°. How big is each equal angle?`,
				(180 - tip) / 2,
				d,
			),
			num(
				`An exterior angle of a triangle is ${a + b}°. One of the two angles far from it is ${a}°. How big is the other?`,
				b,
				d,
			),
		][turn % by(step, 2, 4, 5)]!
	}),
	skill("g8-right-or-not", "Is it a right triangle?", "8.G.B.6", "g8-m10-l02", (r, step, turn) => {
		const [a, b, c] = triple(r, step)
		const off =
			turn % 2 === 0 ? 0 : r.pick([1, -1, 2].filter((k) => c + k > Math.max(a, b) && c + k < a + b))
		const sides =
			step === 3 ? r.shuffle([a, b, c + off]) : [Math.min(a, b), Math.max(a, b), c + off]
		return choice(
			`A triangle has sides of ${sides[0]}, ${sides[1]} and ${sides[2]}. Is it a right triangle?`,
			["yes", "no"],
			off === 0 ? "yes" : "no",
		)
	}),
	skill(
		"g8-missing-side",
		"Find a side of a right triangle",
		"8.G.B.7",
		"g8-m10-l03",
		(r, step, turn) => {
			const [a, b, c] = triple(r, step)
			const whole = [
				() => num(`A right triangle has legs of ${a} and ${b}. How long is the hypotenuse?`, c),
				() =>
					num(
						`A right triangle has a hypotenuse of ${c} and one leg of ${a}. How long is the other leg?`,
						b,
					),
			]
			if (step < 3) return story(r, turn, whole)
			return story(r, turn, [
				whole[0]!,
				() => {
					const [long, leg, n] = unevenSides(() => {
						const long = r.int(4, 20)
						const leg = r.int(2, long - 1)
						return [long, leg, long ** 2 - leg ** 2]
					}, r)
					return num(
						`A right triangle has a hypotenuse of ${long} and one leg of ${leg}. How long is the other leg? ${TENTH}`,
						q(rootTenths(n), 10),
					)
				},
				() => {
					const [one, two, n] = unevenSides(() => {
						const [one, two] = [r.int(2, 15), r.int(2, 15)]
						return [one, two, one ** 2 + two ** 2]
					}, r)
					return num(
						`A right triangle has legs of ${one} and ${two}. How long is the hypotenuse? ${TENTH}`,
						q(rootTenths(n), 10),
					)
				},
				whole[1]!,
			])
		},
	),
	skill(
		"g8-point-distance",
		"Distance between two points",
		"8.G.B.8",
		"g8-m10-l05",
		(r, step, turn) => {
			if (step === 3 && turn % 2 === 1) {
				const [across, up, n] = unevenSides(() => {
					const [across, up] = [int(r, 12), int(r, 12)]
					return [across, up, across ** 2 + up ** 2]
				}, r)
				const [x, y] = [r.int(-8, 8), r.int(-8, 8)]
				return num(
					`What is the distance between ${at(x, y)} and ${at(x + across, y + up)}? ${TENTH}`,
					q(rootTenths(n), 10),
					{ unit: "units" },
				)
			}
			const [a, b, c] = r.until(
				() => triple(r, step),
				([, , c]) => c <= by(step, 15, 26, 41),
			)
			const [x, y] = step === 1 ? [r.int(0, 6), r.int(0, 6)] : [r.int(-12, 6), r.int(-12, 6)]
			const [p, s] = [
				step === 1 ? a : a * (r.coin() ? 1 : -1),
				step === 1 ? b : b * (r.coin() ? 1 : -1),
			]
			return num(`What is the distance between ${at(x, y)} and ${at(x + p, y + s)}?`, c, {
				unit: "units",
			})
		},
	),
	skill("g8-cylinders", "Volume of cylinders", "8.G.C.9", "g8-m11-l01", solid("cylinder")),
	skill("g8-cones", "Volume of cones", "8.G.C.9", "g8-m11-l02", solid("cone")),
	skill("g8-spheres", "Volume of spheres", "8.G.C.9", "g8-m11-l03", (r, step, turn) => {
		const unit = r.pick(["cm", "in", "ft", "m"])
		const radius = step === 1 ? r.pick([3, 6, 9, 12]) : r.int(1, by(step, 0, 12, 20))
		const [name, wide] = [
			step === 3 && turn % 3 === 2 ? "half of a sphere" : "sphere",
			turn % 2 === 1,
		]
		const v = q((name === "sphere" ? 4 : 2) * radius ** 3, 3)
		return num(
			`${name === "sphere" ? "A sphere" : "Half of a sphere"} has a ${wide ? "diameter" : "radius"} of ${wide ? radius * 2 : radius} ${unit}. What is its volume? Leave π in your answer.`,
			v,
			{ form: "pi", write: v.d === 1 ? "decimal" : "fraction", unit: `cubic ${unit}` },
		)
	}),
	skill(
		"g8-missing-measure",
		"Find a missing radius or height",
		"8.G.C.9",
		"g8-m11-l04",
		(r, step, turn) => {
			const unit = r.pick(["cm", "in", "ft", "m"])
			const [rad, h] = [
				r.int(by(step, 1, 2, 3), by(step, 6, 10, 15)),
				r.int(2, by(step, 9, 15, 24)),
			]
			const cone = step > 1 && turn % 4 >= 2
			const third = cone ? 3 * r.int(1, by(step, 1, 5, 8)) : h
			const v = (rad * rad * third) / (cone ? 3 : 1)
			const name = cone ? "cone" : "cylinder"
			return turn % 2 === 0
				? num(
						`A ${name} holds ${commas(v)}π cubic ${unit} and has a radius of ${rad} ${unit}. What is its height?`,
						third,
						{ unit },
					)
				: num(
						`A ${name} holds ${commas(v)}π cubic ${unit} and is ${third} ${unit} tall. What is its radius?`,
						rad,
						{ unit },
					)
		},
	),
]
