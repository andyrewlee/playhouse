/** Whether what a child typed is the answer. Every right way to write it is taken. */
import { lowered, q, same, type Q } from "./number"

export type Takes =
	| {
			readonly as: "number"
			readonly value: Q
			readonly percent?: true
			/** What the question asked for, when another way to write the number would not answer it. */
			readonly form?: "lowest" | "fraction" | "mixed" | "decimal" | "pi"
	  }
	/** Several numbers: in this order, or in any. */
	| { readonly as: "list"; readonly values: readonly Q[]; readonly ordered: boolean }
	/** Factor pairs, in any order. */
	| { readonly as: "pairs"; readonly pairs: readonly (readonly [number, number])[] }
	/** a × letter + b with like terms put together. */
	| { readonly as: "linear"; readonly a: Q; readonly b: Q; readonly letter: string }
	| { readonly as: "remainder"; readonly whole: number; readonly left: number }
	| { readonly as: "time"; readonly hour: number; readonly minute: number }
	/** These prime factors, in any order, with powers or without. */
	| { readonly as: "factors"; readonly primes: readonly number[] }
	/** One of these ways to write it, spaces and signs aside, with its factors in any order. */
	| { readonly as: "text"; readonly any: readonly string[] }

const VULGAR = /[¼½¾⅐-⅞]/g
/** One plain way to write what was typed. */
const plain = (typed: string): string =>
	lowered(typed.replace(VULGAR, (c) => ` ${c.normalize("NFKC")}`))
		.replace(/[−–—]/g, "-")
		.replace(/⁄/g, "/")
		.replace(/[·∙*]/g, "×")
		.replace(/≤/g, "<=")
		.replace(/≥/g, ">=")
		.replace(/\s+/g, " ")
		.replace(/ ?\/ ?/g, "/")
		.replace(/\^\((-?\d+)\)/g, "^$1")
		.trim()
		.toLowerCase()

const NUMBER = /^([+-])? ?(?:(\d+) )?(?:(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d+))?)(?: ?\/ ?(\d+))?$/

/** The number written, or undefined: 12, 1,200, −3, 0.5, .5, 3/4, 1 1/2. */
export function readNumber(typed: string): Q | undefined {
	const m = NUMBER.exec(plain(typed))
	if (!m) return undefined
	const [, sign, whole, top = "", places, bottom] = m
	const digits = top.replace(/,/g, "")
	if (digits === "" && !places) return undefined
	if (bottom !== undefined && (places !== undefined || Number(bottom) === 0)) return undefined
	if (whole !== undefined && bottom === undefined) return undefined
	const long = digits + (places ?? "")
	if (long.length > 15 || (bottom?.length ?? 0) > 9 || (whole?.length ?? 0) > 6) return undefined
	const d = bottom !== undefined ? Number(bottom) : 10 ** (places?.length ?? 0)
	const n = Number(long) + Number(whole ?? 0) * d
	return q(sign === "-" ? -n : n, d)
}

/** A unit behind a number: miles, cm², mi/h, or the "/lb" of $3/lb. What is left over (R2) and π are no units. */
const UNIT = /(\d\)?)\.? ?(?:°|%|¢|(?!r ?\d|pi\b)\/?[a-z][a-z .]*(?:\/[a-z][a-z .]*)?\^?[23]?)$/

/** Without a letter and equals in front, a money sign, a unit behind, or brackets round the number. */
const bare = (typed: string): string =>
	plain(typed)
		.replace(/^[a-z] ?= ?/, "")
		.replace(/^(-?) ?\$ ?/, "$1")
		.replace(UNIT, "$1")
		.replace(/^(-?) ?\( ?(-?[^()]+?) ?\)(\/\d+)?$/, "$1$2$3")
		// "3 and 1/2", and the end of a sentence
		.replace(/(\d) and (?=\d+\/\d)/, "$1 ")
		.replace(/(\d)\.$/, "$1")

const lowest = (typed: string): boolean => {
	const m = /(\d+) ?\/ ?(\d+)$/.exec(typed)
	return !m || q(Number(m[1]), Number(m[2])).d === Number(m[2])
}

/** A typed x is a times sign, unless x is the letter of the answer; then only with space around it, between two numbers. */
const timesFor = (text: string, letter?: string): string =>
	letter === "x" ? text.replace(/(?<=[\d)]) x (?=[\d(])/g, "×") : text.replace(/x/g, "×")

