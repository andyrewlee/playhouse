import { describe, expect, test } from "bun:test"
import { courseLesson } from "./data"
import { beforeEdit } from "./before"
import { PARTS } from "./parts"

const ID = "g3-m02-l01"

describe("What a lesson said before", () => {
	test("each changed part is there in the course's own words, and nothing else", async () => {
		const lesson = courseLesson(ID)!
		await PARTS.load([lesson.level])
		const section = lesson.teacherEdition[1]!
		const check = lesson.checks[0]!
		const before = beforeEdit(lesson, lesson, {
			title: "Octopus arms",
			sections: { [` ${section.heading.toUpperCase()} `]: "New.", "Octopus facts": "Eight arms." },
			checks: { [check.id]: { prompt: "Ask about arms." }, gone: { prompt: "?" } },
			screens: [],
		})
		expect(before.map((each) => each.what.trim())).toEqual([
			"Title",
			"On the screen",
			section.heading.toUpperCase(),
			"Octopus facts",
			"Check for understanding",
		])
		expect(before[0]!.text).toBe(lesson.title)
		expect(before[1]!.text).toContain(lesson.interactive!.screens[0]!.say!)
		expect(before[2]!.text).toBe(section.markdown)
		expect(before[3]!.text).toBe("Nothing. This part was added.")
		expect(before[4]!.text).toContain(check.lookFor)
	})

	test("new games and added pages are said too, so no changed lesson has nothing to show", () => {
		const lesson = courseLesson(ID)!
		const said = (edit: Parameters<typeof beforeEdit>[2]) =>
			beforeEdit(lesson, lesson, edit).map((each) => each.what)
		expect(said({ games: [] })).toEqual(["Practice games"])
		expect(said({ worksheets: { pages: [], coursePages: "keep" } })).toEqual(["Printed pages"])
	})
})
