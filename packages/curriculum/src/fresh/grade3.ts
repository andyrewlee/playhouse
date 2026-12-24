import { by, choice, num, skill, story, type Dice, type FreshProblem, type Step } from "./kit"
import { commas, q } from "./number"
import { groupStory, shareStory, timesStory } from "./stories"

/** Two factors a child in this step knows or is learning. */
const factors = (r: Dice, step: Step): [number, number] => {
	const pair: [number, number] = by<() => [number, number]>(
		step,
		() => [r.pick([2, 3, 5, 10]), r.int(2, 6)],
		() => [r.int(2, 6), r.int(2, 9)],
		() => [r.int(6, 9), r.int(4, 9)],
	)()
	return r.coin() ? pair : [pair[1], pair[0]]
}
/** A fact with one factor from the lesson's tables. */
const tableFact =
	(tables: (step: Step) => readonly number[], others: (step: Step) => readonly [number, number]) =>
	(r: Dice, step: Step, turn: number): FreshProblem => {
		const a = r.pick(tables(step))
		const b = r.int(...others(step))
		if (turn % 3 === 2 && a > 0 && b > 0) return num(`${a * b} ÷ ${a} = ___`, b)
		return r.coin() ? num(`${a} × ${b} = ___`, a * b) : num(`${b} × ${a} = ___`, a * b)
	}

/** The denominators Grade 3 works with. */
const PARTS = [2, 3, 4, 6, 8]

const clockTime = (minutes: number): string =>
	`${((Math.floor(minutes / 60) + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")}`
const timeAnswer = (ask: string, minutes: number): FreshProblem => ({
	ask,
	answer: clockTime(minutes),
	takes: { as: "time", hour: ((Math.floor(minutes / 60) + 11) % 12) + 1, minute: minutes % 60 },
})
/** A start between 1:00 and 9:59, and so many minutes, inside one hour or past the next. */
const stretch = (r: Dice, step: Step): [number, number] => {
	const long = by(
		step,
		() => 5 * r.int(2, 8),
		() => r.int(11, 45),
		() => r.int(35, 95),
	)()
	const start = r.until(
		() =>
			60 * r.int(1, 9) +
			by(
				step,
				() => 5 * r.int(0, 9),
				() => r.int(5, 55),
				() => r.int(15, 58),
			)(),
		(s) => (step === 1 ? (s % 60) + long <= 60 : true),
	)
	return [start, long]
}

/** Three-digit numbers to add: how many places make a new ten or hundred goes up with the step. */
const carries = (a: number, b: number): number => {
	let [n, carry] = [0, 0]
	for (let p = 1; p <= Math.max(a, b); p *= 10) {
		carry = (Math.floor(a / p) % 10) + (Math.floor(b / p) % 10) + carry >= 10 ? 1 : 0
		n += carry
	}
	return n
}
export const addends = (
	r: Dice,
	min: number,
	max: number,
	sum: number,
	from: number,
	to: number,
): [number, number] =>
	r.until(
		(): [number, number] => [r.int(min, max), r.int(min, max)],
		([a, b]) => a + b <= sum && carries(a, b) >= from && carries(a, b) <= to,
	)
/** What to take from what, by how many places must be broken apart. */
export const takeaway = (
	r: Dice,
	min: number,
	max: number,
	from: number,
	to: number,
): [number, number] => {
	const [a, b] = addends(r, Math.floor(min / 2), Math.floor((max * 2) / 3), max, from, to)
	return [a + b, b]
}

