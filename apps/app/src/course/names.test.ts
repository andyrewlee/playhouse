import { describe, expect, test } from "bun:test"
import { courseLesson } from "./data"
import { named } from "./names"

const title = (id: string) => courseLesson(id)!.title

describe("course prose names lessons, not ids", () => {
	test("an id becomes a link with the lesson's name", () => {
		expect(named("Revisit g3-m01-l01. Play Cup Shop.")).toBe(
			`Revisit [${title("g3-m01-l01")}](#/lesson/g3-m01-l01). Play Cup Shop.`,
		)
	})

	test("a name beside its id is said once", () => {
		const name = title("k2-u01-l01")
		const link = `[${name}](#/lesson/k2-u01-l01)`
		expect(named(`Repeat ${name} (k2-u01-l01) today.`)).toBe(`Repeat ${link} today.`)
		expect(named(`k2-u01-l01 ${name}`)).toBe(link)
	})

	test("so is the first part of a longer name", () => {
		expect(title("k2-u07-l03")).toBe("Tricky Twins: b d p q")
		expect(named("Go back to Tricky Twins (k2-u07-l03).")).toBe(
			"Go back to [Tricky Twins](#/lesson/k2-u07-l03).",
		)
	})

	test("a second lesson named only by its number is named too", () => {
		expect(named("Revisit g7-h02-l03 and l04.")).toBe(
			`Revisit [${title("g7-h02-l03")}](#/lesson/g7-h02-l03) and [${title("g7-h02-l04")}](#/lesson/g7-h02-l04).`,
		)
	})

	test("cards get plain names, and a file the app doesn't serve is only words", () => {
		expect(named("number cards (printable `k3-pr-number-cards-0-20`)")).toBe(
			"number cards (printable number cards 0 to 20)",
		)
		expect(named("See [the notes](../notes.md).")).toBe("See the notes.")
		expect(named("See [NASA](https://nasa.gov/g2-l1).")).toBe("See [NASA](https://nasa.gov/g2-l1).")
	})

	test("an id the course doesn't have is left alone", () => {
		expect(named("Revisit g3-m99-l99.")).toBe("Revisit g3-m99-l99.")
	})
})
