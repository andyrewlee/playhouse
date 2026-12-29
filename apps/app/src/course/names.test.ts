import { describe, expect, test } from "bun:test"
import { courseLesson, courseUnit } from "./data"
import { named } from "./names"

const title = (id: string) => courseLesson(id)!.title

describe("course prose names lessons, not ids", () => {
	test("Pre-K 4 check references open the named question even when the items are out of order", async () => {
		const unit = courseUnit("k2-u05")!
		const original = unit.checks
		const level = await import("../../../../packages/content/generated/app/level-k2.json")
		try {
			unit.checks = level.units["k2-u05"].checks as typeof original
			const linked =
				"Record items **[11](#/check/k2/5?at=question-k2-u05-c11)** and [12](#/check/k2/5?at=question-k2-u05-c12)."
			expect(named("Record items **k2-u05-c11** and k2-u05-c12.")).toBe(linked)
			expect(named(linked)).toBe(linked)
			expect(named("k2-u05-m1")).toBe("[M1](#/check/k2/5?at=question-k2-u05-m1)")
			unit.checks = []
			expect(named("Record item k2-u05-c11.")).toBe("Record item 11.")
		} finally {
			unit.checks = original
		}
	})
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
