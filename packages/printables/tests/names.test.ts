import { expect, test } from "bun:test"
import { cardName, named, withNames } from "../src/names"

const titles = new Map([
	["k3-m01", "Number Sense Warm-Up"],
	["k3-m01-l03", "How many? Counting up to 10"],
	["k2-u01-l01", "Rhyme Time"],
])

test("an id in a sentence becomes the lesson's or unit's name", () => {
	expect(named("Revisit k3-m01-l03, then `k3-m01-check`.", titles)).toBe(
		'Revisit "How many? Counting up to 10", then "Number Sense Warm-Up: unit check".',
	)
})

test("a name already beside its id is said once", () => {
	expect(named("Play Rhyme Time (k2-u01-l01) again.", titles)).toBe("Play Rhyme Time again.")
	expect(named("| k2-u01-l01 Rhyme Time | 5 |", titles)).toBe("| Rhyme Time | 5 |")
	expect(named("**k2-u01-l01** Rhyme Time", titles)).toBe("**Rhyme Time**")
})

test("files and ids of another level stay", () => {
	for (const t of ["pdf/k3-m01-l03.pdf", "k3-m01-l03.pdf", "Look back at g1-m01-l01."])
		expect(named(t, titles)).toBe(t)
})

test("only prose changes in a copy", () => {
	const unit = { id: "k3-m01", guide: [{ heading: "After k3-m01", markdown: "k3-m01-l03" }] }
	expect(withNames(unit, titles)).toEqual({
		id: "k3-m01",
		guide: [{ heading: 'After "Number Sense Warm-Up"', markdown: '"How many? Counting up to 10"' }],
	})
})

test("a card set's id reads as words", () => {
	expect(cardName("k3-pr-number-cards-0-20")).toBe("number cards 0 to 20")
	expect(cardName("sound-cards")).toBe("sound cards")
})