const LINEAR_TERM = /([+-]?)(?:\((-?[\d.,]+(?:\/\d+)?)\)|([\d.,]+(?:\/\d+)?))?([a-z])?(?:\/(\d+))?/y

/** Reads 3x − 4, −4 + 3x, (3/4)x or x/2. Two terms of the same kind are not put together, so not taken. */
function readLinear(typed: string, letter: string): { a: Q; b: Q } | undefined {
	const text = timesFor(plain(typed), letter)
		.replace(/ /g, "")
		.replace(/^y=/, "")
		.replace(/^\(([^()]+)\)$/, "$1")
		// x × 5 is 5x
		.replace(/([a-z])×([\d.]+(?:\/\d+)?)/g, "$2$1")
		.replace(/×/g, "")
		.replace(/\+-|-\+/g, "-")
		.replace(/--/g, "+")
	let [a, b]: [Q | undefined, Q | undefined] = [undefined, undefined]
	LINEAR_TERM.lastIndex = 0
	let at = 0
	while (at < text.length) {
		LINEAR_TERM.lastIndex = at
		const m = LINEAR_TERM.exec(text)
		if (!m || m[0] === "" || (at > 0 && m[1] === "")) return undefined
		const [, sign, inside, number, name, under] = m
		if (name !== undefined && name !== letter) return undefined
		const size = inside ?? number
		if (size === undefined && name === undefined) return undefined
		const read = size === undefined ? q(1) : readNumber(size)
		if (!read) return undefined
		const denominator = read.d * Number(under ?? 1)
		if (!Number.isSafeInteger(denominator) || denominator === 0) return undefined
		const value = q(sign === "-" ? -read.n : read.n, denominator)
		if (name !== undefined) {
			if (a) return undefined
			a = value
		} else {
			if (b) return undefined
			b = value
		}
		at = LINEAR_TERM.lastIndex
	}
	return at === 0 ? undefined : { a: a ?? q(0), b: b ?? q(0) }
}

const ordered = (values: readonly Q[]) => [...values].sort((a, b) => a.n / a.d - b.n / b.d)

const squeezed = (text: string, letter?: string): string =>
	timesFor(plain(text), letter)
		.replace(/ /g, "")
		.replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
		.replace(/(?<!\d)\.(?=\d)/g, "0.")
		// 4.0 × 10³
		.replace(/(\.\d*?)0+(?=×10\^)/g, "$1")
		.replace(/\.(?=×)/g, "")

const FACTOR = /^(?:\([^()]+\)|-?[\d.,/]*[a-z]?(?:\^-?\d+)?)$/
/** A product with its factors in one order, so 3(y + 5) and (y + 5) × 3 are the same. Anything else as it is. */
const inOrder = (text: string): string => {
	const factors = text.match(/\([^()]*\)|[^()×]+/g) ?? []
	const whole = factors.every((f, i) => FACTOR.test(f) && (i === 0 || !f.startsWith("-")))
	if (factors.length < 2 || !whole) return text
	return factors.toSorted().join("×")
}

/** 2^2 × 3 as 2, 2, 3, or undefined when it isn't a product of whole numbers. */
const readFactors = (typed: string): number[] | undefined => {
	const parts = squeezed(typed).replace(/\)\(/g, "×").replace(/[()]/g, "").split("×")
	const read = parts.map((part) => /^(\d{1,6})(?:\^(\d{1,2}))?$/.exec(part))
	if (!read.every((m) => m !== null)) return undefined
	return read.flatMap((m) => Array.from({ length: Number(m[2] ?? 1) }, () => Number(m[1])))
}

/** The right number, not yet in lowest terms (or not written the way it was asked for). */
export function nearly(want: Takes, typed: string): boolean {
	if (want.as !== "number" || want.form === undefined || takes(want, typed)) return false
	return takes(
		{ as: "number", value: want.value, ...(want.percent ? { percent: true } : {}) },
		typed,
	)
}

