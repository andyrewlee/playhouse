import {
	by,
	choice,
	compare,
	list,
	num,
	skill,
	story,
	type Dice,
	type FreshProblem,
	type Step,
} from "./kit"
import { addends, takeaway } from "./grade3"
import { add, cmp, commas, decimal, inWords, mul, q } from "./number"

/** The denominators Grade 4 works with. */
const PARTS = [2, 3, 4, 5, 6, 8, 10, 12]
const M = { write: "mixed" } as const

const factorsOf = (n: number): number[] =>
	Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0)
const isPrime = (n: number): boolean => factorsOf(n).length === 2

/** A number with so many digits, none of the later ones forced. */
const digits = (r: Dice, count: number): number => r.int(10 ** (count - 1), 10 ** count - 1)

/** A fraction in this grade's parts, less than one. */
const proper = (r: Dice, parts: readonly number[] = PARTS): [number, number] => {
	const d = r.pick(parts)
	return [r.int(1, d - 1), d]
}
const mixedNumber = (whole: number, n: number, d: number): string =>
	n === 0 ? `${whole}` : `${whole} ${n}/${d}`

const rounding = (r: Dice, place: number, count: number, tricky: boolean): FreshProblem => {
	const names: Record<number, string> = {
		10: "ten",
		100: "hundred",
		1000: "thousand",
		10000: "ten thousand",
		100000: "hundred thousand",
	}
	const n = r.until(
		() => digits(r, count),
		(n) => {
			const next = Math.floor(n / (place / 10)) % 10
			return (
				n % place !== 0 && (!tricky || next === 4 || next === 5 || Math.floor(n / place) % 10 === 9)
			)
		},
	)
	return num(
		`Round ${commas(n)} to the nearest ${names[place]}.`,
		Math.floor((n + place / 2) / place) * place,
	)
}

/** Numbers that need a new ten in several places; the size and the regrouping go up with the step. */
const columns = (
	r: Dice,
	step: Step,
	op: "+" | "−",
	from: readonly [number, number, number],
): FreshProblem => {
	const [low, high] = by(step, [1000, 9999], [10000, 99999], [100000, 999999])
	const [a, b] =
		op === "+"
			? addends(r, Math.floor(low * 1.2), Math.floor(high * 0.8), high, by(step, ...from), 6)
			: takeaway(r, low * 2.5, high, by(step, ...from), 6)
	return op === "+"
		? num(`${commas(a)} + ${commas(b)} = ___`, a + b)
		: num(`${commas(a)} − ${commas(b)} = ___`, a - b)
}

const remainder = (whole: number, by: number, left: number): FreshProblem => ({
	ask: `${commas(whole * by + left)} ÷ ${by} = ___`,
	answer: left === 0 ? commas(whole) : `${commas(whole)} R${left}`,
	takes: { as: "remainder", whole, left },
})

/** Like parts to add or take away, in stories about one whole. */
const likeStory = (r: Dice, step: Step, turn: number): FreshProblem => {
	const d = r.pick(by(step, [4, 6, 8], [5, 6, 8, 10, 12], [4, 6, 8, 10, 12]))
	if (step < 3) {
		const a = r.int(1, d - 2)
		const b = r.int(1, d - 1 - a)
		return story(r, turn, [
			(r) =>
				num(
					`${r.name()} walks ${a}/${d} of a mile, rests, and walks ${b}/${d} of a mile more. How many miles is that?`,
					q(a + b, d),
					{ over: d },
				),
			(r) =>
				num(
					`A jug has ${a + b}/${d} of a liter of juice. ${r.name()} drinks ${b}/${d} of a liter. How many liters are left?`,
					q(a, d),
					{ over: d },
				),
			() =>
				num(
					`${a}/${d} of a garden is beans and ${b}/${d} of it is corn. What fraction of the garden is beans or corn?`,
					q(a + b, d),
					{ over: d },
				),
			() =>
				num(
					`A ribbon is ${a + b}/${d} of a yard long. A piece ${a}/${d} of a yard long is cut off. How many yards are left?`,
					q(b, d),
					{ over: d },
				),
		])
	}
	const [w, x, a, b] = [r.int(2, 6), r.int(1, 4), r.int(1, d - 1), r.int(1, d - 1)]
	const [m, n] = [q(w * d + a, d), q(x * d + b, d)]
	const [ms, ns, all] = [mixedNumber(w, a, d), mixedNumber(x, b, d), add(m, n)]
	const parts = a + b
	const total =
		parts % d === 0
			? String(w + x + parts / d)
			: mixedNumber(w + x + Math.floor(parts / d), parts % d, d)
	return story(r, turn, [
		(r) =>
			num(
				`${r.name()} bikes ${ms} miles in the morning and ${ns} miles in the afternoon. How many miles is that?`,
				all,
				{ over: d },
			),
		() =>
			num(
				`A board is ${total} feet long. A piece ${ns} feet long is cut off. How many feet are left?`,
				m,
				{ over: d },
			),
		() =>
			num(`A soup uses ${ms} cups of water and ${ns} cups of milk. How many cups is that?`, all, {
				over: d,
			}),
	])
}

