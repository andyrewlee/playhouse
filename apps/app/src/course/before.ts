/**
 * What the course itself says where a family's version of a lesson says something else, so a parent
 * can read an agent's change beside the words it took the place of (the Changes page).
 */
import {
	headingKey,
	type CourseLesson,
	type FamilyEdits,
	type LessonEdit,
	type LessonPart,
} from "@playhouse/curriculum"
import raw from "@playhouse/content/app/outline.json"
import { courseLesson } from "./data"
import { FAMILY } from "./family"
import { PARTS } from "./parts"

export interface Before {
	readonly what: string
	/** The course's own words, as Markdown. */
	readonly text: string
}

const list = (all: readonly string[]): string => all.map((each) => `- ${each}`).join("\n")
const NOTHING = "Nothing. This part was added."

/** The course's own words for each part the edit changes, in the order a lesson page shows them. */
export function beforeEdit(
	lesson: Pick<
		CourseLesson,
		| "title"
		| "objective"
		| "durationMin"
		| "sessions"
		| "materials"
		| "manipulatives"
		| "vocabulary"
	>,
	part: LessonPart,
	edit: LessonEdit,
): Before[] {
	const out: Before[] = []
	const say = (changed: unknown, what: string, text: string | undefined) => {
		if (changed !== undefined) out.push({ what, text: text || NOTHING })
	}
	say(edit.title, "Title", lesson.title)
	say(edit.objective, "Goal", lesson.objective)
	say(edit.objectiveChild, "Goal in a child's words", part.objectiveChild)
	say(edit.durationMin, "How long it takes", `${lesson.durationMin} minutes`)
	say(edit.sessions, "How many days it takes", String(lesson.sessions ?? 1))
	say(edit.materials, "What you need", list(lesson.materials))
	say(edit.manipulatives, "Things to handle", list(lesson.manipulatives))
	say(edit.vocabulary, "Words to know", list(lesson.vocabulary))
	say(edit.parentIntro, "Introduction for you", part.interactive?.parentIntro)
	say(
		edit.screens,
		"On the screen",
		list((part.interactive?.screens ?? []).map((screen) => screen.say)),
	)
	for (const heading of Object.keys(edit.sections ?? {})) {
		const key = headingKey(heading)
		say(heading, heading, part.teacherEdition.find((s) => headingKey(s.heading) === key)?.markdown)
	}
	for (const id of Object.keys(edit.checks ?? {})) {
		const check = part.checks.find((c) => c.id === id)
		if (check)
			say(
				id,
				"Check for understanding",
				`${check.prompt}\n\n**Look for:** ${check.lookFor}\n\n**If not yet:** ${check.ifNotYet}`,
			)
	}
	if (edit.worksheets)
		say(
			true,
			"Printed pages",
			edit.worksheets.coursePages === "replace"
				? "The course's own pages. They come back with the lesson."
				: "The course's own pages, which are still there. Yours were added to them.",
		)
	say(edit.games, "Practice games", "The course's own games. They come back with the lesson.")
	return out
}

/** The same for a lesson by its id, with the course read as it was written. */
export async function beforeLesson(
	id: string,
	family: FamilyEdits | null = FAMILY,
): Promise<Before[]> {
	const edit = family?.lessons?.[id]
	const level = courseLesson(id)?.level
	if (!edit || !level) return []
	const lesson = (raw as { levels: { units: { lessons: CourseLesson[] }[] }[] }).levels
		.flatMap((each) => each.units.flatMap((unit) => unit.lessons))
		.find((each) => each.id === id)
	const part = (await PARTS.asWritten(level)).lessons[id]
	return lesson && part ? beforeEdit(lesson, part, edit) : []
}
