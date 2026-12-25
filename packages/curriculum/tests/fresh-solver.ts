/**
 * A second way to work out every fresh problem, from the printed words alone.
 *
 * It shares no code with src/fresh: its own fractions (on bigint), its own reader of printed math, and a
 * table of what each story asks. So a problem and its answer agree only when both ways do.
 */
import type { FreshProblem } from "../src/fresh"

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b))

export class R {
	readonly n: bigint
	readonly d: bigint
	constructor(n: bigint | number, d: bigint | number = 1n) {
		const [top, bottom] = [BigInt(n), BigInt(d)]
		if (bottom === 0n) throw new Error("divided by zero")
		const g = (gcd(top, bottom) || 1n) * (bottom < 0n ? -1n : 1n)
		this.n = top / g
		this.d = bottom / g
	}
	static of(v: R | number): R {
		return typeof v === "number" ? new R(v) : v
	}
	plus(o: R | number) {
		const b = R.of(o)
		return new R(this.n * b.d + b.n * this.d, this.d * b.d)
	}
	minus(o: R | number) {
		return this.plus(R.of(o).times(-1))
	}
	times(o: R | number) {
		const b = R.of(o)
		return new R(this.n * b.n, this.d * b.d)
	}
	over(o: R | number) {
		const b = R.of(o)
		return new R(this.n * b.d, this.d * b.n)
	}
	power(k: number): R {
		return k < 0 ? new R(1).over(this.power(-k)) : new R(this.n ** BigInt(k), this.d ** BigInt(k))
	}
	cmp(o: R | number): number {
		const v = this.minus(o).n
		return v < 0n ? -1 : v > 0n ? 1 : 0
	}
	is(o: R | number) {
		return this.cmp(o) === 0
	}
	abs() {
		return this.n < 0n ? this.times(-1) : this
	}
	get whole() {
		return this.d === 1n
	}
	floor(): R {
		const cut = this.n / this.d
		return new R(this.n < 0n && !this.whole ? cut - 1n : cut)
	}
	/** The exact root, or it is a mistake in the problem. */
	root(k: number): R {
		const one = (v: bigint): bigint => {
			let i = 0n
			while (i ** BigInt(k) < v) i++
			if (i ** BigInt(k) !== v) throw new Error(`${v} has no whole root`)
			return i
		}
		return new R(one(this.n), one(this.d))
	}
	toString() {
		return this.whole ? `${this.n}` : `${this.n}/${this.d}`
	}
	/** Written out as a decimal by long division; throws when it does not end. */
	decimal(): string {
		const top = this.n < 0n ? -this.n : this.n
		let left = top % this.d
		let out = ""
		while (left > 0n) {
			if (out.length > 20) throw new Error(`${String(this)} never ends`)
			left *= 10n
			out += left / this.d
			left %= this.d
		}
		return `${this.n < 0n ? "-" : ""}${top / this.d}${out ? `.${out}` : ""}`
	}
	/** A whole number and a part, for a positive number that is not whole: 5/2 is 2 1/2. */
	mixed(): string {
		return `${this.n / this.d} ${this.n % this.d}/${this.d}`
	}
}

