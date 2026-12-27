import { describe, expect, test } from "bun:test"
import * as fs from "node:fs"
import * as path from "node:path"
import {
	FRESH_SKILLS,
	freshFor,
	freshSet,
	freshSkill,
	isRight,
	MAX_FRESH,
	nearlyRight,
	type FreshProblem,
} from "../src/fresh"
import { printed, R, solve, type Solved } from "./fresh-solver"

// `FRESH_SEEDS=3000 bun test fresh` tries more; the number kept here is quick.
const SEEDS = Number(process.env.FRESH_SEEDS ?? 8)
const STEPS = [1, 2, 3] as const
const pair = (all: readonly R[]) => all.join(", ")

/** The answer worked out the second way, written as a child could type it. */
const typed = (p: FreshProblem, s: Solved): string => {
	if ("words" in s) return s.words
	if ("all" in s) return pair(s.all)
	if ("linear" in s)
		return `${String(s.linear[0])}${s.letter} + ${String(s.linear[1])}`
			.replace(/^(-?\d+\/\d+)/, "($1)")
			.replace("+ -", "- ")
	const form = p.takes?.as === "number" ? p.takes.form : undefined
	return form === "decimal"
		? s.number.decimal()
		: form === "pi"
			? `${String(s.number)}π`
			: form === "mixed"
				? s.number.mixed()
				: String(s.number)
}

/** What is wrong with a problem, or undefined. */
const problemWith = (p: FreshProblem): string | undefined => {
	const s = solve(p)
	const answer = typed(p, s)
	if (p.choices) {
		if (p.answer !== answer) return `the answer is ${answer}`
		if (new Set(p.choices).size !== p.choices.length) return "a choice is there twice"
		return p.choices.some((c) => c !== answer && isRight(p, c))
			? "a wrong choice is taken"
			: undefined
	}
	if (!isRight(p, answer)) return `${answer} is right and not taken`
	// each way the answer key prints it
	if ("number" in s) {
		const ways = printed(p.answer)
		if (ways.length === 0 || ways.some((v) => !v.is(s.number)))
			return `the key says ${p.answer}, not ${String(s.number)}`
	}
	const [, first, second = first] = /^(.*?)(?: \(or (.*?)\)(?: .*)?| \(the \d+ repeats\))?$/.exec(
		p.answer,
	)!
	for (const way of [first!, second!])
		if (!isRight(p, way)) return `the key prints ${way}, which is not taken`
	const off =
		"number" in s
			? [
					s.number.plus(1),
					s.number.minus(2),
					s.number.times(-1).minus(1),
					s.number.plus(new R(1, 10)),
				]
					.filter((v) => !v.is(s.number))
					.map(String)
			: ["no", "no idea", `${answer}1`]
	return off.concat("").find((w) => isRight(p, w)) === undefined
		? undefined
		: "a wrong answer is taken"
}

