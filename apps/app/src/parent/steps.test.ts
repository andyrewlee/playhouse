import { expect, test } from "bun:test"
import { stepLines } from "./steps"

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
