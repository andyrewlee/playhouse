import { expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import { screenProblems } from "../src/lib/screens"

/** More than a page can draw: a slip in a family's own screens must not freeze the child's lesson. */
const TOO_MANY: Record<string, Screen> = {
	count: {
		type: "count",
		say: "How many?",
		picture: "apple",
		count: 1e8,
		options: [1e8],
		answer: 1e8,
	},
	build: { type: "build", say: "Make it.", target: 1e8, container: "plate", item: "apple" },
	line: { type: "number-line", say: "What is missing?", from: 0, to: 1e8, missing: [3] },
	dots: { type: "show", say: "Look.", show: { dots: 1e8 } },
	look: { type: "say-aloud", say: "Look.", look: { picture: "apple", dots: 1e8 } },
	half: { type: "show", say: "Look.", show: { dots: 2.5 } },
}
for (const [name, screen] of Object.entries(TOO_MANY))
	test(`a screen with too much to draw is refused: ${name}`, () =>
		expect(screenProblems(screen).join()).toContain("100"))

test("a long number line in big steps is fine", () =>
	expect(
		screenProblems({
			type: "number-line",
			say: "Go on.",
			from: 0,
			to: 1000,
			step: 100,
			missing: [300],
		}),
	).toEqual([]))
