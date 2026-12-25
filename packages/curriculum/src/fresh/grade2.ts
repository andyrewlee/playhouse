import { clock } from "./grade1"
import { addends, takeaway } from "./grade3"
import { by, choice, num, skill, story, type Dice, type FreshProblem, type Step } from "./kit"
import { inWords } from "./number"

/** Two numbers under 10 whose sum fits the step. */
const fact = (r: Dice, step: Step): readonly [number, number] =>
	r.until(
		() => [r.int(2, 9), r.int(2, 9)] as const,
		([a, b]) => by(step, a + b <= 11, true, a + b >= 11),
	)

/** Two numbers for a story within 100. */
const pair = (r: Dice, step: Step): readonly [number, number] => {
	const [low, high] = by(step, [3, 10], [6, 45], [18, 64])
	return r.until(
		() => [r.int(low, high), r.int(low, high)] as const,
		([a, b]) => a + b <= 100 && a !== b,
	)
}
const signs = ["<", "=", ">"]
/** Adding or taking away, with the unknown at the end or, when harder, in the middle. */
const either = (a: number, b: number, minus: boolean, middle: boolean): FreshProblem => {
	if (minus) return middle ? num(`${a} − ___ = ${a - b}`, b) : num(`${a} − ${b} = ___`, a - b)
	return middle ? num(`${a} + ___ = ${a + b}`, b) : num(`${a} + ${b} = ___`, a + b)
}

const COINS = { quarter: 25, dime: 10, nickel: 5, penny: 1 } as const
type Coin = keyof typeof COINS
const coinWords = (n: number, coin: Coin): string =>
	`${n} ${n === 1 ? coin : coin === "penny" ? "pennies" : `${coin}s`}`
