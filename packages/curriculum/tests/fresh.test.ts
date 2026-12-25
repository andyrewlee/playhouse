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

	test("a right value not written as asked says what is left to do", () => {
		const ask = (form: "lowest" | "decimal"): FreshProblem => ({
			ask: "",
			answer: "",
			takes: { as: "number", value: { n: 31, d: 50 }, form },
		})
		expect(nearlyRight(ask("lowest"), "62/100")).toBe("Right value. Now simplify it.")
		expect(nearlyRight(ask("lowest"), "0.62")).toBe("Right value. Now write it as a fraction.")
		expect(nearlyRight(ask("decimal"), "31/50")).toBe("Right value. Now write it as a decimal.")
		expect(nearlyRight(ask("lowest"), "31/50")).toBeUndefined()
		expect(nearlyRight(ask("lowest"), "61/100")).toBeUndefined()
	})
})