const multiplyStory = (r: Dice, step: Step, turn: number): FreshProblem => {
	const [n, d] = proper(r, by(step, [2, 3, 4, 5], [3, 4, 5, 8, 10], [5, 6, 8, 10, 12]))
	const times = r.int(2, by(step, 4, 6, 9))
	const f = `${step === 1 ? 1 : n}/${d}`
	const all = mul(q(times), q(step === 1 ? 1 : n, d))
	return story(r, turn, [
		() =>
			num(
				`One batch of muffins uses ${f} of a cup of milk. How many cups do ${times} batches use?`,
				all,
				{ over: d },
			),
		(r) =>
			num(
				`${r.name()} runs ${f} of a mile each day for ${times} days. How many miles is that?`,
				all,
				{ over: d },
			),
		() =>
			num(`${times} ribbons are each ${f} of a yard long. How many yards of ribbon is that?`, all, {
				over: d,
			}),
		() =>
			num(`Each of ${times} plants gets ${f} of a liter of water. How many liters is that?`, all, {
				over: d,
			}),
	])
}

const METRIC = [
	["m", "cm", 100],
	["km", "m", 1000],
	["kg", "g", 1000],
	["L", "mL", 1000],
] as const
const CUSTOMARY = [
	["lb", "oz", 16],
	["hr", "min", 60],
	["min", "sec", 60],
	["ft", "in", 12],
	["yd", "ft", 3],
] as const
const converting =
	(units: readonly (readonly [string, string, number])[]) =>
	(r: Dice, step: Step, turn: number): FreshProblem => {
		const [big, small, each] = units[turn % units.length]!
		const n = r.int(...by<[number, number]>(step, [2, 6], [2, 12], [3, 20]))
		if (step < 3) return num(`${n} ${big} = ___ ${small}`, n * each)
		const more = each === 100 || each === 1000 ? r.int(1, 9) * (each / 10) : r.int(1, each - 1)
		return num(`${n} ${big} and ${more} ${small} = ___ ${small}`, n * each + more)
	}

