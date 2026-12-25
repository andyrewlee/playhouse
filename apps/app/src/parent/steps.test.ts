import { expect, test } from "bun:test"
import { answerRuns, stepLines } from "./steps"

test("numbered steps each get a line", () => {
	expect(stepLines("You need: a teddy. 1. Say hello. 2. Hide it. 3. Ask where.")).toBe(
		"You need: a teddy.\n1. Say hello.\n2. Hide it.\n3. Ask where.",
	)
	expect(stepLines("1. One.\n2. Two.")).toBe("1. One.\n2. Two.")
})

test("a number that ends a sentence is not a step", () => {
	for (const same of ["Count to 1. Then stop.", "Put out 3. Say how many.", "Ask why.", ""])
		expect(stepLines(same)).toBe(same)
})

test("a run of numbered answers can't be read as more answers", () => {
	expect(answerRuns("Answers: 1. 7. 2. 13. 3. 12. Well done.")).toBe(
		"Answers: **1)** 7. **2)** 13. **3)** 12. Well done.",
	)
	expect(
		answerRuns("**Answers:** 1. 12. You have 10 and 2. 2. It is 6. 3. 11. Ana has fewer."),
	).toBe("**Answers:** **1)** 12. You have 10 and 2. **2)** It is 6. **3)** 11. Ana has fewer.")
	// an answer that is itself a number, right before the next item
	expect(answerRuns("1. Yes. 2. 3. 3. 4. 4. No.")).toBe(
		"**1)** Yes. **2)** 3. **3)** 4. **4)** No.",
	)
	// a real list, one to a line, stays a list, and so does ordinary prose
	const list = "1. Say hello.\n2. Hide it.\n3. Look."
	expect(answerRuns(list)).toBe(list)
	expect(answerRuns("Count to 3. Then stop at 10. Go.")).toBe("Count to 3. Then stop at 10. Go.")
})