describe("fresh practice", () => {
	for (const skill of FRESH_SKILLS)
		test(`${skill.id}: every answer matches a second calculation`, () => {
			for (const step of STEPS)
				for (let seed = 1; seed <= SEEDS; seed++) {
					const set = freshSet(skill, step, seed * 7919)
					expect(new Set(set.map((p) => p.ask + JSON.stringify(p.show))).size).toBe(set.length)
					for (const p of set) {
						let wrong: string | undefined
						try {
							wrong = problemWith(p)
							// words a child reads: one of a thing is not "1 things", and nothing is left unsaid
							if (
								/undefined|NaN|Infinity|e[+-]\d|\.\d{9}|  |(^|[^\d.,/:] ?)1 (?!is\b|as\b|less\b|repeats\b|cross\b)[a-z]+s\b|\b(1 children|1 people)\b/.test(
									`${p.ask} => ${p.answer}`,
								)
							)
								wrong ??= "it reads badly"
						} catch (e) {
							wrong = (e as Error).message
						}
						if (wrong)
							throw new Error(
								`${skill.id} step ${step} seed ${seed * 7919}: "${p.ask}" => "${p.answer}": ${wrong}`,
							)
					}
				}
		})

	test("the same seed makes the same set, and another seed another", () => {
		const skill = freshSkill("g5-add-unlike")!
		expect(freshSet(skill, 2, 41)).toEqual(freshSet(skill, 2, 41))
		expect(freshSet(skill, 2, 41)).not.toEqual(freshSet(skill, 2, 42))
	})

	test("every skill has the most a page can ask for, and signs always have a line to go on", () => {
		for (const skill of FRESH_SKILLS)
			for (const step of [1, 2, 3] as const)
				for (const seed of [3, 41, 999_999])
					for (const p of freshSet(skill, step, seed, MAX_FRESH))
						if (p.choices?.includes("<")) {
							expect(p.choices).toEqual(["<", "=", ">"])
							expect(p.ask).toContain(" ___ ")
						}
	})

	test("takes other right ways to write an answer", () => {
		const answers = (value: FreshProblem["takes"]) => (text: string) =>
			isRight({ ask: "", answer: "", takes: value }, text)
		const half = answers({ as: "number", value: { n: 3, d: 2 } })
		for (const text of [
			"3/2",
			"1 1/2",
			"1½",
			"1.5",
			"1.50",
			"6/4",
			" 1  1/2 ",
			"x = 1.5",
			"1 1/2 miles",
			"$1.50",
		])
			expect([text, half(text)]).toEqual([text, true])
		for (const text of ["", "1", "1/2", "-1.5", "15", "1.5.0", "11/2", "3/0"])
			expect([text, half(text)]).toEqual([text, false])
		const big = answers({ as: "number", value: { n: -1234, d: 1 } })
		for (const text of ["-1234", "\u22121,234", "-1,234.0"])
			expect([text, big(text)]).toEqual([text, true])
		const lowest = answers({ as: "number", value: { n: 3, d: 4 }, form: "lowest" })
		expect([lowest("3/4"), lowest("6/8"), lowest("0.75")]).toEqual([true, false, false])
		const wholeAndPart = answers({ as: "number", value: { n: 5, d: 2 }, form: "mixed" })
		for (const [text, right] of [
			["2 2/4", true],
			["2 1/2", true],
			["2 and 1/2", true],
			["2½", true],
			["10/4", false],
			["0 5/2", false],
			["1 3/2", false],
			["2.5", false],
		] as const)
			expect([text, wholeAndPart(text)]).toEqual([text, right])
		const pi = answers({ as: "number", value: { n: 4, d: 3 }, form: "pi" })
		for (const text of ["(4/3)\u03c0", "4\u03c0/3", "4/3 pi", "4/3 \u00d7 \u03c0 cubic cm"])
			expect([text, pi(text)]).toEqual([text, true])
		expect(pi("4/3")).toBe(false)
		const line = answers({ as: "linear", a: { n: 3, d: 1 }, b: { n: -4, d: 1 }, letter: "x" })
		for (const text of ["3x - 4", "3x\u22124", "-4 + 3x", "y = 3x - 4"])
			expect([text, line(text)]).toEqual([text, true])
		for (const text of ["3x + 4", "3x", "2x + x - 4", "3y - 4"])
			expect([text, line(text)]).toEqual([text, false])
		const list = answers({
			as: "list",
			values: [405, 1215].map((n) => ({ n, d: 1 })),
			ordered: true,
		})
		for (const text of ["405, 1,215", "405,1215", "405 and 1215", "(405, 1215)"])
			expect([text, list(text)]).toEqual([text, true])
		expect(list("1215, 405")).toBe(false)
	})

	test("takes what a keyboard can type: x for times, spaces, brackets, units and factors in any order", () => {
		const n = (top: number, d = 1) => ({ n: top, d })
		const num = (top: number, d = 1, form?: "lowest" | "pi" | "decimal") =>
			({ as: "number", value: n(top, d), ...(form ? { form } : {}) }) as const
		const text = (...any: string[]) => ({ as: "text", any }) as const
		const primes = { as: "factors", primes: [2, 2, 3, 3] } as const
		const both = { as: "list", values: [n(4), n(-4)], ordered: false } as const
		const line = (a: number, b: number, letter: string) =>
			({ as: "linear", a: n(a), b: n(b), letter }) as const
		const cases: Array<[FreshProblem["takes"], string[], string[]]> = [
			[
				primes,
				[
					"2 x 2 x 3 x 3",
					"2x2x3x3",
					"3*2*3*2",
					"2^2 x 3^2",
					"3^2 * 2^2",
					"3² × 2²",
					"2 × 2 × 3^2",
					"(2^2)(3^2)",
				],
				["36", "4 x 9", "6^2", "2 x 3", "2^2 + 3^2", "", "2 x 2 x 9"],
			],
			[
				text("6(2 + 5)", "6(5 + 2)"),
				["6 x (2+5)", "6*(5+2)", "(2+5)6", "(2 + 5) x 6"],
				["6(2-5)", "6+(2+5)", "(2+5)-6", "2(6+5)", "42"],
			],
			[text("3(y + 5)"), ["3 x (y+5)", "(y+5)3", "(y + 5) * 3"], ["3y+5", "-3(y+5)", "(y+5)-3"]],
			[text("3(x + 5)"), ["3 x (x+5)", "(x+5)3", "3*(x+5)"], ["3x+5", "3(x-5)"]],
			[text("x > 4", "4 < x"), ["x>4", "4 < x"], ["x<4", "x>=4", "× > 4"]],
			[num(1, 2), ["1 / 2", "1/2", ".5", "(1/2)"], ["1 2", "2/1", "1 / 3"]],
			[num(7, 2), ["3 and 1/2", "3 1/2", "3.5"], ["3 and 1", "31/2"]],
			[num(-7), ["(-7)", "-7", "- 7", "x = (-7)"], ["7", "(7)"]],
			[num(-3, 4, "lowest"), ["-(3/4)", "(-3)/4", "-3/4"], ["(-6/8)", "-(6/8)", "3/4"]],
			[
				num(60),
				["60.", "60 mi/h", "60 miles/hour", "60 miles per hour", "60 mi / h"],
				["60/2", "60 pi", "6"],
			],
			[num(5), ["5 cm", "5 r"], ["5 r2", "5 R 2", "5%", "5x", "5 y"]],
			[num(3), ["$3/lb", "$3 / lb", "3 dollars", "$3.00"], ["$3/2"]],
			[
				both,
				["±4", "4 or -4", "x = 4 or x = -4", "-4 and 4", "+/-4", "x = ±4"],
				["4", "-4", "±5", "4, 4"],
			],
			[
				text("9 × 10⁻⁷"),
				["9 x 10^(-7)", "9*10^-7", "9.0 x 10^-7", "9x10^-7"],
				["9 x 10^7", "90 x 10^-8", "9 x 10 - 7"],
			],
			[text("6⁵"), ["6^(5)", "6^5"], ["5^6", "6 x 5", "6 x 6 x 6 x 6 x 6"]],
			[line(-1, -13, "n"), ["-n + -13", "-n - 13", "(-n-13)", "-13 - n"], ["-n + 13", "n - 13"]],
			[line(3, 4, "y"), ["(3y+4)", "y*3 + 4", "3 x y + 4"], ["3(y+4)", "3y-4"]],
			[line(5, 0, "x"), ["x*5", "5*x", "5x"], ["x+5", "5", "x/0", "x/9999999999999999999999"]],
			[num(200, 3, "pi"), ["(200 pi)/3", "200π/3", "(200/3) x pi"], ["200/3", "200 pi"]],
			[
				num(20, 1, "pi"),
				["pi*20", "20 pi", "20 x π", "pi x 20 cm"],
				["20", "pi/20", "2 pi", "20π²", "20π + 1", "20ππ", "20π/0", "20π×3", "(20π"],
			],
		]
		const wrong = cases.flatMap(([takes, yes, no]) => {
			const marked = (typed: string) => isRight({ ask: "", answer: "", takes }, typed)
			return [
				...yes.filter((t) => !marked(t)).map((t) => `refused ${t}`),
				...no.filter(marked).map((t) => `took ${t}`),
			]
		})
		expect(wrong).toEqual([])
	})

	test("each lesson has one skill at most, and shares its standard", () => {
		const content = path.join(import.meta.dir, "../../../content")
		const lessons = FRESH_SKILLS.flatMap((s) => s.lessons.map((l) => ({ s, l })))
		expect(new Set(lessons.map((x) => x.l)).size).toBe(lessons.length)
		expect(new Set(FRESH_SKILLS.map((s) => s.id)).size).toBe(FRESH_SKILLS.length)
		const missed = lessons.filter(({ s, l }) => {
			const [level, unit] = l.split("-") as [string, string]
			const units = path.join(content, level, "units")
			const dir = path.join(
				units,
				fs.readdirSync(units).find((d) => d.startsWith(`${unit}-`)) ?? "",
				"lessons",
			)
			const file = fs.readdirSync(dir).find((f) => f.startsWith(`${l}-`) && f.endsWith(".json"))
			if (!file) return true
			const lesson = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as {
				id: string
				standards: string[]
			}
			return freshFor(lesson) !== s
		})
		expect(missed.map((x) => x.l)).toEqual([])
	})

	test("a lesson that no longer teaches the standard has no practice", () => {
		expect(
			freshFor({ id: "g3-m05-l01-round-to-the-nearest-ten", standards: ["3.NBT.A.1"] })?.id,
		).toBe("g3-round-ten")
		expect(
			freshFor({ id: "g3-m05-l01-round-to-the-nearest-ten", standards: ["3.MD.A.1"] }),
		).toBeUndefined()
		expect(freshFor({ id: "g3-r01-l01-anything", standards: ["3.NBT.A.1"] })).toBeUndefined()
	})

	test("a percent sign needs a percent question and pi needs specific feedback", () => {
		const p: FreshProblem = {
			ask: "Write 1/5 as a percent",
			answer: "20%",
			takes: { as: "number", value: { n: 20, d: 1 }, percent: true },
		}
		expect(isRight(p, "20%")).toBe(true)
		expect(isRight(p, "20")).toBe(true)
		const volume: FreshProblem = {
			ask: "Find the volume in terms of π",
			answer: "160π",
			takes: { as: "number", value: { n: 160, d: 1 }, form: "pi" },
		}
		expect(isRight(volume, "160π cm³")).toBe(true)
		expect(nearlyRight(volume, "160")).toContain("π")
	})
	test("a right value not written as asked says what is left to do", () => {
		const ask = (form: "lowest" | "decimal" | "mixed"): FreshProblem => ({
			ask: "",
			answer: "",
			takes: { as: "number", value: { n: 31, d: 50 }, form },
		})
		expect(nearlyRight(ask("lowest"), "62/100")).toBe("Right value. Now simplify it.")
		expect(nearlyRight(ask("lowest"), "0.62")).toBe("Right value. Now write it as a fraction.")
		expect(nearlyRight(ask("decimal"), "31/50")).toBe("Right value. Now write it as a decimal.")
		expect(nearlyRight(ask("lowest"), "31/50")).toBeUndefined()
		expect(nearlyRight(ask("mixed"), "31/50")).toBe("Right value. Now write it as a mixed number.")
		expect(nearlyRight(ask("lowest"), "61/100")).toBeUndefined()
	})
})
