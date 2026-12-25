import { describe, expect, test } from "bun:test"
import { personalize } from "./course/personalize"

describe("personalize", () => {
	test("name-letter picture keys become the first letter of the name, or a letter not in it", () => {
		const keys = [
			"letter-first",
			"letter-other",
			"letter-other-1",
			"letter-first-initial",
			"decoy-letter",
		]
		const screen: { options: Record<string, string>[] } = {
			options: keys.map((picture) => ({ picture })),
		}
		expect(personalize(screen, "Mia").options).toEqual([
			{ letter: "M" },
			{ letter: "T" },
			{ letter: "T" },
			{ letter: "M" },
			{ letter: "T" },
		])
		expect(personalize(screen, "Tom").options[1]).toEqual({ letter: "P" })
		expect(personalize(screen, "").options[0]).toEqual({ letter: "A" })
	})

	test("a name with an accent or another alphabet starts with its own first letter", () => {
		const first = (name: string) =>
			personalize({ options: [{ picture: "letter-first" }, { picture: "decoy-letter" }] }, name)
				.options
		expect(first("Élise")).toEqual([{ letter: "E" }, { letter: "T" }] as never)
		expect(first("Øyvind")[0]).toEqual({ letter: "O" } as never)
		expect(first("Łukasz")[0]).toEqual({ letter: "L" } as never)
		expect(first("美玲")).toEqual([{ letter: "美" }, { letter: "Q" }] as never)
		expect(first("Том")).toEqual([{ letter: "Т" }, { letter: "Q" }] as never)
	})

	test("a child called Zelda or Bruno gets only one card with their name", () => {
		const cards = (other: string, name: string) =>
			personalize({ options: [{ text: other }, { text: "{{child_name}}" }] }, name).options.map(
				(o) => o.text,
			)
		expect(cards("Zelda", "Mia")).toEqual(["Zelda", "Mia"])
		expect(cards("Zelda", "Zelda")).toEqual(["Bruno", "Zelda"])
		expect(cards("Bruno", "bruno")).toEqual(["Zelda", "bruno"])
	})

	test("the other card never starts with the child's own first letter", () => {
		const cards = (others: string[], name: string) =>
			personalize(
				{ options: [...others.map((text) => ({ text })), { text: "{{child_name}}" }] },
				name,
			).options.map((o) => o.text)
		expect(cards(["Zelda"], "Zoe")).toEqual(["Bruno", "Zoe"])
		expect(cards(["Bruno"], "ben")).toEqual(["Zelda", "ben"])
		expect(cards(["Zelda", "Bruno"], "Zoe")).toEqual(["Olive", "Bruno", "Zoe"])
		expect(cards(["Zelda"], "Øyvind")).toEqual(["Zelda", "Øyvind"])
	})
})