const and = (all: readonly string[]): string =>
	all.length < 2 ? all.join() : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`

export const GRADE2 = [
	skill("g2-add-facts", "Addition facts", "2.OA.B.2", "g2-m01-l01", (r, step, turn) => {
		const [a, b] = fact(r, step)
		if (turn % 3 === 0) {
			const d = r.int(by(step, 1, 2, 6), by(step, 6, 9, 9))
			return num(`${d} + ${d} = ___`, d + d)
		}
		return num(`${a} + ${b} = ___`, a + b)
	}),
	skill("g2-subtract-facts", "Subtraction facts", "2.OA.B.2", "g2-m01-l02", (r, step) => {
		const [a, b] = fact(r, step)
		return num(`${a + b} − ${a} = ___`, b)
	}),
	skill(
		"g2-facts",
		"Adding and subtracting within 20",
		"2.OA.B.2",
		"g2-m01-l03",
		(r, step, turn) => {
			const [a, b] = fact(r, step)
			return turn % 2 === 0 ? num(`${a} + ${b} = ___`, a + b) : num(`${a + b} − ${a} = ___`, b)
		},
	),
	skill(
		"g2-stories",
		"Stories with the unknown anywhere",
		"2.OA.A.1",
		"g2-m01-l04",
		(r, step, turn) => {
			const [a, b] = pair(r, step)
			const all = a + b
			return story(
				r,
				turn,
				[
					() =>
						num(
							`${a} people are in line. ${b} more join the line. How many people are in line now?`,
							all,
						),
					() =>
						num(
							`${all} children are at a party. ${b} go home. How many children are still there?`,
							a,
						),
					() =>
						num(
							`A jar has ${all} beads. ${a} are green and the rest are yellow. How many are yellow?`,
							b,
						),
					() =>
						num(
							`${r.name()} has ${a} stickers and gets some more. Now there are ${all}. How many more was that?`,
							b,
						),
					() =>
						num(
							`Some birds are in a tree. ${b} fly away. Now there are ${a}. How many were there at first?`,
							all,
						),
				].slice(0, by(step, 3, 5, 5)),
			)
		},
	),
	skill(
		"g2-compare-stories",
		"How many more, how many fewer",
		"2.OA.A.1",
		"g2-m01-l05",
		(r, step, turn) => {
			const [a, b] = pair(r, step)
			const [x, y] = r.names()
			return story(
				r,
				turn,
				[
					() =>
						num(
							`${x} has ${a + b} marbles. ${y} has ${a} marbles. How many more marbles does ${x} have?`,
							b,
						),
					() =>
						num(
							`${x} has ${a} shells. ${y} has ${a + b} shells. How many fewer shells does ${x} have?`,
							b,
						),
					() =>
						num(
							`${x} has ${a} stickers. ${y} has ${b} more stickers than ${x}. How many stickers does ${y} have?`,
							a + b,
						),
					() =>
						num(
							`${x} has ${a + b} cards. ${y} has ${b} fewer cards than ${x}. How many cards does ${y} have?`,
							a,
						),
					() =>
						num(
							`${x} has ${a + b} books. That is ${b} more than ${y} has. How many books does ${y} have?`,
							a,
						),
				].slice(0, by(step, 2, 4, 5)),
			)
		},
	),
	skill("g2-two-step-stories", "Two-step stories", "2.OA.A.1", "g2-m01-l06", (r, step, turn) => {
		const [low, high] = by(step, [2, 9], [4, 20], [11, 32])
		const [a, b, c] = [r.int(low, high), r.int(low, high), r.int(low, high)]
		return story(r, turn, [
			() =>
				num(
					`${a} cars are in a lot. ${b} more park there, and then ${c} more. How many cars are there now?`,
					a + b + c,
				),
			(r) =>
				num(
					`${r.name()} has ${a + b + c} crayons and gives away ${a}, then ${b} more. How many crayons are left?`,
					c,
				),
			() =>
				num(
					`${a + b} cookies are on a plate. ${b} are eaten. Then ${c} more are put on the plate. How many cookies are there now?`,
					a + c,
				),
			() =>
				num(
					`A bus has ${a} people on it. ${b} get on and ${Math.min(c, a + b - 1)} get off. How many people are on the bus now?`,
					a + b - Math.min(c, a + b - 1),
				),
		])
	}),
	skill("g2-odd-even", "Odd or even?", "2.OA.C.3", ["g2-m02-l01", "g2-m02-l02"], (r, step) => {
		// the standard stops at 20
		const n = r.int(by(step, 1, 2, 6), by(step, 12, 20, 20))
		return choice(`Is ${n} odd or even?`, ["odd", "even"], n % 2 === 0 ? "even" : "odd")
	}),
	skill(
		"g2-arrays",
		"Add the rows of an array",
		"2.OA.C.4",
		["g2-m02-l04", "g2-m02-l05", "g2-m02-l06"],
		(r, step, turn) => {
			const [a, b] = [r.int(2, by(step, 3, 5, 5)), r.int(by(step, 1, 2, 3), by(step, 5, 5, 5))]
			const show = { kind: "array", rows: a, columns: b } as const
			return [
				num("How many squares are there in all?", a * b, { show }),
				num(`${Array(a).fill(b).join(" + ")} = ___`, a * b),
				num(
					`A tray has ${a} rows of ${b} ${b === 1 ? "muffin" : "muffins"}. How many muffins are there?`,
					a * b,
				),
			][turn % 3]!
		},
	),
	skill(
		"g2-place-value",
		"Hundreds, tens and ones",
		"2.NBT.A.1.a",
		"g2-m03-l01",
		(r, step, turn) => {
			const [h, t, o] = [
				r.int(1, by(step, 4, 9, 9)),
				r.int(step === 1 || turn % 2 === 0 ? 1 : 0, 9),
				r.int(step === 1 || turn % 2 === 1 ? 1 : 0, 9),
			]
			const n = h * 100 + t * 10 + o
			const say = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`
			const show = { kind: "base-ten", hundreds: h, tens: t, ones: o } as const
			if (step === 3 && turn % 4 === 3)
				return num(
					`Write the number: ${say(o, "one")}, ${say(h, "hundred")} and ${say(t, "ten")}.`,
					n,
				)
			if (step === 3 && turn % 4 === 1 && new Set([h, t, o]).size === 3 && t > 0)
				return num(`What is the ${t} worth in ${n}?`, t * 10)
			return turn % 2 === 0
				? num("What number do the blocks show?", n, { show })
				: num(`Write the number: ${say(h, "hundred")}, ${say(t, "ten")} and ${say(o, "one")}.`, n)
		},
	),
	skill("g2-skip-count", "Skip-count to 1,000", "2.NBT.A.2", "g2-m03-l03", (r, step, turn) => {
		const by_ = by(step, [10, 100], [5, 10, 100], [5, 10, 100])[turn % by(step, 2, 3, 3)]!
		// harder goes past a hundred, the place children slip
		const n =
			step === 3 && by_ < 100
				? r.int(1, 8) * 100 + 100 - by_ * r.int(1, 3)
				: r.int(1, Math.floor((by(step, 400, 990, 990) - 3 * by_) / by_)) * by_
		const write = (k: number) => (k === 1000 ? "1,000" : `${k}`)
		return num(`${n}, ${n + by_}, ${write(n + 2 * by_)}, ___`, n + 3 * by_)
	}),
	skill(
		"g2-number-names",
		"Read and write numbers to 1,000",
		"2.NBT.A.3",
		"g2-m03-l04",
		(r, step, turn) => {
			const n = r.int(101, by(step, 399, 999, 999))
			const m =
				step === 3 || turn % 3 === 0
					? turn % 2 === 0
						? n - (Math.floor(n / 10) % 10) * 10
						: n - (n % 10)
					: n
			return num(`Write this number with digits: ${inWords(m)}.`, m)
		},
	),
	skill("g2-expanded", "Expanded form", "2.NBT.A.3", "g2-m03-l05", (r, step, turn) => {
		const [h, t, o] = [
			r.int(1, 9) * 100,
			r.int(step > 1 && turn % 3 === 0 ? 0 : 1, 9) * 10,
			r.int(step > 1 && turn % 3 === 1 ? 0 : 1, 9),
		]
		const all = [h, t, o].filter((p) => p > 0)
		const n = h + t + o
		if (turn % 2 === 0) return num(`${(step === 3 ? r.shuffle(all) : all).join(" + ")} = ___`, n)
		const gap = step === 1 ? all.length - 1 : r.int(0, all.length - 1)
		return num(`${n} = ${all.map((p, i) => (i === gap ? "___" : p)).join(" + ")}`, all[gap]!)
	}),
	skill("g2-compare", "Compare three-digit numbers", "2.NBT.A.4", "g2-m03-l06", (r, step, turn) => {
		const a = r.int(102, 998)
		const [h, t, o] = [Math.floor(a / 100), Math.floor(a / 10) % 10, a % 10]
		const b =
			turn % 5 === 4
				? a
				: r.until(
						() =>
							by(
								step,
								() => r.int(1, 9) * 100 + r.int(0, 99),
								() => r.int(102, 998),
								() =>
									r.pick([
										h * 100 + o * 10 + t,
										h * 100 + r.int(0, 99),
										h * 100 + t * 10 + r.int(0, 9),
									]),
							)(),
						(b) => b !== a && (step > 1 || Math.floor(b / 100) !== h),
					)
		return choice(`${a} ___ ${b}`, signs, a < b ? "<" : a > b ? ">" : "=")
	}),
	skill("g2-add-no-regroup", "Add tens and ones", "2.NBT.B.5", "g2-m04-l01", (r, step, turn) => {
		const [a, b] = addends(r, 11, by(step, 44, 88, 88), 99, 0, 0)
		return either(a, b, false, step === 3 && turn % 2 === 0)
	}),
	skill(
		"g2-add-regroup",
		"Make a new ten when you add",
		"2.NBT.B.5",
		"g2-m04-l02",
		(r, step, turn) => {
			const [a, b] = addends(r, step === 1 ? 6 : 13, by(step, 39, 85, 85), 100, 1, 2)
			return either(a, b, false, step === 3 && turn % 2 === 0)
		},
	),
	skill(
		"g2-subtract-no-regroup",
		"Subtract tens and ones",
		"2.NBT.B.5",
		"g2-m04-l03",
		(r, step, turn) => {
			const [a, b] = takeaway(r, 22, by(step, 59, 99, 99), 0, 0)
			return either(a, b, true, step === 3 && turn % 2 === 0)
		},
	),
	skill(
		"g2-subtract-regroup",
		"Break a ten when you subtract",
		"2.NBT.B.5",
		"g2-m04-l04",
		(r, step, turn) => {
			const [a, b] = takeaway(r, 26, by(step, 60, 100, 100), 1, 2)
			return either(a, b, true, step === 3 && turn % 2 === 0)
		},
	),
	skill(
		"g2-three-addends",
		"Add three or four numbers",
		"2.NBT.B.6",
		["g2-m04-l06", "g2-m04-l07"],
		(r, step, turn) => {
			// one lesson adds three numbers, the next adds four
			const count = step === 3 || (step === 2 && turn % 2 === 1) ? 4 : 3
			const all = Array.from({ length: count }, () =>
				step === 1
					? r.int(1, 4) * 10 + (r.coin() ? 0 : r.int(1, 3))
					: r.int(11, by(step, 0, 49, 48)),
			)
			return num(
				`${all.join(" + ")} = ___`,
				all.reduce((a, b) => a + b),
			)
		},
	),
	skill(
		"g2-ten-hundred",
		"Add or subtract 10 or 100 in your head",
		"2.NBT.B.8",
		"g2-m05-l01",
		(r, step, turn) => {
			const by_ = turn % 2 === 0 ? 10 : 100
			const minus = turn % 4 >= 2
			const n =
				step === 1
					? r.int(11, 89) * 10
					: r.until(
							() => r.int(110, 890),
							(n) =>
								step < 3 ||
								(minus ? Math.floor(n / 10) % 10 === 0 : Math.floor(n / 10) % 10 === 9) ||
								by_ === 100,
						)
			const m = minus && n <= by_ ? n + by_ : n
			return either(m, by_, minus, step === 3 && turn % 3 === 0)
		},
	),
	skill(
		"g2-add-hundreds",
		"Add hundreds, tens and ones",
		"2.NBT.B.7",
		"g2-m05-l02",
		(r, step, turn) => {
			if (step === 1) {
				const u = turn % 2 === 0 ? 100 : 10
				const a = r.int(1, 8)
				return either(a * u, r.int(1, 9 - a) * u, false, false)
			}
			const [a, b] = addends(r, 101, 888, 999, 0, 0)
			return either(a, b, false, step === 3 && turn % 2 === 0)
		},
	),
	skill("g2-add-1000", "Add three-digit numbers", "2.NBT.B.7", "g2-m05-l03", (r, step) => {
		const [a, b] = addends(
			r,
			101,
			by(step, 499, 799, 899),
			1000,
			by(step, 1, 1, 2),
			by(step, 1, 2, 3),
		)
		return num(`${a} + ${b} = ___`, a + b)
	}),
	skill(
		"g2-subtract-1000",
		"Subtract three-digit numbers",
		"2.NBT.B.7",
		"g2-m05-l04",
		(r, step) => {
			const [a, b] = takeaway(r, 210, by(step, 700, 999, 999), by(step, 1, 1, 2), by(step, 1, 2, 2))
			return num(`${a} − ${b} = ___`, a - b)
		},
	),
	skill("g2-length-stories", "Length stories", "2.MD.B.5", "g2-m06-l06", (r, step, turn) => {
		const [a, b] = pair(r, step)
		const unit = r.pick(["inches", "centimeters", "feet"])
		return story(
			r,
			turn,
			[
				() =>
					num(
						`A ribbon is ${a + b} ${unit} long. Another is ${a} ${unit} long. How much longer is the first one?`,
						b,
						{ unit },
					),
				() =>
					num(
						`A string is ${a + b} ${unit} long. ${b} ${unit} are cut off. How long is the string now?`,
						a,
						{ unit },
					),
				() =>
					num(
						`A toy track is ${a} ${unit} long. ${b} more ${unit} of track are added. How long is the track now?`,
						a + b,
						{ unit },
					),
				() =>
					num(
						`A paper chain was ${a} ${unit} long. Some more was added. Now it is ${a + b} ${unit} long. How much was added?`,
						b,
						{ unit },
					),
			].slice(0, by(step, 3, 4, 4)),
		)
	}),
	skill("g2-tell-time", "Tell time to five minutes", "2.MD.C.7", "g2-m07-l01", (r, step) =>
		clock(
			r.int(1, 12),
			5 * by(step, r.pick([0, 3, 6, 9]), r.int(0, 11), r.pick([1, 2, 4, 5, 7, 8, 10, 11])),
		),
	),
	skill("g2-coins", "Count coins", "2.MD.C.8", "g2-m07-l03", (r, step) => {
		const kinds: readonly Coin[] = by<readonly Coin[]>(
			step,
			["dime", "nickel", "penny"],
			["quarter", "dime", "nickel", "penny"],
			["quarter", "dime", "nickel", "penny"],
		)
		const used = r.until(
			() =>
				kinds
					.map(
						(k) =>
							[k, r.int(0, by(step, 4, k === "quarter" ? 2 : 4, k === "quarter" ? 3 : 5))] as const,
					)
					.filter(([, n]) => n > 0),
			(all) =>
				(step === 1
					? all.length === 1 || all.length === 2
					: step === 2
						? all.length === 2 || all.length === 3
						: all.length >= 3) &&
				all.reduce((s, [, n]) => s + n, 0) > 1 &&
				all.reduce((s, [k, n]) => s + n * COINS[k], 0) <= 100,
		)
		const all = used.reduce((s, [k, n]) => s + n * COINS[k], 0)
		return num(`${and(used.map(([k, n]) => coinWords(n, k)))} make ___ cents`, all)
	}),
	skill("g2-money-stories", "Money stories", "2.MD.C.8", "g2-m07-l04", (r, step, turn) => {
		const tidy = (n: number) => (step === 3 ? n : n * 5)
		const [a, b] =
			step === 3
				? [r.int(12, 55), r.int(11, 44)]
				: [tidy(r.int(1, by(step, 6, 10, 0))), tidy(r.int(1, by(step, 6, 9, 0)))]
		return story(r, turn, [
			() =>
				num(
					`A banana costs ${a}¢ and an orange costs ${b}¢. How many cents is that for both?`,
					a + b,
				),
			(r) => num(`${r.name()} has ${a + b}¢ and spends ${a}¢. How many cents are left?`, b),
			() =>
				num(
					`A bookmark costs ${100 - a}¢. You pay with a $1 bill. How many cents do you get back?`,
					a,
				),
			(r) =>
				num(`${r.name()} has ${a}¢. A pencil costs ${a + b}¢. How many more cents are needed?`, b),
		])
	}),
]
