import { describe, expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import { COURSE } from "../../course/data"
import {
	boxesToRead,
	writtenLine,
	choicesToRead,
	ladderLine,
	lineRowMax,
	namesToSay,
	soundCardFor,
	spokenLine,
	tilesAreSounds,
	withChoices,
} from "./rules"

const worded = (say: string, ...texts: string[]): Screen => ({
	type: "choose",
	say,
	options: texts.map((text) => ({ text })),
	answer: 0,
})
const choose = (say: string, ...pictures: string[]): Screen => ({
	type: "choose",
	say,
	options: pictures.map((picture) => ({ picture })),
	answer: 0,
})

describe("what the app says aloud", () => {
	test("a question answered by ear names its pictures, so a mop can't pass for a broom", () => {
		expect(spokenLine(choose("Which one starts with /m/?", "mop", "sun"), 0)).toBe(
			"Which one starts with /m/? Mop. Sun.",
		)
		expect(spokenLine(choose("Which one has two claps?", "tiger", "car"), 0)).toContain(
			"Tiger. Car.",
		)
		// not when the question already says them, and not when the picture is itself the question
		expect(
			namesToSay(choose("Mmmonkey or tiger? Which starts with mmm?", "monkey", "tiger")),
		).toEqual([])
		expect(namesToSay(choose("Which one is the cat?", "cat", "dog"))).toEqual([])
	})

	test("the course's rhyme and first-sound questions are all named", () => {
		const screens = [...COURSE.lessons.values()].flatMap((l) => l.interactive?.screens ?? [])
		const asked = screens.filter(
			(s) =>
				s.type === "choose" &&
				/rhymes with|starts with \/|starts with the sound/.test(s.say) &&
				s.options.every((o) => o.picture && !o.text),
		)
		expect(asked.length).toBeGreaterThan(80)
		for (const s of asked) {
			const line = spokenLine(s, 0).toLowerCase()
			expect(line).not.toContain("picture.")
			if (s.type === "choose")
				expect(namesToSay(s).length === 0 || line.length > s.say.length).toBe(true)
		}
	})

	test("choices in words are read to a child who can't read yet, and never answer the question", () => {
		const ask = (say: string, options: object[]) =>
			({ type: "choose", say, options, answer: 0 }) as unknown as Screen
		const helper = ask("The bag rips. What do you do?", [
			{ text: "Help pick them up" },
			{ text: "Walk away" },
		])
		expect(withChoices(helper.say, choicesToRead(helper, "k3"))).toBe(
			"The bag rips. What do you do? Help pick them up. Walk away.",
		)
		expect(choicesToRead(helper, "g2")).toEqual([])
		const book = ask("Which book was it?", [
			{ picture: "egg", text: "Book 1" },
			{ picture: "jump", text: "Book 2" },
		])
		expect(choicesToRead(book, "k3")).toEqual(["Book 1", "Book 2"])
		// numbers of things to count, words to read and sentences to read stay the child's work
		const groups = [{ picture: "cat", dots: 4 }, { picture: "cat", dots: 6 }, { text: "the same" }]
		expect(choicesToRead(ask("Which has more?", groups), "k3")).toEqual([])
		expect(choicesToRead(ask("Find hat.", [{ text: "hat" }, { text: "hot" }]), "k3")).toEqual([])
		const written = [{ text: "The hen is red." }, { text: "the hen is red" }]
		expect(choicesToRead(ask("Tap the sentence that is right.", written), "k3")).toEqual([])
		// an order screen is read as it is shown, not in the right order
		const order = {
			type: "order",
			say: "What comes first?",
			items: [
				{ picture: "bread", text: "Get bread" },
				{ picture: "jam", text: "Put on jam" },
			],
		} as unknown as Screen
		expect(choicesToRead(order, "k2", [1, 0])).toEqual(["Put on jam", "Get bread"])
		expect(choicesToRead(order, "k2")).toEqual([])
	})

	test("the names on boxes are read out, unless the line says them or they are single letters", () => {
		const sort = (say: string, ...bins: string[]) =>
			({ type: "sort", say, bins: bins.map((text) => ({ text })), items: [] }) as unknown as Screen
		expect(boxesToRead(sort("Sort the pictures.", "Characters", "Setting"), "k3")).toEqual([
			"Characters",
			"Setting",
		])
		expect(boxesToRead(sort("Is it a who or a where?", "who", "where"), "k3")).toEqual([])
		expect(boxesToRead(sort("Which letter?", "m", "s"), "k3")).toEqual([])
		expect(boxesToRead(sort("Sort the pictures.", "Characters", "Setting"), "g3")).toEqual([])
		expect(namesToSay(choose("Which one has /a/ in the middle?", "cat", "sun"))).toEqual([
			"cat",
			"sun",
		])
		expect(namesToSay(choose("Which one starts like bird?", "ball", "sun"))).toHaveLength(2)
	})

	test("a screen can say for itself whether its choices are read out", () => {
		const fits = worded("Which word fits: We ate ___ the movie.", "during", "beyond")
		expect(choicesToRead(fits, "g1")).toEqual([])
		expect(choicesToRead({ ...fits, aloud: true }, "g1")).toEqual(["during", "beyond"])
		const long = worded("What next?", "Eat one.", "Walk away.")
		expect(choicesToRead(long, "k3")).toHaveLength(2)
		expect(choicesToRead({ ...long, aloud: false }, "k3")).toEqual([])
	})

	test("a sentence to hear doesn't show the mark that is asked for", () => {
		expect(writtenLine(worded("Listen: Where is the cat?", ".", "?", "!"))).toBe(
			"Listen: Where is the cat __",
		)
		expect(writtenLine(worded("Which one is a question mark?", ".", "?"))).toContain("mark?")
		expect(writtenLine(worded("Listen: Who is it?", "Mom", "Dad"))).toContain("it?")
	})

	test("letters are only called sounds when they are: not in bike, pie or explain", () => {
		for (const word of ["cat", "drum", "sled"]) expect(tilesAreSounds(Array.from(word))).toBe(true)
		expect(tilesAreSounds(["sh", "i", "p"])).toBe(true)
		for (const word of [
			"bike",
			"pie",
			"tree",
			"book",
			"cloud",
			"explain",
			"forty",
			"duck",
			"ship",
			"car",
			"find",
		])
			expect(tilesAreSounds(Array.from(word))).toBe(false)
		const build = (word: string): Screen => ({
			type: "build-word",
			say: "Spell it.",
			word,
			letters: Array.from(word),
		})
		expect(soundCardFor(build("cat"), () => undefined)).toContain("/k/")
		expect(soundCardFor(build("bike"), () => undefined)).toBeUndefined()
	})

	test("after a miss on a rhyme the child is asked to listen, not to look", () => {
		expect(ladderLine(choose("Which one rhymes with goat?", "boat", "dog"), 1, "dog")).toBe(
			"That's dog. Say each name out loud and listen. Boat. Dog.",
		)
	})

	test("an equation is read out when the screen's own line leaves its numbers out", () => {
		const sum = { type: "equation", a: 4, b: 2, op: "+", options: [2, 3], answer: 2 } as const
		const hidden = { ...sum, unknown: "b", resultFirst: true } as const
		expect(spokenLine({ ...hidden, say: "Which number fits?" } as unknown as Screen, 0)).toBe(
			"Which number fits? 6 equals 4 plus what?",
		)
		const story = "Six kids. 4 have hats. How many don't?"
		expect(spokenLine({ ...hidden, say: story } as unknown as Screen, 0)).toBe(story)
	})

	test("a wrong answer is said back as a sentence, whether it is a word or a sentence", () => {
		const s: Screen = { type: "listen", say: "Listen.", hints: ["Touch the bell."] }
		expect(ladderLine({ ...s, hints: ["It rings."] }, 1, "drum")).toBe(
			"That's drum. Here's a clue for the right one. It rings.",
		)
		expect(ladderLine(s, 1, "7")).toBe("That's 7. Touch the bell.")
		expect(ladderLine(s, 1, "Nothing changes")).toBe("You picked: Nothing changes. Touch the bell.")
		expect(ladderLine(s, 1, "went home")).toBe("You picked: went home. Touch the bell.")
		expect(ladderLine(s, 1, "14 - 6 = 8")).toBe("That's 14 - 6 = 8. Touch the bell.")
		expect(ladderLine(s, 1, "It gets louder.")).toBe("You picked: It gets louder. Touch the bell.")
		expect(ladderLine(s, 1, "Nobody is ringing the bell")).toBe(
			"You picked: Nobody is ringing the bell. Touch the bell.",
		)
	})
})

test("a number line wraps sooner on a phone when its numbers are long", () => {
	const by = (from: number, step: number) => Array.from({ length: 11 }, (_, i) => from + i * step)
	expect(lineRowMax(by(0, 1))).toBe(11)
	expect(lineRowMax(by(0, 50))).toBe(8)
	expect(lineRowMax(by(4000, 100))).toBe(5)
})
