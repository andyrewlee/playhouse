import { expect, test } from "bun:test"
import { askFrom } from "./movinggames"
import { courseLesson } from "./data"
import { lessonForPlayer } from "./nameCards"

const cards = [
	"k1-u01-l3",
	"k1-u03-l2",
	"k1-u06-l4",
	"k1-u07-l2",
	"k1-u08-l1",
	"k1-u08-l2",
	"k1-u08-l4",
]
test.each(cards)("%s offers hands-on name practice without saving a name", (id) => {
	const raw = courseLesson(id)!
	const source = raw.interactive!.screens
	for (const name of ["", "  ", "123"]) {
		const screens = lessonForPlayer(raw, name).interactive!.screens
		expect(screens).toHaveLength(source.length)
		for (const [i, step] of source.entries()) {
			if (/child_name|letter-first|letter-other|decoy-letter/.test(JSON.stringify(step))) {
				expect(["show", "say-aloud"]).toContain(screens[i]!.type)
				expect(screens[i]!.parentCard).toBeTruthy()
				expect(JSON.stringify(screens[i])).not.toMatch(/"text":"your name"|"letter":"A"|\{\{/)
			} else expect(screens[i]).toEqual(step)
		}
	}
	expect(lessonForPlayer(raw, "Zelda").interactive!.screens.map((s) => s.type)).toEqual(
		source.map((s) => s.type),
	)
})

test("the first letter stays first when a name uses two writing systems", () => {
	const lesson = lessonForPlayer(courseLesson("k1-u03-l2")!, "美 Mei")
	expect(lesson.interactive!.screens[1]).toMatchObject({
		options: [{ letter: "美" }, { letter: "Q" }],
	})
})

test("moving games also skip pretend initials and honor the player's own name", () => {
	const id = "k1-u03-l2"
	expect(askFrom(1, "steady").lesson(id)?.interactive?.screens[1]?.type).toBe("say-aloud")
	expect(askFrom(1, "steady", "Тома Tom").lesson(id)?.interactive?.screens[1]).toMatchObject({
		options: [{ letter: "Т" }, { letter: "Q" }],
	})
})
