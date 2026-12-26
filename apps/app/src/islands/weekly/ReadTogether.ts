/** A reading the family can use without the book, a printer or another site. */
import { YEAR_WEEKS, type CourseLesson, type LevelId, type ReadAloud } from "@playhouse/curriculum"
import type { Html } from "effect/ui/html"
import { courseLevel } from "../../course/data"
import { readingOf } from "../../course/reading"
import { Markdown } from "../shared/Markdown"
import { sx } from "../sx"
import { styles, Text } from "./styles"

/** Alternate reading, science and history. Keep each subject in its course order. */
export function readings(lessons: readonly CourseLesson[]) {
	const subjects = ["r", "s", "h"].map((code) =>
		lessons.flatMap((lesson) => {
			if (!lesson.unitId.includes("-" + code)) return []
			const text = readingOf(lesson)
			return text ? [{ lesson, text }] : []
		}),
	)
	return Array.from(
		{ length: YEAR_WEEKS },
		(_, i) => subjects[i % subjects.length]?.[Math.floor(i / subjects.length)],
	)
}

const earlyGuide = {
	k1: "Tell it in any language. Try the action together. A gesture or sound counts as an answer.",
	k2: "Read it once for fun. Ask one question, wait, then read the part that gives you the answer.",
	k3: "Read aloud and let your child retell it. Ask what made them think so. More than one answer can fit.",
}

export function ReadTogether<M>(
	h: Html.H<M>,
	level: LevelId,
	week: number,
	stories: readonly ReadAloud[] = [],
) {
	const fold = () => h.details.key("read-" + level + "-" + week)
	const summary = (label: string) => sx(h.summary, undefined, styles.summary).children(label)
	if (level === "k1" || level === "k2" || level === "k3") {
		const story = stories[week - 1]
		if (!story) return null
		return fold().children(
			summary("Read here · " + story.title),
			Text(h, earlyGuide[level]),
			sx(h.p, undefined, styles.story).children(story.story),
			Text(h, story.act),
			level !== "k1" ? Text(h, story.recall) : null,
			level === "k3" ? Text(h, story.think) : null,
			Text(
				h,
				"Next time, pause before the last line and let your child finish it or make up a new ending.",
			),
		)
	}
	const item = readings(courseLevel(level)?.units.flatMap((u) => u.lessons) ?? [])[week - 1]
	if (!item) return null
	const { lesson, text } = item
	const early = level === "g1" || level === "g2"
	const older = level === "g6" || level === "g7" || level === "g8"
	return fold().children(
		summary("Read here · " + (text.match(/^###? +(.+)$/m)?.[1] ?? lesson.title)),
		Text(
			h,
			"If you don’t have the book, use this short reading and its writing activity for the week. You can skip the chapter questions.",
		),
		Text(
			h,
			early
				? "Read aloud. Let your child join in with familiar words."
				: "Take turns reading, or let your child read alone first.",
		),
		Markdown(h, text, 3),
		h.h3("Talk and write"),
		Text(
			h,
			[
				"Which moment or line would you want someone else to remember? Why?",
				"What happened? Which details help explain how or why it happened?",
				"Whose story do we hear? What would you ask someone else who was there?",
			][(week - 1) % 3]!,
		),
		Text(
			h,
			early
				? "Ask what happened or what your child learned. Find a line together that shows it. Draw the idea and write down your child’s words beside it."
				: older
					? "Write a paragraph answering the question. Use two pieces of evidence. Then give another interpretation and explain which details support it."
					: "Ask for the main idea in one sentence. Write a short paragraph with two details from the text. Explain how each one helps the reader understand the idea.",
		),
		Text(
			h,
			early
				? "Listen for one detail that matches the reading. If it’s hard to remember, reread a few lines and act them out."
				: "Look for an idea in your child’s own words and a clear link to the evidence. If the answer is vague, ask which line made them think so. Read that line again together.",
		),
		Text(
			h,
			[
				"Start a collection. Give this page a title and save it.",
				"Add a second page. Read both aloud and mark a place where a reader might have a question.",
				"Add today’s page. Choose one of the three to revise. Add a detail to make it clearer, then share the collection with someone.",
			][(week - 1) % 3]!,
		),
		h.a
			.attr("href", "#/lesson/" + encodeURIComponent(lesson.id))
			.children("Open the full lesson and teaching notes"),
	)
}