export const GRADE4 = [
	skill(
		"g4-times-as-many-equation",
		"Read a multiplication as times as many",
		"4.OA.A.1",
		"g4-m01-l01",
		(r, step, turn) => {
			const a = r.int(2, by(step, 5, 9, 9))
			const b = r.int(by(step, 2, 3, 6), by(step, 6, 9, 12))
			return [
				num(`${a * b} is ${a} times as many as ___`, b),
				num(`${a * b} is ___ times as many as ${b}`, a),
				num(`___ is ${a} times as many as ${b}`, a * b),
			][turn % 3]!
		},
	),
	skill(
		"g4-times-as-many-stories",
		"Times as many in stories",
		"4.OA.A.2",
		["g4-m01-l02", "g4-m01-l03"],
		(r, step, turn) => {
			const a = r.int(by(step, 2, 3, 4), by(step, 4, 8, 9))
			const b = r.int(by(step, 2, 3, 11), by(step, 6, 9, 25))
			const all = a * b
			return story(r, turn, [
				(r) => {
					const [x, y] = r.names()
					return num(
						`${x} has ${b} marbles. ${y} has ${a} times as many. How many marbles does ${y} have?`,
						all,
					)
				},
				() =>
					num(
						`A rope is ${all} feet long. That is ${a} times as long as a ribbon. How many feet long is the ribbon?`,
						b,
					),
				() =>
					num(
						`A big box holds ${all} crayons and a small box holds ${b}. How many times as many crayons does the big box hold?`,
						a,
					),
				(r) => {
					const [x, y] = r.names()
					return num(
						`${x} has ${b} stickers. ${y} has ${a} more than ${x}. How many stickers does ${y} have?`,
						a + b,
					)
				},
				() =>
					num(
						`A bag of rice costs ${b} dollars. A big sack costs ${a} times as much. How many dollars does the sack cost?`,
						all,
					),
			])
		},
	),
	skill(
		"g4-multi-step",
		"Problems with more than one step",
		"4.OA.A.3",
		"g4-m01-l04",
		(r, step, turn) => {
			const [a, b] = [r.int(2, by(step, 5, 8, 9)), r.int(3, by(step, 6, 9, 25))]
			const all = a * b
			const more = r.int(2, by(step, 9, 20, 60))
			const less = r.int(2, all - 1)
			return story(r, turn, [
				(r) =>
					num(
						`${r.name()} buys ${a} packs of ${b} pencils and gives away ${less} pencils. How many pencils are left?`,
						all - less,
					),
				() =>
					num(
						`A ticket costs ${b} dollars. A family buys ${a} tickets and spends ${more} dollars on snacks. How many dollars is that?`,
						all + more,
					),
				(r) =>
					num(
						`${r.name()} has ${all + more} dollars and buys ${a} books for ${b} dollars each. How many dollars are left?`,
						more,
					),
				() =>
					num(
						`A baker makes ${all + more} rolls, sells ${more}, and puts the rest in bags of ${b}. How many bags is that?`,
						a,
					),
				(r) => {
					const [x, y] = r.names()
					return num(
						`${x} has ${b} shells. ${y} has ${a} times as many. How many shells do they have together?`,
						all + b,
					)
				},
			])
		},
	),
	skill(
		"g4-remainder-stories",
		"Make sense of what is left over",
		"4.OA.A.3",
		"g4-m01-l05",
		(r, step, turn) => {
			const d = r.int(by(step, 3, 4, 6), by(step, 5, 9, 9))
			const whole = r.int(2, by(step, 6, 9, 24))
			const left = r.int(1, d - 1)
			const all = whole * d + left
			return story(r, turn, [
				() =>
					num(
						`${all} children ride in vans that hold ${d} children each. How many vans are needed for everyone?`,
						whole + 1,
					),
				() =>
					num(`${all} muffins are packed in boxes of ${d}. How many boxes can be filled?`, whole),
				() =>
					num(
						`${d} children share ${all} stickers equally. How many stickers are left over?`,
						left,
					),
				(r) =>
					num(
						`${r.name()} has ${all} dollars. A game costs ${d} dollars. How many games is that enough for?`,
						whole,
					),
				() =>
					num(
						`${all} campers sleep in tents that hold ${d} campers each. How many tents are needed for everyone?`,
						whole + 1,
					),
			])
		},
	),
	skill(
		"g4-factor-pairs",
		"Find every factor pair",
		"4.OA.B.4",
		["g4-m02-l01", "g4-m02-l02"],
		(r, step) => {
			const n = r.until(
				() => r.int(by(step, 6, 12, 36), by(step, 30, 60, 100)),
				(n) => {
					const f = factorsOf(n).length
					return f >= by(step, 3, 4, 6) && f <= by(step, 6, 10, 12)
				},
			)
			const pairs = factorsOf(n)
				.filter((d) => d * d <= n)
				.map((d) => [d, n / d] as const)
			return {
				ask: `Find every factor pair of ${n}.`,
				answer: pairs.map(([a, b]) => `${a} × ${b}`).join(", "),
				takes: { as: "pairs", pairs },
			}
		},
	),
	skill("g4-multiples", "Is it a multiple?", "4.OA.B.4", "g4-m02-l03", (r, step, turn) => {
		const d = r.int(by(step, 2, 3, 6), by(step, 5, 9, 9))
		const times = r.int(by(step, 2, 3, 8), by(step, 10, 12, Math.floor(100 / d)))
		const n = turn % 2 === 0 ? d * times : d * times - r.int(1, d - 1)
		return r.coin()
			? choice(`Is ${n} a multiple of ${d}?`, ["yes", "no"], n % d === 0 ? "yes" : "no")
			: choice(`Is ${d} a factor of ${n}?`, ["yes", "no"], n % d === 0 ? "yes" : "no")
	}),
	skill("g4-prime", "Prime or composite?", "4.OA.B.4", "g4-m02-l04", (r, step, turn) => {
		const prime = turn % 2 === 0
		const n = r.until(
			() => r.int(by(step, 2, 11, 41), by(step, 40, 60, 100)),
			(n) => isPrime(n) === prime && (prime || step === 1 || n % 2 === 1 || turn % 4 === 1),
		)
		return choice(
			`Is ${n} prime or composite?`,
			["prime", "composite"],
			prime ? "prime" : "composite",
		)
	}),
	skill(
		"g4-patterns",
		"Number patterns that follow a rule",
		"4.OA.C.5",
		"g4-m02-l05",
		(r, step, turn) => {
			const count = by(step, 4, 5, 6)
			if (step > 1 && turn % 3 === 2) {
				const [start, times] = [r.int(1, 5), r.pick(step === 2 ? [2] : [2, 3])]
				return list(
					`Start at ${start} and multiply by ${times} each time. Write the first ${count} numbers.`,
					Array.from({ length: count }, (_, i) => start * times ** i),
				)
			}
			const by_ = r.int(by(step, 2, 3, 6), by(step, 6, 9, 15))
			if (turn % 3 === 1) {
				const start = r.int(by_ * count, by_ * count + by(step, 10, 40, 60))
				return list(
					`Start at ${start} and subtract ${by_} each time. Write the first ${count} numbers.`,
					Array.from({ length: count }, (_, i) => start - by_ * i),
				)
			}
			const start = r.int(0, by(step, 5, 12, 40))
			return list(
				`Start at ${start} and add ${by_} each time. Write the first ${count} numbers.`,
				Array.from({ length: count }, (_, i) => start + by_ * i),
			)
		},
	),
	skill(
		"g4-number-names",
		"Read and write big numbers",
		"4.NBT.A.2",
		"g4-m03-l01",
		(r, step, turn) => {
			const n = by(
				step,
				() => digits(r, 4),
				() => digits(r, 5),
				() => digits(r, 6),
			)()
			// a zero in the middle is the hard part of writing a number from its name
			const m = turn % 2 === 1 ? n - (Math.floor(n / 100) % 10) * 100 : n
			return num(`Write this number with digits: ${inWords(m)}.`, m)
		},
	),
	skill(
		"g4-ten-times",
		"Each place is worth ten times more",
		"4.NBT.A.1",
		"g4-m03-l02",
		(r, step, turn) => {
			const a = r.int(2, 9)
			const zeros = r.int(1, by(step, 2, 4, 4))
			const n = a * 10 ** zeros
			const place = r.int(by(step, 1, 2, 3), by(step, 2, 4, 5))
			const big = r.until(
				() => digits(r, by(step, 4, 5, 6)),
				(n) => new Set(String(n)).size === String(n).length && Math.floor(n / 10 ** place) % 10 > 0,
			)
			const digit = Math.floor(big / 10 ** place) % 10
			return [
				num(`${commas(n)} × 10 = ___`, n * 10),
				num(`What is the ${digit} worth in ${commas(big)}?`, digit * 10 ** place),
				num(`${commas(n * 10)} ÷ 10 = ___`, n),
			][turn % 3]!
		},
	),
	skill("g4-expanded", "Expanded form", "4.NBT.A.2", "g4-m03-l03", (r, step, turn) => {
		const count = by(step, 4, 5, 6)
		const n = r.until(
			() => {
				const n = digits(r, count)
				// a place with nothing in it is the hard part, after the easier step
				const p = 10 ** r.int(0, count - 2)
				return step > 1 ? n - (Math.floor(n / p) % 10) * p : n
			},
			(n) => String(n).replace(/0/g, "").length >= 3,
		)
		const parts = String(n)
			.split("")
			.map((c, i, all) => Number(c) * 10 ** (all.length - 1 - i))
			.filter((p) => p > 0)
		if (turn % 2 === 0) return num(`Write ${parts.map(commas).join(" + ")} as one number.`, n)
		const gap = r.int(0, parts.length - 1)
		return num(
			`${commas(n)} = ${parts.map((p, i) => (i === gap ? "___" : commas(p))).join(" + ")}`,
			parts[gap]!,
		)
	}),
	skill(
		"g4-compare",
		"Compare numbers to a million",
		"4.NBT.A.2",
		"g4-m03-l04",
		(r, step, turn) => {
			const a = digits(r, by(step, 4, 5, 6))
			if (turn % 5 === 4) return compare(q(a), q(a), decimal)
			const b = r.until(
				() => {
					if (step === 1) return digits(r, 4)
					// the same digits with two of them changed round
					const all = String(a).split("")
					const i = r.int(step === 2 ? 0 : 1, all.length - 2)
					;[all[i], all[i + 1]] = [all[i + 1]!, all[i]!]
					return r.int(1, 4) === 1 ? digits(r, all.length - 1) : Number(all.join(""))
				},
				(b) => b !== a && b >= 1000,
			)
			return compare(q(a), q(b), decimal)
		},
	),
	skill(
		"g4-round-thousands",
		"Round to the nearest thousand or ten thousand",
		"4.NBT.A.3",
		"g4-m03-l05",
		(r, step, turn) =>
			rounding(r, turn % 2 === 0 || step === 1 ? 1000 : 10000, by(step, 4, 5, 6), step === 3),
	),
	skill("g4-round-any", "Round to any place", "4.NBT.A.3", "g4-m03-l06", (r, step, turn) => {
		const places = by(step, [10, 100, 1000], [10, 100, 1000, 10000], [100, 1000, 10000, 100000])
		return rounding(r, places[turn % places.length]!, by(step, 4, 5, 6), step === 3)
	}),
	skill("g4-add-big", "Add big numbers", "4.NBT.B.4", ["g4-m04-l01", "g4-m04-l02"], (r, step) =>
		columns(r, step, "+", [1, 2, 4]),
	),
	skill("g4-subtract-big", "Subtract big numbers", "4.NBT.B.4", "g4-m04-l03", (r, step) =>
		columns(r, step, "−", [1, 2, 4]),
	),
	skill("g4-subtract-zeros", "Subtract across zeros", "4.NBT.B.4", "g4-m04-l04", (r, step) => {
		const unit = by(step, 1000, 10000, 100000)
		const from = r.int(3, 9) * unit + (r.coin() ? 0 : r.int(1, 9) * by(step, 100, 100, 1000))
		const less = r.int(Math.floor(unit * 1.1), from - Math.floor(unit * 0.3))
		return num(`${commas(from)} − ${commas(less)} = ___`, from - less)
	}),
	skill(
		"g4-big-stories",
		"Add and subtract big numbers in stories",
		"4.NBT.B.4",
		"g4-m04-l06",
		(r, step, turn) => {
			const [low, high] = by(step, [1200, 4500], [11000, 48000], [110000, 480000])
			const [a, b] = r.until(
				() => [r.int(low, high), r.int(low, high)] as const,
				([a, b]) => a - b > low / 20,
			)
			return story(r, turn, [
				() =>
					num(
						`A library lends ${commas(a)} books in one year and ${commas(b)} books in the next. How many books is that?`,
						a + b,
					),
				() =>
					num(
						`A video has ${commas(b)} views. How many more views does it need to reach ${commas(a)}?`,
						a - b,
					),
				() =>
					num(
						`A factory made ${commas(a)} bottles in May and ${commas(b)} bottles in June. How many more bottles did it make in May?`,
						a - b,
					),
				() =>
					num(
						`A town had ${commas(a + b)} people. ${commas(b)} people moved away. How many people live there now?`,
						a,
					),
			])
		},
	),
	skill(
		"g4-times-tens",
		"Multiply by tens, hundreds and thousands",
		"4.NBT.B.5",
		"g4-m05-l01",
		(r, step, turn) => {
			const [a, b] = [r.int(2, 9), r.int(2, 9)]
			if (step > 1 && turn % 2 === 0) return num(`${a * 10} × ${b * 10} = ___`, a * b * 100)
			const by10 = r.pick(by(step, [10, 100], [10, 100, 1000], [100, 1000]))
			return num(`${a} × ${commas(b * by10)} = ___`, a * b * by10)
		},
	),
	skill("g4-two-by-one", "Two digits times one digit", "4.NBT.B.5", "g4-m05-l02", (r, step) => {
		const [a, b] = by(
			step,
			() => [r.int(2, 5), r.int(11, 34)],
			() => [r.int(3, 9), r.int(12, 98)],
			() => [r.int(6, 9), r.int(46, 99)],
		)()
		return num(`${a} × ${b} = ___`, a! * b!)
	}),
	skill(
		"g4-by-one-digit",
		"Up to four digits times one digit",
		"4.NBT.B.5",
		"g4-m05-l03",
		(r, step, turn) => {
			const a = r.int(by(step, 2, 3, 6), by(step, 5, 9, 9))
			const b = digits(r, by(step, 3, turn % 2 === 0 ? 3 : 4, 4))
			return num(`${commas(b)} × ${a} = ___`, a * b)
		},
	),
	skill(
		"g4-two-by-two",
		"Two digits times two digits",
		"4.NBT.B.5",
		["g4-m05-l04", "g4-m05-l05"],
		(r, step) => {
			const [low, high] = by(step, [11, 25], [12, 69], [46, 98])
			const [a, b] = [r.int(low, high), r.int(low, high)]
			return num(`${a} × ${b} = ___`, a * b)
		},
	),
	skill(
		"g4-divide-tens",
		"Divide tens, hundreds and thousands",
		"4.NBT.B.6",
		"g4-m06-l01",
		(r, step) => {
			const [a, b] = [r.int(2, 9), r.int(2, 9)]
			const unit = r.pick(
				by(
					step,
					[10, 100],
					[10, 100],
					[100, 1000].filter((u) => a * b * u < 10000),
				),
			)
			return num(`${commas(a * b * unit)} ÷ ${a} = ___`, b * unit)
		},
	),
	skill(
		"g4-divide-even",
		"Divide with nothing left over",
		"4.NBT.B.6",
		["g4-m06-l02", "g4-m06-l04", "g4-m06-l05"],
		(r, step) => {
			const a = r.int(2, by(step, 5, 9, 9))
			const b = r.int(by(step, 11, 12, 41), by(step, 24, 99, Math.floor(999 / a)))
			return num(`${a * b} ÷ ${a} = ___`, b)
		},
	),
	skill("g4-divide-remainder", "Divide with a remainder", "4.NBT.B.6", "g4-m06-l03", (r, step) => {
		const d = r.int(by(step, 2, 3, 6), by(step, 5, 9, 9))
		return remainder(
			r.int(by(step, 3, 11, 31), by(step, 15, 60, Math.floor(990 / d))),
			d,
			r.int(1, d - 1),
		)
	}),
	skill(
		"g4-divide-thousands",
		"Divide four-digit numbers",
		"4.NBT.B.6",
		"g4-m06-l06",
		(r, step, turn) => {
			const d = r.int(by(step, 2, 3, 6), by(step, 5, 9, 9))
			const whole = r.int(Math.ceil(1000 / d), Math.floor(9990 / d))
			return remainder(whole, d, step === 1 || turn % 3 === 0 ? 0 : r.int(1, d - 1))
		},
	),
	skill("g4-equivalent", "Make equivalent fractions", "4.NF.A.1", "g4-m07-l02", (r, step, turn) => {
		const [n, d, times] = r.until(
			() => {
				const [n, d] = proper(r, [2, 3, 4, 5, 6, 10])
				return [n, d, r.int(2, 10)] as const
			},
			([n, d, t]) =>
				PARTS.concat(100).includes(d * t) && (step < 3 || n > 1) && (step > 1 || d <= 5),
		)
		if (step === 1 || turn % 3 === 0) return num(`${n}/${d} = ___/${d * times}`, n * times)
		if (turn % 3 === 1) return num(`${n * times}/${d * times} = ___/${d}`, n)
		return num(`${n}/${d} = ${n * times}/___`, d * times)
	}),
	skill(
		"g4-compare-half",
		"Compare fractions with one half",
		"4.NF.A.2",
		"g4-m07-l03",
		(r, step, turn) => {
			const [n, d] = proper(r, by(step, [4, 6, 8, 10], PARTS.slice(1), PARTS.slice(1)))
			if (step === 1 || turn % 2 === 0)
				return choice(`${n}/${d} ___ 1/2`, ["<", "=", ">"], "<=>"[cmp(q(n, d), q(1, 2)) + 1]!)
			const [m, e] = r.until(
				() => proper(r, PARTS.slice(1)),
				([m, e]) => e !== d && cmp(q(m, e), q(1, 2)) !== cmp(q(n, d), q(1, 2)),
			)
			return choice(`${n}/${d} ___ ${m}/${e}`, ["<", "=", ">"], "<=>"[cmp(q(n, d), q(m, e)) + 1]!)
		},
	),
	skill(
		"g4-compare-denominators",
		"Compare with a common denominator",
		"4.NF.A.2",
		"g4-m07-l04",
		(r, step) => {
			const [n, d] = proper(r)
			const [m, e] = r.until(
				() => proper(r),
				([, e]) =>
					e !== d &&
					(step === 3
						? e % d !== 0 && d % e !== 0
						: e % d === 0 || d % e === 0 || (step === 2 && r.coin())),
			)
			return choice(`${n}/${d} ___ ${m}/${e}`, ["<", "=", ">"], "<=>"[cmp(q(n, d), q(m, e)) + 1]!)
		},
	),
	skill(
		"g4-compare-numerators",
		"Compare with a common numerator",
		"4.NF.A.2",
		"g4-m07-l05",
		(r, step) => {
			const [[n, d], [m, e]] = r.until(
				() => [proper(r, PARTS.slice(1)), proper(r, PARTS.slice(1))] as const,
				([[n, d], [m, e]]) =>
					e !== d &&
					(step === 1
						? m === n
						: m !== n && (m % n === 0 || n % m === 0) && (step === 2 || Math.min(m, n) > 1)),
			)
			return choice(`${n}/${d} ___ ${m}/${e}`, ["<", "=", ">"], "<=>"[cmp(q(n, d), q(m, e)) + 1]!)
		},
	),
	skill(
		"g4-like-parts",
		"Add and subtract parts of the same whole",
		"4.NF.B.3.a",
		"g4-m08-l01",
		(r, step, turn) => {
			const d = r.pick(by(step, [4, 5, 6, 8], PARTS.slice(1), [5, 6, 8, 10, 12]))
			const [a, b] = [r.int(1, d - 1), r.int(1, d - 1)]
			if (step === 3 && turn % 3 === 0) return num(`1 − ${a}/${d} = ___`, q(d - a, d), { over: d })
			if (step === 3 && turn % 3 === 1)
				return num(`${a}/${d} + ${b}/${d} + 1/${d} = ___`, q(a + b + 1, d), { over: d })
			if (turn % 2 === 0) {
				const c = step === 1 ? r.int(1, d - a) : b
				return num(`${a}/${d} + ${c}/${d} = ___`, q(a + c, d), { over: d })
			}
			const [big, small] = a === b ? [d, b] : [Math.max(a, b), Math.min(a, b)]
			return num(`${big}/${d} − ${small}/${d} = ___`, q(big - small, d), { over: d })
		},
	),
	skill(
		"g4-break-fraction",
		"Break a fraction into parts",
		"4.NF.B.3.b",
		"g4-m08-l02",
		(r, step, turn) => {
			const d = r.pick(by(step, [4, 5, 6, 8], [5, 6, 8, 10, 12], [8, 10, 12]))
			if (step === 3) {
				const [a, b, c] = r.until(
					() => [r.int(1, d - 2), r.int(1, d - 2), r.int(1, d - 2)] as const,
					([a, b, c]) => a + b + c <= d,
				)
				return num(`${a + b + c}/${d} = ${a}/${d} + ${b}/${d} + ___`, q(c, d), { over: d })
			}
			const n = r.int(2, turn % 4 === 3 ? d : d - 1)
			const a = r.int(1, n - 1)
			return num(`${n === d && turn % 4 === 3 ? 1 : `${n}/${d}`} = ${a}/${d} + ___`, q(n - a, d), {
				over: d,
			})
		},
	),
	skill(
		"g4-mixed-numbers",
		"Mixed numbers and fractions more than 1",
		["4.NF.B.3.c", "4.NF.B.3.b"],
		"g4-m08-l03",
		(r, step, turn) => {
			const [n, d] = proper(r, by(step, [2, 3, 4, 5], PARTS, [5, 6, 8, 10, 12]))
			const w = r.int(1, by(step, 2, 4, 7))
			if (turn % 2 === 0) return num(`${w} ${n}/${d} = ___/${d}`, w * d + n)
			return num(`Write ${w * d + n}/${d} as a mixed number.`, q(w * d + n, d), {
				over: d,
				form: "mixed",
			})
		},
	),
	skill("g4-add-mixed", "Add mixed numbers", "4.NF.B.3.c", "g4-m08-l04", (r, step) => {
		const d = r.pick(by(step, [4, 5, 6, 8], PARTS.slice(1), [4, 5, 6, 8, 10, 12]))
		const [a, b] = r.until(
			() => [r.int(1, d - 1), r.int(1, d - 1)] as const,
			([a, b]) => (step === 1 ? a + b <= d : step === 3 ? a + b > d : true),
		)
		const [w, x] = [r.int(1, by(step, 3, 5, 9)), r.int(1, by(step, 3, 5, 9))]
		return num(`${w} ${a}/${d} + ${x} ${b}/${d} = ___`, q((w + x) * d + a + b, d), { over: d })
	}),
	skill(
		"g4-subtract-mixed",
		"Subtract mixed numbers",
		"4.NF.B.3.c",
		"g4-m08-l05",
		(r, step, turn) => {
			const d = r.pick(by(step, [4, 5, 6, 8], PARTS.slice(1), [4, 5, 6, 8, 10, 12]))
			const x = r.int(1, by(step, 3, 4, 6))
			const w = x + r.int(1, 4)
			if (step > 1 && turn % 4 === 3) {
				const b = r.int(1, d - 1)
				return num(`${w} − ${x} ${b}/${d} = ___`, q((w - x) * d - b, d), { over: d })
			}
			const [a, b] = r.until(
				() => [r.int(1, d - 1), r.int(1, d - 1)] as const,
				([a, b]) => (step === 1 ? a >= b : step === 3 ? a < b : true),
			)
			return num(`${w} ${a}/${d} − ${x} ${b}/${d} = ___`, q((w - x) * d + a - b, d), { over: d })
		},
	),
	skill(
		"g4-like-stories",
		"Fractions with like parts in stories",
		"4.NF.B.3.d",
		"g4-m08-l06",
		likeStory,
	),
	skill(
		"g4-unit-fractions",
		"Fractions built from unit fractions",
		"4.NF.B.4.a",
		"g4-m09-l01",
		(r, step, turn) => {
			const d = r.pick(by(step, [3, 4, 5, 6], PARTS.slice(1), PARTS.slice(1)))
			const n = r.int(2, by(step, d - 1, d + 2, d * 2 + 1))
			return turn % 2 === 0
				? num(`${n}/${d} = ___ × 1/${d}`, n)
				: num(`${n} × 1/${d} = ___`, q(n, d), { over: d })
		},
	),
	skill(
		"g4-times-fraction",
		"Multiply a fraction by a whole number",
		"4.NF.B.4.b",
		["g4-m09-l03", "g4-m09-l04"],
		(r, step) => {
			const [n, d] = r.until(
				() => proper(r, by(step, [3, 4, 5, 6], PARTS.slice(1), [5, 6, 8, 10, 12])),
				([n]) => n > 1,
			)
			const times = r.int(2, by(step, 4, 6, 10))
			return num(`${times} × ${n}/${d} = ___`, q(times * n, d), { over: d })
		},
	),
	skill(
		"g4-times-fraction-stories",
		"Multiply a fraction in stories",
		"4.NF.B.4.c",
		["g4-m09-l05", "g4-m09-l06"],
		multiplyStory,
	),
	skill(
		"g4-tenths-hundredths",
		"Tenths as hundredths",
		"4.NF.C.5",
		"g4-m10-l01",
		(r, step, turn) => {
			const n = r.int(1, by(step, 15, 15, 39))
			return step === 1 || turn % 2 === 0
				? num(`${n}/10 = ___/100`, n * 10)
				: num(`${n * 10}/100 = ___/10`, n)
		},
	),
	skill("g4-add-hundredths", "Add tenths and hundredths", "4.NF.C.5", "g4-m10-l02", (r, step) => {
		const [t, h] = [r.int(1, by(step, 8, 8, 9)), r.int(1, by(step, 9, 60, 99))]
		return num(
			r.coin() ? `${t}/10 + ${h}/100 = ___` : `${h}/100 + ${t}/10 = ___`,
			q(t * 10 + h, 100),
			{ over: 100 },
		)
	}),
	skill(
		"g4-decimals",
		"Write tenths and hundredths as decimals",
		"4.NF.C.6",
		"g4-m10-l03",
		(r, step, turn) => {
			const tenths = step === 1 ? turn % 2 === 0 : turn % 4 === 0
			const whole = step === 3 ? r.int(1, 9) : 0
			const n = tenths
				? r.int(1, 9)
				: turn % 4 === 1 && step > 1
					? r.int(1, 9)
					: r.until(
							() => r.int(11, 99),
							(n) => n % 10 !== 0,
						)
			const d = tenths ? 10 : 100
			const v = q(whole * d + n, d)
			const shown = `${whole > 0 ? `${whole} ` : ""}${n}/${d}`
			if (turn % 3 === 2 && step > 1)
				return {
					...num(`Write ${decimal(v)} as a fraction${whole > 0 ? " or a mixed number" : ""}.`, v, {
						form: "fraction",
					}),
					answer: shown,
				}
			return num(`Write ${shown} as a decimal.`, v, { form: "decimal" })
		},
	),
	skill("g4-compare-decimals", "Compare decimals", "4.NF.C.7", "g4-m10-l05", (r, step, turn) => {
		const whole = step === 3 ? r.int(0, 9) : 0
		const make = (tenths: boolean) => {
			const n = tenths ? r.int(1, 9) * 10 : r.int(1, 99)
			return {
				v: q(whole * 100 + n, 100),
				text: tenths ? `${whole}.${n / 10}` : `${whole}.${String(n).padStart(2, "0")}`,
			}
		}
		const a = make(step === 1 ? turn % 2 === 0 : r.coin())
		const b = r.until(
			() => make(step === 1 ? turn % 2 === 0 : r.coin()),
			(b) => b.text !== a.text && (step === 1 || Math.abs(a.v.n / a.v.d - b.v.n / b.v.d) < 0.4),
		)
		return choice(`${a.text} ___ ${b.text}`, ["<", "=", ">"], "<=>"[cmp(a.v, b.v) + 1]!)
	}),
	skill("g4-metric", "Change metric units", "4.MD.A.1", "g4-m11-l01", converting(METRIC)),
	skill(
		"g4-customary",
		"Change pounds, feet, hours and minutes",
		"4.MD.A.1",
		"g4-m11-l02",
		converting(CUSTOMARY),
	),
	skill(
		"g4-area-perimeter",
		"Area and perimeter of rectangles",
		"4.MD.A.3",
		"g4-m11-l05",
		(r, step, turn) => {
			const [a, b] = r.until(
				() =>
					[r.int(by(step, 3, 5, 11), by(step, 10, 20, 40)), r.int(2, by(step, 9, 9, 12))] as const,
				([a, b]) => a > b,
			)
			const unit = r.pick(["cm", "m", "ft", "in"])
			const name = `A rectangle is ${a} ${unit} long and ${b} ${unit} wide.`
			return [
				num(`${name} What is its area?`, a * b, { unit: `square ${unit}` }),
				num(`${name} What is its perimeter?`, 2 * (a + b), { unit }),
				num(
					`A rectangle has an area of ${a * b} square ${unit}. It is ${b} ${unit} wide. How long is it?`,
					a,
					{ unit },
				),
				num(
					`A rectangle has a perimeter of ${2 * (a + b)} ${unit}. It is ${a} ${unit} long. How wide is it?`,
					b,
					{ unit },
				),
			][turn % by(step, 2, 4, 4)]!
		},
	),
	skill("g4-angles-add", "Angles add up", "4.MD.C.7", "g4-m12-l05", (r, step) => {
		const size = () => by(step, r.int(1, 8) * 10, r.int(3, 17) * 5, r.int(11, 88))
		const all = r.until(
			() => (step === 3 ? [size(), size(), size()] : [size(), size()]),
			(all) => all.reduce((a, b) => a + b) <= 180,
		)
		const said =
			all.length === 2 ? `${all[0]}° and ${all[1]}°` : `${all[0]}°, ${all[1]}° and ${all[2]}°`
		return num(
			`Angles of ${said} are side by side with no gap. How big is the whole angle?`,
			all.reduce((a, b) => a + b),
			{ unit: "°" },
		)
	}),
	skill("g4-unknown-angles", "Find an unknown angle", "4.MD.C.7", "g4-m12-l06", (r, step, turn) => {
		const round = by(step, 5, 5, 1)
		const [whole, name] =
			turn % 2 === 0 ? ([90, "right angle"] as const) : ([180, "straight angle"] as const)
		const a = r.int(Math.ceil(10 / round), Math.floor((whole - 20) / round)) * round
		if (step === 3 && turn % 4 === 3) {
			const b = r.int(5, whole - a - 5)
			return num(
				`A ${name} is split into ${a}°, ${b}° and x. How many degrees is x?`,
				whole - a - b,
				{ unit: "°" },
			)
		}
		return num(`A ${name} is split into ${a}° and x. How many degrees is x?`, whole - a, {
			unit: "°",
		})
	}),
]