export const GRADE3 = [
	skill(
		"g3-equal-groups",
		"Equal groups and the times sign",
		"3.OA.A.1",
		"g3-m01-l01",
		(r, step, turn) => {
			const [a, b] = factors(r, step)
			if (turn % 3 === 0) return timesStory(r, r.int(0, 5), a, b)
			if (turn % 3 === 1 && a <= 5) return num(`${Array(a).fill(b).join(" + ")} = ___ × ${b}`, a)
			return num(`${a} groups of ${b} is ___`, a * b)
		},
	),
	skill(
		"g3-arrays",
		"Rows times the number in each row",
		"3.OA.A.1",
		"g3-m01-l02",
		(r, step, turn) => {
			const [a, b] = factors(r, step)
			if (turn % 2 === 0)
				return num("How many squares are there in all?", a * b, {
					show: { kind: "array", rows: a, columns: b },
				})
			return num(`An array has ${a} rows of ${b}. How many is that?`, a * b)
		},
	),
	skill(
		"g3-turn-around",
		"Turn a multiplication around",
		"3.OA.B.5",
		"g3-m01-l04",
		(r, step, turn) => {
			const [a, b] = r.until(
				() => factors(r, step),
				([a, b]) => a !== b,
			)
			if (turn % 2 === 0) return num(`${a} × ${b} = ${b} × ___`, a)
			return num(`${a} × ${b} = ${a * b}, so ${b} × ${a} = ___`, a * b)
		},
	),
	skill("g3-three-factors", "Multiply three numbers", "3.OA.B.5", "g3-m01-l05", (r, step) => {
		const max = by(step, 5, 7, 9)
		const [a, b, c] = r.until(
			() => [r.int(2, max), r.int(2, max), r.int(2, max)] as const,
			([a, b, c]) => {
				const all = a * b * c
				// two of them make 10 or less, so the last step is a fact the child knows
				const easy = a * b <= 10 || b * c <= 10 || a * c <= 10
				return easy && all <= by(step, 40, 60, 100) && all >= by(step, 8, 18, 48)
			},
		)
		return num(`${a} × ${b} × ${c} = ___`, a * b * c)
	}),
	skill(
		"g3-break-apart",
		"Break a fact apart to multiply",
		"3.OA.B.5",
		"g3-m01-l06",
		(r, step, turn) => {
			const a = by(step, r.int(2, 5), r.int(3, 7), r.int(6, 9))
			const b = r.int(6, 9)
			if (turn % 2 === 0) return num(`${a} × ${b} = ${a} × 5 + ${a} × ___`, b - 5)
			return num(`${a} × ${b} = ${a * 5} + ${a * (b - 5)} = ___`, a * b)
		},
	),
	skill("g3-share", "Share into equal groups", "3.OA.A.2", "g3-m02-l01", (r, step, turn) => {
		const [a, b] = factors(r, step)
		if (turn % 2 === 0) return shareStory(r, turn / 2, a, b)
		return num(`${a * b} shared into ${a} equal groups is ___ in each group`, b)
	}),
	skill("g3-how-many-groups", "Find how many groups", "3.OA.A.2", "g3-m02-l02", (r, step, turn) => {
		const [a, b] = factors(r, step)
		if (turn % 2 === 0) return groupStory(r, turn / 2, a, b)
		return num(`${a * b} in groups of ${b} makes ___ groups`, a)
	}),
	skill(
		"g3-missing-factor",
		"Divide by finding the missing factor",
		"3.OA.B.6",
		"g3-m02-l04",
		(r, step, turn) => {
			const [a, b] = factors(r, step)
			return turn % 2 === 0 ? num(`${a} × ___ = ${a * b}`, b) : num(`${a * b} ÷ ${a} = ___`, b)
		},
	),
	skill(
		"g3-fact-families",
		"Fact families for multiplying and dividing",
		"3.OA.B.6",
		"g3-m02-l05",
		(r, step, turn) => {
			const [a, b] = r.until(
				() => factors(r, step),
				([a, b]) => a !== b,
			)
			const all = a * b
			return [
				num(`${a} × ${b} = ${all}, so ${all} ÷ ${a} = ___`, b),
				num(`${all} ÷ ${a} = ${b}, so ${b} × ${a} = ___`, all),
				num(`${all} ÷ ${a} = ${b}, so ${all} ÷ ${b} = ___`, a),
			][turn % 3]!
		},
	),
	skill(
		"g3-facts-2-5-10",
		"Facts with 0, 1, 2, 5 and 10",
		"3.OA.C.7",
		"g3-m03-l01",
		tableFact(
			(s) => by(s, [1, 2, 10], [0, 1, 2, 5, 10], [2, 5, 10]),
			(s) => by(s, [1, 6], [2, 9], [6, 10]),
		),
	),
	skill(
		"g3-facts-3-4-6-8",
		"Facts with 3, 4, 6 and 8",
		"3.OA.C.7",
		"g3-m03-l02",
		tableFact(
			(s) => by(s, [3, 4], [3, 4, 6, 8], [6, 8]),
			(s) => by(s, [2, 6], [2, 9], [5, 9]),
		),
	),
	skill(
		"g3-facts-7-9",
		"Facts with 7 and 9",
		"3.OA.C.7",
		"g3-m03-l03",
		tableFact(
			() => [7, 9],
			(s) => by(s, [2, 5], [2, 9], [6, 9]),
		),
	),
	skill("g3-unknown", "Find the unknown number", "3.OA.A.4", "g3-m03-l04", (r, step, turn) => {
		const [a, b] = factors(r, step)
		const all = a * b
		const asks = [
			num(`${a} × ___ = ${all}`, b),
			num(`${all} ÷ ___ = ${b}`, a),
			num(`___ × ${b} = ${all}`, a),
			num(`___ ÷ ${a} = ${b}`, all),
			num(`${b} = ___ ÷ ${a}`, all),
			num(`${all} = ${a} × ___`, b),
		]
		return asks[turn % by(step, 3, 4, 6)]!
	}),
	skill(
		"g3-times-tens",
		"Multiply by multiples of 10",
		"3.NBT.A.3",
		"g3-m03-l05",
		(r, step, turn) => {
			const a = by(step, r.int(2, 5), r.int(2, 9), r.int(5, 9))
			const tens = by(step, r.int(1, 5), r.int(2, 9), r.int(4, 9))
			if (step === 3 && turn % 3 === 2) return num(`${a} × ___ = ${a * tens * 10}`, tens * 10)
			return r.coin()
				? num(`${a} × ${tens * 10} = ___`, a * tens * 10)
				: num(`${tens * 10} × ${a} = ___`, a * tens * 10)
		},
	),
	skill(
		"g3-times-stories",
		"Multiply and divide in stories",
		"3.OA.A.3",
		"g3-m03-l06",
		(r, step, turn) => {
			const [a, b] = factors(r, step)
			const kind = Math.floor(turn / 3)
			return [timesStory, shareStory, groupStory][turn % 3]!(r, kind + r.int(0, 1), a, b)
		},
	),
	skill(
		"g3-two-steps-add",
		"Two steps with adding and taking away",
		"3.OA.D.8",
		"g3-m04-l01",
		(r, step, turn) => {
			const [low, high] = by(step, [5, 20], [12, 45], [38, 120])
			const [a, b, c] = [r.int(low, high), r.int(low, high), r.int(low, high)]
			return story(r, turn, [
				(r) =>
					num(
						`${r.name()} has ${a} marbles, finds ${b} more, and then gets ${c} more from a friend. How many marbles is that?`,
						a + b + c,
					),
				() =>
					num(
						`A hall has ${a + b + c} seats. ${a} people sit down, and then ${b} more. How many seats are still empty?`,
						c,
					),
				(r) =>
					num(
						`${r.name()}'s book has ${a + b + c} pages. ${a} pages were read on Monday and ${b} on Tuesday. How many pages are left?`,
						c,
					),
				() =>
					num(
						`A farm stand has ${a + b} apples. It sells ${b} and then gets ${c} more. How many apples does it have now?`,
						a + c,
					),
				(r) =>
					num(
						`${r.name()} saved ${a + b + c} dollars, then spent ${a} dollars on a game and ${b} dollars on a book. How many dollars are left?`,
						c,
					),
			])
		},
	),
	skill(
		"g3-two-steps-all",
		"Two steps with any operation",
		"3.OA.D.8",
		"g3-m04-l02",
		(r, step, turn) => {
			const [a, b] = factors(r, step)
			const all = a * b
			const less = r.int(2, by(step, 5, all - 1, all - 1))
			const more = r.int(2, by(step, 9, 15, 40))
			return story(r, turn, [
				() =>
					num(
						`A shop has ${a} boxes with ${b} donuts in each box. It sells ${less} donuts. How many donuts are left?`,
						all - less,
					),
				() =>
					num(
						`A hall has ${a} rows of ${b} chairs. Then ${more} more chairs are brought in. How many chairs are there now?`,
						all + more,
					),
				() =>
					num(
						`${a} children share ${all} crayons equally. Then each child gets ${more} more crayons. How many crayons does each child have?`,
						b + more,
					),
				(r) =>
					num(
						`${r.name()} earns ${b} dollars a week for ${a} weeks, then spends ${less} dollars. How many dollars are left?`,
						all - less,
					),
				() =>
					num(
						`A shop has ${all + more} muffins. It sells ${more} of them and puts the rest in boxes of ${b}. How many boxes does it fill?`,
						a,
					),
			])
		},
	),
	skill(
		"g3-letter-unknown",
		"Find what a letter stands for",
		"3.OA.D.8",
		"g3-m04-l03",
		(r, step, turn) => {
			const [a, b] = factors(r, step)
			const all = a * b
			const c = r.int(2, by(step, Math.min(9, all - 1), Math.min(20, all - 1), all - 1))
			const forms = [
				num(`${a} × ${b} + ${c} = n. What is n?`, all + c),
				num(`${all + c} − ${a} × ${b} = n. What is n?`, c),
				num(`${a} × ${b} − ${c} = n. What is n?`, all - c),
				num(`${a} × ${b} − k = ${all - c}. What is k?`, c),
				num(`${a} × ${b} + k = ${all + c}. What is k?`, c),
			]
			return forms[(turn % by(step, 1, 3, 5)) + by(step, 2 * (turn % 2), 0, 0)]!
		},
	),
	skill("g3-round-ten", "Round to the nearest ten", "3.NBT.A.1", "g3-m05-l01", (r, step) => {
		const n = r.until(
			() => by(step, r.int(11, 99), r.int(101, 899), r.int(191, 999)),
			(n) =>
				n % 10 !== 0 && (step < 3 || (Math.floor(n / 10) % 10 === 9 ? n % 10 >= 4 : n % 10 === 5)),
		)
		return num(`Round ${n} to the nearest ten.`, Math.floor((n + 5) / 10) * 10)
	}),
	skill(
		"g3-round-hundred",
		"Round to the nearest hundred",
		"3.NBT.A.1",
		"g3-m05-l02",
		(r, step) => {
			const n = by(
				step,
				() => r.int(11, 99) * 10,
				() => r.int(101, 949),
				() => r.pick([1, 2, 3, 4, 5, 6, 7, 8, 9]) * 100 + r.int(40, 59),
			)()
			return num(`Round ${n} to the nearest hundred.`, Math.floor((n + 50) / 100) * 100)
		},
	),
	skill("g3-add-1000", "Add within 1,000", "3.NBT.A.2", "g3-m05-l03", (r, step) => {
		const [a, b] = by(
			step,
			() => addends(r, 101, 799, 999, 0, 1),
			() => addends(r, 125, 799, 1000, 1, 2),
			() => addends(r, 125, 899, 1000, 2, 3),
		)()
		return num(`${a} + ${b} = ___`, a + b)
	}),
	skill("g3-subtract-1000", "Subtract within 1,000", "3.NBT.A.2", "g3-m05-l04", (r, step, turn) => {
		if (step === 3 && turn % 2 === 0) {
			const from = r.int(3, 10) * 100 + (r.coin() ? 0 : r.int(1, 9))
			const less = r.int(126, Math.min(from, 1000) - 101)
			if (from <= 1000) return num(`${commas(from)} − ${less} = ___`, from - less)
		}
		const [a, b] = takeaway(r, 220, 999, by(step, 0, 1, 2), by(step, 1, 2, 2))
		return num(`${a} − ${b} = ___`, a - b)
	}),
	skill(
		"g3-smart-strategy",
		"Add and subtract near a hundred",
		"3.NBT.A.2",
		"g3-m05-l05",
		(r, step, turn) => {
			const near = r.int(2, 6) * 100 - r.int(1, by(step, 1, 2, 4))
			const other = by(step, r.int(11, 39) * 10, r.int(121, 389), r.int(215, 398))
			if (turn % 2 === 0) return num(`${near} + ${other} = ___`, near + other)
			const from = near + r.int(by(step, 1, 13, 103), by(step, 60, 200, 400))
			return num(`${from} − ${near} = ___`, from - near)
		},
	),
	skill("g3-estimate", "Round, then estimate", "3.NBT.A.1", "g3-m05-l06", (r, step, turn) => {
		const near = (n: number) => Math.floor((n + 50) / 100) * 100
		const [a, b] = r.until(
			() =>
				[
					by(step, r.int(11, 49) * 10, r.int(151, 849), r.int(251, 949)),
					by(step, r.int(11, 49) * 10, r.int(111, 649), r.int(151, 899)),
				] as const,
			([a, b]) => near(a) > near(b) && near(a) + near(b) <= 1000 && a % 100 !== 0 && b % 100 !== 0,
		)
		const [sign, about] = turn % 2 === 0 ? ["+", near(a) + near(b)] : ["−", near(a) - near(b)]
		return num(
			`Round both numbers to the nearest hundred, then estimate: ${a} ${sign} ${b} is about ___`,
			about,
		)
	}),
	skill(
		"g3-fraction-parts",
		"Fractions made of equal parts",
		"3.NF.A.1",
		"g3-m06-l02",
		(r, step, turn) => {
			const d = r.pick(by(step, [2, 3, 4], PARTS, [4, 6, 8]))
			const n = r.int(turn % 3 === 1 && d > 2 ? 2 : 1, d - 1)
			return [
				num("What fraction is shaded?", q(n, d), {
					write: "fraction",
					show: { kind: "fraction", parts: d, shaded: n, as: r.pick(["bar", "circle"] as const) },
				}),
				num(`${n}/${d} is made of ___ ${n === 1 ? "piece" : "pieces"} of size 1/${d}`, n),
				num(
					`Something is cut into ${d} equal parts. ${r.name()} takes ${n} of them. What fraction is that?`,
					q(n, d),
					{ write: "fraction" },
				),
			].map((p, i) => (i === 1 ? p : { ...p, answer: `${n}/${d}` }))[turn % 3]!
		},
	),
	skill(
		"g3-equivalent",
		"Equivalent fractions",
		["3.NF.A.3.b", "3.NF.A.3.a"],
		"g3-m06-l04",
		(r, step, turn) => {
			const [small, big] = r.pick(
				by(
					step,
					[
						[2, 4],
						[2, 6],
						[2, 8],
						[3, 6],
						[4, 8],
					],
					[
						[2, 4],
						[2, 6],
						[2, 8],
						[3, 6],
						[4, 8],
					],
					[
						[3, 6],
						[4, 8],
						[2, 8],
						[2, 6],
					],
				) as [number, number][],
			)
			// thirds and fourths past one whole give enough of them, and Grade 3 meets fractions past one
			const n = r.int(1, by(step, small, small + 1, small * 2))
			const times = big / small
			return turn % 2 === 0 || step === 1
				? num(`${n}/${small} = ___/${big}`, n * times)
				: num(`${n * times}/${big} = ___/${small}`, n)
		},
	),
	skill(
		"g3-whole-as-fraction",
		"Whole numbers as fractions",
		"3.NF.A.3.c",
		"g3-m06-l05",
		(r, step, turn) => {
			const d = r.pick(by(step, [1, 2, 3, 4], [1, ...PARTS], PARTS))
			const n = r.int(1, by(step, 3, 5, 9))
			return turn % 2 === 0 ? num(`${n} = ___/${d}`, n * d) : num(`${n * d}/${d} = ___`, n)
		},
	),
	skill(
		"g3-compare-fractions",
		"Compare fractions",
		"3.NF.A.3.d",
		"g3-m06-l06",
		(r, step, turn) => {
			if (turn % 2 === 0) {
				const d = r.pick(by(step, [4, 6, 8], [3, 4, 6, 8], [4, 6, 8]))
				const top = by(step, d, d, d * 2)
				const [a, b] = r.until(
					() => [r.int(1, top), r.int(1, top)] as const,
					([a, b]) => a !== b,
				)
				return choice(`${a}/${d} ___ ${b}/${d}`, ["<", "=", ">"], a < b ? "<" : ">")
			}
			const [a, b] = r.until(
				() => [r.pick(PARTS), r.pick(PARTS)] as const,
				([a, b]) => a !== b,
			)
			const n = by(step, 1, r.int(1, Math.min(a, b)), r.int(2, 8))
			return choice(`${n}/${a} ___ ${n}/${b}`, ["<", "=", ">"], a > b ? "<" : ">")
		},
	),
	skill("g3-tell-time", "Tell time to the minute", "3.MD.A.1", "g3-m07-l01", (r, step) => {
		const hour = r.int(1, 12)
		const minute = by(
			step,
			5 * r.int(0, 11),
			r.int(1, 59),
			r.pick([
				1, 2, 3, 4, 31, 32, 33, 34, 36, 37, 38, 39, 41, 42, 43, 44, 46, 47, 48, 49, 51, 52, 53, 54,
				56, 57, 58, 59,
			]),
		)
		return {
			...timeAnswer("What time is it?", hour * 60 + minute),
			show: { kind: "clock", hour, minute },
		}
	}),
	skill(
		"g3-minutes-passed",
		"Find how many minutes passed",
		"3.MD.A.1",
		"g3-m07-l02",
		(r, step) => {
			const [start, long] = stretch(r, step)
			return num(
				`How many minutes are there from ${clockTime(start)} to ${clockTime(start + long)}?`,
				long,
			)
		},
	),
	skill("g3-time-stories", "Time in stories", "3.MD.A.1", "g3-m07-l03", (r, step, turn) => {
		const [start, long] = stretch(r, step)
		return story(r, turn, [
			() =>
				timeAnswer(
					`A show starts at ${clockTime(start)} and lasts ${long} minutes. When does it end?`,
					start + long,
				),
			() =>
				timeAnswer(
					`A game ended at ${clockTime(start + long)}. It lasted ${long} minutes. When did it start?`,
					start,
				),
			(r) =>
				timeAnswer(
					`${r.name()} starts drawing at ${clockTime(start)} and draws for ${long} minutes. When does the drawing end?`,
					start + long,
				),
			() =>
				num(
					`A walk starts at ${clockTime(start)} and ends at ${clockTime(start + long)}. How many minutes does it last?`,
					long,
				),
		])
	}),
	skill(
		"g3-mass-volume",
		"Kilograms and liters in stories",
		"3.MD.A.2",
		"g3-m07-l06",
		(r, step, turn) => {
			const [a, b] = factors(r, step)
			const [low, high] = by(step, [2, 9], [12, 45], [65, 450])
			const [x, y] = [r.int(low, high), r.int(low, high)]
			return story(r, turn, [
				() =>
					num(`A bag of rice has a mass of ${b} kilograms. What is the mass of ${a} bags?`, a * b, {
						unit: "kilograms",
					}),
				() =>
					num(
						`A tank holds ${x + y} liters. It has ${x} liters in it now. How many more liters will fit?`,
						y,
						{ unit: "liters" },
					),
				() =>
					num(
						`${a * b} liters of juice are poured equally into ${a} jugs. How many liters are in each jug?`,
						b,
						{ unit: "liters" },
					),
				() =>
					num(
						`One box has a mass of ${x} kilograms and another has a mass of ${y} kilograms. What is their mass together?`,
						x + y,
						{ unit: "kilograms" },
					),
				() =>
					num(
						`${a * b} kilograms of apples go into bags of ${b} kilograms. How many bags is that?`,
						a,
					),
			])
		},
	),
	skill(
		"g3-area",
		"Find the area of a rectangle",
		["3.MD.C.7.b", "3.MD.C.7.a"],
		["g3-m09-l03", "g3-m09-l04"],
		(r, step, turn) => {
			const [a, b] = factors(r, step)
			if (turn % 3 === 0)
				return num("Each square is 1 square unit. What is the area?", a * b, {
					unit: "square units",
					show: { kind: "array", rows: a, columns: b },
				})
			const [unit, thing] = r.pick([
				["feet", "rug"],
				["meters", "garden bed"],
				["inches", "picture"],
				["centimeters", "card"],
			] as const)
			if (turn % 3 === 2 && step === 3)
				return num(
					`A ${thing} has an area of ${a * b} square ${unit}. It is ${a} ${unit} wide. How long is it?`,
					b,
					{ unit },
				)
			return num(`A ${thing} is ${a} ${unit} by ${b} ${unit}. What is its area?`, a * b, {
				unit: `square ${unit}`,
			})
		},
	),
	skill(
		"g3-split-area",
		"Split a rectangle to find its area",
		"3.MD.C.7.c",
		"g3-m09-l05",
		(r, step, turn) => {
			const a = by(step, r.int(2, 5), r.int(3, 9), r.int(4, 9))
			const b = by(step, r.int(6, 9), r.int(6, 9), r.int(11, 15))
			const cut = b > 10 ? 10 : 5
			if (turn % 2 === 0) return num(`${a} × ${b} = ${a} × ${cut} + ${a} × ___`, b - cut)
			return num(
				`A rectangle is split into two parts: ${a} by ${cut} and ${a} by ${b - cut}. What is the area of the whole rectangle?`,
				a * b,
				{ unit: "square units" },
			)
		},
	),
	skill(
		"g3-joined-area",
		"Area of shapes made of two rectangles",
		"3.MD.C.7.d",
		"g3-m09-l06",
		(r, step, turn) => {
			const size = () => r.int(by(step, 2, 2, 4), by(step, 4, 6, 9))
			const [a, b, c, d] = [size(), size(), size(), size()]
			const unit = ["units", "feet", "meters"][turn % 3]!
			return num(
				`An L shape is made of two rectangles that don't overlap. One is ${a} by ${b} ${unit}. The other is ${c} by ${d} ${unit}. What is the area of the L shape?`,
				a * b + c * d,
				{ unit: `square ${unit}` },
			)
		},
	),
	skill(
		"g3-perimeter",
		"Perimeter, the distance around",
		"3.MD.D.8",
		"g3-m10-l01",
		(r, step, turn) => {
			const size = () => by(step, r.int(2, 9), r.int(4, 15), r.int(12, 48))
			const [a, b] = r.until(
				() => [size(), size()] as const,
				([a, b]) => a !== b,
			)
			const unit = r.pick(["cm", "inches", "feet", "meters"])
			return story(r, turn, [
				() =>
					num(
						`A rectangle is ${Math.max(a, b)} ${unit} long and ${Math.min(a, b)} ${unit} wide. What is its perimeter?`,
						2 * (a + b),
						{ unit },
					),
				() => num(`A square has sides of ${a} ${unit}. What is its perimeter?`, 4 * a, { unit }),
				() =>
					num(
						`A shape has ${step + 4} sides, and each side is ${Math.min(a, b)} ${unit} long. What is its perimeter?`,
						(step + 4) * Math.min(a, b),
						{ unit },
					),
				(r) => {
					const c = r.int(Math.abs(a - b) + 1, a + b - 1)
					return num(
						`A triangle has sides of ${a} ${unit}, ${b} ${unit} and ${c} ${unit}. What is its perimeter?`,
						a + b + c,
						{ unit },
					)
				},
			])
		},
	),
	skill(
		"g3-unknown-side",
		"Find a side from the perimeter",
		"3.MD.D.8",
		"g3-m10-l02",
		(r, step, turn) => {
			const size = () => by(step, r.int(2, 9), r.int(4, 15), r.int(11, 40))
			const [a, b] = r.until(
				() => [size(), size()] as const,
				([a, b]) => a > b,
			)
			const unit = r.pick(["cm", "inches", "feet", "meters"])
			return story(r, turn, [
				() =>
					num(`A square has a perimeter of ${4 * a} ${unit}. How long is each side?`, a, { unit }),
				(r) => {
					const c = r.int(a - b + 1, a + b - 1)
					return num(
						`A triangle has a perimeter of ${a + b + c} ${unit}. Two sides are ${a} ${unit} and ${b} ${unit}. How long is the third side?`,
						c,
						{ unit },
					)
				},
				() =>
					num(
						`A rectangle has a perimeter of ${2 * (a + b)} ${unit}. It is ${a} ${unit} long. How wide is it?`,
						b,
						{ unit },
					),
			])
		},
	),
]
