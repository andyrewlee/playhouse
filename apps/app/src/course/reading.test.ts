import { expect, test } from "bun:test"
import { readingOf } from "./reading"

const lesson = (heading: string, markdown: string) => ({ teacherEdition: [{ heading, markdown }] })

test("a lesson's passage is kept for the child, without the lines for the grown-up", () => {
	expect(
		readingOf(
			lesson(
				"Reading passage",
				"Your child reads this story aloud on day 1.\n\n### The Red Kite\n\nJin has a kite.\n\nIt can fly.",
			),
		),
	).toBe("### The Red Kite\n\nJin has a kite.\n\nIt can fly.")
	expect(readingOf(lesson("Day 1: Teach", "Read it."))).toBeNull()
	expect(
		readingOf(lesson("Reading passage", "Copy this mini-book onto the folded pages.")),
	).toBeNull()
})
