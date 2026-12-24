import type { Screen } from "./course"

type EquationScreen = Extract<Screen, { type: "equation" }>

/** An equation screen's operation: "+", "-", "×" (U+00D7) or "÷" (U+00F7). */
export type EquationOp = EquationScreen["op"]

export const EQUATION_OPS: readonly EquationOp[] = ["+", "-", "×", "÷"]

/** The sign printed and shown for each operation (a true minus sign, U+2212, for "-"). */
export const EQUATION_SIGNS: Record<EquationOp, string> = { "+": "+", "-": "−", "×": "×", "÷": "÷" }

/** The words the app speaks and parent text uses for each operation. */
export const EQUATION_WORDS: Record<EquationOp, string> = {
	"+": "plus",
	"-": "take away",
	"×": "times",
	"÷": "divided by",
}

/** a op b. For "÷" this is a / b, which may not be a whole number; equationProblem says when a fact is not allowed. */
export function equationResult(e: Pick<EquationScreen, "a" | "b" | "op">): number {
	switch (e.op) {
		case "+":
			return e.a + e.b
		case "-":
			return e.a - e.b
		case "×":
			return e.a * e.b
		case "÷":
			return e.a / e.b
	}
}

/**
 * Why a fact can't be shown, or undefined when it can: a division by zero, a division with a remainder, or a result
 * below zero. (The answer slot is checked separately.)
 */
export function equationProblem(e: Pick<EquationScreen, "a" | "b" | "op">): string | undefined {
	if (e.op === "÷") {
		if (e.b === 0) return "divides by zero"
		if (!Number.isInteger(e.a / e.b)) return "has a remainder"
	}
	return equationResult(e) < 0 ? "is below zero" : undefined
}
