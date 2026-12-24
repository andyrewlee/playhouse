import { by, choice, num, skill, type Dice, type FreshProblem, type Step } from "./kit"
import { inWords } from "./number"

/** Two parts of 20 or less. */
const parts = (r: Dice, step: Step): readonly [number, number] => {
	const [least, most] = by(step, [4, 10], [6, 20], [11, 20])
	const all = r.int(least, most)
	const a = r.int(Math.max(1, all - 10), Math.min(all - 1, 10))
	return [a, all - a]
}
const signs = ["<", "=", ">"]
export const clock = (hour: number, minute: number): FreshProblem => ({
	ask: "What time is it?",
	answer: `${hour}:${String(minute).padStart(2, "0")}`,
	takes: { as: "time", hour, minute },
	show: { kind: "clock", hour, minute },
})

export const GRADE1 = [
	skill(
		"g1-count-on",
		"Count on and count back",
		["1.OA.C.5", "1.OA.C.6"],
		"g1-m01-l01",
		(r, step, turn) => {
			const by_ = r.int(1, by(step, 2, 3, 3))
			const a = r.int(by(step, 3, 4, 9), by(step, 9, 17, 17))
			return turn % 2 === 0
				? num(`${a} + ${by_} = ___`, a + by_)
				: num(`${a} − ${by_} = ___`, a - by_)
		},
	),
	skill("g1-make-ten", "Make a ten to add", "1.OA.C.6", "g1-m01-l02", (r, step, turn) => {
		if (step === 1 || (step === 2 && turn % 4 === 0)) {
			const a = r.int(1, 9)
			return turn % 2 === 0 || step === 2
				? num(`${a} + ___ = 10`, 10 - a)
				: num(`10 = ${a} + ___`, 10 - a)
		}
		const a = r.int(6, 9)
		const b = r.int(11 - a, 9)
		return step === 3 && turn % 2 === 0
			? num(`${a} + ${b} = 10 + ___`, a + b - 10)
			: num(`${a} + ${b} = ___`, a + b)
	}),
	skill("g1-turn-around", "Turn an addition around", "1.OA.B.3", "g1-m01-l03", (r, step, turn) => {
		const [a, b] = r.until(
			() => parts(r, step),
			([a, b]) => a !== b,
		)
		if (step === 3 && turn % 2 === 0) {
			const x = r.int(1, 9)
			const c = r.int(2, 9)
			return num(`${x} + ${c} + ${10 - x} = ___`, 10 + c)
		}
		return num(`${a} + ${b} = ${a + b}, so ${b} + ${a} = ___`, a + b)
	}),
	skill(
		"g1-think-addition",
		"Subtract by thinking of addition",
		["1.OA.B.4", "1.OA.C.6"],
		"g1-m01-l04",
		(r, step, turn) => {
			const [a, b] = parts(r, step)
			return turn % 3 === 2
				? num(`${a} + ${b} = ${a + b}, so ${a + b} − ${a} = ___`, b)
				: num(`${a + b} − ${a} = ___`, b)
		},
	),
	skill(
		"g1-add-take-stories",
		"Add to and take from stories",
		"1.OA.A.1",
		"g1-m01-l05",
		(r, step, turn) => {
			const [a, b] = r.until(
				() => parts(r, step),
				([a, b]) => a > 1 && b > 1,
			)
			const all = a + b
			const forms = [
				() => num(`${r.name()} has ${a} shells and finds ${b} more. How many shells is that?`, all),
				() => num(`${all} ducks are on a pond. ${b} fly away. How many ducks are left?`, a),
				() =>
					num(`${a} children are playing. Some more come. Now there are ${all}. How many came?`, b),
				() =>
					num(
						`${all} apples are in a bowl. Some are eaten. Now there are ${a}. How many were eaten?`,
						b,
					),
				() =>
					num(
						`Some books are on a shelf. ${b} more are put there. Now there are ${all}. How many were there at first?`,
						a,
					),
			]
			return forms[turn % by(step, 2, 4, 5)]!()
		},
	),
	skill(
		"g1-compare-stories",
		"Put together, take apart and compare",
		"1.OA.A.1",
		"g1-m01-l06",
		(r, step, turn) => {
			const [a, b] = r.until(
				() => parts(r, step),
				([a, b]) => a > 1 && b > 1,
			)
			const [x, y] = r.names()
			const all = a + b
			const forms = [
				num(
					`${a} red flowers and ${b} yellow flowers are in a vase. How many flowers are there?`,
					all,
				),
				num(
					`${all} socks are in a basket. ${a} are white and the rest are black. How many are black?`,
					b,
				),
				num(`${x} has ${all} marbles. ${y} has ${a}. How many more marbles does ${x} have?`, b),
				num(
					`${x} has ${a} crayons. ${y} has ${b} more than ${x}. How many crayons does ${y} have?`,
					all,
				),
			]
			return forms[turn % by(step, 2, 4, 4)]!
		},
	),
	skill(
		"g1-three-numbers",
		"Add three numbers",
		"1.OA.A.2",
		["g1-m02-l01", "g1-m02-l02"],
		(r, step, turn) => {
			const max = by(step, 4, 8, 9)
			const [a, b, c] = r.until(
				() => [r.int(1, max), r.int(1, max), r.int(1, max)] as const,
				([a, b, c]) => {
					const s = a + b + c
					return s <= by(step, 10, 15, 20) && s >= by(step, 4, 8, 14)
				},
			)
			if (turn % 3 === 2 && Math.min(a, b, c) > 1)
				return num(
					`There are ${a} cats, ${b} dogs and ${c} rabbits. How many pets are there?`,
					a + b + c,
				)
			return num(`${a} + ${b} + ${c} = ___`, a + b + c)
		},
	),
	skill(
		"g1-true-false",
		"True or false?",
		"1.OA.D.7",
		["g1-m02-l03", "g1-m02-l04"],
		(r, step, turn) => {
			const [a, b] = parts(r, step === 3 ? 2 : step)
			const all = a + b
			const off = turn % 2 === 0 ? 0 : r.pick([1, -1, 2])
			const c = r.int(1, all - 1)
			const forms = [
				`${a} + ${b} = ${all + off}`,
				`${all + off} = ${a} + ${b}`,
				`${a} + ${b} = ${c} + ${all - c + off}`,
				`${all} − ${b} = ${a + off}`,
			]
			// harder leaves out the first kind, which has the answer where a child looks for it
			const kind = turn >> 1
			const ask = step === 3 ? forms[1 + (kind % 3)]! : forms[kind % by(step, 2, 4, 0)]!
			return choice(`True or false? ${ask}`, ["true", "false"], off === 0 ? "true" : "false")
		},
	),
	skill(
		"g1-missing-add",
		"Find the missing number in addition",
		"1.OA.D.8",
		"g1-m02-l05",
		(r, step, turn) => {
			const [a, b] = parts(r, step)
			const all = a + b
			return [
				num(`${a} + ___ = ${all}`, b),
				num(`___ + ${b} = ${all}`, a),
				num(`${all} = ${a} + ___`, b),
				num(`${all} = ___ + ${b}`, a),
			][turn % by(step, 1, 3, 4)]!
		},
	),
	skill(
		"g1-missing-subtract",
		"Find the missing number in subtraction",
		"1.OA.D.8",
		"g1-m02-l06",
		(r, step, turn) => {
			const [a, b] = parts(r, step)
			const all = a + b
			return [
				num(`${all} − ___ = ${a}`, b),
				num(`${all} − ${a} = ___`, b),
				num(`___ − ${a} = ${b}`, all),
				num(`${b} = ___ − ${a}`, all),
			][turn % by(step, 2, 3, 4)]!
		},
	),
	skill(
		"g1-count-120",
		"Count to 120 from any number",
		"1.NBT.A.1",
		"g1-m03-l01",
		(r, step, turn) => {
			const n = by(step, r.int(11, 48), r.int(29, 98), r.int(88, 116))
			if (turn % 2 === 0) return num(`${n}, ${n + 1}, ${n + 2}, ___`, n + 3)
			return num(`${n}, ${n + 1}, ___, ${n + 3}`, n + 2)
		},
	),
	skill("g1-tens-ones", "Tens and ones", "1.NBT.B.2.a", ["g1-m03-l04"], (r, step, turn) => {
		const [t, o] = [r.int(1, by(step, 5, 9, 9)), r.int(step === 1 ? 1 : 0, 9)]
		const n = t * 10 + o
		const say = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`
		const show = { kind: "base-ten", tens: t, ones: o } as const
		return [
			num("What number do the blocks show?", n, { show }),
			num(`${say(t, "ten")} and ${say(o, "one")} is ___`, n),
			num(`${n} is ___ tens and ${say(o, "one")}`, t),
			num(`${say(o, "one")} and ${say(t, "ten")} is ___`, n),
		][turn % by(step, 2, 3, 4)]!
	}),
	skill(
		"g1-teens",
		"Teen numbers are a ten and some ones",
		"1.NBT.B.2.b",
		"g1-m03-l03",
		(r, step, turn) => {
			const o = r.int(1, 9)
			const show = { kind: "base-ten", tens: 1, ones: o } as const
			return [
				num(`10 and ${o} more is ___`, 10 + o),
				num("What number do the blocks show?", 10 + o, { show }),
				num(`${10 + o} is 1 ten and how many ones?`, o),
				num(`${10 + o} = 10 + ___`, o),
				num(`${10 + o} − 10 = ___`, o),
			][turn % by(step, 2, 4, 5)]!
		},
	),
	skill("g1-number-names", "Write numbers to 120", "1.NBT.A.1", "g1-m03-l05", (r, step) => {
		const n = by(step, r.int(11, 40), r.int(21, 120), r.int(90, 120))
		return num(
			`Write this number with digits: ${n >= 100 ? `one hundred${n > 100 ? ` ${inWords(n - 100)}` : ""}` : inWords(n)}.`,
			n,
		)
	}),
	skill("g1-compare", "Compare two-digit numbers", "1.NBT.B.3", "g1-m03-l06", (r, step, turn) => {
		const a = r.int(11, 99)
		const flipped = (a % 10) * 10 + Math.floor(a / 10)
		const b =
			turn % 5 === 4
				? a
				: r.until(
						() =>
							step === 3 ? r.pick([flipped, Math.floor(a / 10) * 10 + r.int(0, 9)]) : r.int(11, 99),
						(b) =>
							b > 9 &&
							(step > 1 || Math.floor(b / 10) !== Math.floor(a / 10)) &&
							(step < 3 || a % 11 === 0 || b !== a),
					)
		return choice(`${a} ___ ${b}`, signs, a < b ? "<" : a > b ? ">" : "=")
	}),
	skill("g1-ten-more", "10 more and 10 less", "1.NBT.C.5", "g1-m04-l01", (r, step, turn) => {
		const up = turn % 2 === 0
		const n = by(
			step,
			() => r.int(up ? 1 : 2, up ? 8 : 9) * 10,
			() => (up ? r.int(11, 89) : r.int(21, 99)),
			() => (up ? r.int(11, 89) : r.int(21, 99)),
		)()
		if (step === 3 && turn % 4 >= 2)
			return num(`___ is 10 ${up ? "more" : "less"} than ${n}`, up ? n + 10 : n - 10)
		if (step === 3) return num(`10 ${up ? "more" : "less"} than ___ is ${up ? n + 10 : n - 10}`, n)
		return num(`10 ${up ? "more" : "less"} than ${n} is ___`, up ? n + 10 : n - 10)
	}),
	skill("g1-add-tens", "Add tens", "1.NBT.C.4", "g1-m04-l02", (r, step, turn) => {
		const b = r.int(1, by(step, 4, 7, 8)) * 10
		const a =
			step === 1 || (step === 2 && turn % 2 === 0) ? r.int(1, 9 - b / 10) * 10 : r.int(11, 99 - b)
		if (step === 3 && turn % 2 === 0) return num(`${a} + ___ = ${a + b}`, b)
		return r.coin() ? num(`${a} + ${b} = ___`, a + b) : num(`${b} + ${a} = ___`, a + b)
	}),
	skill(
		"g1-subtract-tens",
		"Subtract tens from tens",
		"1.NBT.C.6",
		"g1-m04-l03",
		(r, step, turn) => {
			const a = r.int(by(step, 2, 2, 5), by(step, 6, 9, 9)) * 10
			const b = r.int(1, a / 10) * 10
			return step === 3 && turn % 2 === 0
				? num(`${a} − ___ = ${a - b}`, b)
				: num(`${a} − ${b} = ___`, a - b)
		},
	),
	skill(
		"g1-add-ones",
		"Add ones to a two-digit number",
		"1.NBT.C.4",
		"g1-m04-l04",
		(r, step, turn) => {
			const o = r.int(0, 8)
			const [t, b] = [r.int(1, by(step, 4, 9, 9)) * 10, r.int(1, 9 - o)]
			if (step === 3 && turn % 2 === 0) return num(`${t + o} + ___ = ${t + o + b}`, b)
			return step > 1 && turn % 3 === 2
				? num(`${b} + ${t + o} = ___`, t + o + b)
				: num(`${t + o} + ${b} = ___`, t + o + b)
		},
	),
	skill("g1-new-ten", "Make a new ten when you add", "1.NBT.C.4", "g1-m04-l05", (r, step, turn) => {
		const o = r.int(by(step, 7, 2, 2), 9)
		const [t, b] = [r.int(1, by(step, 4, 8, 8)) * 10, r.int(10 - o, 9)]
		if (step === 3 && turn % 2 === 0) return num(`${t + o} + ___ = ${t + o + b}`, b)
		return step > 1 && turn % 3 === 2
			? num(`${b} + ${t + o} = ___`, t + o + b)
			: num(`${t + o} + ${b} = ___`, t + o + b)
	}),
	skill("g1-hours", "Tell time to the hour", "1.MD.B.3", "g1-m05-l04", (r) =>
		clock(r.int(1, 12), 0),
	),
	skill("g1-half-hours", "Tell time to the half hour", "1.MD.B.3", "g1-m05-l05", (r, step, turn) =>
		clock(r.int(1, 12), step === 3 || turn % 2 === 0 ? 30 : 0),
	),
]
