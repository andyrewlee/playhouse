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
})
