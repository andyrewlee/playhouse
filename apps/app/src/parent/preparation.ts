import type { CourseLesson, LevelId, LogEntry, Step } from "@playhouse/curriculum"
import { addDays } from "../engine/mastery"
import { dayName } from "./stepback"
import { courseLesson } from "../course/data"
import { plain, prepOf, startsEarly } from "./plan"

// English day 3 uses writing prepared outside the assessment, often from day 2's texts.
const writing: Partial<Record<LevelId, readonly [number, string]>> = {
	g1: [3, "an opinion, a true story and a piece that teaches facts"],
	g2: [3, "an opinion, a true story and a piece that teaches facts"],
	g3: [7, "a piece about bees, a story and notes for a research answer"],
	g4: [7, "an opinion, a story, a research project and a paragraph about Nora"],
	g5: [7, "a piece about lighthouses, a mystery, a research project and a character comparison"],
	g6: [7, "an argument, a story and a research project"],
	g7: [7, "a piece on the telegraph, a story, a research project and a written analysis"],
	g8: [
		14,
		"a Dust Bowl piece, a story, a myth paragraph, a procedure with results and a research project",
	],
}

/** A reminder stays visible from the week ahead through the morning of the lesson. */
export function advancePrep(lesson: CourseLesson): string | null {
	const prep = prepOf(lesson)
	if (!prep) return null
	const text = plain(prep.markdown)
	const reading = /Read the story (twice|two or three times) in the days before/i.exec(text)
	if (reading) return `Read the story ${reading[1]} before acting it out together.`
	if (lesson.id === "k3-s03-l02" && text.includes("beans from lesson 1 have sprouted"))
		return "Allow about a week after lesson 1 for the beans to sprout. If none sprout, use two small plants of the same kind."
	const { days } = startsEarly(lesson)
	if (!days) return null
	if (days === "a few days") return "Check the supply list a few days ahead."
	return `Allow ${days} for preparation. Check the guide before starting.`
}

/** Dates are suggestions. A family can bring a diary or drafts they already have. */
export function preparation(step: Step, log: readonly LogEntry[], today: string): string | null {
	const after = (key: string, days: number) => {
		let last = ""
		for (const row of log)
			if (!row.off && row.key === key && row.day <= today && row.day > last) last = row.day
		if (!last || !Number.isFinite(Date.parse(last))) return ""
		const date = addDays(last, days)
		return date > today ? " Aim for " + dayName(date, today) + "." : ""
	}
	if (step.lessonId === "g2-s02-l01") {
		const lesson = courseLesson(step.lessonId)
		if (!lesson || !prepOf(lesson)?.markdown.includes("radish seeds")) return null
		if (step.session === 1)
			return "Start the three cups of seeds four or five days before teaching. If the seeds have sprouted, begin now."
		if (step.session === 2)
			return (
				"Before day 2, record the height and color of each cup's seedlings daily for a week." +
				after(step.lessonId + ":1", 7) +
				" If the diary is ready, compare the plants now. Otherwise, leave this unticked and work on lesson 2."
			)
	}
	if (step.lessonId && step.session === 1) {
		const lesson = courseLesson(step.lessonId)
		if (lesson) return advancePrep(lesson)
	}
	if (!step.ready || step.track !== "english" || step.again) return null
	const assignment = writing[step.ready]
	if (!assignment || (step.session !== 2 && step.session !== 3)) return null
	const [days, pieces] = assignment
	const time =
		days === 3
			? "one piece per day"
			: days === 14
				? "about two weeks"
				: step.ready === "g3"
					? "about a week"
					: "one to two weeks"
	const task = "For English day 3, gather " + pieces + "."
	if (step.session === 2)
		return (
			task +
			" Allow " +
			time +
			" for writing after today's reading." +
			(step.ready === "g8" ? " Reread the text for item 102 the day before day 3." : "")
		)
	return (
		task +
		" If the work is ready, score it together. Otherwise, leave this unticked and use writing time to finish it." +
		after(step.ready + "-ready-english:2", days)
	)
}
