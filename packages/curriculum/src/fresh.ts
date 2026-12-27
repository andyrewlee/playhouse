/**
 * Fresh practice: new problems for a lesson's skill, made in code, at three steps.
 *
 * A lesson has a set only when the skill here is that lesson's own skill; most lessons have none. The same
 * skill, step and seed always make the same problems, so a page can be printed again with its answers. All
 * arithmetic is exact, and tests/fresh.test.ts works every kind of problem out a second way.
 */
import type { FreshProblem, FreshSkill, Step } from "./fresh/kit"
import { Dice } from "./fresh/kit"
import { nearly, takes } from "./fresh/answer"
import { GRADE1 } from "./fresh/grade1"
import { GRADE2 } from "./fresh/grade2"
import { GRADE3 } from "./fresh/grade3"
import { GRADE4 } from "./fresh/grade4"
import { GRADE5 } from "./fresh/grade5"
import { GRADE6 } from "./fresh/grade6"
import { GRADE7 } from "./fresh/grade7"
import { GRADE8 } from "./fresh/grade8"

export type { FreshProblem, FreshSkill, Step as FreshStep } from "./fresh/kit"
export { readNumber } from "./fresh/answer"
export { inWords } from "./fresh/number"

export const FRESH_SKILLS: readonly FreshSkill[] = [
	...GRADE1,
	...GRADE2,
	...GRADE3,
	...GRADE4,
	...GRADE5,
	...GRADE6,
	...GRADE7,
	...GRADE8,
]
const BY_ID = new Map(FRESH_SKILLS.map((s) => [s.id, s]))
const BY_LESSON = new Map(FRESH_SKILLS.flatMap((s) => s.lessons.map((l) => [l, s] as const)))

export const FRESH_COUNT = 10
/** Every skill has this many different problems at every step (Grade 1 clocks have only twelve hours). */
export const MAX_FRESH = 12

export const freshSkill = (id: string): FreshSkill | undefined => BY_ID.get(id)

/**
 * The skill a lesson practices. A family can rewrite a lesson, so its standards are looked at too: a lesson
 * that no longer teaches the skill's standard gets no practice of it.
 */
export function freshFor(lesson: {
	readonly id: string
	readonly standards: readonly string[]
}): FreshSkill | undefined {
	const [level, unit, number] = lesson.id.split("-")
	const found = BY_LESSON.get(`${level}-${unit}-${number}`)
	return found?.standards.some((s) => lesson.standards.includes(s)) ? found : undefined
}

/** `count` different problems. */
export function freshSet(
	skill: FreshSkill,
	step: Step,
	seed: number,
	count = FRESH_COUNT,
): FreshProblem[] {
	const r = new Dice(seed)
	const start = r.int(0, 59)
	const seen = new Set<string>()
	const out: FreshProblem[] = []
	for (let tries = 0; out.length < count; tries++) {
		// a kind with no new problem left gives its turn to the next kind
		const turn = start + out.length + Math.floor(tries / 60)
		if (tries > 6000)
			throw new Error(`${skill.id} has no ${count} different problems at step ${step}`)
		const p = skill.make(r, step, turn)
		const key = p.ask + JSON.stringify(p.show ?? "")
		if (seen.has(key)) continue
		seen.add(key)
		out.push(p)
	}
	return out
}

/** What to say about an answer whose value is right but that isn't written the way the problem asked. */
export const nearlyRight = (p: FreshProblem, given: string): string | undefined => {
	if (p.takes?.as !== "number" || !nearly(p.takes, given)) return undefined
	if (p.takes.form === "pi")
		return "You have the coefficient. Multiply it by π to give the exact answer."
	if (p.takes.form === "decimal") return "Right value. Now write it as a decimal."
	if (p.takes.form === "mixed") return "Right value. Now write it as a mixed number."
	if (p.takes.form === "lowest" && given.includes("/")) return "Right value. Now simplify it."
	return "Right value. Now write it as a fraction."
}

/** Whether what was typed or picked answers the problem. */
export const isRight = (p: FreshProblem, given: string): boolean =>
	p.choices ? given === p.answer : p.takes !== undefined && takes(p.takes, given)
