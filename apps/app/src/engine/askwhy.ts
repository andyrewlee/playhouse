/**
 * "How do you know?" moments (docs/socratic-teaching.md section 4): now and then, after a right
 * answer, a short card asks the grown-up to have the child explain or show it again. A child who
 * can explain it or do it again really has it.
 *
 * The card is for the grown-up only: it never blocks the child, and a "Done" tap puts it away.
 * It comes after about 1 in 4 right answers (1 in 8 at K1, where children are 3 and 4, and 1 in 3 in the
 * grade levels, where explaining is part of the standards), only after
 * an answer found without help, and never twice in a row. Pure functions only.
 */
import { EQUATION_WORDS, equationResult, type LevelId, type Screen } from "@playhouse/curriculum"
import type { HintLevel } from "./mastery"

/** How often a right answer brings a card, by level. */
export const ASK_WHY_CHANCE: Record<LevelId, number> = {
	k1: 1 / 8,
	k2: 1 / 4,
	k3: 1 / 4,
	g1: 1 / 3,
	g2: 1 / 3,
	g3: 1 / 3,
	g4: 1 / 3,
	g5: 1 / 3,
	g6: 1 / 3,
	g7: 1 / 3,
	g8: 1 / 3,
}

export interface AskWhyInput {
	level: LevelId
	/** The highest hint step the answer needed: only an answer found without help is asked about. */
	hint: HintLevel
	/** The last right answer brought a card. */
	askedLast: boolean
	/** A number in [0, 1) for this answer (from the seeded random source). */
	roll: number
	/** The parent's setting (Settings: "How do you know?" cards). */
	enabled?: boolean
}

export function shouldAskWhy({
	level,
	hint,
	askedLast,
	roll,
	enabled = true,
}: AskWhyInput): boolean {
	if (!enabled || hint > 0 || askedLast) return false
	return roll < ASK_WHY_CHANCE[level]
}

/** The card's words for a screen the child just got right: one question to ask, and what to look for. */
export function whyPrompt(screen: Screen): string {
	switch (screen.type) {
		case "count":
			return `Ask: "How do you know there are ${screen.answer}?" Let your child count again, touching each one.`
		case "flash":
			return `Ask: "How did you see ${screen.answer} so fast?" Your child might see a small group and some more.`
		case "build":
			return `Ask: "How do you know you made ${screen.target}?" Let your child count them again.`
		case "equation": {
			const result = equationResult(screen)
			const show =
				screen.op === "×" || screen.op === "÷" ? "with counters in equal rows" : "with fingers"
			return `Ask: "How do you know ${screen.a} ${EQUATION_WORDS[screen.op]} ${screen.b} is ${result}?" Let your child show you ${show}.`
		}
		case "number-line":
			return `Ask: "How did you know which number was missing?" Count along the line together.`
		case "model":
			return `Ask: "How does this show it?" Let your child point to each part and say what it means.`
		case "sort":
			return `Ask: "Why does this one go here?" Let your child show you one and say why.`
		case "order":
			return `Ask: "How did you know which one comes first?" Let your child show you again.`
		case "pattern":
			return `Ask: "What repeats? Say the pattern with me." Then ask what comes after that.`
		case "blend":
			return `Ask: "How did you know the word?" Say the sounds slowly together, then fast.`
		case "build-word":
			return `Ask: "Can you spell ${screen.word} again, pointing to each letter?"`
		case "read-word":
			return `Ask: "Can you read it again and point under each letter as you go?"`
		case "place":
			return `Ask: "How did you know where it goes?" Let your child show you with a toy.`
		case "program":
			return `Ask: "How did you know which arrows to use?" Let your child trace the path with a finger.`
		case "debug":
			return `Ask: "How did you know that step was wrong?" Then ask what the right step is.`
		case "teach-robot":
			return `Ask: "How did you know if the robot was right?" Then ask what else could help it learn.`
		case "next-word":
			return `Ask: "How did you know which word comes next?" Then say the line together.`
		case "choose":
			return `Ask: "How did you know it was that one?" Let your child point and tell you.`
		default:
			return `Ask: "How do you know?" Let your child show you again.`
	}
}