export function takes(want: Takes, typed: string): boolean {
	const text = plain(typed)
	if (text === "") return false
	switch (want.as) {
		case "number": {
			// Percent changes the quantity. A variable after a number changes the expression.
			if ((text.includes("%") && !want.percent) || /\d ?[xyz]$/i.test(text)) return false
			let words = text
			if (want.form === "pi") {
				if (!/(π|pi)/.test(words)) return false
				words = words
					// (200π)/3 and π × 20
					.replace(/^\(([\d.,/ ]+?) ?×? ?(?:π|pi)\)(?=\/)/, "$1π")
					.replace(/^(?:π|pi) ?[×x]? ?(\d[\d.,/]*)/, "$1π")
				// 4π/3 and (4/3)π are the same
				const m =
					/^(?:\(([+\-\d.,/ ]+)\)|([+\-\d.,/ ]*?)) ?(?:×|x)? ?(?:π|pi)(?: ?\/ ?(\d+))?(?: ?(?:cubic |square )?(?:mm|cm|km|m|in|ft|yd|inches|feet|yards|meters|centimeters|units)(?:\^[23])?)?$/.exec(
						words,
					)
				if (!m) return false
				const coefficient = (m[1] ?? m[2] ?? "").trim() || "1"
				words = m[3] ? `${coefficient}/${m[3]}` : coefficient
			}
			const written = bare(words)
			const got = readNumber(written)
			if (!got || !same(got, want.value)) return false
			if (want.form === "decimal") return !written.includes("/")
			if (want.form === "fraction") return written.includes("/")
			// 2 2/4, not 10/4 or 2.5
			if (want.form === "mixed") {
				const mixed = /^-?([1-9]\d*) (\d+)\/(\d+)$/.exec(written)
				return !!mixed && Number(mixed[2]) > 0 && Number(mixed[2]) < Number(mixed[3])
			}
			if (want.form === "lowest") return !written.includes(".") && lowest(written)
			return true
		}
		case "list": {
			// "405, 1,215" is two numbers, and so is "405,1215"
			const both = text.replace(/^(?:[a-z] ?= ?)?(?:±|\+\/-) ?(.+)$/, "$1, -$1")
			const got = [/ ?(?:, |;|\b(?:and|or)\b|&) ?/, / ?(?:,|;|\b(?:and|or)\b|&) ?/]
				.map((between) =>
					both
						.replace(/[()]/g, "")
						.split(between)
						.filter((t) => t !== "")
						.map((t) => readNumber(bare(t))),
				)
				.find((all) => all.length === want.values.length && all.every((v) => v))
			if (!got) return false
			const [mine, right] = want.ordered
				? [got as Q[], want.values]
				: [ordered(got as Q[]), ordered(want.values)]
			return mine.every((v, i) => same(v, right[i]!))
		}
		case "pairs": {
			const got = text.split(/ ?(?:,|;|\band\b) ?/).filter((t) => t !== "")
			const names = got.map((t) => {
				const m = /^(\d+) ?(?:×|x|by) ?(\d+)$/.exec(t)
				return m ? [Number(m[1]), Number(m[2])].sort((a, b) => a - b).join("×") : ""
			})
			const right = want.pairs.map((p) => [...p].sort((a, b) => a - b).join("×"))
			return (
				new Set(names).size === names.length && [...names].sort().join() === right.sort().join()
			)
		}
		case "linear": {
			const got = readLinear(typed, want.letter)
			return got !== undefined && same(got.a, want.a) && same(got.b, want.b)
		}
		case "remainder": {
			const m = /^(\d[\d,]*)(?: ?(?:r|remainder|r\.) ?(\d+))?$/.exec(text)
			return (
				m !== null &&
				Number(m[1]!.replace(/,/g, "")) === want.whole &&
				Number(m[2] ?? 0) === want.left
			)
		}
		case "time": {
			const m = /^(\d{1,2}) ?[:.] ?(\d{2})(?: ?[ap]\.?m\.?)?$/.exec(text)
			return m !== null && Number(m[1]) === want.hour && Number(m[2]) === want.minute
		}
		case "factors": {
			const got = readFactors(typed)?.toSorted((a, b) => a - b)
			return got !== undefined && got.join() === want.primes.toSorted((a, b) => a - b).join()
		}
		case "text": {
			const letter = want.any.some((a) => a.includes("x")) ? "x" : undefined
			const mine = inOrder(squeezed(typed, letter))
			return want.any.some((a) => inOrder(squeezed(a, letter)) === mine)
		}
	}
}