const UP = "⁰¹²³⁴⁵⁶⁷⁸⁹"
const NUMBER = /^(?:(\d+) (\d+)\/(\d+)|(\d+)\/(\d+)|(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?)/
type Env = Readonly<Record<string, R>>

const readNumber = (m: RegExpExecArray): R =>
	m[1]
		? new R(BigInt(m[1]) * BigInt(m[3]!) + BigInt(m[2]!), BigInt(m[3]!))
		: m[4]
			? new R(BigInt(m[4]), BigInt(m[5]!))
			: new R(BigInt(m[6]!.replace(/,/g, "") + (m[7] ?? "")), 10n ** BigInt(m[7]?.length ?? 0))

/** Works out printed math. A tight 3/4 is one number; ×, ÷, + and − have their usual order. */
export function evaluate(text: string, env: Env = {}): R {
	let rest = text.trim()
	const eat = (s: string) => {
		if (!rest.startsWith(s)) return false
		rest = rest.slice(s.length)
		return true
	}
	const need = (s: string) => {
		if (!eat(s)) throw new Error(`expected ${s} at "${rest}" in "${text}"`)
	}
	const atom = (): R => {
		for (const [open, close] of [
			["(", ")"],
			["[", "]"],
			["{", "}"],
			["|", "|"],
		] as const)
			if (eat(open)) {
				const v = sum()
				need(close)
				return open === "|" ? v.abs() : v
			}
		if (eat("√")) return atom().root(2)
		if (eat("∛")) return atom().root(3)
		const m = NUMBER.exec(rest)
		if (m) {
			rest = rest.slice(m[0].length)
			return readNumber(m)
		}
		const letter = rest[0] ?? ""
		if (!(letter in env)) throw new Error(`cannot read "${rest}" in "${text}"`)
		rest = rest.slice(1)
		return env[letter]!
	}
	const powered = (): R => {
		const v = atom()
		const m = /^(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(rest)
		if (!m) return v
		rest = rest.slice(m[0].length)
		return v.power(
			Number(
				m[2]!
					.split("")
					.map((c) => UP.indexOf(c))
					.join(""),
			) * (m[1] ? -1 : 1),
		)
	}
	const signed = (): R => (eat("−") ? signed().times(-1) : product())
	/** Things side by side: 3x, 4(x + 2), x/3. */
	const product = (): R => {
		let v = powered()
		while (/^[a-zπ([{√]/.test(rest) || /^\/\d/.test(rest))
			v = eat("/") ? v.over(powered()) : v.times(powered())
		return v
	}
	const term = (): R => {
		let v = signed()
		for (;;) {
			if (eat(" × ")) v = v.times(signed())
			else if (eat(" ÷ ")) v = v.over(signed())
			else return v
		}
	}
	function sum(): R {
		let v = term()
		for (;;) {
			if (eat(" + ")) v = v.plus(term())
			else if (eat(" − ")) v = v.minus(term())
			else return v
		}
	}
	const v = sum()
	if (rest !== "") throw new Error(`left over "${rest}" in "${text}"`)
	return v
}

/** a × letter + b, found by trying 0 and 1 and made sure of with 2. */
const line = (text: string, letter: string): readonly [R, R] => {
	const at = (n: number) => evaluate(text, { [letter]: new R(n) })
	const b = at(0)
	const a = at(1).minus(b)
	if (!at(2).is(a.times(2).plus(b))) throw new Error(`"${text}" is not a line`)
	return [a, b]
}
const sides = (text: string): readonly [string, string] => {
	const [a, b, ...more] = text.split(" = ")
	if (b === undefined || more.length > 0) throw new Error(`"${text}" is not one equation`)
	return [a!, b]
}
const equation = (text: string, letter: string): R => {
	const [left, right] = sides(text).map((s) => line(s, letter)) as [[R, R], [R, R]]
	return right[1].minus(left[1]).over(left[0].minus(right[0]))
}

/** What the words ask for: a number, or words. `linear` is a × letter + b. */
export type Solved =
	| { readonly number: R }
	| { readonly words: string }
	| { readonly linear: readonly [R, R]; readonly letter: string }
	| { readonly all: readonly R[] }

const sum = (all: readonly R[]) => all.reduce((a, b) => a.plus(b), new R(0))
const need = (ok: boolean, why: string) => {
	if (!ok) throw new Error(why)
}
const whole = (v: R): R => {
	need(v.whole, `${String(v)} should be a whole number`)
	return v
}
const small = (v: R) => Number(v.n)
const factors = (n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((f) => n % f === 0)
const common = (a: R, b: R) =>
	factors(small(a))
		.filter((f) => small(b) % f === 0)
		.at(-1)!
const percent = (p: R) => p.over(100)
const nearest = (v: R, unit: R) => v.over(unit).plus(new R(1, 2)).floor().times(unit)
const triangle = (a: R, b: R, c: R) => {
	const [x, y, z] = [a, b, c].sort((p, q) => p.cmp(q)) as [R, R, R]
	need(x.plus(y).cmp(z) > 0, `no triangle has sides ${String(a)}, ${String(b)} and ${String(c)}`)
	return a.plus(b).plus(c)
}
const time = (h: R, m: R) => small(h) * 60 + small(m)
const clock = (all: number): string => {
	const t = (((all - 60) % 720) + 720) % 720
	return `${Math.floor(t / 60) + 1}:${String(t % 60).padStart(2, "0")}`
}
/** √v to the nearest tenth, by squaring the halfway marks; a root that is whole needs no rounding. */
const tenthRoot = (v: R): R => {
	let k = 0
	while (new R(2 * k + 1, 20).power(2).cmp(v) < 0) k++
	need(k % 10 !== 0, "a whole root, asked for in tenths")
	return new R(k, 10)
}
const slope = (x: R, y: R, z: R, w: R) => w.minus(y).over(z.minus(x))
const through = (x: R, y: R, z: R, w: R): Solved => {
	const m = slope(x, y, z, w)
	return { linear: [m, y.minus(m.times(x))], letter: "x" }
}

const PLACES: Record<string, R> = {
	"whole number": new R(1),
	tenth: new R(1, 10),
	hundredth: new R(1, 100),
	ten: new R(10),
	hundred: new R(100),
	thousand: new R(1000),
	"ten thousand": new R(10000),
	"hundred thousand": new R(100000),
}
/** How many of the smallest unit of its kind. */
const UNITS: Record<string, number> = {
	mm: 1, cm: 10, m: 1000, km: 1000000, meters: 1000, kilometers: 1000000,
	g: 1, kg: 1000, mL: 1, L: 1000, milliliters: 1, liters: 1000,
	in: 1, ft: 12, yd: 36, inches: 1, feet: 12, yards: 36,
	oz: 1, lb: 16, ounces: 1, pounds: 16, qt: 1, gal: 4, quarts: 1, gallons: 4,
	sec: 1, min: 60, hr: 3600, minutes: 60, hours: 3600,
} // prettier-ignore
const COINS: Record<string, number> = { quarter: 25, dime: 10, nickel: 5, penny: 1, pennies: 1 }
const WORDS: Record<string, number> = Object.fromEntries(
	"one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty"
		.split(" ")
		.map((w, i) => [w, i + 1]),
)
"thirty forty fifty sixty seventy eighty ninety"
	.split(" ")
	.forEach((w, i) => (WORDS[w] = 30 + i * 10))
const fromWords = (text: string): number => {
	let [all, part] = [0, 0]
	for (const w of text.replace(/[,-]/g, " ").split(/\s+/)) {
		if (w === "thousand") [all, part] = [all + part * 1000, 0]
		else if (w === "hundred") part *= 100
		else if (w in WORDS) part += WORDS[w]!
		else throw new Error(`"${w}" is not a number word`)
	}
	return all + part
}

type Rule = (...n: R[]) => R | number | string | Solved
const area: Rule = (a, b) => a!.times(b!)
const add: Rule = (...n) => sum(n)
const less: Rule = (a, b) => a!.minus(b!)
const flip: Rule = (a, b) => b!.minus(a!)
const times: Rule = (a, b) => a!.times(b!)
const share: Rule = (a, b) => whole(a!.over(b!))
const divide: Rule = (a, b) => a!.over(b!)
const back: Rule = (a, b) => b!.over(a!)
const both = (a: R): Solved => ({ all: [a, a.times(-1)] })

/** What each story asks, by words only it has; the numbers come in the order they are printed. */
const STORIES: readonly (readonly [RegExp, Rule])[] = [
	// Grades 1 and 2
	[/finds \d+ more\. How many shells/, add],
	[/ducks are on a pond/, less],
	[/children are playing\. Some more come/, flip],
	[/apples are in a bowl\. Some are eaten/, less],
	[/^Some books are on a shelf/, flip],
	[/red flowers? and .* yellow/, add],
	[/are white and the rest are black/, less],
	[/marbles\. \w+ has \d+( marbles)?\. How many more marbles/, less],
	[/has \d+ crayons?\. \w+ has \d+ more than/, add],
	[/^There are \d+ cats/, add],
	[/more join the line/, add],
	[/children are at a party/, less],
	[/are green and the rest are yellow/, less],
	[/stickers and gets some more/, flip],
	[/birds are in a tree/, add],
	[/How many fewer shells/, flip],
	[/more stickers than/, add],
	[/fewer cards than/, less],
	[/^\w+ has \d+ books\. That is/, less],
	[/more park there, and then/, add],
	[/crayons and gives away/, (a, b, c) => a!.minus(b!).minus(c!)],
	[/cookies are on a plate/, (a, b, c) => { need(a!.cmp(b!) >= 0, "ate too many"); return a!.minus(b!).plus(c!) }],
	[/^A bus has/, (a, b, c) => a!.plus(b!).minus(c!)],
	[/^Is \d+ odd or even/, (a) => (small(a!) % 2 === 0 ? "even" : "odd")],
	[/^A tray has/, times],
	[/^Another is|A ribbon is \d+ \w+ long\. Another/, less],
	[/^A string is/, less],
	[/^A toy track/, add],
	[/^A paper chain/, flip],
	[/^A banana costs/, add],
	[/¢ and spends/, less],
	[/^A bookmark costs/, (a, b) => b!.times(100).minus(a!)],
	[/A pencil costs/, flip],
	// Grade 3
	[/boxes hold \d+ crayons each|stickers on each of|bags with \d+ apples|rows of \d+ chairs?\. How|pages a day for|rows of carrots with/, times],
	[/^An array has/, times],
	[/grapes equally/, back],
	[/books? go on|into \d+ equal piles|set out in \d+ equal rows|seeds in \d+ pots/, share],
	[/make teams of|apples in bags of \d+\. How|photos and puts|set out in rows of|crayons are packed in/, share],
	[/marbles, finds/, add],
	[/^A hall has \d+ seats/, (a, b, c) => a!.minus(b!).minus(c!)],
	[/'s book has/, (a, b, c) => a!.minus(b!).minus(c!)],
	[/^A farm stand/, (a, b, c) => { need(a!.cmp(b!) >= 0, "sold too many"); return a!.minus(b!).plus(c!) }],
	[/dollars, then spent/, (a, b, c) => a!.minus(b!).minus(c!)],
	[/^A shop has \d+ boxes with/, (a, b, c) => a!.times(b!).minus(c!)],
	[/more chairs? (are|is) brought in/, (a, b, c) => a!.times(b!).plus(c!)],
	[/crayons equally\. Then/, (a, b, c) => whole(b!.over(a!)).plus(c!)],
	[/dollars a week for/, (a, b, c) => a!.times(b!).minus(c!)],
	[/^A shop has \d+ muffins/, (a, b, c) => whole(a!.minus(b!).over(c!))],
	[/^How many minutes are there from|^A walk starts at/, (a, b, c, d) => (time(c!, d!) - time(a!, b!) + 720) % 720],
	[/^A show starts at|starts drawing at/, (a, b, c) => clock(time(a!, b!) + small(c!))],
	[/^A game ended at/, (a, b, c) => clock(time(a!, b!) - small(c!))],
	[/^A bag of rice has a mass/, times],
	[/^A tank holds \d+ liters?\. It has/, less],
	[/of juice are poured equally|of apples go into bags/, share],
	[/^One box has a mass/, add],
	[/^A (rug|garden bed|card|picture) is/, area],
	[/^A (rug|garden bed|card|picture|rectangle) has an area/, divide],
	[/^A rectangle is split into two parts/, (a, b, c, d) => { need(a!.is(c!), "the parts do not line up"); return a!.times(b!).plus(c!.times(d!)) }],
	[/^An L shape/, (a, b, c, d) => a!.times(b!).plus(c!.times(d!))],
	[/^A rectangle is .* What is its perimeter/, (a, b) => a!.plus(b!).times(2)],
	[/^A square has sides/, (a) => a!.times(4)],
	[/^A shape has/, times],
	[/^A triangle has sides of .* perimeter/, (a, b, c) => triangle(a!, b!, c!)],
	[/^A square has a perimeter/, (a) => a!.over(4)],
	[/^A triangle has a perimeter/, (a, b, c) => { const d = a!.minus(b!).minus(c!); triangle(b!, c!, d); return d }],
	[/^A rectangle has a perimeter/, (a, b) => a!.over(2).minus(b!)],
	[/^Something is cut into/, back],
	// Grade 4
	[/marbles?\. \w+ has \d+ times as many/, times],
	[/^A rope is .* times as long/, share],
	[/^A big box holds/, share],
	[/stickers?\. \w+ has \d+ more than/, add],
	[/^A bag of rice costs/, times],
	[/packs? of \d+ pencils/, (a, b, c) => a!.times(b!).minus(c!)],
	[/^A ticket costs/, (a, b, c) => a!.times(b!).plus(c!)],
	[/dollars and buys/, (a, b, c) => a!.minus(b!.times(c!))],
	[/^A baker makes/, (a, b, c) => whole(a!.minus(b!).over(c!))],
	[/times as many\. How many shells do they have together/, (a, b) => a!.plus(a!.times(b!))],
	[/children ride in vans|campers sleep in tents/, (a, b) => a!.over(b!).times(-1).floor().times(-1)],
	[/muffins are packed in boxes/, (a, b) => a!.over(b!).floor()],
	[/children share \d+ stickers/, (a, b) => small(b!) % small(a!)],
	[/dollars\. A game costs/, (a, b) => a!.over(b!).floor()],
	[/^Is \d+ a factor of/, (a, b) => (small(b!) % small(a!) === 0 ? "yes" : "no")],
	[/^Is \d+ a multiple of/, (a, b) => (small(a!) % small(b!) === 0 ? "yes" : "no")],
	[/^Is \d+ prime or composite/, (a) => (factors(small(a!)).length === 2 ? "prime" : "composite")],
	[/^Find every factor pair/, (a) => { const n = small(a!); return factors(n).filter((f) => f * f <= n).map((f) => `${f} × ${n / f}`).join(", ") }],
	[/ add \d+ each time/, (a, b, n) => ({ all: Array.from({ length: small(n!) }, (_, i) => a!.plus(b!.times(i))) })],
	[/ subtract \d+ each time/, (a, b, n) => ({ all: Array.from({ length: small(n!) }, (_, i) => { const v = a!.minus(b!.times(i)); need(v.cmp(0) >= 0, "below zero"); return v }) })],
	[/ multiply by \d+ each time/, (a, b, n) => ({ all: Array.from({ length: small(n!) }, (_, i) => a!.times(b!.power(i))) })],
	[/^A library lends/, add],
	[/^A video has/, flip],
	[/^A factory made|^A town had/, less],
	[/of a mile, rests, and walks|of a garden is beans|miles in the morning|cups of water and/, add],
	[/^A jug has|is cut off\. How many \w+ are left/, less],
	[/^One batch of muffins|of a mile each day for|ribbons are each|^Each of \d+ plants/, times],
	[/^A rectangle is .* What is its area/, area],
	[/are side by side with no gap/, add],
	[/^A right angle is split/, (...n) => new R(90).minus(sum(n))],
	[/^A straight angle is split|along a straight line/, (...n) => new R(180).minus(sum(n))],
	// Grade 5
	[/miles? and then|^A smoothie uses/, add],
	[/^A jug holds|^A red ribbon/, less],
	[/friends share/, back],
	[/^A rope .* long is cut into|rice (is|are) poured equally/, divide],
	[/of a pie is left|of juice equally into|split equally into \d+ flower beds|of ribbon into \d+ equal pieces/, divide],
	[/^A pot holds|^\S+ cuts a board \d+ meters long/, (a, b) => whole(a!.over(b!))],
	[/liters? of water each day|of a liter of water each day|^A loop in a park/, (a, b) => whole(b!.over(a!))],
	[/^A box is/, (a, b, c) => a!.times(b!).times(c!)],
	[/^A box has a base area/, times],
	[/^A box has a volume/, divide],
	[/^Two boxes are joined/, (a, b, c, d, e, f) => a!.times(b!).times(c!).plus(d!.times(e!).times(f!))],
	// Grade 6
	[/^\d+ (tickets|pounds of apples) cost/, back],
	[/^A printer prints/, divide],
	[/goes a steady/, times],
	[/^A trip of/, divide],
	[/children in a club play chess/, (a, b) => a!.over(b!).times(100)],
	[/^A club hoped for/, (a, b) => b!.over(a!).times(100)],
	[/^A school has/, (a, p) => whole(a!.times(percent(p!)))],
	[/^What is [\d.]+% of/, (p, a) => a!.times(percent(p!))],
	[/% of what number|has read \d+ pages/, (a, p) => whole(a!.over(percent(p!)))],
	[/of oats\. Each batch|^A board is .* can be cut from it/, share],
	[/^\w+ walks .* of an hour|of water fills? |^A hose fills/, divide],
	[/^What is the greatest common factor of/, (a, b) => common(a!, b!)],
	[/^What is the least common multiple of/, (a, b) => { let n = small(a!); while (n % small(b!) !== 0) n += small(a!); return n }],
	[/^What is the opposite of/, (a) => a!.times(-1)],
	[/^Which two numbers have an absolute value/, (a) => both(a!)],
	[/^How far apart are/, (a, b, c, d) => { need(a!.is(c!) || b!.is(d!), "not on one line"); return a!.minus(c!).abs().plus(b!.minus(d!).abs()) }],
	[/^A parallelogram has a base/, area],
	[/^A parallelogram has an area/, divide],
	[/^A triangle has a base/, (a, b) => a!.times(b!).over(2)],
	[/^A triangle has an area/, (a, b) => a!.times(2).over(b!)],
	[/^A trapezoid has/, (a, b, h) => a!.plus(b!).over(2).times(h!)],
	[/^What is the mean of/, (...n) => sum(n).over(n.length)],
	[/^What is the median of/, (...n) => { const s = n.sort((a, b) => a.cmp(b)); return s[(s.length - 1) >> 1]!.plus(s[s.length >> 1]!).over(2) }],
	[/^Find the mean absolute deviation/, (...n) => { const mean = sum(n).over(n.length); return sum(n.map((v) => v.minus(mean).abs())).over(n.length) }],
	// Grade 7
	[/^A recipe uses .* How many cups of oats go with/, (a, b) => a!.over(b!)],
	[/constant of proportionality\?$/, (...n) => n.at(-1)!.over(n.at(-2)!)],
	[/^y is proportional to x.* What is y when/, (x, y, z) => y!.over(x!).times(z!)],
	[/is what percent of/, (a, b) => a!.over(b!).times(100)],
	[/^A meal costs/, (a, p) => a!.times(percent(p!))],
	[/sales tax|They leave an? |and marks it up/, (a, p) => a!.times(percent(p!).plus(1))],
	[/^A salesperson/, (p, a) => a!.times(percent(p!))],
	[/^A shirt costs/, (a, p) => a!.times(new R(1).minus(percent(p!)))],
	[/^Shoes cost/, (a, p) => a!.over(new R(1).minus(percent(p!)))],
	[/^After a \d+% markup|^After an increase/, (p, a) => a!.over(percent(p!).plus(1))],
	[/^After a decrease/, (p, a) => a!.over(new R(1).minus(percent(p!)))],
	[/percent (increase|decrease) from/, (a, b) => b!.minus(a!).abs().over(a!).times(100)],
	[/goes up by/, (a, p) => a!.times(percent(p!).plus(1))],
	[/goes down by/, (a, p) => a!.times(new R(1).minus(percent(p!)))],
	[/simple interest a year\. How much interest/, (a, p, y) => a!.times(percent(p!)).times(y!)],
	[/simple interest a year for/, (a, p, y) => a!.plus(a!.times(percent(p!)).times(y!))],
	[/What is the yearly rate/, (a, i, y) => i!.over(a!).over(y!).times(100)],
	[/on a number line\?$/, (a, b) => a!.minus(b!).abs()],
	[/^A circle has a diameter .* circumference/, (d) => d!.times(new R(314, 100))],
	[/^A circle has a radius .* circumference/, (r) => r!.times(2).times(new R(314, 100))],
	[/^A circle has a circumference/, (c) => c!.over(new R(314, 100))],
	[/^A circle has a radius .* area/, (r) => r!.times(r!).times(new R(314, 100))],
	[/^A circle has a diameter .* area/, (d) => d!.over(2).power(2).times(new R(314, 100))],
	[/^A circle has an area/, (a) => a!.over(new R(314, 100)).root(2)],
	[/^What is the complement/, (a) => new R(90).minus(a!)],
	[/^What is the supplement|How big is the angle next to it/, (a) => new R(180).minus(a!)],
	[/One angle is \d+°\. How big is the angle across/, (a) => a!],
	[/all the way around a point/, (...n) => new R(360).minus(sum(n))],
	[/^A triangular prism/, (b, h, l) => b!.times(h!).over(2).times(l!)],
	[/^A prism's ends are trapezoids/, (a, b, h, l) => a!.plus(b!).over(2).times(h!).times(l!)],
	[/number greater than/, (n, from, to, k) => { need(from!.is(1) && n!.is(to!), "an odd spinner"); return n!.minus(k!).over(n!) }],
	[/probability of an even number/, (n) => n!.over(2).floor().over(n!)],
	[/probability that it is red/, (...n) => n[0]!.over(sum(n))],
	[/probability that it is not blue/, (...n) => sum(n).minus(n[1]!).over(sum(n))],
	// Grade 8
	[/^Between which two whole numbers/, (a) => { let i = 0; while ((i + 1) ** 2 <= small(a!)) i++; need(i * i !== small(a!), "a perfect square"); return { all: [new R(i), new R(i + 1)] } }],
	[/^Which whole number is √/, (a) => { let i = 0; while (new R(2 * i + 1, 2).power(2).cmp(a!) < 0) i++; return i }],
	[/^What is the slope of the line through/, (a, b, c, d) => slope(a!, b!, c!, d!)],
	[/slope of .* crosses the y-axis at/, (m, b) => ({ linear: [m!, b!], letter: "x" })],
	[/^Write the equation of the line through|^A line goes through/, (a, b, c, d) => through(a!, b!, c!, d!)],
	[/^A gym charges/, (a, b) => ({ linear: [b!, a!], letter: "x" })],
	[/^A tank holds .* drains/, (a, b) => ({ linear: [b!.times(-1), a!], letter: "x" })],
	[/What is the rate of change/, (...n) => { const [x, y] = [n.slice(0, 4), n.slice(4)] as [R[], R[]]; const m = slope(x[0]!, y[0]!, x[1]!, y[1]!); need(x.every((v, i) => y[i]!.is(y[0]!.plus(m.times(v.minus(x[0]!))))), "not a line"); return m }],
	[/^In a table.* What is y when x is 0/, (...n) => { const [x, y] = [n.slice(0, 4), n.slice(4)] as [R[], R[]]; const m = slope(x[0]!, y[0]!, x[1]!, y[1]!); need([0, 1, 2, 3].every((i) => y[i]!.is(y[0]!.plus(m.times(x[i]!.minus(x[0]!))))), "not a line"); return y[0]!.minus(m.times(x[0]!)) }],
	[/^Two angles of a triangle/, (a, b) => new R(180).minus(a!).minus(b!)],
	[/^A right triangle has an angle/, (a) => new R(90).minus(a!)],
	[/^In triangle ABC/, (a, b) => { need(a!.plus(b!).cmp(180) < 0, "no triangle"); return a!.plus(b!) }],
	[/^A triangle has two equal angles/, (a) => new R(180).minus(a!).over(2)],
	[/^An exterior angle/, less],
	[/Is it a right triangle/, (...n) => { const [a, b, c] = n.sort((x, y) => x.cmp(y)) as [R, R, R]; triangle(a, b, c); return a.power(2).plus(b.power(2)).is(c.power(2)) ? "yes" : "no" }],
	[/^A right triangle has legs .* nearest tenth/, (a, b) => tenthRoot(a!.power(2).plus(b!.power(2)))],
	[/^A right triangle has a hypotenuse .* nearest tenth/, (c, a) => tenthRoot(c!.power(2).minus(a!.power(2)))],
	[/^What is the distance between .* nearest tenth/, (a, b, c, d) => tenthRoot(a!.minus(c!).power(2).plus(b!.minus(d!).power(2)))],
	[/^A right triangle has legs/, (a, b) => a!.power(2).plus(b!.power(2)).root(2)],
	[/^A right triangle has a hypotenuse/, (c, a) => c!.power(2).minus(a!.power(2)).root(2)],
	[/^What is the distance between \(/, (a, b, c, d) => a!.minus(c!).power(2).plus(b!.minus(d!).power(2)).root(2)],
	[/^A cylinder has a radius/, (r, h) => r!.power(2).times(h!)],
	[/^A cylinder has a diameter/, (d, h) => d!.over(2).power(2).times(h!)],
	[/^A cone has a radius/, (r, h) => r!.power(2).times(h!).over(3)],
	[/^A cone has a diameter/, (d, h) => d!.over(2).power(2).times(h!).over(3)],
	[/^A sphere has a radius/, (r) => r!.power(3).times(new R(4, 3))],
	[/^A sphere has a diameter/, (d) => d!.over(2).power(3).times(new R(4, 3))],
	[/^Half of a sphere has a radius/, (r) => r!.power(3).times(new R(2, 3))],
	[/^Half of a sphere has a diameter/, (d) => d!.over(2).power(3).times(new R(2, 3))],
	[/^A cylinder holds .* What is its height/, (v, r) => v!.over(r!.power(2))],
	[/^A cylinder holds .* What is its radius/, (v, h) => v!.over(h!).root(2)],
	[/^A cone holds .* What is its height/, (v, r) => v!.times(3).over(r!.power(2))],
	[/^A cone holds .* What is its radius/, (v, h) => v!.times(3).over(h!).root(2)],
] // prettier-ignore

/** The numbers printed, in order. A minus sign tight against one belongs to it. */
export const numbersIn = (text: string): R[] =>
	[...text.matchAll(/(−?)(\d+ \d+\/\d+|\d+\/\d+|(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)/g)].map(
		(m) => {
			const v = readNumber(NUMBER.exec(m[2]!)!)
			return m[1] ? v.times(-1) : v
		},
	)

const asSolved = (v: ReturnType<Rule>): Solved =>
	typeof v === "string"
		? { words: v }
		: typeof v === "number"
			? { number: new R(v) }
			: v instanceof R
				? { number: v }
				: v

/** The number an answer key prints, without its unit: "1 1/4 (or 5/4) square feet" is 5/4. */
export const printed = (answer: string): R[] =>
	(answer.startsWith("π") ? "1" : answer)
		.split(/ \(or |\)(?= |$)/)
		.map((s) => numbersIn(s)[0])
		.filter((v) => v !== undefined)

const fromPicture = (p: FreshProblem): Solved | undefined => {
	switch (p.show?.kind) {
		case "array":
			return { number: new R(p.show.rows * p.show.columns) }
		case "fraction":
			return { number: new R(p.show.shaded, p.show.parts) }
		case "base-ten":
			return { number: new R((p.show.hundreds ?? 0) * 100 + p.show.tens * 10 + p.show.ones) }
		case "clock":
			return { words: `${p.show.hour}:${String(p.show.minute).padStart(2, "0")}` }
		default:
			return undefined
	}
}

/** Works the problem out from what is printed. Throws when nothing here can. */
export function solve(p: FreshProblem): Solved {
	const picture = fromPicture(p)
	if (picture) return picture
	const { ask } = p
	const m = (pattern: RegExp) => pattern.exec(ask)
	let g: RegExpExecArray | null

	if (p.choices?.includes("<")) {
		const [a, b] = ask.split(" ___ ")
		return { words: "<=>"[evaluate(a!).cmp(evaluate(b!)) + 1]! }
	}
	if ((g = m(/^True or false\? (.+)$/))) {
		const [a, b] = sides(g[1]!)
		return { words: String(evaluate(a).is(evaluate(b))) }
	}
	if ((g = m(/^Write this number with digits: (.+)\.$/))) return { number: new R(fromWords(g[1]!)) }
	if ((g = m(/^Round ([\d.,]+) to the nearest (.+)\.$/)))
		return { number: nearest(evaluate(g[1]!), PLACES[g[2]!]!) }
	if (
		(g = m(
			/^Round both numbers to the nearest hundred, then estimate: (\d+) ([+−]) (\d+) is about ___$/,
		))
	) {
		const [a, b] = [nearest(evaluate(g[1]!), new R(100)), nearest(evaluate(g[3]!), new R(100))]
		return { number: g[2] === "+" ? a.plus(b) : a.minus(b) }
	}
	if ((g = m(/^What is the (\d) worth in ([\d,]+)\?$/))) {
		const digits = g[2]!.replace(/,/g, "")
		need(digits.split(g[1]!).length === 2, `more than one ${g[1]}`)
		return { number: new R(Number(g[1]) * 10 ** (digits.length - 1 - digits.indexOf(g[1]!))) }
	}
	if ((g = m(/^What is the (\d) at the end of [\d,]+\.(\d+) worth/))) {
		need(g[2]!.endsWith(g[1]!), "not the last digit")
		return { number: new R(Number(g[1]), 10 ** g[2]!.length) }
	}

	// Blanks in words
	if (ask.endsWith(" make ___ cents"))
		return {
			number: new R(
				[...ask.matchAll(/(\d+) (quarter|dime|nickel|penny|pennies)/g)].reduce(
					(all, [, n, c]) => all + Number(n) * COINS[c!]!,
					0,
				),
			),
		}
	if (/^(Write the number: |\d+ (tens?|ones?) and )/.test(ask))
		return {
			number: new R(
				[...ask.matchAll(/(\d+) (hundred|ten|one)/g)].reduce(
					(all, [, n, u]) => all + Number(n) * { hundred: 100, ten: 10, one: 1 }[u as "ten"]!,
					0,
				),
			),
		}
	if ((g = m(/^(\d+) is ___ tens? and (\d+) ones?$/)))
		return { number: evaluate(g[1]!).minus(evaluate(g[2]!)).over(10) }
	if ((g = m(/^(\d+) is 1 ten and how many ones\?$/))) return { number: evaluate(g[1]!).minus(10) }
	const blank: readonly (readonly [RegExp, Rule])[] = [
		[/^10 and \d+ more is ___$/, add],
		[/^\d+ more than \d+ is ___$|^___ is \d+ more than \d+$/, add],
		[/^\d+ less than \d+ is ___$|^___ is \d+ less than \d+$/, flip],
		[/^\d+ more than ___ is \d+$/, flip],
		[/^\d+ less than ___ is \d+$/, add],
		[/^\d+ groups of \d+ is ___$/, times],
		[
			/^\d+ shared into \d+ equal groups is ___ in each group$|^\d+ in groups of \d+ makes ___ groups$/,
			share,
		],
		[/^\S+ is made of ___ pieces? of size \S+$/, share],
		[/^\d+ is \d+ times as many as ___$|^\d+ is ___ times as many as \d+$/, share],
		[/^___ is \d+ times as many as \d+$/, times],
	]
	for (const [pattern, rule] of blank)
		if (pattern.test(ask)) return asSolved(rule(...numbersIn(ask)))
	if (/^[\d, ]+, ___(, \d+)*$/.test(ask)) {
		const all = ask.split(", ")
		const at = all.indexOf("___")
		const step = evaluate(all[1]!).minus(evaluate(all[0]!))
		all.forEach((v, i) =>
			need(i === at || evaluate(v).is(evaluate(all[0]!).plus(step.times(i))), "uneven steps"),
		)
		return { number: evaluate(all[0]!).plus(step.times(at)) }
	}
	if ((g = m(/^([\d., /]+) ([a-zA-Z]+)(?: and (\d+) ([a-zA-Z]+))? = ___ ([a-zA-Z]+)$/))) {
		const [, n, unit, n2, unit2, to] = g
		const all = evaluate(n!)
			.times(UNITS[unit!]!)
			.plus(n2 ? evaluate(n2).times(UNITS[unit2!]!) : 0)
		return { number: all.over(UNITS[to!]!) }
	}
	if ((g = m(/^([\d,]+) ÷ ([\d,]+) = ___$/)) && / R\d+$/.test(p.answer)) {
		const [a, b] = [evaluate(g[1]!), evaluate(g[2]!)]
		const times_ = a.over(b).floor()
		return { words: `${String(times_)} R${String(a.minus(times_.times(b)))}` }
	}
	if ((g = m(/^([\d:]+):([\d]+) = (.+)$/)) && ask.includes("___")) {
		// Ratios: the cross products match.
		const [a, b] = [evaluate(g[1]!), evaluate(g[2]!)]
		const [x, y] = g[3]!.split(":") as [string, string]
		return { number: x === "___" ? a.times(evaluate(y)).over(b) : b.times(evaluate(x)).over(a) }
	}
	if ((g = m(/^(.+) = (\d+) to what power\?$/))) {
		const all = evaluate(g[1]!)
		let k = 0
		while (evaluate(g[2]!).power(k).cmp(all) < 0) k++
		need(evaluate(g[2]!).power(k).is(all), "not a power")
		return { number: new R(k) }
	}
	// A blank in an equation: put the printed answer in and see that both sides match, and that one more does not.
	if (ask.includes("___") && ask.includes(" = ") && !ask.includes("y = ___")) {
		const [first, second] = ask.replace(/^Write .*\. /, "").split(", so ")
		if (second !== undefined) {
			const [a, b] = sides(first!)
			need(evaluate(a).is(evaluate(b)), "the first fact is wrong")
		}
		const value = printed(p.answer)[0]!
		const fits = (v: R) => {
			const parts = (second ?? first!).split(" = ").map((s) =>
				evaluate(
					s
						.replace("___/", "_/")
						.replace("/___", "/_")
						.replace("___", "_")
						.replace(/_\/(\d+)/, "(_)/$1")
						.replace(/(\d+)\/_/, "$1 ÷ _"),
					{ _: v },
				),
			)
			return parts.every((s) => s.is(parts[0]!))
		}
		need(fits(value), `${String(value)} does not fit`)
		need(!fits(value.plus(1)), "other numbers fit too")
		return { number: value }
	}

	// Letters
	if ((g = m(/^What is (.+) when ([a-z]) = (\d+)(?: and y = (\d+))?\?$/)))
		return {
			number: evaluate(g[1]!, { [g[2]!]: evaluate(g[3]!), ...(g[4] ? { y: evaluate(g[4]) } : {}) }),
		}
	if (ask.endsWith("Give both answers."))
		return {
			all: [1, -1].map((s) =>
				evaluate(m(/= ([\d,]+)\./)![1]!)
					.root(2)
					.times(s),
			),
		}
	if ((g = m(/^Solve x³ = ([\d,]+)\. What is x\?$/))) return { number: evaluate(g[1]!).root(3) }
	if (
		(g = m(/^(?:Solve )?(.+ = .+)\. What is ([a-z])\?$/)) &&
		!/proportional|angle|Angle/.test(ask)
	)
		return { number: equation(g[1]!, g[2]!) }
	if ((g = m(/^Angles of (.+)° and (\d+)° are (complementary|supplementary)\. What is x\?$/)))
		return {
			number: equation(
				`${g[1]!.replace(/^\((.*)\)$/, "$1")} + ${g[2]} = ${g[3] === "complementary" ? 90 : 180}`,
				"x",
			),
		}
	if ((g = m(/One angle is (.+)°\. The angle across from it is (\d+)°\. What is x\?$/)))
		return { number: equation(`${g[1]} = ${g[2]}`, "x") }
	if ((g = m(/^How many solutions does (.+) have\?$/))) {
		const letter = /[a-z]/.exec(g[1]!)![0]
		const [a, b] = sides(g[1]!).map((s) => line(s, letter)) as [[R, R], [R, R]]
		return {
			words: !a[0].is(b[0])
				? "one solution"
				: a[1].is(b[1])
					? "infinitely many solutions"
					: "no solution",
		}
	}
	if ((g = m(/^Solve (.+) and (.+)\. Write the answer as \(x, y\)\.$/))) {
		const [e, f] = [g[1]!, g[2]!].map((text) => {
			const [l, r] = sides(text)
			const at = (x: number, y: number) => {
				const env = { x: new R(x), y: new R(y) }
				return evaluate(l, env).minus(evaluate(r, env))
			}
			const c = at(0, 0)
			return [at(1, 0).minus(c), at(0, 1).minus(c), c.times(-1)] as const
		}) as [readonly [R, R, R], readonly [R, R, R]]
		const det = e[0].times(f[1]).minus(e[1].times(f[0]))
		return {
			all: [
				e[2].times(f[1]).minus(e[1].times(f[2])).over(det),
				e[0].times(f[2]).minus(e[2].times(f[0])).over(det),
			],
		}
	}
	if (
		(g = m(
			/^(?:Combine like terms: |Put the like terms together: |Expand |Simplify |Write (?=.* without parentheses\.| *.* as simply))(.+?)\.?(?: without parentheses\.| as simply as you can\.)?$/,
		))
	) {
		const letter = /[a-z]/.exec(g[1]!)![0]
		return { linear: line(g[1]!, letter), letter }
	}
	if ((g = m(/^Solve (.+) ([<>≤≥]) (.+)\.$/))) {
		const letter = /[a-z]/.exec(g[1]!)![0]
		const [a, b] = line(g[1]!, letter)
		const turned = { "<": ">", ">": "<", "≤": "≥", "≥": "≤" }[g[2] as "<"]
		return {
			words: `${letter} ${a.cmp(0) < 0 ? turned : g[2]} ${evaluate(g[3]!).minus(b).over(a).decimal()}`,
		}
	}
	if ((g = m(/^What is the slope of the line y = (.+)\?$/))) return { number: line(g[1]!, "x")[0] }
	if ((g = m(/^Where does the line y = (.+) cross the y-axis/)))
		return { number: line(g[1]!, "x")[1] }

	// Powers and scientific notation
	if ((g = m(/^Write (.+) as one power\.$/))) {
		const base = /\d+/.exec(g[1]!)![0]
		const all = evaluate(g[1]!)
		let k = 0
		while (evaluate(base).power(k).cmp(all) < 0) k++
		need(evaluate(base).power(k).is(all), "not one power")
		return { words: `${base}^${k}` }
	}
	if ((g = m(/^(.+)\. Write the answer in scientific notation\.$/))) {
		let v = evaluate(g[1]!)
		let k = 0
		while (v.cmp(10) >= 0) [v, k] = [v.over(10), k + 1]
		while (v.cmp(1) < 0) [v, k] = [v.times(10), k - 1]
		return { words: `${v.decimal()} × 10^${k}` }
	}
	if ((g = m(/^Write ([\d.]+)\.\.\. as a fraction in lowest terms\. The (\d+) repeats\.$/))) {
		const [front, tail] = g[1]!.split(".") as [string, string]
		const again = g[2]!
		// The digits before the part that repeats, then that part over 9s.
		let lead = tail
		while (lead.endsWith(again)) lead = lead.slice(0, -again.length)
		need((tail.length - lead.length) / again.length >= 3, "too short to see it repeat")
		return {
			number: new R(Number(front + lead), 10 ** lead.length).plus(
				new R(Number(again), (10 ** again.length - 1) * 10 ** lead.length),
			),
		}
	}
	if ((g = m(/^As a decimal, does (\d+)\/(\d+) end or repeat\?$/))) {
		// It ends when some power of ten is enough to make it a whole number.
		const v = new R(Number(g[1]), Number(g[2]))
		const ends = Array.from({ length: 12 }, (_, k) => v.times(new R(10 ** k, 1))).some(
			(each) => each.d === 1n,
		)
		return { words: ends ? "It ends" : "It repeats" }
	}
	if ((g = m(/^Write (−?\S+) as a decimal\. Which digits repeat\?$/))) {
		// Long division: a remainder that comes back is where the digits start over.
		const v = evaluate(g[1]!)
		const top = v.abs()
		const seen: bigint[] = []
		let left = top.n % top.d
		let digits = ""
		while (!seen.includes(left)) {
			seen.push(left)
			digits += (left * 10n) / top.d
			left = (left * 10n) % top.d
		}
		need(left > 0n, "it ends")
		const from = seen.indexOf(left)
		const block = digits.slice(from)
		need(p.answer.endsWith(` (the ${block} repeats)`), `the ${block} repeats`)
		return {
			words: `${v.cmp(0) < 0 ? "-" : ""}${String(top.floor())}.${digits.slice(0, from)}${block.repeat(3)}...`,
		}
	}
	if ((g = m(/^Write the prime factorization of (\d+)\.$/))) {
		const out: number[] = []
		for (let [n, f] = [Number(g[1]), 2]; n > 1;)
			if (n % f === 0) [out[out.length], n] = [f, n / f]
			else f++
		return { words: out.reverse().join(" × ") }
	}
	if ((g = m(/^Write (\d+) \+ (\d+) as the greatest common factor times a sum\.$/))) {
		const [a, b] = [evaluate(g[1]!), evaluate(g[2]!)]
		const f = common(a, b)
		return { words: `${f}(${String(a.over(f))} + ${String(b.over(f))})` }
	}
	if ((g = m(/^Factor (.+?)(?: using the greatest common factor|, pulling out (.+))\.$/))) {
		const letter = /[a-z]/.exec(g[1]!)![0]
		const [a, b] = line(g[1]!, letter)
		const out = g[2] ? evaluate(g[2]) : new R(common(a.abs(), b.abs()))
		const [c, d] = [whole(a.over(out)), whole(b.over(out))]
		need(common(c.abs(), d.abs()) === 1, "more could be pulled out")
		const inside = `${c.is(1) ? "" : c.is(-1) ? "-" : String(c)}${letter} ${d.cmp(0) < 0 ? "-" : "+"} ${String(d.abs())}`
		return { words: `${String(out)}(${inside})` }
	}
	if (
		(g = m(
			/^(?:Write|Find the value of) (.+?)(?: as (?:one number|an? .+)| without a negative exponent)?\.(?: Write a fraction\.)?$/,
		))
	) {
		const v = evaluate(g[1]!)
		return { number: ask.endsWith(" as a percent.") ? v.times(100) : v }
	}
	for (const [pattern, rule] of STORIES)
		if (pattern.test(ask)) return asSolved(rule(...numbersIn(ask)))
	throw new Error(`nothing here can solve "${ask}"`)
}
