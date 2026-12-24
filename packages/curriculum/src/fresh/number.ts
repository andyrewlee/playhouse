/** Exact numbers for fresh practice: every quantity is a fraction in lowest terms, so nothing is rounded. */
export interface Q {
	readonly n: number
	/** Always more than 0. */
	readonly d: number
}

export const gcd = (a: number, b: number): number => {
	let [x, y] = [Math.abs(a), Math.abs(b)]
	while (y > 0) [x, y] = [y, x % y]
	return x
}
export const lcm = (a: number, b: number): number => (a / gcd(a, b)) * b

export const q = (n: number, d = 1): Q => {
	if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0)
		throw new Error(`not an exact fraction: ${n}/${d}`)
	const g = (gcd(n, d) || 1) * Math.sign(d)
	return { n: n / g || 0, d: d / g }
}
export const add = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d)
export const sub = (a: Q, b: Q): Q => q(a.n * b.d - b.n * a.d, a.d * b.d)
export const mul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d)
export const div = (a: Q, b: Q): Q => q(a.n * b.d, a.d * b.n)
export const neg = (a: Q): Q => q(-a.n, a.d)
export const cmp = (a: Q, b: Q): number => Math.sign(a.n * b.d - b.n * a.d)
export const same = (a: Q, b: Q): boolean => a.n === b.n && a.d === b.d
export const isWhole = (a: Q): boolean => a.d === 1

const MINUS = "\u2212"
/** 12345 as 12,345; four digits and up get a comma, as the course writes them. */
export const commas = (n: number): string =>
	(n < 0 ? MINUS : "") + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")

/** How many decimal places write it exactly, or undefined when it never ends. */
export const places = (a: Q): number | undefined => {
	for (let p = 0, ten = 1; p <= 12; p++, ten *= 10) if (ten % a.d === 0) return p
	return undefined
}
/** As a decimal, with at least `min` places. */
export const decimal = (a: Q, min = 0): string => {
	const p = places(a)
	if (p === undefined) throw new Error(`${a.n}/${a.d} has no end as a decimal`)
	const all = Math.max(p, min)
	const digits = String((Math.abs(a.n) * 10 ** p) / a.d) + "0".repeat(all - p)
	const padded = digits.padStart(all + 1, "0")
	const whole = commas(Number(padded.slice(0, padded.length - all)))
	return (a.n < 0 ? MINUS : "") + whole + (all > 0 ? `.${padded.slice(-all)}` : "")
}
export const money = (a: Q): string => `$${decimal(a, isWhole(a) ? 0 : 2)}`

/** As 5/4, or 5 when it is whole. */
export const fraction = (a: Q): string =>
	isWhole(a) ? commas(a.n) : `${a.n < 0 ? MINUS : ""}${Math.abs(a.n)}/${a.d}`
/** As 1 1/4, or 3/4 when it is less than one. */
export const mixed = (a: Q): string => {
	const top = Math.abs(a.n)
	if (isWhole(a) || top < a.d) return fraction(a)
	return `${a.n < 0 ? MINUS : ""}${commas(Math.floor(top / a.d))} ${top % a.d}/${a.d}`
}
/** In brackets when it is below zero, to follow another sign. */
export const signed = (a: Q, write: (a: Q) => string = decimal): string =>
	a.n < 0 ? `(${write(a)})` : write(a)

/** A times a letter: x, −x, 3x, (3/4)x, 0.5x. */
const term = (a: Q, letter: string, write: (a: Q) => string): string => {
	if (a.d === 1 && a.n === 1) return letter
	const text = write(a)
	return text.includes("/") ? `(${text})${letter}` : `${text}${letter}`
}
/** a × letter + b, as a book writes it: 3x − 4. */
export const linear = (
	a: Q,
	b: Q,
	letter: string,
	write: (a: Q) => string = (x) => (places(x) === undefined ? fraction(x) : decimal(x)),
): string => {
	if (a.n === 0) return write(b)
	const first = a.n < 0 ? MINUS + term(neg(a), letter, write) : term(a, letter, write)
	if (b.n === 0) return first
	return `${first} ${b.n < 0 ? MINUS : "+"} ${write(b.n < 0 ? neg(b) : b)}`
}

const UP = "⁰¹²³⁴⁵⁶⁷⁸⁹"
/** A small raised number: 7 as ⁷, −3 as ⁻³. */
export const raised = (n: number): string =>
	(n < 0 ? "⁻" : "") +
	String(Math.abs(n))
		.split("")
		.map((c) => UP[Number(c)])
		.join("")
/** Raised numbers written as ^7, so what a keyboard can type and what a page prints match. */
export const lowered = (text: string): string =>
	text.replace(
		/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,
		(t) =>
			"^" +
			t
				.split("")
				.map((c) => (c === "⁻" ? "-" : UP.indexOf(c)))
				.join(""),
	)

const ONES =
	"zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
		" ",
	)
const TENS = "- - twenty thirty forty fifty sixty seventy eighty ninety".split(" ")
/** A whole number under a million in words: sixty-one thousand, two hundred seventy. */
export const inWords = (n: number): string => {
	if (n >= 1000) {
		const rest = n % 1000
		return `${inWords(Math.floor(n / 1000))} thousand${rest > 0 ? `, ${inWords(rest)}` : ""}`
	}
	if (n >= 100) {
		const rest = n % 100
		return `${ONES[Math.floor(n / 100)]} hundred${rest > 0 ? ` ${inWords(rest)}` : ""}`
	}
	if (n >= 20) return TENS[Math.floor(n / 10)]! + (n % 10 > 0 ? `-${ONES[n % 10]}` : "")
	return ONES[n]!
}
