import { describe, expect, test } from "bun:test"
import { standsAlone } from "./alone"

const literacy = { strand: "literacy" } as const
const math = { strand: "math" } as const

describe("a question asked on its own", () => {
	test("what only a story, a chart or the screen before can answer is left out", () => {
		for (const say of [
			"What did the hen bake?",
			"Who ran to the pit?",
			"Listen to the question about the story. Tap the answer. Where did the hen hide?",
			"Put Pip's pages in order.",
			"Which story does each setting detail come from?",
			"What is the overall structure of Why the Ground Shakes?",
			"The story never says it outright. What kind of shop did Mr. Haddad most likely have?",
			"Tap its twin.",
			"Which picture goes with the picture?",
			"Think back. Before the walk, did it rain or did it snow?",
			"Compare Poppy and Benny. How were Poppy and Benny the same?",
			"Pip's friend asked who lives in the house. What did Pip add?",
		])
			expect([say, standsAlone(literacy, say)]).toEqual([say, false])
		for (const say of [
			"How many kids like grapes?",
			"Which number is right under 12 on the chart?",
			"On the same strawberry graph, what does the point (1, 4) tell you?",
			"Use the graph.",
			"Where did Hen look first? Under the...",
			"Hen looked behind something. Tap the thing Hen looked behind.",
		])
			expect([say, standsAlone(math, say)]).toEqual([say, false])
	})

	test("a question that tells what it asks about stays, and so does what everyone can know", () => {
		for (const say of [
			"Kai laughed and shouted, 'Again!' How did Kai feel at the end?",
			"Read: The drips will lead us to the cake. What does lead mean here?",
			"Which word fits: The dogs ___ fast.",
			"log Which one rhymes with log?",
			"Read each word. Does it need a capital letter?",
			"Which one starts with the sound t?",
			"Put the story of the seed in order.",
		])
			expect([say, standsAlone(literacy, say)]).toEqual([say, true])
		for (const say of [
			"What was the most common cause of death on the trail?",
			"The chart shows 7 cats and 4 dogs. How many more cats than dogs?",
			"Which point is on the graph of y = 2x + 1?",
		])
			expect([say, standsAlone({ strand: "history" }, say)]).toEqual([say, true])
	})

	test("one that sends the child back to what was read is left out", () => {
		for (const say of [
			"Is the answer right there in one sentence, or do you have to put clues together?",
			"Where does each sentence come from? Paper-making moved west from China.",
			"Who uses each fact?",
			"Who rang a bell at the end? Ring, ring! Who rang the bell?",
			"Put Poppy's story in order: first, next, last.",
		])
			expect([say, standsAlone(literacy, say)]).toEqual([say, false])
	})

	test("a question that brings its picture may be about it", () => {
		const say = "How many kids like grapes?"
		expect(standsAlone(math, say)).toBe(false)
		expect(standsAlone(math, say, true)).toBe(true)
		expect(standsAlone(literacy, "Which word goes with the picture?", true)).toBe(true)
	})
})
